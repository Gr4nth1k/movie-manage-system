const API_URL = "https://movie-system.h444xx.workers.dev"; // change to real server address
const $ = (selector) => document.querySelector(selector);

function esc(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

// Folder that holds index.html, so links also work on GitHub Pages
const ROOT = new URL("..", document.currentScript.src).href;

function askPassword(message) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.innerHTML = `
      <form class="modal">
        <h3>Password needed</h3>
        <p>${esc(message)}</p>
        <label>Password <input type="password" required autocomplete="current-password"></label>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost">Cancel</button>
          <button type="submit" class="btn btn-primary">Continue</button>
        </div>
      </form>
    `;
    const input = overlay.querySelector("input");
    const done = (value) => { overlay.remove(); resolve(value); };
    overlay.querySelector("form").addEventListener("submit", (e) => {
      e.preventDefault();
      done(input.value);
    });
    overlay.querySelector("button[type=button]").addEventListener("click", () => done(null));
    document.body.appendChild(overlay);
    input.focus();
  });
}

async function api(path, options = {}) {
  const url = `${API_URL}${path}`;

  const isWrite = options.method && options.method !== "GET";
  let password = sessionStorage.getItem("password");
  if (isWrite && !password) {
    password = await askPassword("Enter the password to make changes.");
    if (!password) throw new Error("Cancelled");
  }

  let res;
  while (true) {
    res = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(isWrite ? { Authorization: `Bearer ${password}` } : {}),
        ...options.headers,
      },
    });
    if (!isWrite || res.status !== 401) break;
    sessionStorage.removeItem("password");
    password = await askPassword("Wrong password. Try again.");
    if (!password) throw new Error("Cancelled");
  }
  if (isWrite && res.ok) sessionStorage.setItem("password", password);

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error((typeof data === "string" ? data : data.error) || `HTTP Error ${res.status}`);
  }

  return data;
}


function renderNav(active) {
  $("#nav").innerHTML = `
    <header class="nav">
      <div class="nav-inner">
        <a class="brand" href="${ROOT}">
          <span>NETFLIX</span>
        </a>
        <nav class="nav-links">
          <a class="${active === "browse" ? "active" : ""}" href="${ROOT}">
            Browse
          </a>
          <a class="btn btn-primary btn-sm" href="${ROOT}page/add.html">Add movie</a>
        </nav>
      </div>
    </header>
  `;
}

function toast(message, type = "ok") {
  const el = document.createElement("div");

  el.className = "toast " + type;
  el.textContent = message;

  document.body.appendChild(el);

  requestAnimationFrame(() => {
    el.classList.add("show");
  });
  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => el.remove(), 300);
  }, 3200);
}

function confirmBox(title, message, okText = "Delete") {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.innerHTML = `
      <div class="modal">
        <h3>${esc(title)}</h3>
        <p>${esc(message)}</p>
        <div class="modal-actions">
          <button class="btn btn-ghost" data-v="0">
            Cancel
          </button>
          <button class="btn btn-danger" data-v="1">
            ${esc(okText)}
          </button>
        </div>
      </div>
    `;
    overlay.addEventListener("click", (e) => {
      const v = e.target.dataset.v;
      if (v !== undefined) {
        overlay.remove();
        resolve(v === "1");
      }
      else if (e.target === overlay) {
        overlay.remove();
        resolve(false);
      }
    });
    document.body.appendChild(overlay);
  });
}

function ratingText(rating) {
  return rating === null ||
         rating === undefined ||
         rating === ""
    ? "NR"
    : Number(rating).toFixed(1);
}

function posterHTML(movie) {

  const initial = (movie.title || "M")
    .charAt(0)
    .toUpperCase();

  if (!movie.poster_url) {
    return `
      <div class="poster-fallback">
        <span>${esc(initial)}</span>
      </div>
    `;
  }
  return `
    <img
      src="${esc(movie.poster_url)}"
      alt="${esc(movie.title)} poster"
      loading="lazy"
      data-initial="${esc(initial)}"
      onerror="posterFailed(this)"
    >
  `;
}

function posterFailed(img) {

  const box = document.createElement("div");
  box.className = "poster-fallback";
  box.innerHTML = `
    <span>${esc(img.dataset.initial)}</span>
  `;
  img.replaceWith(box);
}

function cardInner(movie) {

  const meta = [
    movie.year,
    movie.genre
  ]
    .filter(Boolean)
    .map(esc)
    .join(" · ");
  return `
    <div class="poster">
      ${posterHTML(movie)}
      <span class="badge">
        ★ ${ratingText(movie.rating)}
      </span>
    </div>
    <div class="card-body">
      <h3>${esc(movie.title || "Movie title")}</h3>
      <p class="muted">
        ${meta || "&nbsp;"}
      </p>
    </div>
  `;
}

function readForm(form) {

  const f = new FormData(form);
  const val = (name) =>
    (f.get(name) || "").toString().trim();
  return {
    title: val("title"),
    genre: val("genre") || null,
    year: val("year")
      ? Number(val("year"))
      : null,
    rating: val("rating")
      ? Number(val("rating"))
      : null,
    poster_url: val("poster_url") || null,
    description: val("description") || null,
  };
}

function fillForm(form, movie) {

  [
    "title",
    "genre",
    "year",
    "rating",
    "poster_url",
    "description"
  ].forEach((name) => {
    form.elements[name].value = movie[name] ?? "";
  });
  form.dispatchEvent(new Event("input"));
}

function initForm(form, previewEl) {

  let timer;
  const update = () => {
    previewEl.innerHTML = cardInner(
      readForm(form)
    );
  };

  form.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(update, 250);
  });
  update();
}

async function loadGenreList(datalist) {

  try {
    const genres = await api("/genres");
    datalist.innerHTML = genres
      .map((g) => `<option value="${esc(g)}">`)
      .join("");
  } catch (e) {
    console.error("Could not load genres:", e);
  }
}
