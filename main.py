import json
from decimal import Decimal

from bottle import Bottle, request, response, run, static_file
from dotenv import load_dotenv
from simpmysql import query

load_dotenv()
ApiMod = Bottle()

FRONTEND_DIR = "frontend"
SORTABLE_FIELDS = ["title", "year", "rating", "genre", "id", "created_at"]

@ApiMod.hook("after_request")
def enable_cors():
    response.set_header("Access-Control-Allow-Origin", "*")
    response.set_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
    response.set_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

@ApiMod.route("/<path:path>", method="OPTIONS")
def options(path):
    return {}

def convert_for_json(value):

    if isinstance(value, Decimal):
        return float(value)
    
    if hasattr(value, "isoformat"):
        return value.isoformat()
    
    return str(value)

def send_to_web(data, status=200):
    response.status = status
    response.content_type = "application/json"
    
    return json.dumps(data, default=convert_for_json)

def error_message(message, status=400):
    return send_to_web(message, status)

def request_json():
    return request.json or {}

def validate_movie(data, is_new):
    validated = {}

    if is_new or "title" in data:
        title = str(data.get("title") or "").strip()    
        if not title:
            raise ValueError("Please enter the title")
        validated["title"] = title

    if "year" in data:
        try:
            year = int(data["year"])
        except (TypeError, ValueError):
            raise ValueError("Year must be a number")
        if not year:
            raise ValueError("Please enter the year")
        validated["year"] = year

    if "rating" in data:
        try:
            rating = float(data["rating"])
        except (TypeError, ValueError):
            raise ValueError("Rating must be a number")
        if not (0 <= rating <= 10):
            raise ValueError("Rating must be between 0 and 10")
        validated["rating"] = rating

    if "genre" in data:
        genre = str(data.get("genre") or "").strip()
        if not genre:
            raise ValueError("Please enter the genre")
        validated["genre"] = genre

    if data.get("poster_url") is not None:
        link = str(data["poster_url"]).strip()
        if link and not link.startswith(("https://", "http://")):
            raise ValueError("Enter a valid poster URL")
        validated["poster_url"] = link or None

    if data.get("description") is not None:
        description = str(data["description"]).strip()
        if not description:
            raise ValueError("Description is required")
        validated["description"] = description

    return validated

@ApiMod.get("/movies")
def list_movies():
    try:
        q = request.query
        filters = {}

        if q.get("genre"):
            filters["genre"] = q.get("genre")
        if q.get("year"):
            try:
                filters["year"] = int(q.get("year"))
            except ValueError:
                raise ValueError("year must be a number")
        if q.get("rating"):
            try:
                filters["rating"] = float(q.get("rating"))
            except ValueError:
                raise ValueError("rating must be a number")
        if q.get("search"):
            filters["title__ilike"] = f"%{q.get('search')}%"

        sort = q.get("sort") or "-id"
        field = sort[1:] if sort.startswith("-") else sort
        if field not in SORTABLE_FIELDS:
            raise ValueError("Invalid sort field")

        movies = query("GET", "movies", where=filters, order_by=sort)
        total = query("COUNT", "movies", where=filters)
        return send_to_web({"total": total, "movies": movies})

    except ValueError as e:
        return error_message(str(e), 400)
    except Exception:
        return error_message("Error in list_movies", 500)

@ApiMod.get("/movies/<id:int>")
def get_movie(id):
    try:
        movies = query("GET", "movies", where={"id": id})
        if not movies:
            return error_message("Movie ID not found", 404)
        return send_to_web(movies[0])
    except Exception:
        return error_message("Error in get_movie", 500)

@ApiMod.post("/movies")
def add_movie():
    try:
        validated = validate_movie(request_json(), is_new=True)
        missing = [f for f in ("title", "genre", "year") if f not in validated]
        if missing:
            raise ValueError("Missing fields: " + ", ".join(missing))

        created = query("POST", "movies", data=validated)
        return send_to_web(created[0], 201)
    except ValueError as e:
        return error_message(str(e), 400)
    except Exception:
        return error_message("Error in add_movie", 500)

@ApiMod.put("/movies/<id:int>")
def update_movie(id):
    try:
        validated = validate_movie(request_json(), is_new=False)
        if not validated:
            return error_message("No changes made", 400)

        updated = query("PUT", "movies", data=validated, where={"id": id})
        if not updated:
            return error_message("No movie found with this id", 404)
        return send_to_web(updated[0])
    except ValueError as e:
        return error_message(str(e), 400)
    except Exception:
        return error_message("Error in update_movie", 500)

@ApiMod.delete("/movies/<id:int>")
def delete_movie(id):
    try:
        deleted = query("DELETE", "movies", where={"id": id})
        if not deleted:
            return error_message("Movie not found", 404)
        return send_to_web({"message": "Movie deleted successfully", "movie": deleted[0]})
    except Exception:
        return error_message("Error in delete_movie", 500)

@ApiMod.get("/genres")
def list_genres():
    rows = query(
        "RAW",
        sql="SELECT DISTINCT genre FROM movies "
            "WHERE genre IS NOT NULL AND genre <> '' ORDER BY genre",
    )
    return send_to_web([r["genre"] for r in rows])

@ApiMod.get("/")
def home_page():
    return static_file("index.html", root=FRONTEND_DIR)

@ApiMod.get(r"/<page:re:(movie|add|edit)(\.html)?>")
def other_pages(page):
    return static_file(page.replace(".html", "") + ".html", root=FRONTEND_DIR)

@ApiMod.get("<filepath:path>")
def assets(filepath):
    return static_file(filepath, root=FRONTEND_DIR)

if __name__ == "__main__":
    run(ApiMod, host="127.0.0.1", port=8000, debug=True, reloader=True)