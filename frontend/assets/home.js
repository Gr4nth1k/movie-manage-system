renderNav("browse");

const LIMIT = 12;
let offset = 0;
let total = 0;
let timer;

async function loadGenres() {
    try {
        const genres = await api("/genres");
        $("#genre").innerHTML += genres.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join("");
    } catch (e) { /* filter is optional */ }
}

function showSkeleton() {
    const placeholder = `
        <div class="card skeleton">
          <div class="poster"></div>
          <div class="card-body"><div class="line"></div><div class="line short"></div></div>
        </div>`;
    $("#grid").innerHTML = placeholder.repeat(LIMIT);
}

async function loadMovies() {
    showSkeleton();

    const params = new URLSearchParams({ limit: LIMIT, offset, sort: $("#sort").value });
    const search = $("#search").value.trim();
    if (search) params.set("search", search);
    if ($("#genre").value) params.set("genre", $("#genre").value);
    if ($("#minRating").value) params.set("min_rating", $("#minRating").value);

    try {
        const data = await api("/movies?" + params);
        total = data.total;
        render(data.movies);
    } catch (e) {
        $("#grid").innerHTML = "";
        toast(e.message, "error");
    }
}

function render(movies) {
    $("#grid").innerHTML = movies
        .map((m) => `<a class="card" href="page/movie?id=${m.id}">${cardInner(m)}</a>`)
        .join("");

    $("#empty").classList.toggle("hidden", movies.length > 0);
    $("#count").textContent = total + (total === 1 ? " movie" : " movies");

    const pages = Math.max(Math.ceil(total / LIMIT), 1);
    const page = Math.floor(offset / LIMIT) + 1;
    $("#pager").classList.toggle("hidden", total <= LIMIT);
    $("#pageInfo").textContent = `Page ${page} of ${pages}`;
    $("#prev").disabled = offset === 0;
    $("#next").disabled = offset + LIMIT >= total;
}

function restart() { offset = 0; loadMovies(); }

// wait until the user stops typing before searching
$("#search").addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(restart, 300);
});
["#genre", "#minRating", "#sort"].forEach((id) => $(id).addEventListener("change", restart));

$("#prev").addEventListener("click", () => {
    offset = Math.max(offset - LIMIT, 0);
    loadMovies();
    window.scrollTo({ top: 0, behavior: "smooth" });
});
$("#next").addEventListener("click", () => {
    offset += LIMIT;
    loadMovies();
    window.scrollTo({ top: 0, behavior: "smooth" });
});

$("#clear").addEventListener("click", () => {
    $("#search").value = "";
    $("#genre").value = "";
    $("#minRating").value = "";
    $("#sort").value = "-id";
    restart();
});

loadGenres();
loadMovies();
