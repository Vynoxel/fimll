// Net & Chill — giao diện cho trình duyệt gốc của Nintendo Switch (nx.html).
// Viết kiểu ES5 (var, function, XMLHttpRequest): trình duyệt Switch là WebKit đời cũ, không hiểu cú pháp mới của trang chính.
// Dùng chung API với ứng dụng Android: /api/status?boot=1 (thư viện), /api/account/app/play/:id (link phát có vé),
// /api/profiles/:id/state (tiến độ xem, danh sách) → xem dở trên Switch, mở điện thoại xem tiếp được.
(function () {
  var main = document.getElementById("main");
  var player = document.getElementById("player");
  var boot = null, user = null, profile = null, state = { progress: {}, favs: [] };
  var titles = [], byKey = {};
  var video = null, playing = null, lastSave = 0;

  // ---------- Tiện ích ----------
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  function api(method, path, body, cb) {
    var x = new XMLHttpRequest();
    x.open(method, path, true);
    x.withCredentials = true;
    x.setRequestHeader("x-fimll-app", "nx"); // trang Switch: máy chủ không gửi phim 18+
    if (body) x.setRequestHeader("content-type", "application/json");
    x.onload = function () {
      var j = {};
      try { j = JSON.parse(x.responseText); } catch (e) {}
      if (x.status >= 200 && x.status < 300) cb(null, j); else cb({ status: x.status, message: j.error || "Lỗi " + x.status }, j);
    };
    x.onerror = function () { cb({ status: 0, message: "Không kết nối được — kiểm tra Wi-Fi" }); };
    x.send(body ? JSON.stringify(body) : null);
  }
  function slug(s) {
    s = s.toLowerCase().replace(/đ/g, "d");
    if (s.normalize) s = s.normalize("NFD").replace(/[̀-ͯ]/g, "");
    return s.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "bo-phim";
  }
  function fmt(t) { t = Math.floor(t || 0); var m = Math.floor(t / 60); return m >= 60 ? Math.floor(m / 60) + " giờ " + (m % 60) + " phút" : m + " phút"; }

  // ---------- Thư viện: phim lẻ + bộ phim (gom tập) ----------
  function buildLibrary() {
    var meta = {}, i, v;
    for (i = 0; i < (boot.series || []).length; i++) meta[boot.series[i].name.toLowerCase()] = boot.series[i];
    titles = []; byKey = {};
    for (i = 0; i < boot.videos.length; i++) {
      v = boot.videos[i];
      if (!v.series) {
        var t = { key: "u-" + v.id, name: v.title, show: false, eps: [v], poster: v.vposter, thumb: v.thumb, created: v.created, desc: v.description || "", meta: v.meta || {} };
        titles.push(t); byKey[t.key] = t;
        continue;
      }
      var key = "s-" + slug(v.series);
      var s = byKey[key];
      if (!s) {
        var sm = meta[v.series.toLowerCase()] || {};
        s = { key: key, name: v.series, show: true, eps: [], poster: sm.vposter || null, thumb: sm.poster || null, created: 0, desc: sm.description || "", meta: sm.meta || {} };
        titles.push(s); byKey[key] = s;
      }
      s.eps.push(v);
      if (v.created > s.created) s.created = v.created;
    }
    for (i = 0; i < titles.length; i++) {
      var tt = titles[i];
      tt.eps.sort(function (a, b) { return (a.episode || 1e9) - (b.episode || 1e9) || a.created - b.created; });
      if (!tt.thumb) for (var j = 0; j < tt.eps.length && !tt.thumb; j++) tt.thumb = tt.eps[j].thumb;
      if (!tt.poster) for (var k = 0; k < tt.eps.length && !tt.poster; k++) tt.poster = tt.eps[k].vposter;
      if (!tt.created) tt.created = tt.eps[0].created;
    }
    titles.sort(function (a, b) { return b.created - a.created; });
  }
  function titleOf(videoId) {
    for (var i = 0; i < titles.length; i++) for (var j = 0; j < titles[i].eps.length; j++) if (titles[i].eps[j].id === videoId) return titles[i];
    return null;
  }

  // ---------- Hồ sơ & dữ liệu xem ----------
  function loadState(cb) {
    if (!profile) return cb();
    api("GET", "/api/profiles/" + profile.id + "/state", null, function (e, st) {
      state.progress = (st && st.progress && st.progress.value) || {};
      state.favs = (st && st.favs && st.favs.value) || [];
      cb();
    });
  }
  function putState(key, value) {
    if (profile) api("PUT", "/api/profiles/" + profile.id + "/state", { key: key, value: value, updated: Date.now() }, function () {});
  }
  function progOf(id) { var p = state.progress["u-" + id]; return p && !p.deleted && p.duration > 0 ? p : null; }
  function saveProgress(force) {
    if (!video || !playing || !video.duration) return;
    var now = Date.now();
    if (!force && now - lastSave < 15000) return;
    lastSave = now;
    var t = video.currentTime, d = video.duration, e = {};
    e["u-" + playing.id] = t / d > 0.95 || t < 5 ? { deleted: true, updated: now } : { time: t, duration: d, updated: now };
    state.progress["u-" + playing.id] = e["u-" + playing.id];
    putState("progress", e);
    if (t / d > 0.95) putState("watched", ["u-" + playing.id]);
  }

  // ---------- Giao diện ----------
  function card(t, wide, extra) {
    var img = wide ? (t.thumb || t.poster) : (t.poster || t.thumb);
    var sub = t.show ? t.eps.length + " tập" : fmt(t.eps[0].duration);
    return '<a class="card' + (wide ? " wide" : "") + '" href="#/t/' + encodeURIComponent(t.key) + '">' +
      '<div class="pic" style="background-image:url(\'' + esc(img || "icons/icon-512.png") + '\')">' + (extra || "") + "</div>" +
      "<b>" + esc(t.name) + "</b><small>" + esc(sub) + "</small></a>";
  }
  function continueRow() {
    var list = [], seen = {};
    for (var k in state.progress) {
      var p = state.progress[k];
      if (!p || p.deleted || !p.duration) continue;
      var t = titleOf(k.replace(/^u-/, ""));
      if (t && !seen[t.key]) { seen[t.key] = 1; list.push({ t: t, p: p }); }
    }
    list.sort(function (a, b) { return b.p.updated - a.p.updated; });
    return list.slice(0, 8).map(function (x) {
      return card(x.t, true, '<i class="bar" style="width:' + Math.min(100, Math.round(x.p.time / x.p.duration * 100)) + '%"></i>');
    }).join("");
  }
  function setNav(h) {
    var a = document.querySelectorAll(".nav");
    for (var i = 0; i < a.length; i++) a[i].className = "nav" + (a[i].getAttribute("href") === "#/" + h ? " on" : "");
  }
  function renderHome(what) {
    var html = "";
    if (what === "history" || !what) {
      var c = continueRow();
      html += c ? "<h2>Xem tiếp</h2><div class=row>" + c + "</div>" : what === "history" ? '<div class="empty">Chưa có phim đang xem dở.</div>' : "";
    }
    if (what === "list") {
      var favs = state.favs.map(function (k) { return byKey[k]; }).filter(Boolean);
      html += "<h2>Danh sách của tôi</h2>" + (favs.length ? "<div class=row>" + favs.map(function (t) { return card(t); }).join("") + "</div>"
        : '<div class="empty">Chưa có phim nào — bấm “Thêm vào danh sách” ở trang phim.</div>');
    }
    if (!what || what === "series") {
      var ss = titles.filter(function (t) { return t.show; });
      if (ss.length) html += "<h2>Phim bộ</h2><div class=row>" + ss.map(function (t) { return card(t); }).join("") + "</div>";
    }
    if (!what || what === "movies") {
      var ms = titles.filter(function (t) { return !t.show; });
      if (ms.length) html += "<h2>Phim lẻ</h2><div class=row>" + ms.map(function (t) { return card(t); }).join("") + "</div>";
    }
    main.innerHTML = html || '<div class="empty">Chưa có phim nào.</div>';
  }
  function renderSearch(q) {
    var n = slug(q).replace(/-/g, " ");
    var hits = titles.filter(function (t) { return slug(t.name).replace(/-/g, " ").indexOf(n) >= 0; });
    main.innerHTML = "<h2>Kết quả cho “" + esc(q) + "”</h2>" + (hits.length ? "<div class=row>" + hits.map(function (t) { return card(t); }).join("") + "</div>"
      : '<div class="empty">Không tìm thấy phim nào.</div>');
  }
  function renderTitle(key) {
    var t = byKey[key];
    if (!t) { location.hash = "#/"; return; }
    // Tập nên xem: tập đang xem dở gần nhất, không thì tập đầu
    var resume = null, best = 0;
    for (var i = 0; i < t.eps.length; i++) { var p = progOf(t.eps[i].id); if (p && p.updated > best) { best = p.updated; resume = t.eps[i]; } }
    var start = resume || t.eps[0];
    var fav = state.favs.indexOf(t.key) >= 0;
    var m = t.meta || {};
    var info = [m.year, m.genres && m.genres.slice(0, 3).join(", "), t.show ? t.eps.length + " tập" : fmt(t.eps[0].duration)].filter(Boolean).join(" · ");
    var html = '<div class="detail"><div class="pic" style="background-image:url(\'' + esc(t.poster || t.thumb || "icons/icon-512.png") + '\')"></div><div>' +
      "<h1>" + esc(t.name) + '</h1><div class="muted">' + esc(info) + "</div>" +
      '<p style="max-width:760px">' + esc(t.desc || (t.eps[0].description || m.overview || "")) + "</p>" +
      '<a class="btn" href="#/play/' + start.id + '">' + (resume ? "Xem tiếp" + (t.show ? " tập " + (resume.episode || "") : "") : t.show ? "Xem tập " + (start.episode || 1) : "Xem phim") + "</a>" +
      '<a class="btn gray" href="javascript:void 0" id="fav">' + (fav ? "Đã trong danh sách" : "+ Thêm vào danh sách") + "</a>";
    if (t.show) {
      html += '<div class="eps">' + t.eps.map(function (e) {
        var p = progOf(e.id);
        return '<a class="ep" href="#/play/' + e.id + '">Tập ' + esc(e.episode == null ? "?" : e.episode) +
          (p ? '<i class="bar" style="width:' + Math.round(p.time / p.duration * 100) + '%"></i>' : "") + "</a>";
      }).join("") + "</div>";
    }
    main.innerHTML = html + "</div></div>";
    document.getElementById("fav").onclick = function () {
      var i = state.favs.indexOf(t.key);
      if (i >= 0) state.favs.splice(i, 1); else state.favs.unshift(t.key);
      putState("favs", state.favs);
      renderTitle(key);
    };
  }
  function renderLogin(msg) {
    main.innerHTML = '<form class="form" id="lf"><h2 style="margin-top:0">Đăng nhập Net &amp; Chill</h2>' +
      (msg ? '<div class="err">' + esc(msg) + "</div>" : "") +
      '<input name="u" placeholder="Tên đăng nhập" autocomplete="username" /><input name="p" type="password" placeholder="Mật khẩu" autocomplete="current-password" />' +
      '<button class="btn" style="width:100%">Đăng nhập</button></form>';
    document.getElementById("lf").onsubmit = function (ev) {
      ev.preventDefault();
      api("POST", "/api/login", { username: this.u.value.trim(), password: this.p.value }, function (e) {
        if (e) renderLogin(e.message); else start();
      });
    };
  }
  function renderProfiles() {
    var ps = (boot && boot.profiles) || [];
    main.innerHTML = '<div class="profiles"><h2>Ai đang xem?</h2>' + ps.map(function (p) {
      return '<a class="prof" href="javascript:void 0" data-p="' + esc(p.id) + '"><i style="background:' + esc(p.color || "#e50914") + '">' +
        esc((p.name || "?").charAt(0).toUpperCase()) + "</i>" + esc(p.name) + "</a>";
    }).join("") + "</div>";
    var a = main.querySelectorAll("[data-p]");
    for (var i = 0; i < a.length; i++) a[i].onclick = function () {
      pickProfile(this.getAttribute("data-p"));
      loadState(function () { if (location.hash === "#/") route(); else location.hash = "#/"; });
    };
  }
  // Tài khoản: thông tin, ChillX, đổi hồ sơ, đăng xuất (nạp Coin / cài đặt làm trên điện thoại hoặc máy tính)
  function renderAccount() {
    var u = user || {}, ps = (boot && boot.profiles) || [];
    var cx = u.chillx ? "ChillX đang bật" + (u.chillxLife ? " · trọn đời" : u.chillxUntil ? " · còn " + Math.max(0, Math.ceil((u.chillxUntil - Date.now()) / 86400000)) + " ngày" : "") : "Tài khoản thường";
    main.innerHTML = '<div class="acct"><div class="acct-head"><i style="background:' + esc((profile && profile.color) || "#e50914") + '">' +
      esc(((profile && profile.name) || u.username || "?").charAt(0).toUpperCase()) + "</i><div><h1>" + esc((profile && profile.name) || u.username) + "</h1>" +
      '<div class="muted">' + esc(u.username) + (u.role === "admin" ? " · quản trị viên" : "") + "</div>" +
      '<div class="cx' + (u.chillx ? " on" : "") + '">' + esc(cx) + (typeof u.balance === "number" && !u.owner ? " · " + u.balance + " Coin" : "") + "</div></div></div>" +
      "<h2>Hồ sơ</h2><div>" + ps.map(function (p) {
        return '<a class="prof sm' + (profile && p.id === profile.id ? " cur" : "") + '" href="javascript:void 0" data-p="' + esc(p.id) + '"><i style="background:' + esc(p.color || "#e50914") + '">' +
          esc((p.name || "?").charAt(0).toUpperCase()) + "</i>" + esc(p.name) + "</a>";
      }).join("") + "</div>" +
      '<h2>Của tôi</h2><a class="btn gray" href="#/history">Xem tiếp</a><a class="btn gray" href="#/list">Danh sách của tôi</a>' +
      '<a class="btn gray" href="javascript:void 0" id="logout">Đăng xuất</a><a class="btn gray" href="#/test">Thử phát video (chẩn đoán)</a>' +
      '<p class="muted" style="margin-top:24px">Nạp Coin, nâng cấp ChillX, sổ tay ngoại ngữ, cài đặt… mở Net &amp; Chill trên điện thoại hoặc máy tính.<br>Liên hệ &amp; hỗ trợ: lienhe@netchill.id.vn</p></div>';
    var a = main.querySelectorAll("[data-p]");
    for (var i = 0; i < a.length; i++) a[i].onclick = function () {
      pickProfile(this.getAttribute("data-p"));
      loadState(renderAccount);
    };
    document.getElementById("logout").onclick = function () {
      api("POST", "/api/logout", {}, function () { store("nx:profile", null); store("nx:profile:chosen", null); boot = null; location.hash = "#/"; start(); });
    };
  }
  // ---------- Thử phát (chẩn đoán lỗi 2800-2900): từng kiểu video, ghi lại có hình / có tiếng / lỗi, gửi cho quản trị viên ----------
  var TESTS = [
    { n: "H.264 Baseline 480p", src: "media/test/a-baseline480.mp4" },
    { n: "H.264 Baseline 480p + phụ đề", src: "media/test/a-baseline480.mp4", sub: true },
    { n: "H.264 Main 480p", src: "media/test/e-main480.mp4" },
    { n: "H.264 High 1080p", src: "media/test/c-high1080.mp4" },
    { n: "H.264 High 720p", src: "media/test/f-high720.mp4" },
    { n: "H.264 Main 1080p", src: "media/test/g-main1080.mp4" },
    { n: "Mục lục cuối file (480p)", src: "media/test/d-noFaststart.mp4" },
    { n: "Phim vừa mở — như khi xem bình thường", real: "?codec=1" },
    { n: "Phim vừa mở — qua máy chủ, giữ nguyên file", real: "?proxy=1" },
    { n: "Phim vừa mở — thẳng từ kho lưu", real: "" }
  ];
  var testRes = {};
  function renderTest() {
    var lv = lastVideo();
    main.innerHTML = '<div class="acct"><h1>Thử phát video</h1>' + (lv ? '<p>Phim vừa mở: <b>' + esc(lv.series ? lv.series + " · Tập " + lv.episode : lv.title) + "</b></p>" : "") + '<p class="muted">Bấm lần lượt từng mục. Xem xong 5 giây, chọn <b>Có hình</b> / <b>Chỉ có tiếng</b> / <b>Lỗi</b>. ' +
      "Cuối cùng bấm <b>Gửi kết quả</b> để quản trị viên biết Switch phát được kiểu nào.</p>" +
      TESTS.map(function (t, i) {
        return '<div class="trow"><a class="btn gray" href="javascript:void 0" data-t="' + i + '">' + (i + 1) + ". " + esc(t.n) + "</a>" +
          '<span class="tres">' + esc(testRes[i] || "") + "</span></div>";
      }).join("") + '<a class="btn" href="javascript:void 0" id="tsend">Gửi kết quả</a></div>';
    var a = main.querySelectorAll("[data-t]");
    for (var i = 0; i < a.length; i++) a[i].onclick = function () { runTest(+this.getAttribute("data-t")); };
    document.getElementById("tsend").onclick = function () {
      var lines = TESTS.map(function (t, i) { return (i + 1) + ". " + t.n + ": " + (testRes[i] || "chưa thử"); });
      var lv2 = lastVideo();
      report("[Thử phát video trên Switch]" + (lv2 ? " — phim vừa mở: " + (lv2.series ? lv2.series + " · Tập " + lv2.episode : lv2.title) + " (" + lv2.id + ")" : "") + "\n" + lines.join("\n"));
      this.textContent = "Đã gửi";
    };
  }
  function runTest(i) {
    var t = TESTS[i];
    var go = function (src) {
      if (video) closePlayer();
      video = document.createElement("video");
      video.controls = true; video.autoplay = true; video.setAttribute("playsinline", "");
      video.src = src;
      if (t.sub) { var tr = document.createElement("track"); tr.kind = "subtitles"; tr.srclang = "vi"; tr.label = "Tiếng Việt"; tr.src = "media/test/sub.vtt"; tr["default"] = true; video.appendChild(tr); }
      var auto = "";
      video.addEventListener("error", function () { auto = "lỗi mã " + (video && video.error ? video.error.code : "?"); });
      player.insertBefore(video, player.firstChild);
      player.style.display = "block";
      var box = document.getElementById("perr");
      setTimeout(function () {
        if (!video) return;
        var info = auto || ("đã chạy " + Math.round(video.currentTime) + "s, hình " + (video.videoWidth ? video.videoWidth + "×" + video.videoHeight : "không có"));
        box.innerHTML = "<b>" + esc((i + 1) + ". " + t.n) + "</b><p>Máy ghi nhận: " + esc(info) + "</p><p>Bạn thấy gì?</p>" +
          '<a class="btn" href="javascript:void 0" data-r="Có hình + tiếng">Có hình</a><a class="btn gray" href="javascript:void 0" data-r="Chỉ có tiếng">Chỉ có tiếng</a>' +
          '<a class="btn gray" href="javascript:void 0" data-r="Lỗi / không phát">Lỗi</a>';
        box.style.display = "block";
        var bs = box.querySelectorAll("[data-r]");
        for (var k = 0; k < bs.length; k++) bs[k].onclick = function () {
          testRes[i] = this.getAttribute("data-r") + " (" + info + ")";
          box.style.display = "none"; closePlayer(); renderTest();
        };
      }, 6000);
      var pr = video.play && video.play(); if (pr && pr["catch"]) pr["catch"](function () {});
    };
    if (t.real === undefined) return go(t.src);
    var v = lastVideo();
    if (!v) { testRes[i] = "chưa mở phim nào — mở phim bị lỗi trước rồi quay lại đây"; return renderTest(); }
    api("GET", "/api/account/app/play/" + v.id + t.real, null, function (e, r) {
      if (e) { testRes[i] = "lỗi: " + e.message; return renderTest(); }
      go(r.url);
    });
  }

  function pickProfile(id) {
    var ps = (boot && boot.profiles) || [];
    profile = null;
    for (var i = 0; i < ps.length; i++) if (ps[i].id === id) profile = ps[i];
    if (!profile && ps.length) profile = ps[0];
    if (profile) store("nx:profile", profile.id);
    var w = document.getElementById("who");
    w.textContent = profile ? (profile.name || "?").charAt(0).toUpperCase() : "?";
    w.style.background = (profile && profile.color) || "#e50914";
  }

  // ---------- Trình phát ----------
  function nextOf(v) {
    var t = titleOf(v.id);
    if (!t || !t.show) return null;
    for (var i = 0; i < t.eps.length; i++) if (t.eps[i].id === v.id) return t.eps[i + 1] || null;
    return null;
  }
  function closePlayer() {
    saveProgress(true);
    loadHide();
    if (video) { video.pause(); video.removeAttribute("src"); video.load(); player.removeChild(video); }
    video = null; playing = null;
    player.style.display = "none";
  }
  var MEDIA_ERR = { 1: "bị huỷ", 2: "lỗi mạng khi tải phim", 3: "không giải mã được phim", 4: "định dạng / link phim không phát được" };
  // Lời giải thích dễ hiểu theo mã lỗi (hiện cho người xem)
  var ERR_TITLE = { 2: ["Kết nối tới máy chủ phim bị gián đoạn", "Kiểm tra Wi-Fi rồi bấm Thử lại — phim tiếp tục đúng chỗ đang xem."],
    3: ["Switch chưa giải mã được phim này", "Dữ liệu hình / tiếng không đọc được. Đã báo quản trị viên tạo bản Switch."],
    4: ["Không mở được file phim", "Phim có thể đang được cập nhật hoặc máy chủ đang bận — thử lại sau ít phút."] };
  // Thông báo khi chờ tải: open (mới mở) · seek (vừa tua) · stall (đang xem thì khựng)
  var loadT = null, loadAt = 0, loadCause = "", seekAt = 0, shownFrame = false;
  function loadShow(title, sub, warn) {
    var b = document.getElementById("pload");
    b.className = warn ? "warn" : "";
    b.innerHTML = "<b>" + esc(title) + "</b>" + (sub ? "<small>" + esc(sub) + "</small>" : "");
    b.style.display = "block";
  }
  function loadHide() { clearInterval(loadT); loadT = null; loadAt = 0; document.getElementById("pload").style.display = "none"; }
  function loadWatch(name) {
    if (loadT) return;
    loadAt = Date.now();
    loadCause = !shownFrame ? "open" : Date.now() - seekAt < 2500 ? "seek" : "stall";
    loadT = setInterval(function () {
      if (!video) return loadHide();
      if (video.paused && shownFrame) return loadHide();
      var ms = Date.now() - loadAt, sec = Math.floor(ms / 1000);
      if (!navigator.onLine) return loadShow("Mất kết nối mạng", "Phim sẽ tự phát tiếp khi có mạng lại", true);
      if (loadCause === "open") {
        if (ms < 1500) return;
        if (sec < 6) return loadShow("Đang mở phim…", name);
        if (sec < 12) return loadShow("Đang tải phần đầu phim…", "Phim sẽ phát ngay khi tải đủ");
        return loadShow("Máy chủ phản hồi chậm", "Vẫn đang tải — đã chờ " + sec + " giây", true);
      }
      if (loadCause === "seek" && sec < 8) { if (ms >= 1200) loadShow("Đang tải đoạn phim tại " + fmtT(video.currentTime) + "…", ""); return; }
      if (sec < 4) return;
      if (sec < 12) return loadShow("Mạng chậm, đang tải tiếp…", "Đã chờ " + sec + " giây", true);
      loadShow("Mạng rất yếu — phim đang dừng", "Đã chờ " + sec + " giây · thử đứng gần cục phát Wi-Fi hơn", true);
    }, 500);
  }
  function fmtT(t) { t = Math.max(0, Math.floor(t)); var h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (s < 10 ? "0" : "") + s; }
  function report(text) {
    api("POST", "/api/account/app/crash", { text: text.slice(0, 4000), device: "Trình duyệt Switch · " + navigator.userAgent }, function () {});
  }
  // proxy: lần 1 phát link thẳng từ kho; lỗi → xin link đi qua máy chủ (?proxy=1), vẫn lỗi → báo lỗi + gửi chi tiết
  function lastVideo() {
    var id = store("nx:last");
    for (var i = 0; i < boot.videos.length; i++) if (boot.videos[i].id === id) return boot.videos[i];
    return null;
  }
  function play(id, proxy, at, force) {
    store("nx:last", id);
    var v = null;
    for (var i = 0; i < boot.videos.length; i++) if (boot.videos[i].id === id) v = boot.videos[i];
    if (!v) { location.hash = "#/"; return; }
    if (!proxy) main.innerHTML = '<div class="empty">Đang mở phim…</div>';
    api("GET", "/api/account/app/play/" + id + "?codec=1" + (proxy ? "&proxy=1" : ""), null, function (e, r) {
      if (e) { main.innerHTML = '<div class="empty">' + esc(e.message) + '</div><div class="empty"><a class="btn gray" href="javascript:history.back()">Quay lại</a></div>'; return; }
      // Định dạng Switch không phát được (MKV, HEVC, H.264 10-bit, tiếng AC-3…) → báo rõ thay vì lỗi 2800-2900 của máy
      var cw = r.codec && r.codec.switchWeb;
      if (cw && !cw.ok && !force) {
        var t0 = titleOf(id);
        if (t0) renderTitle(t0.key);
        report("[Trình duyệt Switch không hỗ trợ định dạng] " + (v.series ? v.series + " · Tập " + v.episode : v.title) + " (" + v.id + ")\n" + r.codec.desc + "\nLý do: " + cw.why.join("; "));
        var box = document.getElementById("perr");
        box.innerHTML = "<b>Switch chưa phát được phim này</b><p>Định dạng: " + esc(r.codec.desc) + "<br>Cần sửa: " + esc(cw.why.join("; ")) +
          "</p><p>Đã báo quản trị viên tạo bản Switch 720p cho phim này. Bạn cũng có thể xem bằng bản LineageOS (Android).</p>" +
          '<a class="btn gray" href="javascript:void 0" id="pforce">Vẫn thử phát</a><a class="btn" href="javascript:void 0" id="pback">Đóng</a>';
        player.style.display = "block"; box.style.display = "block";
        document.getElementById("pforce").onclick = function () { box.style.display = "none"; play(id, proxy, at, true); };
        document.getElementById("pback").onclick = function () { box.style.display = "none"; player.style.display = "none"; if (t0) location.hash = "#/t/" + encodeURIComponent(t0.key); };
        return;
      }
      if (video) closePlayer();
      var t = titleOf(id);
      playing = v; lastSave = 0;
      document.getElementById("perr").style.display = "none";
      video = document.createElement("video");
      video.controls = true; video.autoplay = true;
      video.setAttribute("playsinline", "");
      video.setAttribute("preload", "auto");
      video.src = r.url;
      // Thông báo tải phim theo tình huống
      var vname = v.series ? v.series + " · Tập " + v.episode : v.title;
      shownFrame = false; loadHide(); loadWatch(vname);
      video.addEventListener("waiting", function () { if (!(video.paused && shownFrame)) loadWatch(vname); });
      video.addEventListener("seeking", function () { seekAt = Date.now(); });
      video.addEventListener("playing", function () { shownFrame = true; loadHide(); });
      video.addEventListener("pause", function () { if (shownFrame) loadHide(); });
      if (v.subtitle) {
        var tr = document.createElement("track");
        tr.kind = "subtitles"; tr.label = "Tiếng Việt"; tr.srclang = "vi"; tr.src = v.subtitle; tr["default"] = true;
        video.appendChild(tr);
      }
      var p = progOf(id), resumeAt = at || (p && p.time > 5 ? p.time : 0);
      video.addEventListener("loadedmetadata", function () { if (resumeAt > 5 && resumeAt < video.duration - 10) video.currentTime = resumeAt; });
      video.addEventListener("timeupdate", function () {
        saveProgress(false);
        document.getElementById("pnext").style.display = nextOf(v) && video.duration && video.duration - video.currentTime < 90 ? "block" : "none";
      });
      video.addEventListener("pause", function () { saveProgress(true); });
      // Đoạn quảng cáo được đánh dấu (không cắt khỏi file): tự nhảy qua
      var skips = v.adSkip && !v.nxNeed ? v.adSkip : [];
      if (skips.length) video.addEventListener("timeupdate", function () {
        var t = video.currentTime;
        for (var k = 0; k < skips.length; k++) {
          if (t >= skips[k][0] && t < skips[k][1] - 0.5 && !video.seeking) {
            video.currentTime = skips[k][1];
            loadShow("Đã bỏ qua quảng cáo", Math.round(skips[k][1] - skips[k][0]) + " giây");
            setTimeout(loadHide, 2000);
            return;
          }
        }
      });
      // Chỉ có tiếng, không có hình (bộ giải mã của Switch không đọc được luồng hình) → báo rõ + gửi chi tiết cho quản trị viên
      var checkedPic = false;
      video.addEventListener("timeupdate", function () {
        if (checkedPic || !video || video.currentTime < 3) return;
        checkedPic = true;
        if (video.videoWidth) return;
        report("[Trình duyệt Switch chỉ phát tiếng, không có hình] " + (v.series ? v.series + " · Tập " + v.episode : v.title) + " (" + v.id + ")\n" + (r.codec ? r.codec.desc : "chưa rõ định dạng"));
        var box = document.getElementById("perr");
        box.innerHTML = "<b>Chỉ có tiếng, không có hình?</b><p>Switch không giải mã được hình của phim này" + (r.codec ? " (" + esc(r.codec.desc) + ")" : "") +
          ". Đã báo quản trị viên chuyển phim sang định dạng Switch. Bạn có thể xem bằng bản LineageOS (Android).</p>" +
          '<a class="btn gray" href="javascript:void 0" id="pkeep">Vẫn nghe tiếp</a>';
        box.style.display = "block";
        document.getElementById("pkeep").onclick = function () { box.style.display = "none"; };
      });
      video.addEventListener("ended", function () { saveProgress(true); var n = nextOf(v); if (n) location.hash = "#/play/" + n.id; });
      video.addEventListener("error", function () {
        var code = video && video.error ? video.error.code : 0, pos = video ? video.currentTime : 0;
        if (!proxy) { play(id, true, pos, force); return; }
        loadHide();
        var msg = MEDIA_ERR[code] || "lỗi không rõ", et = ERR_TITLE[code] || ["Không phát được phim", "Lỗi không rõ"];
        report("[Lỗi phát phim — trình duyệt Switch] MediaError " + code + " (" + msg + ")\nPhim: " + (v.series ? v.series + " · Tập " + v.episode : v.title) + " (" + v.id + ")\nLink: " + String(r.url).split("?")[0].slice(0, 120) + (r.direct ? " (thẳng từ kho)" : " (qua máy chủ)"));
        var box = document.getElementById("perr");
        box.innerHTML = "<b>" + esc(et[0]) + "</b><p>" + esc(et[1]) + " (mã lỗi " + code + ", đã gửi báo lỗi cho quản trị viên)</p>" +
          '<a class="btn" href="javascript:void 0" id="pretry">Thử lại</a>';
        box.style.display = "block";
        document.getElementById("pretry").onclick = function () { play(id, true, pos, force); };
      });
      player.insertBefore(video, player.firstChild);
      player.style.display = "block";
      if (t) renderTitle(t.key);
      var pr = video.play && video.play();
      if (pr && pr["catch"]) pr["catch"](function () {});
    });
  }
  document.getElementById("pclose").onclick = function () {
    var t = playing && titleOf(playing.id);
    closePlayer();
    location.hash = t ? "#/t/" + encodeURIComponent(t.key) : "#/";
  };
  document.getElementById("pnext").onclick = function () { var n = playing && nextOf(playing); if (n) location.hash = "#/play/" + n.id; };

  // ---------- Điều hướng ----------
  function route() {
    if (!boot) return;
    var h = location.hash.replace(/^#\/?/, "").split("/");
    var page = h[0] || "", arg = decodeURIComponent(h.slice(1).join("/"));
    if (page !== "play" && video) closePlayer();
    setNav(page);
    window.scrollTo(0, 0);
    if (page === "t") renderTitle(arg);
    else if (page === "play") play(arg, false, 0);
    else if (page === "profiles") renderProfiles();
    else if (page === "account") renderAccount();
    else if (page === "test") renderTest();
    else if (page === "search") { renderSearch(""); var q = document.getElementById("q"); q.focus(); }
    else if (page === "q") renderSearch(arg);
    else renderHome(page === "history" || page === "list" || page === "series" || page === "movies" ? page : "");
  }
  document.getElementById("q").onkeydown = function (ev) {
    if (ev.keyCode === 13) { ev.preventDefault(); location.hash = "#/q/" + encodeURIComponent(this.value.trim()); this.blur(); }
  };
  window.addEventListener("hashchange", route);

  // Ứng dụng NetChill.nro mở trang kèm ?p=<hồ sơ> (hồ sơ đang chọn trong ứng dụng) → dùng luôn, không hỏi lại
  var qp = /[?&]p=([\w-]+)/.exec(location.search);
  if (qp) { store("nx:profile", qp[1]); store("nx:profile:chosen", "1"); }

  function start() {
    main.innerHTML = '<div class="empty">Đang tải…</div>';
    api("GET", "/api/status?boot=1", null, function (e, j) {
      if (e && e.status !== 401) { main.innerHTML = '<div class="empty">' + esc(e.message) + '</div><div class="empty"><a class="btn" href="javascript:location.reload()">Thử lại</a></div>'; return; }
      if (!j || !j.authed || !j.boot) { boot = null; renderLogin(); return; }
      user = j.user; boot = j.boot;
      buildLibrary();
      var ps = boot.profiles || [];
      pickProfile(store("nx:profile"));
      loadState(function () {
        if (ps.length > 1 && !store("nx:profile:chosen")) { store("nx:profile:chosen", "1"); location.hash = "#/profiles"; }
        route();
      });
    });
  }
  start();
})();
