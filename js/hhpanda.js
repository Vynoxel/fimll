// HHPANDA — nguồn hoạt hình Trung Quốc độc lập, dùng API proxy của Cloudflare Worker.
window.HHPanda = (() => {
  const app = () => document.getElementById("app");
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const state = { page: 1, pages: 1, query: "", movie: null, server: 1, busy: false };
  async function api(path, options) {
    const r = await fetch(path, { credentials: "same-origin", ...options, headers: { ...(options?.headers || {}) } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.ok === false) throw new Error(d.message || d.error || "Lỗi " + r.status);
    return d;
  }
  const img = (x) => x.thumb || x.poster || x.image || "";
  const card = (x) => `<a class="card hp-card" href="#/hhpanda/${encodeURIComponent(x.id)}">
    <div class="thumb${img(x) ? " lazy" : " noimg"}" ${img(x) ? `data-bg="${esc(img(x))}"` : ""}>
      <span class="hp-quality">${esc(x.quality || "HHPANDA")}</span>
      <div class="card-label">${esc(x.title || "Chưa có tên")}<small>${esc(x.episodeLabel || (x.episodeCount ? x.episodeCount + " tập" : ""))}</small></div>
    </div></a>`;
  function shell(content) {
    app().innerHTML = `<div class="page hp-page"><div class="page-head"><div><h1>HHPANDA</h1><p class="muted">Hoạt hình Trung Quốc · Vietsub · Thuyết minh · 4K</p></div></div>
      <form class="hp-search" id="hp-search"><input type="search" name="q" value="${esc(state.query)}" placeholder="Tìm tên phim..." autocomplete="off"><button class="btn btn-red">Tìm kiếm</button><button class="btn btn-gray" type="button" data-hp-home>Trang chủ</button></form>
      ${content}</div>`;
  }
  function bind() {
    const root = app();
    root.onsubmit = async (e) => {
      if (e.target.id !== "hp-search") return;
      e.preventDefault(); state.query = new FormData(e.target).get("q").trim(); state.page = 1;
      await load();
    };
    root.onclick = async (e) => {
      const b = e.target.closest("[data-hp]");
      if (e.target.closest("[data-hp-home]")) { state.query = ""; state.page = 1; location.hash = "#/hhpanda"; await load(); return; }
      if (!b) return;
      if (b.dataset.hp === "page") { state.page = Number(b.dataset.page); await load(); }
      if (b.dataset.hp === "play") await play(b.dataset.slug);
      if (b.dataset.hp === "schedule") await schedule();
    };
  }
  async function render(target, arg) {
    if (target !== app()) return;
    bind();
    if (arg && /^[0-9]+$/.test(arg)) return detail(Number(arg));
    await load();
  }
  async function load() {
    shell('<div class="hp-loading">Đang tải danh sách phim…</div>');
    try {
      const d = state.query ? await api("/api/hhpanda/search?q=" + encodeURIComponent(state.query)) : await api("/api/hhpanda/catalog?page=" + state.page);
      const items = d.items || [];
      state.pages = d.pages || 1;
      shell(`<div class="hp-toolbar"><span>${state.query ? "Kết quả tìm “" + esc(state.query) + "”" : "Trang " + state.page + "/" + state.pages + " · " + (d.total || items.length) + " phim"}</span><button class="btn btn-gray btn-sm" data-hp="schedule">Lịch chiếu</button></div>
        ${items.length ? `<div class="grid hp-grid">${items.map(card).join("")}</div>` : '<p class="empty">Không tìm thấy phim phù hợp.</p>'}
        ${!state.query && state.pages > 1 ? `<div class="hp-pages">${state.page > 1 ? `<button class="btn btn-gray" data-hp="page" data-page="${state.page-1}">‹ Trước</button>` : ""}
        <span>Trang ${state.page} / ${state.pages}</span>${state.page < state.pages ? `<button class="btn btn-gray" data-hp="page" data-page="${state.page+1}">Tiếp ›</button>` : ""}</div>` : ""}`);
      bind();
      if (window.Fimll?.updateSliders) Fimll.updateSliders();
    } catch (e) { shell(`<p class="empty">${esc(e.message)}</p>`); bind(); }
  }
  async function detail(id) {
    shell('<p class="hp-loading">Đang tải thông tin phim…</p>');
    try {
      const d = await api("/api/hhpanda/movie/" + id);
      const m = d.movie || d;
      state.movie = m;
      const servers = m.servers || [];
      if (!servers.some(s => Number(s.id) === state.server)) state.server = Number(servers[0]?.id) || 1;
      const eps = servers.find(s => Number(s.id) === state.server)?.episodes || [];
      const poster = m.thumb || m.poster || m.image || "";
      shell(`<a class="hp-back" href="#/hhpanda">‹ Danh sách HHPANDA</a>
        <section class="hp-detail">
          ${poster ? `<img class="hp-poster" src="${esc(poster)}" alt="">` : ""}
          <div class="hp-meta"><h1>${esc(m.title || "Không rõ tên")}</h1>
            ${m.originalTitle ? `<p class="muted">${esc(m.originalTitle)}</p>` : ""}
            <p>${esc(m.content || m.description || "")}</p>
            <div class="hp-facts">${m.episodeCount ? `<span>${esc(m.episodeCount)} tập</span>` : ""}${m.quality ? `<span>${esc(m.quality)}</span>` : ""}${m.views ? `<span>${esc(m.views)} lượt xem</span>` : ""}</div>
          </div>
        </section>
        <section class="hp-episodes"><h2>Danh sách tập</h2>
          <label class="hp-server-label">Server
            <select id="hp-server">${servers.map(s => `<option value="${Number(s.id)}"${Number(s.id) === state.server ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select>
          </label>
          <div class="hp-episode-grid">${eps.map(ep => `<button class="btn btn-gray hp-ep" data-hp="play" data-slug="${esc(ep.slug)}">${esc(ep.name || ep.slug)}${ep.has4k ? " · 4K" : ""}</button>`).join("")}</div>
        </section>`);
      bind();
      const sel = document.getElementById("hp-server");
      if (sel) sel.onchange = () => { state.server = Number(sel.value); detail(id); };
    } catch (e) { shell(`<p class="empty">${esc(e.message)}</p>`); bind(); }
  }
  function slugify(value) {
    return String(value || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "")
      .replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }
  async function play(slug) {
    const m = state.movie;
    if (!m) return;
    // Use the canonical HHPANDA watch page: its own page initializes the
    // player and quality/source selector, unlike the generic /play embed URL.
    const movieSlug = m.slug || m.postSlug || m.post_slug || m.post_name ||
      (m.permalink && m.permalink.match(/\\/watch-([^/]+)/)?.[1]) ||
      slugify(m.title || m.name);
    const episodeSlug = String(slug || "").replace(/^\\/+|\\/+$/g, "");
    if (!movieSlug || !/^[a-z0-9-]+$/i.test(movieSlug) || !/^tap-[a-z0-9-]+$/i.test(episodeSlug)) {
      alert("Không xác định được đường dẫn tập HHPANDA.");
      return;
    }
    const url = `https://hhpanda.st/watch-${movieSlug}/${episodeSlug}-sv${Number(state.server) || 1}.html`;
    shell(`<div class="hp-player-head"><a href="#/hhpanda/${encodeURIComponent(m.id)}">‹ ${esc(m.title || "Quay lại danh sách tập")}</a><b>${esc(episodeSlug)}</b></div>
      <p class="hp-open-external"><a class="btn btn-red" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Mở trang phát HHPANDA ↗</a></p>
      <div class="hp-player"><iframe src="${esc(url)}" title="${esc(m.title || "HHPANDA")}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="origin"></iframe></div>
      <p class="muted small">Đang tải trang phát chính chủ HHPANDA · Server ${Number(state.server) || 1}. Nếu HHPANDA không cho nhúng, hãy mở trang phát ở tab mới.</p>`);
    bind();
  }
  async function schedule() {
    shell('<p class="hp-loading">Đang tải lịch chiếu…</p>');
    try {
      const d = await api("/api/hhpanda/schedule");
      const rows = d.items || [];
      shell(`<a class="hp-back" href="#/hhpanda">‹ Danh sách HHPANDA</a><h2>Lịch chiếu ${esc(d.day || "")}</h2><div class="grid hp-grid">${rows.map(card).join("")}</div>`);
      bind();
    } catch (e) { shell(`<p class="empty">${esc(e.message)}</p>`); bind(); }
  }
  return { render };
})();
