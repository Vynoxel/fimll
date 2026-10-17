// Tra cứu (mục riêng): tra cứu mọi phim trên TMDB (tiếng Việt), trailer, "Xem ở đâu" tại Việt Nam,
// danh sách Muốn xem / Đã xem và điểm cá nhân (đồng bộ theo hồ sơ).
// Net & Chill không phát những phim này — chỉ dẫn sang dịch vụ đang có phim.
window.Explore = (() => {
  const F = () => window.Fimll;
  const P = window.Profiles;
  const esc = (s) => F().esc(s);
  const icon = (n) => F().icon(n);

  // ---------- Gọi máy chủ (lưu đệm trong phiên) ----------
  const memo = new Map();
  async function api(path) {
    if (memo.has(path)) return memo.get(path);
    const p = fetch(path, { credentials: "same-origin" }).then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(data.error || "Lỗi " + res.status), { status: res.status });
      return data;
    });
    memo.set(path, p);
    p.catch(() => memo.delete(path));
    return p;
  }
  const available = () => Cloud.online() && (Cloud.authed() || Cloud.guest());

  // ---------- Muốn xem / Đã xem / Điểm của tôi ----------
  const keyOf = (x) => `${x.type}:${x.id}`;
  const all = () => P.get("tmdb", {});
  const entry = (x) => { const e = all()[keyOf(x)]; return e && !e.deleted ? e : null; };
  function save(x, patch) {
    const list = all();
    const old = list[keyOf(x)] && !list[keyOf(x)].deleted ? list[keyOf(x)] : {};
    const e = { type: x.type, id: x.id, title: x.title, poster: x.poster, backdrop: x.backdrop, year: x.year, ...old, ...patch, updated: Date.now() };
    list[keyOf(x)] = e.want || e.seen || e.rate ? e : { deleted: true, updated: e.updated };
    P.set("tmdb", list);
    return e;
  }

  // Phim đã có trên Net & Chill (đã liên kết TMDB)
  const inLibrary = (x) => Cloud.movies().find((m) => m.meta?.tmdbId === x.id && (m.meta?.tmdbType || "tv") === x.type);

  // ---------- Thẻ & hàng ----------
  const href = (x) => `#/t/${x.type}/${x.id}`;
  function xcard(x) {
    const e = entry(x);
    const img = x.backdrop || x.poster;
    return `<a class="card xcard" href="${href(x)}" aria-label="${esc(x.title)}">
      <div class="thumb${img ? " lazy" : " noimg"}" ${img ? `data-bg="${esc(img)}"` : ""}>
        ${x.rating ? `<span class="x-score" style="--c:${F().scoreColor(x.rating)}">${x.rating.toFixed(1)}</span>` : ""}
        ${e?.seen ? `<span class="x-mark seen" title="Đã xem">${icon("check")}</span>` : e?.want ? `<span class="x-mark" title="Muốn xem">${icon("plus")}</span>` : ""}
        <div class="card-label">${esc(x.title)}${x.year ? ` <small>${x.year}</small>` : ""}</div>
      </div></a>`;
  }
  const xrow = (title, items, more) => items.length ? `
    <section class="row">
      <h2 class="row-title">${esc(title)}${more ? ` <a class="row-more" href="${more}">Xem thêm ›</a>` : ""}</h2>
      <div class="slider">
        <button class="slider-btn prev disabled" data-slide="-1" aria-label="Xem trước">${icon("left")}</button>
        <div class="slider-track">${items.map(xcard).join("")}</div>
        <button class="slider-btn next" data-slide="1" aria-label="Xem tiếp">${icon("right")}</button>
      </div>
    </section>` : "";
  const skeletonRow = (title) => `<section class="row"><h2 class="row-title">${esc(title)}</h2>
    <div class="slider"><div class="slider-track">${'<div class="card"><div class="thumb sk"></div></div>'.repeat(6)}</div></div></section>`;

  // Điền các hàng danh sách vào một khung (trang chủ, Khám phá)
  async function fillRows(box, names) {
    box.innerHTML = names.map(([, label]) => skeletonRow(label)).join("");
    const results = await Promise.all(names.map(([name]) => api(`/api/explore/list?name=${name}`).catch(() => null)));
    if (!box.isConnected || (box.id === "x-rows" && found.key)) return; // đã chuyển sang kết quả lọc
    const err = results.every((r) => !r);
    box.innerHTML = err ? "" : results.map((r, i) => (r ? xrow(r.label, r.results.slice(0, 20), `#/explore/list/${names[i][0]}`) : "")).join("");
    F().updateSliders();
  }

  // ---------- Trang Khám phá ----------
  const COUNTRIES = [["", "Mọi quốc gia"], ["VN", "Việt Nam"], ["KR", "Hàn Quốc"], ["CN", "Trung Quốc"], ["JP", "Nhật Bản"], ["US", "Mỹ"],
    ["TH", "Thái Lan"], ["TW", "Đài Loan"], ["HK", "Hồng Kông"], ["GB", "Anh"], ["FR", "Pháp"], ["IN", "Ấn Độ"], ["ES", "Tây Ban Nha"]];
  const filter = { type: "tv", country: "", genre: "", sort: "popular", year: "" };
  let found = { key: "", page: 0, pages: 1, results: [] };

  function renderExplore(app, arg) {
    if (!available()) return gate(app);
    const [sub, ...rest] = (arg || "").split("/");
    if (sub === "list") return renderList(app, rest[0]);
    if (sub === "search") return renderSearchPage(app, rest.join("/"));
    if (sub === "want" || sub === "seen") return renderMine(app, sub);
    app.innerHTML = `
      <div class="page explore">
        ${head("explore")}
        ${searchForm()}
        <div class="x-filter" id="x-filter"></div>
        <div id="x-found"></div>
        <div id="x-rows"></div>
        <p class="muted small x-credit">Dữ liệu phim từ <a href="https://www.themoviedb.org" target="_blank" rel="noopener">TMDB</a>.
          Net &amp; Chill không phát các phim này — bấm "Xem ở đâu" để mở dịch vụ đang có phim.</p>
      </div>`;
    paintFilter();
    if (found.key) paintFound(); else fillRows(document.getElementById("x-rows"), [
      ["trending", ""], ["now_playing", ""], ["upcoming", ""], ["kr_tv", ""], ["cn_tv", ""], ["vn_movie", ""],
      ["tv_popular", ""], ["movie_popular", ""], ["top_movie", ""], ["top_tv", ""], ["anime", ""], ["th_tv", ""],
    ].map(([n]) => [n, "…"]));
  }
  async function paintFilter() {
    const box = document.getElementById("x-filter");
    let genres = { movie: [], tv: [] };
    try { genres = await api("/api/explore/genres"); } catch {}
    if (!box.isConnected) return;
    const sel = (k, opts) => `<select data-xf="${k}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(filter[k]) === String(v) ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
    const y = new Date().getFullYear();
    box.innerHTML = `
      ${sel("type", [["tv", "Phim bộ"], ["movie", "Phim lẻ"]])}
      ${sel("country", COUNTRIES)}
      ${sel("genre", [["", "Mọi thể loại"], ...(genres[filter.type] || []).map((g) => [g.id, g.name])])}
      ${sel("year", [["", "Mọi năm"], ...Array.from({ length: 30 }, (_, i) => [y - i, y - i])])}
      ${sel("sort", [["popular", "Phổ biến"], ["rating", "Điểm cao"], ["new", "Mới ra mắt"]])}
      <button class="btn btn-red btn-sm" data-x-find>${icon("search")} Lọc</button>
      ${found.key ? `<button class="btn btn-gray btn-sm" data-x-reset>Bỏ lọc</button>` : ""}`;
  }
  async function find(more = false) {
    const key = JSON.stringify(filter);
    if (!more || key !== found.key) found = { key, page: 0, pages: 1, results: [] };
    const box = document.getElementById("x-found");
    document.getElementById("x-rows").innerHTML = "";
    if (!found.results.length) box.innerHTML = `<div class="grid">${'<div class="card"><div class="thumb sk"></div></div>'.repeat(12)}</div>`;
    try {
      const q = new URLSearchParams({ ...filter, page: found.page + 1 });
      const r = await api(`/api/explore/discover?${q}`);
      Object.assign(found, { page: r.page, pages: r.pages, results: [...found.results, ...r.results] });
    } catch (e) { box.innerHTML = `<p class="empty">${esc(e.message)}</p>`; return; }
    paintFound();
    paintFilter();
  }
  function paintFound() {
    const box = document.getElementById("x-found");
    if (!box) return;
    box.innerHTML = found.results.length
      ? `<div class="grid">${found.results.map(xcard).join("")}</div>
        ${found.page < found.pages ? `<div class="x-more"><button class="btn btn-gray" data-x-more>Xem thêm</button></div>` : ""}`
      : `<p class="empty">Không có phim nào khớp bộ lọc.</p>`;
  }

  // Một danh sách đầy đủ (Xem thêm ›)
  async function renderList(app, name) {
    app.innerHTML = `<div class="page"><div class="page-head"><h1>…</h1></div><div class="grid">${'<div class="card"><div class="thumb sk"></div></div>'.repeat(12)}</div></div>`;
    const pages = [];
    try {
      const first = await api(`/api/explore/list?name=${encodeURIComponent(name)}`);
      pages.push(first);
      const rest = await Promise.all([2, 3].filter((p) => p <= first.pages).map((p) => api(`/api/explore/list?name=${encodeURIComponent(name)}&page=${p}`).catch(() => null)));
      pages.push(...rest.filter(Boolean));
    } catch (e) { app.innerHTML = `<div class="page"><p class="empty">${esc(e.message)}</p></div>`; return; }
    const seen = new Set();
    const items = pages.flatMap((p) => p.results).filter((x) => !seen.has(keyOf(x)) && seen.add(keyOf(x)));
    app.innerHTML = `<div class="page explore">${head("explore")}<h2 class="section">${esc(pages[0].label)}</h2>
      <div class="grid">${items.map(xcard).join("")}</div></div>`;
  }

  // ---------- Tìm kiếm ----------
  async function renderSearchPage(app, q) {
    app.innerHTML = `<div class="page explore">${head("explore")}${searchForm(q)}
      <p class="muted">Kết quả cho “${esc(q)}”</p><div id="x-search-res"></div></div>`;
    searchInto(document.getElementById("x-search-res"), q, 40);
  }
  // Thêm kết quả TMDB vào trang tìm kiếm chung
  async function searchInto(box, q, limit = 18) {
    if (!box || !available() || q.trim().length < 2) { if (box) box.innerHTML = ""; return; }
    box.innerHTML = `<div class="grid">${'<div class="card"><div class="thumb sk"></div></div>'.repeat(6)}</div>`;
    try {
      const r = await api(`/api/explore/search?q=${encodeURIComponent(q.trim())}`);
      if (!box.isConnected) return;
      box.innerHTML = r.results.length
        ? `<div class="grid">${r.results.slice(0, limit).map(xcard).join("")}</div>`
        : `<p class="muted">Không tìm thấy trên TMDB.</p>`;
    } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  }

  // ---------- Xem ở đâu ----------
  // TMDB (qua JustWatch) chỉ cho biết dịch vụ nào có phim, không cho đường dẫn tới từng phim.
  // Vì vậy: mở thẳng trang tìm kiếm của dịch vụ với tên phim; dịch vụ chưa biết cách tìm thì mở trang
  // "Xem ở đâu" của TMDB (có nút dẫn thẳng tới phim trên từng dịch vụ).
  const PROVIDER_SEARCH = [
    [/netflix/i, (q) => `https://www.netflix.com/search?q=${q}`],
    [/fpt/i, (q) => `https://fptplay.vn/tim-kiem?k=${q}`, "vi"],
    [/vieon/i, (q) => `https://vieon.vn/tim-kiem/?q=${q}`, "vi"],
    [/amazon|prime video/i, (q) => `https://www.primevideo.com/search/ref=atv_nb_sr?phrase=${q}`],
    [/disney/i, (q) => `https://www.disneyplus.com/search?q=${q}`],
    [/apple tv/i, (q) => `https://tv.apple.com/search?term=${q}`],
    [/google play/i, (q) => `https://play.google.com/store/search?q=${q}&c=movies`],
    [/youtube/i, (q) => `https://www.youtube.com/results?search_query=${q}`],
    [/iqiyi|iq\.com/i, (q) => `https://www.iq.com/search?query=${q}`],
  ];
  const latin = (s) => /^[\p{Script=Latin}\p{N}\p{P}\s]+$/u.test(s || "");
  function providerLink(p, t) {
    const rule = PROVIDER_SEARCH.find(([re]) => re.test(p.name));
    if (!rule) return t.providers?.link || `https://www.themoviedb.org/${t.type}/${t.id}/watch?locale=VN`;
    const name = rule[2] === "vi" || !latin(t.original) ? t.title : t.original;
    return rule[1](encodeURIComponent(name));
  }
  function whereToWatch(t) {
    const pv = t.providers;
    const groups = pv ? [["flatrate", "Xem với gói thành viên"], ["free", "Miễn phí"], ["rent", "Thuê"], ["buy", "Mua"]]
      .filter(([k]) => pv[k]?.length) : [];
    return `<section class="x-where" id="x-where">
      <h2>${icon("play")} Xem ở đâu <small class="muted">tại Việt Nam</small></h2>
      ${groups.length ? groups.map(([k, label]) => `
        <div class="x-where-group"><div class="x-where-label">${label}</div>
          <div class="x-providers">${pv[k].map((p) => `
            <a class="x-provider" href="${esc(providerLink(p, t))}" target="_blank" rel="noopener" title="Mở ${esc(p.name)}">
              ${p.logo ? `<img src="${esc(p.logo)}" alt="" loading="lazy" />` : ""}<span>${esc(p.name)}</span>${icon("right")}</a>`).join("")}
          </div></div>`).join("")
        : `<p class="muted">Chưa có dịch vụ xem phim nào tại Việt Nam có phim này (theo TMDB / JustWatch).</p>`}
      <p class="muted small">${pv?.link ? `<a href="${esc(pv.link)}" target="_blank" rel="noopener"><u>Tất cả nơi xem ↗</u></a> · ` : ""}Dữ liệu nơi xem: JustWatch qua TMDB.</p>
    </section>`;
  }

  // ---------- Trang chi tiết ----------
  const fmtRuntime = (m) => (!m ? "" : m >= 60 ? `${Math.floor(m / 60)} giờ ${m % 60 ? (m % 60) + " phút" : ""}`.trim() : `${m} phút`);
  async function renderTitle(app, arg) {
    if (!available()) return gate(app);
    const [type, id] = arg.split("/");
    app.innerHTML = `<div class="page"><div class="sk sk-title"></div><div class="sk" style="height:320px"></div></div>`;
    let t;
    try { t = await api(`/api/explore/title/${type === "tv" ? "tv" : "movie"}/${Number(id) || 0}`); } catch (e) {
      app.innerHTML = `<div class="page"><p class="empty">${esc(e.message)}</p></div>`;
      return;
    }
    if (location.hash !== `#/t/${arg}`) return;
    paintTitle(app, t);
  }
  let current = null;
  function paintTitle(app, t) {
    current = t;
    const e = entry(t) || {};
    const lib = inLibrary(t);
    const scores = [
      t.imdbRating && { value: t.imdbRating, source: "IMDb", votes: t.imdbVotes, url: t.imdbId ? `https://www.imdb.com/title/${t.imdbId}/` : null },
      t.rating && { value: t.rating, source: "TMDB", votes: t.votes, url: `https://www.themoviedb.org/${t.type}/${t.id}` },
    ].filter(Boolean);
    const info = [t.type === "tv" ? "Phim bộ" : "Phim lẻ", t.year,
      t.type === "tv" ? [t.seasons && `${t.seasons} mùa`, t.episodes && `${t.episodes} tập`].filter(Boolean).join(" · ") : fmtRuntime(t.runtime)].filter(Boolean);
    app.innerHTML = `
      <article class="title-page x-title">
        <a class="x-back" href="#/explore">${icon("left")} Tra cứu phim</a>
        <div class="title-backdrop" ${t.backdrop ? `style="background-image:url('${esc(t.backdrop)}')"` : ""}></div>
        <div class="title-main">
          <div class="title-poster-wrap">
            <div class="title-poster${t.poster ? "" : " noimg"}" ${t.poster ? `style="background-image:url('${esc(t.poster)}')"` : ""} role="img" aria-label="Poster ${esc(t.title)}"></div>
          </div>
          <div class="title-info">
            <h1>${esc(t.title)}</h1>
            ${t.original && t.original !== t.title ? `<p class="title-original">${esc(t.original)}</p>` : ""}
            <div class="title-details">
              <div class="badges">${info.map((x) => `<span class="badge-outline">${esc(x)}</span>`).join("")}</div>
              <div class="genre-chips">${t.countries.map((c, i) => `<a class="country" href="#/explore" data-x-goto="country" data-v="${esc(t.countryCodes[i] || "")}">${esc(c)}</a>`).join("")}${t.genres.map((g) =>
                `<a href="#/explore" data-x-goto="genre" data-v="${g.id}" data-type="${t.type}">${esc(g.name)}</a>`).join("")}</div>
            </div>
            <div class="btns title-actions">
              ${lib ? `<a class="btn btn-white" href="#/title/${encodeURIComponent(lib.id)}">${icon("play")} Xem trên Net &amp; Chill</a>`
                : `<a class="btn btn-white" href="#x-where" data-x-where>${icon("play")} Xem ở đâu</a>`}
              ${t.trailer ? `<button class="btn btn-gray" data-trailer="${esc(t.trailer)}">${icon("film")} Trailer</button>` : ""}
            </div>
            <div class="action-bar">
              <button class="act${e.want ? " on" : ""}" data-x-want aria-pressed="${!!e.want}">${icon(e.want ? "check" : "plus")}<span>${e.want ? "Đã thêm" : "Muốn xem"}</span></button>
              <button class="act${e.seen ? " on" : ""}" data-x-seen aria-pressed="${!!e.seen}">${icon("check")}<span>${e.seen ? "Đã xem" : "Đánh dấu đã xem"}</span></button>
              <button class="act" data-share-x>${icon("send")}<span>Chia sẻ</span></button>
            </div>
            <div class="x-rate">
              <span class="muted">Điểm của bạn:</span>
              <span class="star-pick" role="radiogroup" aria-label="Chấm điểm">${Array.from({ length: 10 }, (_, i) =>
                `<button type="button" role="radio" data-x-rate="${i + 1}" aria-checked="${e.rate === i + 1}" class="${i < (e.rate || 0) ? "on" : ""}" title="${i + 1}/10">★</button>`).join("")}</span>
              <b>${e.rate ? `${e.rate}/10 · ${F().scoreWord(e.rate)}` : ""}</b>
            </div>
            ${scores.length ? `<div class="score-meter">${scores.map(F().scoreCard).join("")}</div>` : ""}
            <section class="title-section">
              ${t.tagline ? `<p class="x-tagline">“${esc(t.tagline)}”</p>` : ""}
              ${t.overview ? `<h2>Giới thiệu</h2><p class="title-desc">${esc(t.overview)}</p>` : ""}
            </section>
            ${whereToWatch(t)}
          </div>
        </div>
        ${t.cast.length ? `<section class="x-section"><h2>Diễn viên</h2><div class="x-cast">${t.cast.map((c) => `
          <div class="x-person"><span class="x-face${c.photo ? " lazy" : ""}" ${c.photo ? `data-bg="${esc(c.photo)}"` : ""}>${c.photo ? "" : esc(c.name[0] || "?")}</span>
            <b>${esc(c.name)}</b>${c.character ? `<small class="muted">${esc(c.character)}</small>` : ""}</div>`).join("")}</div></section>` : ""}
        <div class="x-section">${xrow("Có thể bạn cũng thích", t.similar)}</div>
        <p class="muted small x-credit">Thông tin phim từ <a href="https://www.themoviedb.org/${t.type}/${t.id}" target="_blank" rel="noopener"><u>TMDB ↗</u></a>.</p>
      </article>`;
    F().updateSliders();
  }

  // ---------- Đầu mục Tra cứu: tiêu đề + thẻ Khám phá / Muốn xem / Đã xem ----------
  const mine = () => Object.values(all()).filter((e) => e && !e.deleted).sort((a, b) => b.updated - a.updated);
  function head(tab) {
    const list = mine();
    const n = { want: list.filter((e) => e.want && !e.seen).length, seen: list.filter((e) => e.seen).length };
    return `<div class="page-head"><h1>Tra cứu phim</h1></div>
      <div class="tabs x-tabs" role="tablist">
        ${[["explore", "#/explore", "Khám phá"], ["want", "#/explore/want", "Muốn xem"], ["seen", "#/explore/seen", "Đã xem"]].map(([k, h, l]) =>
          `<a role="tab" class="tab${k === tab ? " active" : ""}" href="${h}" aria-selected="${k === tab}">${l}${n[k] ? ` <small>${n[k]}</small>` : ""}</a>`).join("")}
      </div>`;
  }
  const searchForm = (q = "") => `<form class="x-search" id="x-search" role="search">
      ${icon("search")}<input name="q" type="search" value="${esc(q)}" placeholder="Tìm bất kỳ phim nào — tên tiếng Việt hoặc tên gốc" autocomplete="off" />
    </form>`;
  function renderMine(app, tab) {
    const list = mine().filter((e) => (tab === "seen" ? e.seen : e.want && !e.seen));
    if (tab === "seen") list.sort((a, b) => (b.rate || 0) - (a.rate || 0) || b.updated - a.updated);
    app.innerHTML = `<div class="page explore">${head(tab)}
      ${list.length ? `<div class="grid">${list.map((e) => xcard({ ...e, rating: e.rate || null })).join("")}</div>`
        : `<p class="empty">${tab === "seen" ? "Chưa có phim nào. Bấm “Đánh dấu đã xem” hoặc chấm điểm trên trang phim."
          : "Chưa có phim nào. Bấm “Muốn xem” trên trang phim để lưu vào đây."}</p>`}
    </div>`;
  }

  const gate = (app) => {
    app.innerHTML = `<div class="page empty-home"><h1>Tra cứu phim</h1>
      <p class="muted">${Cloud.online() ? "Đăng nhập để tra cứu phim." : "Mục này cần bản chạy trên Cloudflare Workers."}</p>
      ${Cloud.online() ? `<a class="btn btn-red" href="#/login">Đăng nhập</a>` : ""}</div>`;
  };

  // ---------- Sự kiện ----------
  document.addEventListener("click", (ev) => {
    const t = ev.target;
    if (t.closest("[data-x-find]")) { find(); return; }
    if (t.closest("[data-x-more]")) { t.closest("[data-x-more]").disabled = true; find(true); return; }
    if (t.closest("[data-x-reset]")) { found = { key: "", page: 0, pages: 1, results: [] }; Object.assign(filter, { country: "", genre: "", year: "", sort: "popular" }); F().rerender(); return; }
    const go = t.closest("[data-x-goto]");
    if (go) {
      ev.preventDefault();
      Object.assign(filter, { country: "", genre: "", year: "", sort: "popular" });
      if (go.dataset.xGoto === "country") filter.country = go.dataset.v;
      else { filter.genre = go.dataset.v; filter.type = go.dataset.type; }
      found = { key: "", page: 0, pages: 1, results: [] };
      location.hash = "#/explore";
      setTimeout(() => find(), 50);
      return;
    }
    if (t.closest("[data-x-where]")) { ev.preventDefault(); document.getElementById("x-where")?.scrollIntoView({ behavior: "smooth" }); return; }
    if (!current) return;
    if (t.closest("[data-x-want]")) {
      const e = save(current, { want: !entry(current)?.want });
      F().toast(e.want ? "Đã thêm vào Muốn xem" : "Đã bỏ khỏi Muốn xem");
      paintTitle(document.getElementById("app"), current);
      return;
    }
    if (t.closest("[data-x-seen]")) {
      const on = !entry(current)?.seen;
      save(current, { seen: on ? Date.now() : 0, ...(on ? { want: false } : {}) });
      F().toast(on ? "Đã đánh dấu đã xem — chấm điểm nhé!" : "Đã bỏ đánh dấu");
      paintTitle(document.getElementById("app"), current);
      return;
    }
    const r = t.closest("[data-x-rate]");
    if (r) {
      const v = Number(r.dataset.xRate);
      const e = save(current, { rate: entry(current)?.rate === v ? 0 : v, seen: entry(current)?.seen || Date.now(), want: false });
      F().toast(e.rate ? `Bạn chấm ${e.rate}/10` : "Đã bỏ điểm");
      paintTitle(document.getElementById("app"), current);
      return;
    }
    if (t.closest("[data-share-x]")) {
      const url = location.origin + location.pathname + `#/t/${current.type}/${current.id}`;
      if (navigator.share) navigator.share({ title: current.title, url }).catch(() => {});
      else navigator.clipboard?.writeText(url).then(() => F().toast("Đã sao chép liên kết"));
    }
  });
  document.addEventListener("change", (ev) => {
    const s = ev.target.closest?.("[data-xf]");
    if (!s) return;
    filter[s.dataset.xf] = s.value;
    if (s.dataset.xf === "type") { filter.genre = ""; paintFilter(); }
  });
  document.addEventListener("submit", (ev) => {
    if (ev.target.id !== "x-search") return;
    ev.preventDefault();
    const q = ev.target.elements.q.value.trim();
    if (q) location.hash = "#/explore/search/" + encodeURIComponent(q);
  });

  // Trang phim của bạn: thêm phim TMDB gợi ý ("Có thể bạn cũng thích") vào hàng đề xuất
  async function fillSimilar(track, type, id) {
    if (!track || !available() || !id) return;
    let t;
    try { t = await api(`/api/explore/title/${type === "movie" ? "movie" : "tv"}/${Number(id)}`); } catch { return; }
    if (!track.isConnected) return;
    const items = t.similar.filter((x) => !inLibrary(x)).slice(0, 16);
    if (!items.length) return;
    track.insertAdjacentHTML("beforeend", items.map(xcard).join(""));
    track.closest(".title-similar")?.removeAttribute("hidden");
    F().updateSliders();
  }

  return { renderExplore, renderTitle, available, fillSimilar };
})();
