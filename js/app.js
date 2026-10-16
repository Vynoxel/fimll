(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const app = $("#app");
  const modal = $("#modal");
  const modalCard = modal.querySelector(".modal-card");
  const preview = $("#preview");
  const searchInput = $("#search");
  const searchBox = $("#searchbox");
  const topbar = $("#topbar");

  // ---------- Biểu tượng ----------
  const ICONS = {
    play: '<path d="M6 3.5v17l14-8.5z"/>',
    plus: '<path d="M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z"/>',
    check: '<path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/>',
    info: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 6h2v8h-2zm0-4h2v2h-2z"/>',
    down: '<path d="m12 15.6-7-7L6.4 7.2l5.6 5.6 5.6-5.6L19 8.6z"/>',
    left: '<path d="M15.4 5.4 14 4l-8 8 8 8 1.4-1.4L8.8 12z"/>',
    right: '<path d="M8.6 5.4 10 4l8 8-8 8-1.4-1.4 6.6-6.6z"/>',
    search: '<path d="M10 2a8 8 0 0 1 6.3 12.9l5.4 5.4-1.4 1.4-5.4-5.4A8 8 0 1 1 10 2zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z"/>',
    back: '<path d="M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z"/>',
    close: '<path d="M6.4 5 5 6.4l5.6 5.6L5 17.6 6.4 19l5.6-5.6 5.6 5.6 1.4-1.4-5.6-5.6L19 6.4 17.6 5 12 10.6z"/>',
    upload: '<path d="M11 16V7.8l-3.6 3.6L6 10l6-6 6 6-1.4 1.4L13 7.8V16zm-7 4v-4h2v2h12v-2h2v4z"/>',
    link: '<path d="M10.6 13.4a1 1 0 0 1 0-1.4l3-3a1 1 0 1 1 1.4 1.4l-3 3a1 1 0 0 1-1.4 0zM7 17a3 3 0 0 1-2.1-5.1l2.5-2.5 1.4 1.4-2.5 2.5a1 1 0 0 0 1.4 1.4l2.5-2.5 1.4 1.4-2.5 2.5A3 3 0 0 1 7 17zm8.6-2.6-1.4-1.4 2.5-2.5a1 1 0 0 0-1.4-1.4l-2.5 2.5-1.4-1.4 2.5-2.5a3 3 0 1 1 4.2 4.2z"/>',
    gear: '<path d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/>',
    edit: '<path d="M3 17.2V21h3.8l11-11-3.8-3.8zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.8 3.8z"/>',
    trash: '<path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6zM19 4h-3.5l-1-1h-5l-1 1H5v2h14z"/>',
    camera: '<path d="M9 3 7.2 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.2L15 3zm3 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/>',
    cc: '<path d="M19 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm-8 7H9.5v-.5h-2v3h2V13H11v1a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1zm7 0h-1.5v-.5h-2v3h2V13H18v1a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1z"/>',
  };
  const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ""}</svg>`;
  $("#search-toggle").innerHTML = icon("search");

  // ---------- Lưu trữ cục bộ ----------
  const store = {
    get(key, fallback) {
      try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
    },
  };
  const getFavs = () => store.get("fimll:favs", []);
  const isFav = (id) => getFavs().includes(id);
  const toggleFav = (id) => {
    const favs = getFavs();
    const next = favs.includes(id) ? favs.filter((f) => f !== id) : [id, ...favs];
    store.set("fimll:favs", next);
    return next.includes(id);
  };
  const getProgress = () => store.get("fimll:progress", {});
  const getWatched = () => store.get("fimll:watched", []);
  const markWatched = (id) => {
    const w = getWatched();
    if (!w.includes(id)) store.set("fimll:watched", [id, ...w].slice(0, 2000));
  };
  const saveProgress = (id, time, duration) => {
    if (!duration || !Number.isFinite(duration)) return;
    if (time / duration > 0.95) markWatched(id);
    const all = getProgress();
    if (time / duration > 0.95 || time < 5) delete all[id];
    else all[id] = { time, duration, updated: Date.now() };
    store.set("fimll:progress", all);
  };
  // Tập nên phát khi bấm "Phát" một bộ phim: tập đang xem dở gần nhất, nếu không thì tập đầu tiên chưa xem.
  function nextEpisodeOf(show) {
    const progress = getProgress();
    const watching = show.episodes.filter((e) => progress[e.id])
      .sort((a, b) => progress[b.id].updated - progress[a.id].updated)[0];
    if (watching) return watching;
    const watched = getWatched();
    const lastSeen = show.episodes.reduce((i, e, idx) => (watched.includes(e.id) ? idx : i), -1);
    return show.episodes[lastSeen + 1] || show.episodes[0];
  }
  const playHref = (m) => "#/watch/" + (m.show ? nextEpisodeOf(m).id : m.id);

  const clearProgress = (ids) => {
    const all = getProgress();
    ids.forEach((id) => delete all[id]);
    store.set("fimll:progress", all);
  };

  const progressPct = (id) => {
    const p = getProgress()[id];
    return p ? Math.min(100, (p.time / p.duration) * 100) : 0;
  };

  // ---------- Tiện ích ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const normalize = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();
  const hueOf = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  const catalog = () => [...Cloud.movies(), ...MOVIES];
  const byId = (id) => catalog().find((m) => m.id === id) || Cloud.episodes().find((m) => m.id === id);

  const bgAttr = (m, cls = "thumb") => m.poster
    ? `class="${cls}" style="background-image:url('${esc(m.poster)}')"`
    : `class="${cls} noimg" data-hue style="--hue:${hueOf(m.title)}"`;

  const metaInline = (m) => `
    ${m.rating ? `<span class="score">★ ${m.rating.toFixed(1)}</span>` : ""}
    ${m.year ? `<span>${m.year}</span>` : ""}
    ${m.duration ? `<span>${esc(m.duration)}</span>` : ""}
    <span class="tag">${m.mine ? "Của tôi" : m.classic ? "Kinh điển" : "HD"}</span>`;
  const genresHtml = (m) => `<div class="genres">${m.genres.map((g) => `<span>${esc(g)}</span>`).join("")}</div>`;

  const favBtn = (m) => {
    const on = isFav(m.id);
    return `<button class="circle-btn" data-fav="${m.id}" aria-label="${on ? "Bỏ khỏi danh sách" : "Thêm vào Danh sách của tôi"}"
      title="${on ? "Bỏ khỏi danh sách" : "Thêm vào Danh sách của tôi"}">${icon(on ? "check" : "plus")}</button>`;
  };

  function toast(message, { error = false } = {}) {
    const t = $("#toast");
    t.textContent = message;
    t.classList.toggle("error", error);
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { t.hidden = true; }, 3500);
  }

  // ---------- Thẻ phim & hàng phim ----------
  function card(m) {
    const p = progressPct(m.id);
    return `
      <button class="card" data-card="${m.id}" aria-label="${esc(m.title)}">
        <div ${bgAttr(m)}>
          ${m.badge ? `<span class="card-new">${esc(m.badge)}</span>` : ""}
          ${m.show ? `<span class="card-badge">${m.episodes.length} tập</span>` : ""}
          <div class="card-label"${p ? ' style="padding-bottom:14px"' : ""}>${esc(m.label || m.title)}</div>
          ${p ? `<div class="card-progress"><i style="width:${p}%"></i></div>` : ""}
        </div>
      </button>`;
  }
  const top10Card = (m, i) => `
    <button class="card top10" data-card="${m.id}" aria-label="Top ${i + 1}: ${esc(m.title)}">
      <span class="rank" aria-hidden="true">${i + 1}</span>
      <span ${bgAttr(m, "poster")}></span>
    </button>`;

  function row(title, items, { top10 = false } = {}) {
    if (!items.length) return "";
    return `
      <section class="row">
        <h2 class="row-title">${esc(title)}</h2>
        <div class="slider">
          <button class="slider-btn prev disabled" data-slide="-1" aria-label="Xem trước">${icon("left")}</button>
          <div class="slider-track">${items.map((m, i) => (top10 ? top10Card(m, i) : card(m))).join("")}</div>
          <button class="slider-btn next" data-slide="1" aria-label="Xem tiếp">${icon("right")}</button>
        </div>
      </section>`;
  }

  function updateSlider(track) {
    const slider = track.parentElement;
    slider.querySelector(".prev").classList.toggle("disabled", track.scrollLeft <= 2);
    slider.querySelector(".next").classList.toggle("disabled",
      track.scrollLeft + track.clientWidth >= track.scrollWidth - 2);
  }
  const updateSliders = () => document.querySelectorAll(".slider-track").forEach(updateSlider);
  document.addEventListener("scroll", (e) => {
    if (e.target.classList?.contains("slider-track")) updateSlider(e.target);
  }, true);

  // ---------- Trang chủ ----------
  let heroId = null;
  function renderHome() {
    const all = catalog();
    const featured = all.filter((m) => (m.featured || m.mine) && m.poster);
    if (!heroId || !byId(heroId)) heroId = featured[Math.floor(Math.random() * featured.length)]?.id;
    const hero = byId(heroId);

    const progress = getProgress();
    const continueList = Object.entries(progress)
      .sort((a, b) => b[1].updated - a[1].updated)
      .map(([id]) => byId(id)).filter(Boolean);
    const favs = getFavs().map(byId).filter(Boolean);
    const public_ = all.filter((m) => !m.mine);
    const top = [...public_].sort((a, b) => b.rating - a.rating).slice(0, 10);
    const genre = (g) => all.filter((m) => m.genres.includes(g));
    const genreRows = ["Hoạt hình", "Hài hước", "Kinh dị", "Khoa học viễn tưởng", "Phim noir", "Phim câm", "Thiên nhiên", "Ngắn"]
      .map((g) => [g, genre(g)]).filter(([, list]) => list.length >= 3);

    app.innerHTML = `
      ${hero ? `
        <section class="billboard" style="background-image:url('${esc(hero.poster)}')">
          <div class="billboard-info">
            <h1 class="billboard-title">${esc(hero.title)}</h1>
            <div class="meta billboard-meta">${metaInline(hero)}</div>
            <p class="billboard-desc">${esc(hero.description)}</p>
            <div class="btns">
              <a class="btn btn-white" href="${playHref(hero)}">${icon("play")} Phát</a>
              <button class="btn btn-gray" data-info="${hero.id}">${icon("info")} Thông tin khác</button>
            </div>
          </div>
          <div class="billboard-badge">${hero.genres[0] ? esc(hero.genres[0]) : ""}</div>
        </section>` : `<div style="height:calc(var(--header-h) + 20px)"></div>`}
      <div class="rows">
        ${row("Xem tiếp", continueList)}
        ${row("Mới cập nhật", Cloud.movies().slice(0, 20))}
        ${row("Top 10 phim trên Net & Chill hôm nay", top, { top10: true })}
        ${row("Danh sách của tôi", favs)}
        ${row("Phim kinh điển miễn phí", all.filter((m) => m.classic))}
        ${genreRows.map(([g, list]) => row(g, list)).join("")}
      </div>`;
    updateSliders();
  }

  // ---------- Trang lưới ----------
  let classicGenre = "Tất cả";
  function renderClassics() {
    const classics = MOVIES.filter((m) => m.classic);
    const genres = ["Tất cả", ...new Set(classics.flatMap((m) => m.genres))];
    const list = classicGenre === "Tất cả" ? classics : classics.filter((m) => m.genres.includes(classicGenre));
    app.innerHTML = `
      <div class="page">
        <div class="page-head"><h1>Phim kinh điển</h1></div>
        <div class="chips">${genres.map((g) =>
          `<button class="chip ${g === classicGenre ? "active" : ""}" data-genre="${esc(g)}">${esc(g)}</button>`).join("")}</div>
        <div class="grid">${list.map(card).join("")}</div>
      </div>`;
  }

  function renderList() {
    const favs = getFavs().map(byId).filter(Boolean);
    app.innerHTML = `
      <div class="page">
        <div class="page-head"><h1>Danh sách của tôi</h1></div>
        ${favs.length ? `<div class="grid">${favs.map(card).join("")}</div>`
          : `<p class="empty">Bạn chưa thêm phim nào. Bấm ${icon("plus")} trên một bộ phim để lưu vào đây.</p>`}
      </div>`;
  }

  function renderSearch(q) {
    const nq = normalize(q.trim());
    const results = catalog().filter((m) =>
      normalize([m.title, m.description, ...m.genres].join(" ")).includes(nq));
    app.innerHTML = `
      <div class="page">
        ${results.length
          ? `<p class="muted">Kết quả cho “${esc(q)}”</p><div class="grid">${results.map(card).join("")}</div>`
          : `<p class="empty">Không tìm thấy phim nào cho “${esc(q)}”.<br/>Thử tên phim hoặc thể loại khác.</p>`}
      </div>`;
  }

  // ---------- Khung xem trước khi rê chuột ----------
  const canHover = matchMedia("(hover: hover) and (pointer: fine)").matches;
  let hoverTimer = null;
  let previewCard = null;

  function showPreview(c) {
    const m = byId(c.dataset.card);
    if (!m || !c.isConnected) return;
    const r = c.getBoundingClientRect();
    const w = Math.max(r.width * 1.45, 320);
    const imgH = (w * 9) / 16;
    const left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), innerWidth - w - 12);
    const top = Math.max(r.top + r.height / 2 - imgH / 2, 8) + scrollY;
    preview.style.cssText = `left:${left + scrollX}px;top:${top}px;width:${w}px;` +
      `transform-origin:${r.left + r.width / 2 - left}px ${r.top + r.height / 2 - (top - scrollY)}px`;
    preview.innerHTML = `
      <div ${bgAttr(m)} data-card-open="${m.id}"></div>
      <div class="preview-body">
        <div class="btns">
          <a class="circle-btn white" href="${playHref(m)}" aria-label="Phát">${icon("play")}</a>
          ${favBtn(m)}
          <button class="circle-btn push" data-info="${m.id}" aria-label="Thông tin khác" title="Thông tin khác">${icon("down")}</button>
        </div>
        <div class="preview-title">${esc(m.title)}</div>
        <div class="meta">${metaInline(m)}</div>
        ${genresHtml(m)}
      </div>`;
    preview.hidden = false;
    previewCard = c;
    requestAnimationFrame(() => preview.classList.add("show"));
  }
  function hidePreview() {
    clearTimeout(hoverTimer);
    if (!previewCard) return;
    previewCard = null;
    preview.classList.remove("show");
    setTimeout(() => { if (!previewCard) preview.hidden = true; }, 250);
  }
  if (canHover) {
    document.addEventListener("mouseover", (e) => {
      const c = e.target.closest(".card[data-card]");
      if (c && c !== previewCard) {
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => showPreview(c), 450);
      }
    });
    document.addEventListener("mouseout", (e) => {
      const c = e.target.closest(".card[data-card]");
      if (c && !c.contains(e.relatedTarget)) clearTimeout(hoverTimer);
    });
    preview.addEventListener("mouseleave", hidePreview);
  }
  window.addEventListener("scroll", () => {
    hidePreview();
    topbar.classList.toggle("solid", scrollY > 10);
  }, { passive: true });

  // ---------- Cửa sổ thông tin phim ----------
  function openModal(html, { narrow = false } = {}) {
    hidePreview();
    modalCard.className = "modal-card" + (narrow ? " narrow" : "");
    modalCard.innerHTML = html;
    modal.hidden = false;
    modal.scrollTop = 0;
    document.body.style.overflow = "hidden";
    modalCard.querySelector("input, .btn-white")?.focus();
  }
  function closeModal() {
    if (modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  const simCard = (m) => `
    <div class="sim-card" data-sim="${m.id}">
      <div ${bgAttr(m)}><span class="dur">${esc(m.duration || "")}</span></div>
      <div class="sim-body">
        <div class="sim-head"><div><b>${esc(m.title)}</b><div class="meta">${m.year ? `<span>${m.year}</span>` : ""}${
          m.rating ? `<span class="score">★ ${m.rating.toFixed(1)}</span>` : ""}</div></div>${favBtn(m)}</div>
        <p>${esc(m.description)}</p>
      </div>
    </div>`;

  const episodeRow = (ep, current) => {
    const p = progressPct(ep.id);
    return `
      <div class="episode${current ? " current" : ""}" data-play-ep="${ep.id}">
        <span class="ep-num">${ep.episode ?? "–"}</span>
        <div ${bgAttr(ep, "ep-thumb")}>
          <span class="ep-play">${icon("play")}</span>
          ${p ? `<div class="card-progress"><i style="width:${p}%"></i></div>` : ""}
        </div>
        <div class="ep-info">
          <div class="ep-title"><b>${esc(ep.title)}</b><span class="muted">${esc(ep.duration || "")}</span></div>
          <p class="muted">${getWatched().includes(ep.id) ? "Đã xem · " : ""}${esc(ep.description)}</p>
        </div>
        <div class="ep-actions">
          <button class="circle-btn" data-cloud="edit-video" data-id="${ep.cloudId}" title="Sửa thông tin" aria-label="Sửa thông tin">${icon("edit")}</button>
          <button class="circle-btn" data-cloud="delete" data-id="${ep.cloudId}" title="Xoá tập này" aria-label="Xoá tập này">${icon("trash")}</button>
        </div>
      </div>`;
  };

  function openInfo(id) {
    const m = byId(id);
    if (!m) return;
    if (m.showId) return openInfo(m.showId); // một tập → mở cả bộ phim
    const next = m.show ? nextEpisodeOf(m) : null;
    const similar = m.show ? [] : catalog()
      .filter((x) => x.id !== m.id && x.genres.some((g) => m.genres.includes(g)))
      .sort((a, b) => (b.rating || 0) - (a.rating || 0))
      .slice(0, 9);
    openModal(`
      <button class="modal-close" data-close aria-label="Đóng">${icon("close")}</button>
      <div ${bgAttr(m, "mhero")}>
        <div class="mhero-info">
          <h2>${esc(m.title)}</h2>
          <div class="btns">
            <a class="btn btn-white" href="${playHref(m)}">${icon("play")} ${
              next ? (getProgress()[next.id] ? "Xem tiếp" : "Phát") + ` tập ${next.episode ?? ""}` : "Phát"}</a>
            ${favBtn(m)}
            ${(m.show ? m.episodes : [m]).some((x) => getProgress()[x.id])
              ? `<button class="btn btn-gray btn-sm" data-clear-progress="${m.id}" title="Xoá khỏi hàng Xem tiếp">${icon("close")} Xoá khỏi Xem tiếp</button>` : ""}
          </div>
        </div>
      </div>
      <div class="mbody">
        <div class="mcols">
          <div>
            <div class="meta">${metaInline(m)}</div>
            <p>${esc(m.description)}</p>
          </div>
          <div class="mright">
            <p><span class="label">Thể loại:</span> ${m.genres.map(esc).join(", ")}</p>
            ${m.source ? `<p><span class="label">Nguồn:</span> <a href="${esc(m.source)}" target="_blank" rel="noopener">Internet Archive ↗</a></p>` : ""}
            ${m.mine && !m.show ? Cloud.manageHtml(m) : ""}
          </div>
        </div>
        ${m.show ? `
          <div class="ep-head"><h3>Các tập</h3><span class="muted">${m.episodes.length} tập</span></div>
          <div class="episodes">${m.episodes.map((ep) => episodeRow(ep, ep === next)).join("")}</div>` : ""}
        ${similar.length ? `<h3>Phim tương tự</h3><div class="similar">${similar.map(simCard).join("")}</div>` : ""}
      </div>`);
  }

  // ---------- Trình phát ----------
  let leaveWatch = null;
  function renderWatch(id) {
    const m = byId(id);
    if (!m) {
      if (id.startsWith("u-") && !Cloud.isReady()) {
        app.innerHTML = `<div class="page"><p class="empty">Đang tải…</p></div>`;
        Cloud.whenReady().then(route);
        return;
      }
      app.innerHTML = `<div class="page"><p class="empty">Không tìm thấy phim. <a href="#/"><u>Về trang chủ</u></a></p></div>`;
      return;
    }
    document.body.classList.add("watching");
    const show = m.showId ? byId(m.showId) : null;
    const nextEp = show ? show.episodes[show.episodes.indexOf(show.episodes.find((e) => e.id === m.id)) + 1] : null;
    app.innerHTML = `
      <div class="player-page" id="player">
        <video autoplay controls playsinline preload="metadata" src="${esc(m.video)}" ${m.poster ? `poster="${esc(m.poster)}"` : ""}>
          ${m.subtitle ? `<track kind="subtitles" srclang="vi" label="Tiếng Việt" src="${esc(m.subtitle)}" default />` : ""}
        </video>
        <div class="player-top">
          <button class="player-back" data-back aria-label="Quay lại">${icon("back")}</button>
          <div class="player-title">${show
            ? `<b>${esc(show.title)}</b> · Tập ${m.episode ?? "?"}<span class="muted"> — ${esc(m.title)}</span>`
            : `Đang xem <b>${esc(m.title)}</b>`}</div>
          <div class="player-tools">
            ${m.mine ? `
              <div class="cap-wrap">
                <button class="btn btn-gray btn-sm" data-capture title="Chụp khung hình đang xem làm ảnh bìa">${icon("camera")} Chụp làm ảnh bìa</button>
                ${show ? `
                  <div class="dropdown cap-menu" hidden>
                    <button data-capture-target="episode">Ảnh bìa cho tập này</button>
                    <button data-capture-target="series">Ảnh bìa cho cả bộ “${esc(show.title)}”</button>
                  </div>` : ""}
              </div>` : ""}
            <button class="btn btn-gray btn-sm" data-speed title="Tốc độ phát (phím < >)">1x</button>
            ${nextEp ? `<a class="btn btn-gray btn-sm" href="#/watch/${nextEp.id}">Tập tiếp ${icon("right")}</a>` : ""}
          </div>
        </div>
        <div class="osd" hidden></div>
        <div class="player-msg" hidden></div>
        <div class="up-next" hidden></div>
      </div>`;

    const page = $("#player");
    const video = page.querySelector("video");
    // Nhớ âm lượng và tốc độ phát giữa các lần xem
    const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
    const speedBtn = page.querySelector("[data-speed]");
    const setSpeed = (r) => {
      video.playbackRate = r;
      speedBtn.textContent = r + "x";
      store.set("fimll:speed", r);
    };
    const savedVol = store.get("fimll:volume", null);
    if (savedVol) { video.volume = savedVol.volume; video.muted = savedVol.muted; }
    video.addEventListener("volumechange", () => store.set("fimll:volume", { volume: video.volume, muted: video.muted }));
    video.addEventListener("loadedmetadata", () => setSpeed(store.get("fimll:speed", 1)), { once: true });
    const stepSpeed = (dir) => {
      const i = SPEEDS.indexOf(video.playbackRate);
      const next = SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, (i < 0 ? 1 : i) + dir))];
      setSpeed(next);
      return next;
    };
    const capture = async (forSeries) => {
      if (!video.videoWidth) return toast("Hãy đợi phim tải xong rồi chụp", { error: true });
      try {
        await Cloud.captureCover(m, video, { forSeries });
        flash("📷 Đã chụp");
      } catch (err) {
        toast(err.name === "SecurityError"
          ? "Không chụp được với phim thêm bằng liên kết ngoài. Hãy tải ảnh lên trong Sửa thông tin."
          : err.message, { error: true });
      }
    };
    page.querySelector("[data-capture]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const menu = page.querySelector(".cap-menu");
      if (menu) menu.hidden = !menu.hidden;
      else capture(false);
    });
    page.querySelectorAll("[data-capture-target]").forEach((b) => b.addEventListener("click", () => {
      page.querySelector(".cap-menu").hidden = true;
      capture(b.dataset.captureTarget === "series");
    }));
    speedBtn.addEventListener("click", () => {
      const i = SPEEDS.indexOf(video.playbackRate);
      setSpeed(SPEEDS[(i + 1) % SPEEDS.length]);
    });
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
    video.addEventListener("error", () => {
      const msg = page.querySelector(".player-msg");
      msg.hidden = false;
      msg.innerHTML = `<h2>Không phát được phim này</h2><p class="muted">${m.mine
        ? "Có thể trình duyệt không hỗ trợ định dạng của file (nên dùng MP4 H.264), hoặc nguồn lưu đang lỗi."
        : "Máy chủ chứa phim có thể đang bận. Hãy thử lại sau ít phút."}</p>`;
    });

    // Ẩn thanh tiêu đề khi không di chuột
    let idleTimer;
    const wake = () => {
      page.classList.remove("idle");
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => { if (!video.paused) page.classList.add("idle"); }, 3000);
    };
    page.addEventListener("mousemove", wake);
    page.addEventListener("touchstart", wake, { passive: true });
    video.addEventListener("pause", wake);
    wake();

    // Hết phim → gợi ý phim tiếp theo, tự phát sau 10 giây
    let countdown;
    video.addEventListener("ended", () => {
      saveProgress(m.id, video.duration, video.duration);
      markWatched(m.id);
      const next = show ? nextEp : catalog().find((x) => x.id !== m.id && !x.show && !getProgress()[x.id] &&
        x.genres.some((g) => m.genres.includes(g))) || catalog().find((x) => x.id !== m.id && !x.show);
      if (!next) return;
      const box = page.querySelector(".up-next");
      let left = show ? 5 : 10;
      const paint = () => {
        box.innerHTML = `
          <div ${bgAttr(next)}></div>
          <div class="up-next-body">
            <div class="muted">${show ? "Tập tiếp theo" : "Phim tiếp theo"} sau ${left} giây</div>
            <b>${esc(next.label || next.title)}</b>
            <div class="btns">
              <a class="btn btn-white btn-sm" href="#/watch/${next.id}">${icon("play")} Phát ngay</a>
              <button class="btn btn-gray btn-sm" data-cancel-next>Huỷ</button>
            </div>
          </div>`;
      };
      paint();
      box.hidden = false;
      countdown = setInterval(() => {
        left--;
        if (left <= 0) { clearInterval(countdown); location.hash = "#/watch/" + next.id; } else paint();
      }, 1000);
      box.addEventListener("click", (e) => {
        if (e.target.closest("[data-cancel-next]")) { clearInterval(countdown); box.hidden = true; }
      });
    });

    // Hiện thông báo nhỏ giữa màn hình (tua, âm lượng…)
    const osd = page.querySelector(".osd");
    let osdTimer;
    const flash = (text) => {
      osd.textContent = text;
      osd.hidden = false;
      clearTimeout(osdTimer);
      osdTimer = setTimeout(() => { osd.hidden = true; }, 700);
    };
    const seek = (delta) => {
      video.currentTime = Math.max(0, Math.min(video.duration || 0, video.currentTime + delta));
      flash(delta < 0 ? `⏪ ${-delta} giây` : `${delta} giây ⏩`);
    };

    // Phím tắt: Space/K phát-dừng, ←/J lùi 10s, →/L tới 10s, ↑↓ âm lượng, F toàn màn hình, M tắt tiếng, N tập tiếp
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
      const k = e.key.toLowerCase();
      const handled = {
        " ": () => { video.paused ? video.play() : video.pause(); flash(video.paused ? "⏸" : "▶"); },
        k: () => { video.paused ? video.play() : video.pause(); flash(video.paused ? "⏸" : "▶"); },
        arrowleft: () => seek(-10), j: () => seek(-10),
        arrowright: () => seek(10), l: () => seek(10),
        arrowup: () => { video.volume = Math.min(1, video.volume + 0.1); video.muted = false; flash(`🔊 ${Math.round(video.volume * 100)}%`); },
        arrowdown: () => { video.volume = Math.max(0, video.volume - 0.1); flash(`🔉 ${Math.round(video.volume * 100)}%`); },
        m: () => { video.muted = !video.muted; flash(video.muted ? "🔇 Tắt tiếng" : "🔊 Bật tiếng"); },
        f: () => (document.fullscreenElement ? document.exitFullscreen() : page.requestFullscreen?.())?.catch?.(() => {}),
        n: () => { if (nextEp) location.hash = "#/watch/" + nextEp.id; },
        ">": () => flash(`Tốc độ ${stepSpeed(1)}x`), ".": () => flash(`Tốc độ ${stepSpeed(1)}x`),
        "<": () => flash(`Tốc độ ${stepSpeed(-1)}x`), ",": () => flash(`Tốc độ ${stepSpeed(-1)}x`),
      }[k];
      if (!handled) return;
      e.preventDefault();
      e.stopPropagation();
      handled();
      wake();
    };
    window.addEventListener("keydown", onKey, true);

    // Chạm 2 lần vào nửa trái / phải màn hình để lùi / tới 10 giây (điện thoại)
    let lastTap = 0;
    video.addEventListener("touchend", (e) => {
      const now = Date.now();
      const x = e.changedTouches[0].clientX / innerWidth;
      if (now - lastTap < 300 && (x < 0.35 || x > 0.65)) {
        e.preventDefault();
        seek(x < 0.35 ? -10 : 10);
        lastTap = 0;
      } else lastTap = now;
    });

    leaveWatch = () => {
      window.removeEventListener("keydown", onKey, true);
      clearTimeout(osdTimer);
      clearInterval(countdown);
      clearTimeout(idleTimer);
      saveProgress(m.id, video.currentTime, video.duration);
      video.removeAttribute("src");
      video.load();
    };
  }

  // ---------- Điều hướng ----------
  let navDepth = 0;
  let currentPage = "";
  function route() {
    closeModal();
    hidePreview();
    if (leaveWatch) { leaveWatch(); leaveWatch = null; }
    document.body.classList.remove("watching");
    $("#nav").classList.remove("open");

    const hash = location.hash.replace(/^#\/?/, "");
    const [page, ...rest] = hash.split("/");
    const arg = decodeURIComponent(rest.join("/"));
    currentPage = page || "home";
    document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === currentPage));
    topbar.classList.toggle("solid", scrollY > 10);

    if (page !== "search" && searchInput.value) {
      searchInput.value = "";
      searchBox.classList.remove("open");
    }
    if (page === "watch") renderWatch(arg);
    else if (page === "classics") renderClassics();
    else if (page === "list") renderList();
    else if (page === "search") {
      if (!searchInput.value) { searchInput.value = arg; searchBox.classList.add("open"); }
      renderSearch(arg);
    } else if (page === "mine") Cloud.renderMine(app);
    else if (page === "new") Cloud.renderNew(app);
    else if (page === "settings") Cloud.renderSettings(app);
    else renderHome();
  }

  function rerender() {
    const y = scrollY;
    route();
    scrollTo(0, y);
  }

  window.addEventListener("hashchange", () => {
    navDepth++;
    route();
    if (!location.hash.startsWith("#/watch")) scrollTo(0, 0);
  });

  // Phim của tôi thay đổi → vẽ lại trang đang mở (giữ vị trí cuộn)
  document.addEventListener("cloud:change", () => {
    if (["home", "list", "mine", "new"].includes(currentPage) && modal.hidden) rerender();
  });

  // ---------- Sự kiện ----------
  document.addEventListener("click", (e) => {
    const t = e.target;
    if (t === modal || t.closest("[data-close]")) { closeModal(); return; }

    const fav = t.closest("[data-fav]");
    if (fav) {
      const id = fav.dataset.fav;
      const on = toggleFav(id);
      document.querySelectorAll(`[data-fav="${CSS.escape(id)}"]`).forEach((b) => {
        b.innerHTML = icon(on ? "check" : "plus");
        b.setAttribute("aria-label", on ? "Bỏ khỏi danh sách" : "Thêm vào Danh sách của tôi");
        b.title = b.getAttribute("aria-label");
      });
      toast(on ? "Đã thêm vào Danh sách của tôi" : "Đã bỏ khỏi Danh sách của tôi");
      if (currentPage === "list" && modal.hidden) rerender();
      return;
    }

    const info = t.closest("[data-info], [data-card-open]");
    if (info) { openInfo(info.dataset.info || info.dataset.cardOpen); return; }
    const clr = t.closest("[data-clear-progress]");
    if (clr) {
      const m = byId(clr.dataset.clearProgress);
      clearProgress((m?.show ? m.episodes : [m]).filter(Boolean).map((x) => x.id));
      clr.remove();
      toast("Đã xoá khỏi Xem tiếp");
      return;
    }
    const ep = t.closest("[data-play-ep]");
    if (ep && !t.closest("button, a, label")) { location.hash = "#/watch/" + ep.dataset.playEp; return; }
    const sim = t.closest("[data-sim]");
    if (sim && !t.closest("a, button")) { openInfo(sim.dataset.sim); return; }
    const c = t.closest(".card[data-card]");
    if (c) { openInfo(c.dataset.card); return; }

    const slide = t.closest("[data-slide]");
    if (slide) {
      const track = slide.parentElement.querySelector(".slider-track");
      track.scrollBy({ left: Number(slide.dataset.slide) * (track.clientWidth - 40), behavior: "smooth" });
      return;
    }
    const chip = t.closest("[data-genre]");
    if (chip) { classicGenre = chip.dataset.genre; renderClassics(); return; }

    if (t.closest("[data-back]")) {
      if (navDepth > 0) history.back();
      else location.hash = "#/";
      return;
    }
    if (t.closest('[data-action="logout"]')) { Cloud.logout(); return; }

    const menu = $("#profile-menu");
    if (t.closest("#avatar")) {
      menu.hidden = !menu.hidden;
      $("#avatar").setAttribute("aria-expanded", String(!menu.hidden));
    } else if (!t.closest("#profile-menu")) menu.hidden = true;
    else if (t.closest("a")) menu.hidden = true;

    if (t.closest("#menu-toggle")) {
      const nav = $("#nav");
      nav.classList.toggle("open");
      $("#menu-toggle").setAttribute("aria-expanded", String(nav.classList.contains("open")));
    }
    if (t.closest("#search-toggle")) {
      searchBox.classList.add("open");
      searchInput.focus();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!modal.hidden) closeModal();
      else if (document.activeElement === searchInput) searchInput.blur();
    }
    if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
      e.preventDefault();
      searchBox.classList.add("open");
      searchInput.focus();
    }
  });

  searchInput.addEventListener("blur", () => { if (!searchInput.value) searchBox.classList.remove("open"); });
  let searchTimer;
  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const q = searchInput.value.trim();
      if (q) {
        const target = "#/search/" + encodeURIComponent(q);
        if (location.hash.startsWith("#/search")) { history.replaceState(null, "", target); renderSearch(q); currentPage = "search"; }
        else location.hash = target;
      } else if (location.hash.startsWith("#/search")) location.hash = "#/";
    }, 250);
  });

  window.addEventListener("resize", updateSliders);

  window.Fimll = { esc, icon, toast, card, openModal, closeModal, openInfo, rerender, byId };
  route();

  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
})();
