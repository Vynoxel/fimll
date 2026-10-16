(() => {
  const app = document.getElementById("app");
  const modal = document.getElementById("modal");
  const modalCard = modal.querySelector(".modal-card");
  const searchInput = document.getElementById("search");

  // ---------- Lưu trữ cục bộ ----------
  const store = {
    get(key, fallback) {
      try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
      catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
    },
  };
  const getFavs = () => store.get("fimll:favs", []);
  const isFav = (id) => getFavs().includes(id);
  const toggleFav = (id) => {
    const favs = getFavs();
    const next = favs.includes(id) ? favs.filter((f) => f !== id) : [...favs, id];
    store.set("fimll:favs", next);
    return next.includes(id);
  };
  // progress: { [id]: { time, duration, updated } }
  const getProgress = () => store.get("fimll:progress", {});
  const saveProgress = (id, time, duration) => {
    const all = getProgress();
    if (duration && time / duration > 0.95) delete all[id];
    else all[id] = { time, duration, updated: Date.now() };
    store.set("fimll:progress", all);
  };

  // ---------- Tiện ích ----------
  const byId = (id) => MOVIES.find((m) => m.id === id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const normalize = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();
  const allGenres = [...new Set(MOVIES.flatMap((m) => m.genres))];

  const metaHtml = (m) => `
    <div class="meta">
      <span class="rating">★ ${m.rating.toFixed(1)}</span>
      <span>${m.year}</span><span>${esc(m.duration)}</span>
      ${m.genres.map((g) => `<span class="tag">${esc(g)}</span>`).join("")}
    </div>`;

  const cardHtml = (m) => {
    const p = getProgress()[m.id];
    const pct = p && p.duration ? Math.min(100, (p.time / p.duration) * 100) : 0;
    return `
      <button class="card" data-open="${m.id}" aria-label="${esc(m.title)}">
        <div class="thumb" style="background-image:url('${m.poster}')">
          <div class="play-icon">▶</div>
          ${pct ? `<div class="progress"><i style="width:${pct}%"></i></div>` : ""}
        </div>
        <div class="card-body">
          <div class="card-title">${esc(m.title)}</div>
          <div class="card-sub">${m.year} · ${esc(m.genres.join(", "))}</div>
        </div>
      </button>`;
  };

  const section = (title, movies, layout = "row") =>
    movies.length
      ? `<section class="section"><h2>${esc(title)}</h2><div class="${layout}">${movies.map(cardHtml).join("")}</div></section>`
      : "";

  // ---------- Các trang ----------
  let activeGenre = "Tất cả";

  function renderHome() {
    const featured = MOVIES.filter((m) => m.featured);
    const hero = featured[Math.floor(Math.random() * featured.length)];
    const progress = getProgress();
    const continueList = Object.entries(progress)
      .sort((a, b) => b[1].updated - a[1].updated)
      .map(([id]) => byId(id)).filter(Boolean);

    const filtered = activeGenre === "Tất cả" ? MOVIES : MOVIES.filter((m) => m.genres.includes(activeGenre));

    app.innerHTML = `
      <section class="hero" style="background-image:url('${hero.poster}')">
        <div class="hero-content">
          <h1>${esc(hero.title)}</h1>
          ${metaHtml(hero)}
          <p>${esc(hero.description)}</p>
          <div class="btns">
            <a class="btn btn-primary" href="#/watch/${hero.id}">▶ Xem ngay</a>
            <button class="btn btn-ghost" data-open="${hero.id}">ⓘ Chi tiết</button>
          </div>
        </div>
      </section>
      ${section("Xem tiếp", continueList)}
      ${section("Nổi bật", featured)}
      ${section("Phim kinh điển miễn phí", MOVIES.filter((m) => m.classic))}
      ${section("Đánh giá cao", [...MOVIES].sort((a, b) => b.rating - a.rating).slice(0, 10))}
      <div class="chips">
        ${["Tất cả", ...allGenres].map((g) =>
          `<button class="chip ${g === activeGenre ? "active" : ""}" data-genre="${esc(g)}">${esc(g)}</button>`).join("")}
      </div>
      ${section(activeGenre === "Tất cả" ? "Tất cả phim" : activeGenre, filtered, "grid")}
    `;
  }

  function renderSearch(q) {
    const nq = normalize(q.trim());
    const results = MOVIES.filter((m) =>
      normalize([m.title, m.description, ...m.genres].join(" ")).includes(nq));
    app.innerHTML = results.length
      ? section(`Kết quả cho “${q}” (${results.length})`, results, "grid")
      : `<section class="section"><p class="empty">Không tìm thấy phim nào cho “${esc(q)}”.</p></section>`;
  }

  function renderFavorites() {
    const favs = getFavs().map(byId).filter(Boolean);
    app.innerHTML = favs.length
      ? section("Phim yêu thích", favs, "grid")
      : `<section class="section"><h2>Phim yêu thích</h2><p class="empty">Bạn chưa thêm phim nào vào danh sách yêu thích.</p></section>`;
  }

  function renderWatch(id) {
    const m = byId(id);
    if (!m) { location.hash = "#/"; return; }
    const related = MOVIES.filter((x) => x.id !== m.id && x.genres.some((g) => m.genres.includes(g))).slice(0, 8);
    app.innerHTML = `
      <div class="watch">
        <a class="back" href="#/">← Quay lại</a>
        <video class="player" controls autoplay playsinline preload="metadata" poster="${m.poster}" src="${m.video}"></video>
        <div class="watch-info">
          <div>
            <h1>${esc(m.title)}</h1>
            ${metaHtml(m)}
            <p>${esc(m.description)}</p>
            ${m.source ? `<a class="source" href="${m.source}" target="_blank" rel="noopener">Nguồn: Internet Archive ↗</a>` : ""}
          </div>
          <div class="btns">
            <button class="btn btn-ghost ${isFav(m.id) ? "on" : ""}" data-fav="${m.id}">${isFav(m.id) ? "♥ Đã thích" : "♡ Yêu thích"}</button>
          </div>
        </div>
      </div>
      ${section("Phim liên quan", related)}
    `;

    const video = app.querySelector("video");
    const saved = getProgress()[m.id];
    video.addEventListener("loadedmetadata", () => {
      if (saved && saved.time > 5 && saved.time < video.duration - 5) video.currentTime = saved.time;
    }, { once: true });
    let last = 0;
    video.addEventListener("timeupdate", () => {
      if (Date.now() - last < 3000) return;
      last = Date.now();
      saveProgress(m.id, video.currentTime, video.duration);
    });
    video.addEventListener("pause", () => saveProgress(m.id, video.currentTime, video.duration));
    video.addEventListener("ended", () => saveProgress(m.id, video.duration, video.duration));
  }

  // ---------- Modal chi tiết ----------
  function openModal(id) {
    const m = byId(id);
    if (!m) return;
    modalCard.innerHTML = `
      <button class="modal-close" data-close aria-label="Đóng">✕</button>
      <div class="modal-hero" style="background-image:url('${m.poster}')"></div>
      <div class="modal-body">
        <h2 id="modal-title">${esc(m.title)}</h2>
        ${metaHtml(m)}
        <p>${esc(m.description)}</p>
        <div class="btns">
          <a class="btn btn-primary" href="#/watch/${m.id}">▶ Xem ngay</a>
          <button class="btn btn-ghost ${isFav(m.id) ? "on" : ""}" data-fav="${m.id}">${isFav(m.id) ? "♥ Đã thích" : "♡ Yêu thích"}</button>
        </div>
      </div>`;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    modalCard.querySelector(".btn-primary").focus();
  }
  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  // ---------- Router ----------
  function route() {
    closeModal();
    const hash = location.hash.replace(/^#\/?/, "");
    const [page, id] = hash.split("/");
    document.querySelectorAll("[data-nav]").forEach((a) =>
      a.classList.toggle("active", a.dataset.nav === (page || "home")));
    if (page === "watch") renderWatch(decodeURIComponent(id || ""));
    else if (page === "favorites") renderFavorites();
    else if (page === "mine") { app.dataset.view = ""; window.FimllMine.render(app, id && decodeURIComponent(id)); }
    else if (searchInput.value.trim()) renderSearch(searchInput.value);
    else renderHome();
    window.scrollTo(0, 0);
  }

  // ---------- Sự kiện ----------
  document.addEventListener("click", (e) => {
    const fav = e.target.closest("[data-fav]");
    if (fav) {
      const on = toggleFav(fav.dataset.fav);
      document.querySelectorAll(`[data-fav="${fav.dataset.fav}"]`).forEach((b) => {
        b.classList.toggle("on", on);
        b.textContent = on ? "♥ Đã thích" : "♡ Yêu thích";
      });
      if (location.hash === "#/favorites" && modal.hidden) renderFavorites();
      return;
    }
    const open = e.target.closest("[data-open]");
    if (open) { openModal(open.dataset.open); return; }
    if (e.target.closest("[data-close]")) {
      closeModal();
      if (location.hash === "#/favorites") renderFavorites();
      return;
    }
    const chip = e.target.closest("[data-genre]");
    if (chip) {
      activeGenre = chip.dataset.genre;
      const y = window.scrollY;
      renderHome();
      window.scrollTo(0, y);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden) closeModal();
    if (e.key === "/" && document.activeElement !== searchInput) {
      e.preventDefault();
      searchInput.focus();
    }
  });

  let searchTimer;
  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const q = searchInput.value.trim();
      if (location.hash && location.hash !== "#/") { location.hash = "#/"; return; }
      q ? renderSearch(q) : renderHome();
    }, 200);
  });

  window.addEventListener("hashchange", route);
  route();
})();
