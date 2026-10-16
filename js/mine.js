// "Phim của tôi": tải phim lên Cloudflare R2 qua Worker và xem trên mọi thiết bị.
// Chỉ hiện khi trang chạy trên Worker (có /api/status); trên GitHub Pages mục này tự ẩn.
window.FimllMine = (() => {
  const CHUNK = 50 * 1024 * 1024; // mỗi phần 50 MB (Workers giới hạn 100 MB/request)
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtSize = (b) => b > 1e9 ? (b / 1e9).toFixed(2) + " GB" : Math.round(b / 1e6) + " MB";
  const fmtDur = (s) => {
    if (!s) return "";
    if (s < 60) return `${Math.round(s)} giây`;
    const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
    return h ? `${h} giờ ${m} phút` : `${m} phút`;
  };

  let status = null;
  let videos = [];
  const uploads = new Map(); // tên file -> { pct, state, error }
  let root = null;

  async function api(path, opts = {}) {
    const res = await fetch(path, { credentials: "same-origin", ...opts });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || res.statusText), { status: res.status });
    return data;
  }

  async function init() {
    try {
      status = await api("/api/status");
      document.querySelector('[data-nav="mine"]')?.removeAttribute("hidden");
    } catch { status = null; }
    return status;
  }

  // ---------- Đọc thông tin & ảnh bìa từ file trước khi tải lên ----------
  function probe(file) {
    return new Promise((resolve) => {
      const v = document.createElement("video");
      const url = URL.createObjectURL(file);
      let done = false;
      const finish = (thumb, duration) => {
        if (done) return; done = true;
        URL.revokeObjectURL(url); v.removeAttribute("src"); v.load();
        resolve({ thumb, duration });
      };
      v.muted = true; v.preload = "metadata"; v.src = url;
      v.onloadedmetadata = () => {
        v.currentTime = Math.min(v.duration * 0.1 || 0, 60);
      };
      v.onseeked = () => {
        try {
          const c = document.createElement("canvas");
          c.width = 640; c.height = Math.round(640 * (v.videoHeight / v.videoWidth || 9 / 16));
          c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
          c.toBlob((b) => finish(b, v.duration), "image/jpeg", 0.8);
        } catch { finish(null, v.duration); }
      };
      v.onerror = () => finish(null, null); // định dạng trình duyệt không đọc được
      setTimeout(() => finish(null, Number.isFinite(v.duration) ? v.duration : null), 15000);
    });
  }

  function putPart(url, blob, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", url);
      xhr.upload.onprogress = (e) => onProgress(e.loaded);
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText); } catch {}
        xhr.status < 300 ? resolve(data) : reject(new Error(data.error || "Lỗi " + xhr.status));
      };
      xhr.onerror = () => reject(new Error("Mất kết nối"));
      xhr.send(blob);
    });
  }

  async function upload(file) {
    const name = file.name;
    const u = { pct: 0, state: "Đang chuẩn bị…" };
    uploads.set(name, u); paint();
    let start;
    try {
      const { thumb, duration } = await probe(file);
      const ext = (name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "mp4";
      const title = name.replace(/\.[^.]+$/, "").replace(/[._]+/g, " ").trim();
      start = await api("/api/upload/start", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ title, ext, type: file.type || "video/" + ext, duration }),
      });
      const parts = [];
      const total = Math.max(1, Math.ceil(file.size / CHUNK));
      for (let i = 0; i < total; i++) {
        const blob = file.slice(i * CHUNK, Math.min(file.size, (i + 1) * CHUNK));
        const q = new URLSearchParams({ key: start.key, uploadId: start.uploadId, part: i + 1 });
        let part, lastErr;
        for (let attempt = 0; attempt < 3 && !part; attempt++) {
          try {
            part = await putPart("/api/upload/part?" + q, blob, (loaded) => {
              u.pct = ((i * CHUNK + loaded) / file.size) * 100;
              u.state = `Đang tải lên ${u.pct.toFixed(0)}%`; paintProgress();
            });
          } catch (e) { lastErr = e; await new Promise((r) => setTimeout(r, 2000 * (attempt + 1))); }
        }
        if (!part) throw lastErr;
        parts.push({ partNumber: part.partNumber, etag: part.etag });
      }
      await api("/api/upload/complete", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: start.key, uploadId: start.uploadId, parts }),
      });
      if (thumb) await api(`/api/videos/${start.id}/thumb`, { method: "PUT", body: thumb }).catch(() => {});
      uploads.delete(name);
      await refresh();
    } catch (e) {
      if (start) api("/api/upload/abort", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: start.key, uploadId: start.uploadId }),
      }).catch(() => {});
      u.state = "Lỗi: " + e.message; u.error = true; paint();
    }
  }

  async function refresh() {
    try { videos = await api("/api/videos"); } catch (e) { if (e.status === 401) status.authed = false; }
    paint();
  }

  // ---------- Giao diện ----------
  function loginHtml() {
    if (!status.configured) {
      return `<section class="section"><h2>Phim của tôi</h2>
        <p class="empty">Máy chủ chưa đặt mật khẩu. Hãy thêm secret <code>FIMLL_PASSWORD</code> cho Worker (xem README).</p></section>`;
    }
    return `<section class="section login">
      <h2>Phim của tôi</h2>
      <p class="muted">Nhập mật khẩu để xem và tải phim lên.</p>
      <form id="login-form" class="login-form">
        <input type="password" name="password" placeholder="Mật khẩu" autocomplete="current-password" required />
        <button class="btn btn-primary">Đăng nhập</button>
      </form>
      <p class="form-error" id="login-error"></p>
    </section>`;
  }

  function progressHtml() {
    return [...uploads].map(([name, u]) => `
      <div class="upload-item ${u.error ? "failed" : ""}">
        <div class="upload-name">${esc(name)}</div>
        <div class="upload-bar"><i style="width:${u.pct.toFixed(1)}%"></i></div>
        <div class="upload-state">${esc(u.state)}</div>
      </div>`).join("");
  }

  function cardHtml(v) {
    return `
      <a class="card" href="#/mine/${v.id}">
        <div class="thumb" style="${v.thumb ? `background-image:url('${v.thumb}')` : ""}">
          <div class="play-icon">▶</div>
        </div>
        <div class="card-body">
          <div class="card-title">${esc(v.title)}</div>
          <div class="card-sub">${[fmtDur(v.duration), fmtSize(v.size)].filter(Boolean).join(" · ")}</div>
        </div>
      </a>`;
  }

  function listHtml() {
    return `
      <section class="section">
        <div class="mine-head">
          <h2>Phim của tôi</h2>
          <button class="btn btn-ghost btn-sm" data-mine="logout">Đăng xuất</button>
        </div>
        <label class="dropzone" id="dropzone">
          <input type="file" id="file-input" accept="video/*,.mkv" multiple hidden />
          <strong>Kéo thả video vào đây</strong> hoặc <u>chọn file</u>
          <span class="muted">MP4 (H.264) phát được trên mọi thiết bị. Phim được lưu riêng tư, cần mật khẩu để xem.</span>
        </label>
        <div id="uploads">${progressHtml()}</div>
        ${videos.length
          ? `<div class="grid">${videos.map(cardHtml).join("")}</div>`
          : `<p class="empty">Chưa có phim nào. Hãy tải phim đầu tiên lên.</p>`}
      </section>`;
  }

  function paintProgress() {
    const box = root?.querySelector("#uploads");
    if (box) box.innerHTML = progressHtml();
  }

  function paint() {
    if (!root || !root.isConnected || root.dataset.view !== "list") return;
    root.innerHTML = status.authed ? listHtml() : loginHtml();
  }

  function watchHtml(v) {
    return `
      <div class="watch">
        <a class="back" href="#/mine">← Phim của tôi</a>
        <video class="player" controls autoplay playsinline preload="metadata" src="${v.video}">
          ${v.subtitle ? `<track kind="subtitles" srclang="vi" label="Phụ đề" src="${v.subtitle}" default />` : ""}
        </video>
        <div class="watch-info">
          <div>
            <h1>${esc(v.title)}</h1>
            <div class="meta"><span>${fmtDur(v.duration)}</span><span>${fmtSize(v.size)}</span></div>
            <p class="muted" id="play-error"></p>
          </div>
          <div class="btns">
            <label class="btn btn-ghost">
              ${v.subtitle ? "Đổi phụ đề" : "Thêm phụ đề (.srt/.vtt)"}
              <input type="file" accept=".srt,.vtt" hidden data-mine-sub="${v.id}" />
            </label>
            <button class="btn btn-ghost" data-mine="copy">Sao chép liên kết</button>
            <button class="btn btn-ghost danger" data-mine="delete" data-id="${v.id}">Xoá phim</button>
          </div>
        </div>
      </div>`;
  }

  // Lưu vị trí xem cho phim của tôi
  const progKey = "fimll:mine-progress";
  const getProg = () => { try { return JSON.parse(localStorage.getItem(progKey)) || {}; } catch { return {}; } };
  const setProg = (id, t, d) => {
    const all = getProg();
    if (d && t / d > 0.95) delete all[id]; else all[id] = t;
    try { localStorage.setItem(progKey, JSON.stringify(all)); } catch {}
  };

  async function render(app, id) {
    root = app;
    if (!status) await init();
    if (!status) {
      app.innerHTML = `<section class="section"><h2>Phim của tôi</h2>
        <p class="empty">Tính năng tải phim cần chạy Fimll trên Cloudflare Workers (xem README).</p></section>`;
      return;
    }
    if (!status.authed || !id) {
      app.dataset.view = "list";
      paint();
      if (status.authed) refresh();
      return;
    }
    app.dataset.view = "watch";
    if (!videos.length) await refresh();
    const v = videos.find((x) => x.id === id);
    if (!v) { app.innerHTML = `<section class="section"><p class="empty">Không tìm thấy phim.</p></section>`; return; }
    app.innerHTML = watchHtml(v);
    const video = app.querySelector("video");
    const saved = getProg()[v.id];
    video.addEventListener("loadedmetadata", () => {
      if (saved > 5 && saved < video.duration - 5) video.currentTime = saved;
    }, { once: true });
    let last = 0;
    video.addEventListener("timeupdate", () => {
      if (Date.now() - last < 3000) return;
      last = Date.now(); setProg(v.id, video.currentTime, video.duration);
    });
    video.addEventListener("error", () => {
      app.querySelector("#play-error").textContent =
        "Trình duyệt này không phát được định dạng video này. Hãy chuyển sang MP4 (H.264 + AAC) rồi tải lên lại.";
    });
  }

  // ---------- Sự kiện ----------
  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "login-form") return;
    e.preventDefault();
    const errBox = document.getElementById("login-error");
    try {
      await api("/api/login", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: e.target.password.value }),
      });
      status.authed = true;
      root.dataset.view = "list"; paint(); refresh();
    } catch (err) { errBox.textContent = err.message; }
  });

  const startUploads = (files) => {
    [...files].forEach((f) => upload(f));
  };

  document.addEventListener("change", async (e) => {
    if (e.target.id === "file-input") { startUploads(e.target.files); e.target.value = ""; }
    const subId = e.target.dataset?.mineSub;
    if (subId && e.target.files[0]) {
      const text = await e.target.files[0].text();
      try {
        await api(`/api/videos/${subId}/subtitle`, { method: "PUT", body: text });
        videos = []; render(root, subId);
      } catch (err) { alert("Không lưu được phụ đề: " + err.message); }
    }
  });

  document.addEventListener("dragover", (e) => {
    const dz = e.target.closest?.("#dropzone");
    if (dz) { e.preventDefault(); dz.classList.add("over"); }
  });
  document.addEventListener("dragleave", (e) => e.target.closest?.("#dropzone")?.classList.remove("over"));
  document.addEventListener("drop", (e) => {
    const dz = e.target.closest?.("#dropzone");
    if (!dz) return;
    e.preventDefault(); dz.classList.remove("over");
    startUploads(e.dataTransfer.files);
  });

  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-mine]");
    if (!btn) return;
    const action = btn.dataset.mine;
    if (action === "logout") {
      await api("/api/logout", { method: "POST" }).catch(() => {});
      status.authed = false; videos = []; paint();
    } else if (action === "copy") {
      navigator.clipboard?.writeText(location.href);
      btn.textContent = "Đã sao chép";
    } else if (action === "delete") {
      if (!confirm("Xoá phim này khỏi máy chủ? Không thể hoàn tác.")) return;
      await api(`/api/videos/${btn.dataset.id}`, { method: "DELETE" });
      videos = videos.filter((v) => v.id !== btn.dataset.id);
      location.hash = "#/mine";
    }
  });

  window.addEventListener("beforeunload", (e) => {
    if ([...uploads.values()].some((u) => !u.error)) { e.preventDefault(); e.returnValue = ""; }
  });

  init();
  return { render };
})();
