// Phần "đám mây" của Fimll: đăng nhập, Phim của tôi (tải lên / liên kết), cài đặt nguồn lưu.
// Chỉ hoạt động khi trang chạy trên Cloudflare Worker (có /api/status); trên GitHub Pages tự ẩn.
window.Cloud = (() => {
  const F = () => window.Fimll;
  let status = null;
  let ready = false;
  let videos = [];
  let seriesMeta = {}; // tên bộ (chữ thường) → { name, description, poster }
  let storages = null;
  let readyPromise;

  const FREE_HINT = "Khi đạt mức này, Net & Chill ngừng nhận phim mới vào nguồn này để không phát sinh phí.";
  const PRESETS = {
    r2b: {
      icon: "cloudflare", kind: "r2b", label: "Cloudflare R2 (tích hợp)", logo: "R2", color: "#f38020",
      free: "10 GB miễn phí", note: "Bucket gắn sẵn vào Worker, không cần khoá API.",
      fields: ["limitGb"], labels: { limitGb: "Giới hạn dung lượng (GB)" }, placeholders: {},
      defaults: { limitGb: "10" },
      hints: { limitGb: "Khi đạt mức này, Net & Chill ngừng nhận phim mới để không phát sinh phí. Giữ 10 để luôn miễn phí." },
      steps: [],
    },
    r2: {
      icon: "cloudflare", kind: "s3", label: "Cloudflare R2", logo: "R2", color: "#f38020",
      free: "10 GB miễn phí", note: "Dán 1 API token là tự cài. Xem phim không tính phí băng thông (cần thẻ khi bật R2).",
      fields: ["endpoint", "bucket", "accessKeyId", "secretAccessKey", "limitGb"],
      labels: { endpoint: "S3 API endpoint", accessKeyId: "Access Key ID", secretAccessKey: "Secret Access Key",
        limitGb: "Giới hạn dung lượng (GB)" },
      placeholders: { endpoint: "https://<account-id>.r2.cloudflarestorage.com" },
      defaults: { limitGb: "10" },
      hints: { limitGb: "Khi R2 đạt mức này, Net & Chill ngừng nhận phim mới để không phát sinh phí. Giữ 10 để luôn miễn phí." },
      steps: [
        "Cloudflare Dashboard → R2 → <b>Create bucket</b> (ví dụ <code>net-chill</code>).",
        "R2 → <b>Manage API tokens</b> → Create API token, quyền <b>Object Read &amp; Write</b> → chép Access Key ID và Secret Access Key.",
        "Endpoint xem ở bucket → Settings → S3 API (dán cả đường dẫn có tên bucket cũng được).",
      ],
    },
    b2: {
      icon: "backblaze", kind: "s3", label: "Backblaze B2", logo: "B2", color: "#e21e29",
      free: "10 GB miễn phí", note: "Dán khoá chính là tự cài, không cần thẻ. Băng thông miễn phí tới 3 lần dung lượng lưu.",
      fields: ["endpoint", "bucket", "accessKeyId", "secretAccessKey", "limitGb"],
      labels: { endpoint: "Endpoint", accessKeyId: "keyID", secretAccessKey: "applicationKey", limitGb: "Giới hạn dung lượng (GB)" },
      placeholders: { endpoint: "s3.us-west-004.backblazeb2.com" },
      defaults: { limitGb: "10" }, hints: { limitGb: FREE_HINT },
      steps: [
        "Đăng ký tại <a href=\"https://www.backblaze.com/sign-up/cloud-storage\" target=\"_blank\" rel=\"noopener\">backblaze.com</a> → <b>Buckets → Create a Bucket</b> (chọn Private).",
        "Chép <b>Endpoint</b> hiển thị trong bucket.",
        "<b>Application Keys → Add a New Application Key</b>, quyền Read and Write → chép keyID và applicationKey.",
      ],
    },
    idrive: {
      icon: "s3", kind: "s3", label: "IDrive e2", logo: "e2", color: "#0f6fde",
      free: "10 GB miễn phí", note: "Đăng ký bằng email, tương thích S3, không tính phí băng thông.",
      fields: ["endpoint", "bucket", "accessKeyId", "secretAccessKey", "limitGb"],
      labels: { endpoint: "Endpoint", accessKeyId: "Access Key ID", secretAccessKey: "Secret Access Key", limitGb: "Giới hạn dung lượng (GB)" },
      placeholders: { endpoint: "x1y2.va.idrivee2-12.com" },
      defaults: { limitGb: "10" }, hints: { limitGb: FREE_HINT },
      steps: [
        "Đăng ký tại <a href=\"https://www.idrive.com/s3-storage-e2/\" target=\"_blank\" rel=\"noopener\">idrive.com/e2</a> (gói miễn phí 10 GB).",
        "<b>Regions</b> → bật một vùng gần Việt Nam (vd Singapore) → chép <b>Endpoint</b> của vùng đó.",
        "<b>Buckets → Create Bucket</b> (để Private).",
        "<b>Access Keys → Create Access Key</b> → chép Access Key ID và Secret Access Key.",
      ],
    },
    c2: {
      icon: "c2", kind: "s3", label: "Synology C2", logo: "C2", color: "#4a5a6a",
      free: "15 GB miễn phí", note: "Tài khoản Synology miễn phí, không cần thiết bị NAS.",
      fields: ["endpoint", "bucket", "accessKeyId", "secretAccessKey", "limitGb"],
      labels: { endpoint: "Endpoint", accessKeyId: "Access Key", secretAccessKey: "Secret Key", limitGb: "Giới hạn dung lượng (GB)" },
      placeholders: { endpoint: "us-001.s3.synologyc2.net" },
      defaults: { limitGb: "15" }, hints: { limitGb: FREE_HINT },
      steps: [
        "Tạo tài khoản Synology tại <a href=\"https://c2.synology.com/object-storage\" target=\"_blank\" rel=\"noopener\">c2.synology.com</a> → <b>C2 Object Storage</b> → chọn gói miễn phí và một vùng.",
        "<b>Buckets → Create bucket</b>, chép <b>Endpoint</b> hiện trong bucket (dạng <code>us-001.s3.synologyc2.net</code>).",
        "<b>Access keys → Create access key</b> → chép Access Key và Secret Key.",
      ],
    },
    tigris: {
      icon: "tigris", kind: "s3", label: "Tigris", logo: "Ti", color: "#1a9e5b",
      free: "5 GB miễn phí", note: "Không tính phí băng thông, máy chủ toàn cầu (gần người xem).",
      fields: ["bucket", "accessKeyId", "secretAccessKey", "limitGb"],
      labels: { accessKeyId: "Access Key ID", secretAccessKey: "Secret Access Key", limitGb: "Giới hạn dung lượng (GB)" },
      placeholders: { bucket: "net-chill-phim" },
      defaults: { limitGb: "5" }, hints: { limitGb: FREE_HINT },
      steps: [
        "Đăng ký tại <a href=\"https://console.tigris.dev\" target=\"_blank\" rel=\"noopener\">console.tigris.dev</a> (đăng nhập bằng Google / GitHub).",
        "<b>Create bucket</b> → đặt tên (chữ thường, không dấu), để Private.",
        "<b>Access Keys → Create</b>, quyền Editor cho bucket vừa tạo → chép Access Key ID và Secret Access Key.",
      ],
    },
    gdrive: {
      icon: "googledrive", kind: "gdrive", label: "Google Drive", logo: "GD", color: "#1fa463",
      free: "15 GB miễn phí", note: "Đăng nhập Google là tự cài. Dùng chung dung lượng với Gmail.",
      fields: ["clientId", "clientSecret", "refreshToken", "folderId"],
      labels: { clientId: "Client ID", clientSecret: "Client Secret", refreshToken: "Refresh token", folderId: "ID thư mục (không bắt buộc)" },
      placeholders: { folderId: "Để trống để lưu ở thư mục gốc" },
      google: true, // có nút "Đăng nhập Google" tự cài đặt (gdriveForm)
      steps: [
        "<a href=\"https://console.cloud.google.com\" target=\"_blank\" rel=\"noopener\">Google Cloud Console</a> → tạo project → bật <b>Google Drive API</b>.",
        "<b>OAuth consent screen</b>: External, thêm email của bạn, rồi bấm <b>Publish app</b> (để refresh token không hết hạn sau 7 ngày).",
        "<b>Credentials → Create OAuth client ID</b> → Web application, Redirect URI: <code>https://developers.google.com/oauthplayground</code>.",
        "Mở <a href=\"https://developers.google.com/oauthplayground\" target=\"_blank\" rel=\"noopener\">OAuth Playground</a> → ⚙ <b>Use your own OAuth credentials</b> → scope <code>https://www.googleapis.com/auth/drive.file</code> → Authorize → <b>Exchange</b> → chép Refresh token.",
      ],
    },
    s3: {
      icon: "s3", kind: "s3", label: "S3 khác", logo: "S3", color: "#6b7280",
      free: "Tuỳ nhà cung cấp", note: "MinIO, Wasabi, AWS S3… bất kỳ dịch vụ tương thích S3.",
      fields: ["endpoint", "region", "bucket", "accessKeyId", "secretAccessKey", "prefix"],
      labels: { endpoint: "Endpoint", region: "Region", accessKeyId: "Access Key ID", secretAccessKey: "Secret Access Key", prefix: "Thư mục trong bucket" },
      placeholders: { endpoint: "https://s3.example.com", region: "us-east-1", prefix: "fimll/" },
      steps: [],
    },
  };
  const FIELD_LABELS = { bucket: "Tên bucket" };
  // Các nguồn lưu miễn phí cho thêm từ Cài đặt (xếp theo dễ cài đặt); "S3 khác" cho dịch vụ tương thích S3 bất kỳ
  // (IDrive e2 vẫn đọc được nguồn đã thêm trước đó, nhưng không cho thêm mới)
  const ADDABLE = ["gdrive", "r2", "b2", "tigris", "c2", "s3"];
  // Ô logo của nguồn lưu: logo thật của dịch vụ (js/storage-logos.js), dự phòng chữ viết tắt
  const logoHtml = (p, cls = "") => {
    const svg = window.STORAGE_LOGOS?.[p.icon];
    return svg ? `<span class="storage-logo img ${cls}">${svg}</span>` : `<span class="storage-logo ${cls}" style="background:${p.color}">${p.logo}</span>`;
  };
  const SECRET_FIELDS = ["secretAccessKey", "clientSecret", "refreshToken"];
  const presetOf = (s) => (s.kind === "gdrive" ? "gdrive" : s.kind === "r2b" ? "r2b"
    : PRESETS[s.config.preset] ? s.config.preset : "s3");

  // ---------- Tiện ích ----------
  const esc = (s) => F().esc(s);
  const fmtSize = (b) => (!b ? "" : b >= 1e9 ? (b / 1e9).toFixed(2) + " GB" : Math.max(1, Math.round(b / 1e6)) + " MB");
  const fmtDur = (s) => {
    if (!s) return "";
    if (s < 60) return `${Math.round(s)} giây`;
    const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
    return h ? `${h} giờ ${m} phút` : `${m} phút`;
  };
  const emit = () => { document.dispatchEvent(new CustomEvent("cloud:change")); paintCheck(); };

  async function api(path, opts = {}) {
    let res, data, busy;
    // 502/503/504 không kèm lời báo: Cloudflare chặn (máy chủ quá tải / vượt giới hạn xử lý) — thường chỉ thoáng qua.
    // Đọc (GET) thì tự thử lại 2 lần (1,5 rồi 4 giây) trước khi báo; ghi thì không (có thể đã làm xong ở máy chủ)
    for (let k = 0; ; k++) {
      res = await fetch(path, { credentials: "same-origin", ...opts });
      data = await res.json().catch(() => ({}));
      busy = !data.error && [502, 503, 504].includes(res.status);
      if (!busy || k >= 2 || (opts.method && opts.method !== "GET")) break;
      await new Promise((r) => setTimeout(r, k ? 4000 : 1500));
    }
    if (!res.ok) throw Object.assign(new Error(data.error || (busy ? `Máy chủ đang quá tải (${res.status}) — thử lại sau ít phút` : "Lỗi " + res.status)), { status: res.status, quota: !!data.quota });
    return data;
  }
  // Dựng sẵn file VTT trên máy trước khi lưu phụ đề (giống hệt cách máy chủ dựng) → máy chủ chỉ việc lưu, không phải xử lý cả nghìn câu
  // (bản phim dài làm máy chủ vượt giới hạn CPU → lỗi 503 khi Lưu chỉnh sửa / Duyệt)
  const vttTime = (t) => {
    const ms = Math.max(0, Math.round(t * 1000)), p2 = (n, k = 2) => String(n).padStart(k, "0");
    return `${p2(Math.floor(ms / 3_600_000))}:${p2(Math.floor((ms % 3_600_000) / 60_000))}:${p2(Math.floor((ms % 60_000) / 1000))}.${p2(ms % 1000, 3)}`;
  };
  const buildVtt = (cues, key) => {
    const list = cues.filter((c) => Number.isFinite(c?.s) && Number.isFinite(c?.e) && typeof c[key] === "string" && c[key].trim())
      .map((c) => ({ s: c.s, e: Math.max(c.e, c.s + 0.5), t: c[key].trim().slice(0, 400) })).sort((x, y) => x.s - y.s);
    if (!list.length) return null;
    const text = (t) => t.replace(/\r/g, "").replace(/\n\s*\n+/g, "\n").replace(/-->/g, "→").trim();
    return "WEBVTT\n\n" + list.map((c) => `${vttTime(c.s)} --> ${vttTime(Math.max(c.e, c.s + 0.1))}\n${text(c.t)}`).join("\n\n") + "\n";
  };
  const packSubs = (path, body) => {
    if (!body || !Array.isArray(body.cues) || !/^\/api\/subs\/(?:[a-z0-9]{12}\/(?:lines|result)|import)$/.test(path)) return body;
    const { cues, ...rest } = body;
    return { ...rest, vtt: buildVtt(cues, "t"), srcVtt: buildVtt(cues, "src"), oldVtt: buildVtt(cues, "old") };
  };
  // Gửi WAV nhị phân cho GPT / OpenAI nghe (không qua JSON / base64)
  const hearBin = (vid) => (bytes, meta, o = {}) => api(`/api/ai/transcribe-bin?${new URLSearchParams({ id: vid, start: String(meta.start || 0), lang: meta.lang || "", hear: meta.hear, hint: (meta.hint || "").slice(0, 500) })}`,
    { method: "POST", headers: { "content-type": "audio/wav" }, body: bytes, ...o });
  const post = (path, body, method = "POST", opts = {}) =>
    api(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(packSubs(path, body ?? {})), ...opts });

  // Khách (chưa đăng nhập) chỉ thấy danh sách khi chủ trang bật "danh sách phim công khai".
  const canEdit = () => !!status?.authed && status?.user?.role === "admin";
  const guestMode = () => !!status && !status.authed && !!status.publicCatalog;
  const canSee = () => !!status?.authed || guestMode();

  function updateChrome() {
    // "Phim của tôi" là trang quản lý → chỉ khi đã đăng nhập (hoặc chưa bật công khai: hiện để dẫn tới đăng nhập)
    // "Phim của tôi" là trang quản lý → chỉ tài khoản quản trị (hoặc chưa đăng nhập & không công khai: dẫn tới đăng nhập)
    // Đã đăng nhập: "Phim của tôi" nằm trong trang Quản trị → ẩn khỏi thanh trên
    document.querySelector('[data-nav="mine"]')?.toggleAttribute("hidden",
      !status || status.authed || guestMode());
    document.querySelector('[data-nav="new"]')?.toggleAttribute("hidden", !canSee());
    document.querySelector('[data-nav="admin"]')?.toggleAttribute("hidden", !status?.authed || !canEdit());
    document.getElementById("profile")?.toggleAttribute("hidden", !status?.authed);
    document.getElementById("login-btn")?.toggleAttribute("hidden", !status || !!status.authed);
  }

  async function loadVideos() {
    try {
      if (status?.authed) {
        const [v, sm] = await Promise.all([api("/api/videos"), api("/api/series").catch(() => [])]);
        videos = v;
        seriesMeta = Object.fromEntries(sm.map((x) => [x.name.toLowerCase(), x]));
      } else if (guestMode()) {
        const [v, sm] = await Promise.all([api("/api/public/videos"), api("/api/public/series").catch(() => [])]);
        videos = v;
        seriesMeta = Object.fromEntries(sm.map((x) => [x.name.toLowerCase(), x]));
      } else { videos = []; seriesMeta = {}; }
    } catch (e) { if (e.status === 401) { if (status) status.authed = false; videos = []; } } // lỗi thoáng qua: giữ danh sách cũ
  }
  async function loadStorages() {
    try { storages = await api("/api/storages"); } catch { storages = []; }
    return storages;
  }

  // Mạng yếu / máy chủ lỗi tạm thời: thử lại vài lần trước khi kết luận. 404 = trang tĩnh (GitHub Pages), không có máy chủ.
  let unreachable = false;
  let bootProfiles = null;
  // Mỗi lượt chờ tối đa 45 giây (kèm cả danh sách phim — mạng rất chậm vẫn kịp); treo quá thì thử lại thay vì chờ mãi
  async function fetchStatus() {
    for (let i = 0; ; i++) {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 45000);
      try { return await api("/api/status?boot=1", { signal: ctl.signal }); } catch (e) {
        if (e.status === 404 || i >= (e.name === "AbortError" ? 1 : 3)) { unreachable = e.status !== 404; return null; }
        await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
      } finally { clearTimeout(timer); }
    }
  }
  // Mất kết nối lúc mở trang → có mạng lại / quay lại trang thì tự kết nối lại
  function reconnect() {
    if (status || !unreachable || !ready) return;
    ready = false;
    init().then(() => { if (status) F().rerender(); });
  }
  addEventListener("online", reconnect);
  // Dọn bản nén tạm còn sót trên máy (đóng trang khi đang nén / tải bản nén)
  if (navigator.storage?.getDirectory) setTimeout(() => {
    const keep = new Set(queue.map((j) => j.squeezeDone?.opfsName).filter(Boolean));
    if (!queue.some((j) => j.squeeze && !j.squeezed)) compressor().then((C) => C.cleanup(keep)).catch(() => {});
  }, 8000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) reconnect(); });

  function init() {
    readyPromise = (async () => {
      unreachable = false;
      try {
        status = await fetchStatus();
        // Máy chủ gửi kèm danh sách phim + hồ sơ ngay trong lượt gọi đầu → không phải chờ thêm các lượt gọi nối tiếp
        const boot = status?.boot;
        if (boot) {
          videos = boot.videos;
          seriesMeta = Object.fromEntries(boot.series.map((x) => [x.name.toLowerCase(), x]));
          bootProfiles = boot.profiles;
          delete status.boot;
        } else if (canSee()) await loadVideos();
      } catch (e) { // dữ liệu lỗi / mất mạng giữa chừng → báo "không kết nối được" + nút Thử lại, không treo ở khung chờ
        console.error("Khởi động lỗi", e);
        if (!status) unreachable = true;
      }
      ready = true;
      updateChrome();
      emit();
      setTimeout(shrinkImages, 15000); // quản trị viên: thu nhỏ ảnh thẻ phim còn thiếu (chạy ngầm)
    })();
    return readyPromise;
  }

  // Đoán phim bộ / số tập từ tên file:
  //   "Thanh tra mau muc tap 12.mp4"  → bộ "Thanh tra mau muc", tập 12
  //   "Hoc.Vien.S01E03.1080p.mkv"     → bộ "Hoc Vien", tập 3 (mùa 2 trở đi thêm "Mùa N")
  //   "Phim hay - Ep 05.mp4"          → bộ "Phim hay", tập 5
  // Nhận diện tên bộ, mùa, số tập từ tên file (S01E07, Tập 5, EP.12, "Tên - 12", 第12集, 3화, #45, "Tên 08"…)
  function parseName(filename) {
    const raw = filename.replace(/\.[a-z0-9]{2,4}$/i, "");
    let base = raw.replace(/[._]+/g, " ").replace(/\s+/g, " ").trim();
    // Bỏ thẻ nhóm phát hành ở đầu: [Nhóm] Tên…
    base = base.replace(/^(\s*\[[^\]]*\]\s*)+/, "").trim();
    // Tên file từ trang xem phim: "Xem Phim Thanh Tra Mẫu Mực Tập 2 - Vietsub - Motch"
    base = base.replace(/^xem\s+phim\s+/i, "").trim() || base;
    // Thông tin kỹ thuật không phải số tập
    const NOISE = /\b(2160|1440|1080|720|576|480|360)[pi]\b|\b(4k|uhd|fhd|hdr10?|hdr|sdr|x26[45]|h\.?26[45]|hevc|avc|av1|10 ?bit|8 ?bit|web[ -]?dl|webrip|web|bluray|blu-ray|brrip|bdrip|hdrip|dvdrip|hdtv|remux|aac\s?\d?(?: \d)?|ac3|eac3|ddp?\s?\d(?: \d)?|dts|atmos|nf|amzn|dsnp|vietsub|viet ?sub|thuyết minh|thuyet minh|lồng tiếng|long tieng|full ?hd|hd)\b|\b\d+(?:[.,]\d+)?\s?(?:gb|mb)\b/gi;
    const clean = base.replace(/[\[(][^\])]*[\])]/g, (x) => (/\d/.test(x) && !NOISE.test(x) && !/\b(19|20)\d{2}\b/.test(x) ? x : " "))
      .replace(NOISE, " ").replace(/\s+/g, " ").trim();
    const title = clean || base;
    const tidy = (s) => s.replace(/[\s\-–—:|,]+$/, "").replace(/^[\s\-–—:|,]+/, "").replace(/\s+(?:19|20)\d{2}$/, "").trim();
    const done = (series, season, ep) => {
      series = tidy(series || "");
      if (!series) return { title, series: null, episode: null };
      return { title, series: series + (season > 1 ? ` Mùa ${season}` : ""), episode: ep };
    };
    const pats = [
      [/^(.*?)\bS(\d{1,2})\s?[ .-]?\s?E[Pp]?(\d{1,4})\b/i, (m) => [m[1], +m[2], +m[3]]],
      [/^(.*?)\b(\d{1,2})x(\d{1,3})\b/i, (m) => [m[1], +m[2], +m[3]]],
      [/^(.*?)(?:\b|\s)(?:tập|tap|táºp|ep|episode|e)\s?\.?\s?(\d{1,4})\b/i, (m) => [m[1], 1, +m[2]]],
      [/^(.*?)第\s?(\d{1,4})\s?[集话話]/, (m) => [m[1], 1, +m[2]]],
      [/^(.*?)\s(\d{1,4})\s?[화회]/, (m) => [m[1], 1, +m[2]]],
      [/^(.*?)\s#(\d{1,4})\b/, (m) => [m[1], 1, +m[2]]],
      [/^(.*?)\s[-–—]\s?(\d{1,4})\b(?!\s*[-–]\s*\d)/, (m) => [m[1], 1, +m[2]]],
      [/^(.*\D)\s\[?(0\d{1,3})\]?$/, (m) => [m[1], 1, +m[2]]], // "Tên 08" (có số 0 đầu, tránh nhầm "Toy Story 3")
    ];
    for (const [re, f] of pats) {
      const m = clean.match(re);
      if (!m) continue;
      let [series, season, ep] = f(m);
      if (!tidy(series || "")) { // "Tập 05 - Tên phim": tên nằm sau số tập
        const rest = clean.slice(m[0].length);
        series = rest;
      }
      if (ep >= 1 && ep <= 9999 && !(ep >= 1900 && ep <= 2100)) {
        const r = done(series, season, ep);
        if (r.series) return r;
      }
    }
    return { title, series: null, episode: null };
  }

  // Tên phim khi tải lên: giữ nguyên tên file, chỉ bỏ đuôi (.mp4, .mkv…)
  const fileTitle = (name) => name.replace(/\.[a-z0-9]{2,5}$/i, "").trim().slice(0, 200) || name;

  function toMovie(v) {
    // Phim 18+ chưa mở khoá phụ đề: không đưa link phụ đề cho trình phát (máy chủ cũng chặn)
    const subOk = !v.adult || !v.unlock || v.unlock.sub;
    return {
      id: "u-" + v.id, cloudId: v.id, title: v.title, mine: true, source: v.source || null,
      series: v.series, episode: v.episode,
      label: v.series ? `${v.series} · Tập ${v.episode ?? "?"}` : v.title,
      seconds: v.duration || 0,
      year: v.meta?.year || new Date(v.created).getFullYear(), duration: fmtDur(v.duration),
      rating: v.meta?.imdbRating || v.meta?.rating || null, imdb: !!v.meta?.rating, meta: v.meta || {},
      originalTitle: v.meta?.originalTitle || "", age: v.meta?.age || null, vposter: v.vposter || null,
      cast: v.meta?.cast || [], countries: v.meta?.countries || [],
      genres: v.meta?.genres?.length ? [...v.meta.genres, "Phim của tôi"] : [v.series ? "Phim bộ" : "Phim lẻ", "Phim của tôi"],
      description: v.description || "",
      locked: !!v.locked,
      userDescription: v.description || "",
      video: v.video, poster: v.thumb, subtitle: subOk ? v.subtitle : null, storageName: v.storageName, embed: v.embed, size: v.size, res: v.res || null,
      aiSub: subOk ? v.aiSub || null : null, // phụ đề AI tiếng Việt (ChillX)
      hasSub: !!(v.subtitle || v.aiSub), subLocked: !subOk,
      backup: v.backup || null, // bản gốc trước khi cắt quảng cáo (giữ 7 ngày)
      publishAt: v.publishAt || null, // hẹn giờ công chiếu (chỉ quản trị viên thấy trước)
      airedAt: v.airedAt || null, // lúc phim hẹn giờ lên sóng
      intro: v.intro || null, credits: v.credits || null, // mốc mở đầu / đoạn kết tự nhận
      adSkip: v.adSkip || null, // đoạn quảng cáo trình phát tự bỏ qua (không cắt file)
      hq: v.hq || null, // bản chất lượng cao (4K) — chỉ ChillX phát được
      lite: v.lite || null, // có bản 720p nhẹ → phát khi tiết kiệm dữ liệu 4G
      vip: v.vip || null, // độc quyền ChillX ({ until }: ChillX xem trước, mở cho mọi người từ lúc đó)
      adult: !!v.adult, // phim 18+
      unlock: v.unlock || null, price: v.price || null, // phim 18+: đã mở khoá xem / phụ đề chưa, giá Coin
      excl: v.excl || null, // phim độc quyền Góc 18+: "coin" | "chillx"
      created: v.created,
    };
  }

  const slug = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "bo-phim";

  // Phim lẻ + mỗi bộ phim gom thành một mục (kèm danh sách tập), mới nhất trước.
  function library() {
    const items = [];
    const shows = new Map();
    for (const m of videos.map(toMovie)) {
      if (!m.series) { items.push(m); continue; }
      const key = m.series.toLowerCase();
      if (!shows.has(key)) {
        const show = {
          id: "s-" + slug(m.series), show: true, mine: true, title: m.series, episodes: [],
          genres: ["Phim bộ", "Phim của tôi"], rating: null, created: 0,
        };
        shows.set(key, show);
        items.push(show);
      }
      shows.get(key).episodes.push(m);
    }
    // Nhãn trên poster: "Mới" (phim lẻ / bộ mới lên) giữ 3 ngày, "Tập mới" (bộ cũ có thêm tập) giữ 1 ngày.
    // Phim hẹn giờ công chiếu tính từ lúc lên sóng chứ không phải lúc tải lên.
    const now = Date.now(), NEW_MS = 3 * 86_400_000, EP_MS = 86_400_000;
    const airedAt = (e) => Math.max(e.created || 0, e.airedAt || 0);
    for (const m of items) if (!m.series && now - airedAt(m) < NEW_MS) m.badge = "Mới";
    for (const show of shows.values()) {
      show.episodes.sort((a, b) => (a.episode ?? 1e9) - (b.episode ?? 1e9) || a.created - b.created);
      show.episodes.forEach((e) => { e.showId = show.id; });
      const first = show.episodes[0];
      const meta = seriesMeta[show.title.toLowerCase()];
      show.customPoster = meta?.poster || null;
      show.done = !!meta?.done; // đã hoàn thành (trọn bộ): không gộp thêm tập
      // Độc quyền ChillX: cả bộ (mọi tập) hoặc chỉ vài tập (xem sớm tập mới)
      show.vipEps = show.episodes.filter((e) => e.vip).length;
      show.vip = show.vipEps === show.episodes.length ? show.episodes[0].vip : null;
      // Một tập 18+ thì cả bộ vào mục 18+
      show.adultEps = show.episodes.filter((e) => e.adult).length;
      show.adult = show.adultEps > 0;
      if (show.adult) {
        show.episodes.forEach((e) => { e.adult = true; });
        // Mở khoá theo cả bộ: tập nào cũng cùng trạng thái
        const ae = show.episodes.find((e) => e.unlock) || first;
        show.unlock = ae.unlock; show.price = ae.price;
        show.excl = (show.episodes.find((e) => e.excl) || {}).excl || null;
        show.hasSub = show.episodes.some((e) => e.hasSub);
      }
      show.poster = meta?.poster || (show.episodes.find((e) => e.poster) || first).poster;
      show.created = Math.max(...show.episodes.map((e) => e.created));
      show.year = show.meta?.year || new Date(first.created).getFullYear();
      show.duration = `${show.episodes.length} tập`;
      show.userDescription = meta?.description || "";
      show.introEnd = meta?.introEnd || null;
      const sm = meta?.meta || {};
      show.meta = sm;
      show.originalTitle = sm.originalTitle || "";
      show.age = sm.age || null;
      show.season = sm.season || null;
      show.totalEpisodes = sm.totalEpisodes || null;
      show.status = sm.status || null;
      show.rating = sm.imdbRating || sm.rating || null;
      show.imdb = !!sm.rating;
      show.vposter = meta?.vposter || null;
      show.cast = sm.cast || [];
      show.countries = sm.countries || [];
      if (sm.year) show.year = sm.year;
      if (sm.genres?.length) show.genres = [...sm.genres, "Phim bộ", "Phim của tôi"];
      show.description = meta?.description || "";
      const aired = show.episodes.map(airedAt), firstAt = Math.min(...aired), lastAt = Math.max(...aired);
      if (now - firstAt < NEW_MS) show.badge = "Mới";                // cả bộ mới lên trong 3 ngày
      else if (now - lastAt < EP_MS) show.badge = "Tập mới";         // bộ cũ vừa có tập mới trong 1 ngày
    }
    return items.sort((a, b) => b.created - a.created);
  }

  // ---------- Đọc ảnh bìa & thời lượng từ file trước khi tải lên ----------
  function probe(file) {
    return new Promise((resolve) => {
      const v = document.createElement("video");
      const url = URL.createObjectURL(file);
      let done = false;
      const finish = (thumb, duration) => {
        if (done) return;
        done = true;
        URL.revokeObjectURL(url);
        const height = Math.min(v.videoWidth, v.videoHeight) || null; // cạnh ngắn: 720, 1080, 2160…
        v.removeAttribute("src"); v.load();
        resolve({ thumb, duration: Number.isFinite(duration) ? duration : null, height });
      };
      v.muted = true; v.preload = "metadata"; v.src = url;
      v.onloadedmetadata = () => { v.currentTime = Math.min((v.duration || 0) * 0.1, 90); };
      v.onseeked = () => {
        try {
          const c = document.createElement("canvas");
          c.width = 640;
          c.height = Math.round(640 * (v.videoHeight / v.videoWidth || 9 / 16));
          c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
          c.toBlob((b) => finish(b, v.duration), "image/jpeg", 0.8);
        } catch { finish(null, v.duration); }
      };
      v.onerror = () => finish(null, null);
      setTimeout(() => finish(null, v.duration), 15000);
    });
  }

  // ---------- Hàng đợi tải lên ----------
  // Máy chủ tự chọn nguồn cho từng phim (ưu tiên nguồn đang rảnh, còn nhiều chỗ trống),
  // nên có bao nhiêu nguồn thì tải song song bấy nhiêu phim: ví dụ phim A lên R2, phim B lên Drive.
  const queue = [];
  let running = 0;
  let starting = false;

  // series: tải thẳng vào bộ phim này (tập nối tiếp, theo thứ tự tên file); bỏ trống thì tự nhận theo tên file.
  // single: luôn là phim lẻ, không tự gộp.
  // squeeze: { mode: "keep" (nén + giữ bản gốc cho ChillX) | "only" (chỉ giữ bản nén), preset: 1080 | 720 | 480 }
  function enqueue(files, series = "", { single = false, squeeze = null, publishAt = null, vip = null, adult = false } = {}) {
    files = files.filter((f) => f.size);
    if (series) files.sort((a, b) => natural(a.name, b.name));
    for (const file of files) {
      const job = { key: Math.random().toString(36).slice(2), file, pct: 0, state: squeeze ? "Chờ nén…" : "Đang chờ…", single, squeeze, publishAt, vip, adult };
      if (series) {
        const p = parseName(file.name);
        job.series = matchSeries(series) || series;
        // Tên file có số tập của đúng bộ này thì dùng, không thì xếp nối tiếp
        const own = p.series && loose(p.series) === loose(job.series) ? p.episode : null;
        job.episode = own && !episodesOf(job.series).includes(own) ? own : nextEpisode(job.series);
      }
      queue.push(job);
    }
    paintUploads();
    pump();
  }

  // ---------- Chuyển kho ----------
  // Máy chủ tự chép từng đoạn 20 MB từ kho cũ sang kho mới (dữ liệu không đi qua máy này), chép xong mới đổi file
  // và xoá bản ở kho cũ → phim giữ nguyên mã, lượt xem, tiến độ, bình luận, phụ đề; trong lúc chép vẫn xem bình thường.
  let moving = false;
  function startMove(ids, to, { withHq = false } = {}) {
    const st = storages?.find((x) => x.id === to);
    let n = 0;
    for (const id of ids) {
      const v = videos.find((x) => x.id === id);
      if (!v || v.storage === "link" || v.storage === to || queue.some((j) => j.move?.id === id)) continue;
      const label = v.series ? `${v.series} · Tập ${v.episode ?? "?"}` : v.title;
      queue.push({ key: Math.random().toString(36).slice(2), move: { id, to, toName: st?.name || "" }, title: label, file: { name: label, size: v.size || 0 },
        pct: 0, state: "Chờ chuyển kho…" });
      if (withHq && v.hq?.id) queue.push({ key: Math.random().toString(36).slice(2), move: { id: v.hq.id, to, toName: st?.name || "" },
        title: `${label} (bản chất lượng cao)`, file: { name: label, size: v.hq.size || 0 }, pct: 0, state: "Chờ chuyển kho…" });
      n++;
    }
    paintUploads();
    pump();
    return n;
  }
  function pumpMove() {
    if (moving) return;
    const job = queue.find((j) => j.move && !j.error && !j.cancelled && !j.begun);
    if (!job) return;
    job.begun = moving = true;
    runMove(job).finally(() => { moving = false; pumpMove(); });
  }
  async function runMove(job) {
    keepAwake();
    const remove = () => { const i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1); paintUploads(); keepAwake(); };
    let r = null;
    try {
      job.state = "Chuẩn bị chuyển kho…"; paintUploads();
      r = await post(`/api/videos/${job.move.id}/move`, { to: job.move.to });
      job.start = { uploadId: r.uploadId };
      let next = 1, done = 0, failed = null;
      const t0 = Date.now(), size = job.file.size || r.total * r.chunkSize;
      const worker = async () => {
        while (!failed && !job.cancelled && next <= r.total) {
          const n = next++;
          for (let attempt = 0; ; attempt++) {
            try { await post(`/api/upload/${r.uploadId}/copy?n=${n}`); break; } catch (e) {
              if (job.cancelled || attempt >= 3 || [400, 404, 409].includes(e.status)) { failed ||= e; return; }
              await new Promise((res) => setTimeout(res, 2000 * (attempt + 1)));
            }
          }
          done++;
          job.pct = (done / r.total) * 97;
          const sec = (Date.now() - t0) / 1000, bytes = Math.min(size, done * r.chunkSize);
          job.state = `Chuyển sang ${r.to} · ${job.pct.toFixed(0)}% · ${fmtSize(bytes)} / ${fmtSize(size)}` + (sec > 3 ? ` · ${(bytes / 1e6 / sec).toFixed(1)} MB/s` : "");
          paintUploads();
        }
      };
      await Promise.all(Array.from({ length: r.parallel ? 3 : 1 }, worker));
      if (job.cancelled) throw Object.assign(new Error("Đã huỷ"), { cancelled: true });
      if (failed) throw failed;
      job.state = "Đang hoàn tất…"; paintUploads();
      await post(`/api/upload/${r.uploadId}/complete`);
      job.state = "Đổi sang kho mới, xoá bản ở kho cũ…"; paintUploads();
      await post(`/api/videos/${job.move.id}/swap`, { with: r.copyId, dropOriginal: true });
      remove();
      await Promise.all([loadVideos(), loadStorages()]);
      emit();
      if (!queue.some((j) => j.move && !j.error)) F().toast(`Đã chuyển xong sang ${r.to}`);
    } catch (e) {
      if (r?.uploadId) await post(`/api/upload/${r.uploadId}/abort`).catch(() => {}); // không để bản sao dở dang trên kho mới
      if (e.cancelled || job.cancelled) return remove();
      job.error = true;
      job.state = "Lỗi: " + e.message + " — phim vẫn nằm nguyên ở kho cũ";
      paintUploads();
    }
  }
  function moveDialog({ from = null, ids = null } = {}) {
    const others = (storages || []).filter((x) => x.id !== from);
    const list = videos.filter((v) => v.storage !== "link" && (!from || v.storage === from) && (!ids || ids.includes(v.id)));
    if (!list.length) return F().toast(from ? "Kho này không có phim nào" : "Không có phim nào để chuyển", { error: true });
    if (!others.length) return F().toast("Cần ít nhất 2 nguồn lưu. Thêm nguồn lưu trong Cài đặt.", { error: true });
    const free = (x) => (x.usage?.limit ? Math.max(0, x.usage.limit - x.usage.used) : Infinity);
    const best = others.slice().sort((a, b) => free(b) - free(a))[0];
    const src = from && storages.find((x) => x.id === from);
    F().openModal(`
      <form class="form-pad" id="move-form" data-from="${from || ""}">
        <h2>${F().icon("upload")} Chuyển kho${src ? ` · từ ${esc(src.name)}` : ""}</h2>
        <p class="muted">Máy chủ tự chép phim sang kho mới (không tốn mạng của máy này), chép xong mới xoá bản ở kho cũ.
          Phim giữ nguyên lượt xem, tiến độ, bình luận, phụ đề; trong lúc chuyển vẫn xem được bình thường.</p>
        <fieldset class="sq-box"><legend>Chọn phim / tập / cả bộ</legend>${squeezePickHtml(list, { all: true })}</fieldset>
        <label class="field"><span>Chuyển sang kho</span><select name="to" class="select">
          ${others.map((x) => `<option value="${x.id}" ${x.id === best.id ? "selected" : ""}>${esc(x.name)} — ${free(x) === Infinity ? "không giới hạn" : `còn trống ${fmtSize(free(x)) || "0 GB"}`}</option>`).join("")}
        </select></label>
        ${list.some((v) => v.hq) ? `<label class="toggle-row slim"><input type="checkbox" name="withHq" checked /><span>Chuyển cả bản chất lượng cao (4K) đi kèm</span></label>` : ""}
        <p class="muted small" data-move-sum></p>
        <p class="form-error" id="move-error"></p>
        <div class="btns"><button class="btn btn-red btn-sm">Chuyển</button><button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
      </form>`);
    const form = document.getElementById("move-form");
    if (!from) form.querySelectorAll('.sq-pick input[type="checkbox"]').forEach((b) => { b.checked = false; });
    syncSqueezePick(form);
  }

  // ---------- Nén phim trong trình duyệt ----------
  // Mỗi lần nén một phim (nén dùng nhiều CPU / chip đồ hoạ); phim nén xong vào hàng tải lên ngay,
  // trong lúc đó phim sau tiếp tục được nén → nén và tải lên chạy song song.
  const compressor = () => import(new URL("js/compress.js", document.baseURI).href);
  const canSqueeze = () => typeof VideoEncoder === "function" && typeof AudioEncoder === "function";
  const resLabel = (r) => (!r ? "" : r >= 2000 ? "4K" : r >= 1400 ? "2K" : r >= 1000 ? "1080p" : r + "p");
  // Nén song song: máy tính mạnh (≥ 8 luồng CPU, không phải điện thoại) nén 2 phim cùng lúc — chip nén / giải mã thường còn dư sức
  let squeezing = 0;
  const squeezeLanes = () => (!matchMedia("(pointer: coarse)").matches && (navigator.hardwareConcurrency || 4) >= 8 && (navigator.deviceMemory ?? 8) >= 8 ? 2 : 1);
  function pumpSqueeze() {
    while (squeezing < squeezeLanes()) {
      const job = queue.find((j) => j.squeeze && !j.squeezed && !j.squeezeBusy && !j.error && !j.cancelled && !j.ai);
      if (!job) break;
      squeezing++;
      job.squeezeBusy = true;
      runSqueeze(job).finally(() => { squeezing--; job.squeezeBusy = false; pumpSqueeze(); pump(); });
    }
    // Việc chờ nén: ghi rõ thứ tự (máy nén lần lượt từng phim)
    const wait = queue.filter((j) => j.squeeze && !j.squeezed && !j.squeezeBusy && !j.error && !j.cancelled && !j.ai);
    wait.forEach((j, i) => { j.state = `${j.nxOf ? "Chờ nén bản Switch" : j.squeeze.cut ? "Chờ cắt quảng cáo" : "Chờ nén"} · thứ ${i + 1} — máy đang nén ${squeezing} phim (lần lượt từng phim)`; });
    if (wait.length) paintUploads();
  }
  async function runSqueeze(job) {
    keepAwake();
    const title = job.title || fileTitle(job.file.name);
    let dog = 0;
    try {
      if (job.squeeze.cut) { // cắt quảng cáo: ghép lại không nén → file thay thế
        job.state = "Đang cắt quảng cáo…"; paintUploads();
        const A = await import(new URL("js/adcut.js", document.baseURI).href);
        job.abort = new AbortController();
        const r = await A.cut({ url: job.src.url, ranges: job.squeeze.cut, name: job.title, signal: job.abort.signal,
          onProgress: ({ pct }) => { job.pct = pct = Math.max(job.pct || 0, pct); job.state = `Đang cắt quảng cáo · ${pct.toFixed(0)}%`; paintUploads(); } });
        if (job.cancelled) { r.cleanup(); return; }
        job.orig = job.file; job.squeezeDone = r; job.file = r.file; job.res = job.probe?.height || null;
        job.cutInfo = { cuts: r.cuts, duration: r.duration };
        job.probe = { ...(job.probe || {}), duration: r.duration };
        job.bgFailed = true; job.pct = 0;
        job.state = `Đã cắt ${fmtDur(r.cuts.reduce((n, [a, b]) => n + b - a, 0)) || "vài giây"} quảng cáo · chờ tải lên…`;
        return;
      }
      job.state = "Đang chuẩn bị nén…"; paintUploads();
      if (!job.parent) job.probe ||= await probe(job.file); // ảnh bìa, độ dài, độ phân giải lấy từ bản gốc
      if (job.cancelled) return;
      const C = await compressor();
      const label = C.PRESETS[job.squeeze.preset]?.label || "";
      job.abort = new AbortController();
      const t0 = Date.now();
      // Treo thật: 10 phút liền bộ nén không báo gì (mạng / máy chủ không trả dữ liệu) → dừng việc này để hàng chờ chạy tiếp.
      // Trang bị ẩn / tắt màn hình thì trình duyệt cho chạy chậm lại → không tính (trước đây 3 phút + tính theo % → dừng nhầm phim nén chậm)
      let tick = Date.now(), hiddenAt = 0;
      dog = setInterval(() => {
        if (document.hidden) { hiddenAt ||= Date.now(); return; }
        if (hiddenAt) { tick += Date.now() - hiddenAt; hiddenAt = 0; }
        if (Date.now() - tick < 600_000 || job.cancelled) return;
        clearInterval(dog); job.stalled = true; job.abort?.abort();
      }, 15_000);
      const r = await C.compress(job.src || job.file, {
        preset: job.squeeze.preset, name: job.file.name, signal: job.abort.signal, force: !!job.squeeze.force,
        onProgress: ({ pct, speed, left, hw, cool }) => {
          tick = Date.now();
          job.pct = pct = Math.max(job.pct || 0, pct);
          job.state = `Đang nén ${label}${hw ? " (chip đồ hoạ)" : ""}${cool ? " · mát máy" : ""} · ${pct.toFixed(0)}%` + (speed ? ` · nhanh gấp ${speed.toFixed(1)} lần thời lượng phim` : "") +
            (left != null && Date.now() - t0 > 4000 ? ` · còn ${fmtDur(left) || "vài giây"}` : "");
          paintUploads();
        },
      });
      clearInterval(dog);
      if (job.cancelled) { r.cleanup(); return; }
      job.orig = job.file;
      job.squeezeDone = r;
      job.file = r.file;
      job.res = r.height;
      // MKV… trình duyệt không mở được để lấy ảnh bìa / độ dài → lấy từ bản nén (MP4)
      const src = job.probe || {};
      if (!job.parent && !job.nxOf && (!src.thumb || !src.duration)) {
        const p2 = await probe(r.file);
        job.probe = { thumb: src.thumb || p2.thumb, duration: src.duration || p2.duration || r.seconds || null, height: src.height };
      }
      if (job.probe) job.probe.height ||= r.srcHeight;
      job.bgFailed = true; // bản nén nằm trong bộ nhớ riêng của trang → tải lên ngay trên trang, không giao cho tải dưới nền
      job.pct = 0;
      job.state = `Đã nén ${fmtSize(job.orig.size)} → ${fmtSize(r.file.size)} · chờ tải lên…`;
    } catch (e) {
      if (job.stalled && !job.cancelled) { job.error = true; job.state = "Dừng: 10 phút không nhận được dữ liệu phim (mạng / máy chủ không phản hồi) — bấm Đóng rồi tạo lại sau"; return; }
      if (e.cancelled || job.cancelled) return;
      if (job.parent || job.nxOf) { // phim đã có trên web: không nén / cắt được thì thôi, phim vẫn giữ nguyên
        job.error = true;
        job.state = (e.skip ? "Bỏ qua: " : job.squeeze.cut ? "Không cắt được: " : "Không nén được: ") + e.message;
        paintUploads();
        return;
      }
      // Phim mới: không nén được (định dạng lạ, trình duyệt thiếu bộ mã hoá…) → tải bản gốc lên như bình thường
      job.squeezeSkipped = e.message;
      job.pct = 0;
      job.state = "Đang chờ…";
      F().toast(`“${title}”: ${e.message} — tải bản gốc lên`, { error: !e.skip, type: e.skip ? "info" : undefined });
    } finally {
      clearInterval(dog);
      job.abort = null;
      if (!job.cancelled) job.squeezed = true;
      paintUploads();
    }
  }

  // ---------- Phụ đề studio & Kho sub ----------
  // Mỗi lần một phim. Mỗi bước xong (nghe xong một đoạn, lập hồ sơ, dịch xong một lô) đều LƯU vào Kho sub → hết lượt AI / đóng trang
  // thì sau bấm "Làm tiếp" là chạy tiếp từ chỗ đã dừng. Xong → vào Kho sub chờ quản trị viên duyệt; duyệt mới thành phụ đề cho mọi người.
  // kind: studio (nghe + dịch từ đầu) | retr (dịch lại từ lời gốc đã có) | upgrade (biên tập lại phụ đề tiếng Việt có sẵn)
  let aiBusy = false;
  function startAiSub(ids, { best = true, kind = "studio", engine = null, deep = null, grade = null, lang = null, hear = null } = {}) {
    let n = 0;
    for (const id of ids) {
      const v = videos.find((x) => x.id === id);
      // Việc cũ của phim này đã dừng vì lỗi / hết lượt AI → bỏ khỏi hàng chờ, làm tiếp bằng việc mới (tiến độ nằm ở Kho sub)
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i].ai && queue[i].aiFor === id && queue[i].error) queue.splice(i, 1);
      if (!v || (kind === "studio" && v.storage === "link") || queue.some((j) => j.ai && j.aiFor === id)) continue;
      queue.push({ key: Math.random().toString(36).slice(2), ai: true, kind, aiFor: id, title: v.title, file: { name: v.title, size: v.size || 0 },
        src: new URL(v.video, location.href).href, pct: 0, state: "Chờ làm phụ đề…", best, engine, deep, grade, lang, hear });
      n++;
    }
    paintUploads();
    pump();
    return n;
  }
  const startRetranslate = (ids) => startAiSub(ids.filter((id) => videos.find((v) => v.id === id)?.aiSub?.src), { kind: "retr" });
  // Phim chưa có phụ đề nào (cả phụ đề tải lên lẫn phụ đề AI)
  // Phim chưa có phụ đề — tách theo trang đang mở (Phim của tôi / Phim 18+ của tôi)
  const noSubIds = () => videos.filter((v) => !v.hqOf && v.storage !== "link" && !v.subtitle && !v.aiSub && !!v.adult === onAdultMine()).map((v) => v.id);
  // Hộp chọn trước khi làm phụ đề → { best } hoặc null nếu huỷ
  // pick: hiện danh sách phim / tập (gom theo bộ) để chọn đúng phim cần làm — kết quả có ids đã chọn
  const KEY_NAMES = { openai: "API OpenAI (sk-…)", claude: "API Claude (sk-ant-…)", gemini: "Gemini (AIza…, miễn phí)" };
  const KEY_FIELDS = { openai: "openaiKey", claude: "anthropicKey", gemini: "geminiKey" };
  // resume: hộp "Làm tiếp" ở Kho sub — chỉ chọn model (current: model bản này đang dùng); phần đã làm giữ nguyên
  function aiSubDialog(ids, kind = "studio", { pick = ids.length > 1, resume = false, current = null } = {}) {
    return new Promise(async (resolve) => {
      if (!aiEng) await loadSettings();
      const list = ids.map((id) => videos.find((v) => v.id === id)).filter(Boolean);
      const mins = Math.round(list.reduce((n, v) => n + (v.duration || 0), 0) / 60);
      const what = { studio: "Phụ đề studio", retr: "Dịch lại bằng phụ đề studio", upgrade: "Nâng cấp phụ đề" }[kind];
      // Model chọn sẵn: model bản này đang dùng (Làm tiếp, nếu còn dùng được) hoặc model mặc định trong Cài đặt
      const usable = (id) => { const e = aiEng?.engines?.find((x) => x.id === id); return !!e && !(e.needs && !aiEng[e.needs]); };
      // Claude dịch hay nhất → chọn sẵn số 1 khi đã có khoá Claude; bạn vẫn đổi được model khác ngay trong hộp
      const pickEng = resume && usable(current) ? current : usable("claude-opus") ? "claude-opus" : aiEng?.studioEngine;
      // Model nghe (Claude không nhận âm thanh): Tự động = tốt nhất đang có — OpenAI → Gemini → Workers AI
      const hearOk = (w) => !w[3] || aiEng?.[w[3]];
      F().openModal(`
        <form class="form-pad" id="aisub-form">
          <h2>${F().icon(resume ? "play" : "spark")} ${resume ? `Làm tiếp · ${esc(list[0]?.title || "")}` : `${what}${pick ? "" : ` · ${list.length} phim`}`}</h2>
          ${pick ? `<fieldset class="sq-box"><legend>Chọn phim / tập</legend>${squeezePickHtml(list, { all: true })}</fieldset>` : ""}
          ${resume ? `<p class="muted small">Chọn model để dịch tiếp phần còn lại — phần đã làm giữ nguyên.${current ? ` Đang dùng: <b>${esc(aiEng?.engines?.find((e) => e.id === current)?.label.split(" · ")[0] || current)}</b>.` : ""}
            Hết lượt model này thì chọn model khác (vd DeepSeek miễn phí).</p>` : `<p class="muted small">${kind === "upgrade"
            ? "AI đọc hết phụ đề tiếng Việt có sẵn để nắm nhân vật & cách xưng hô, rồi <b>biên tập lại từng câu</b>: sửa câu cứng kiểu máy dịch, sai chính tả, xưng hô lộn xộn — giữ nguyên ý. Duyệt xong mới thay phụ đề cũ."
            : "AI nghe cả phim, nắm nhân vật & cách xưng hô rồi mới dịch theo cẩm nang phụ đề Việt; bản chất lượng cao có thêm <b>biên tập soát từng câu</b> và <b>đọc lại cả phim</b> cho thống nhất."}</p>`}
          ${aiEng ? `<fieldset class="sq-box ai-eng"><legend>Model dịch</legend>${aiEng.engines.map((e, i) => {
            const off = e.needs && !aiEng[e.needs];
            // Model cần khoá mà chưa có: ô dán khoá ngay dưới model đầu tiên của hãng đó (không phải sang Cài đặt)
            const keyBox = off && aiEng.engines.findIndex((x) => x.needs === e.needs) === i ? `
            <div class="ai-key-inline" data-key-box="${e.needs}"><input type="password" autocomplete="off" placeholder="Dán khoá ${KEY_NAMES[e.needs]} để dùng"
              data-key-for="${e.needs}" /><button type="button" class="btn btn-red btn-sm" data-key-save="${e.needs}">Lưu khoá</button></div>` : "";
            return `
            <label class="ai-eng-row${off ? " off" : ""}"><input type="radio" name="engine" value="${e.id}" ${e.id === pickEng && !off ? "checked" : ""} ${off ? "disabled" : ""} />
              <span><b>${esc(e.label.split(" · ")[0])}${resume && e.id === current ? ` <em class="ai-eng-best now">Đang dùng</em>` : ""}${e.id === "claude-opus" ? ` <em class="ai-eng-best">Hay nhất</em>` : e.id === "gemini-flash" ? ` <em class="ai-eng-best free">Miễn phí tốt nhất</em>` : ""}</b>
              <small class="muted">${esc(e.label.split(" · ").slice(1).join(" · "))}${off ? ` · cần khoá ${KEY_NAMES[e.needs]}`
                : e.paid ? ` · ~${e.cost < 0.1 ? e.cost.toFixed(2) : e.cost.toFixed(1)} USD / tập 45 phút` : ""}</small></span></label>${keyBox}`;
          }).join("")}
            </fieldset>` : ""}
          ${resume ? "" : kind === "studio" ? `<label class="switch-row ai-deep"><span><b>🎧 Nghe chuyên sâu</b><small class="muted">Bắt được cả câu nói nhỏ, tiếng hét / tên biến hình lẫn trong nhạc,
            tiếng nổ, tiếng ồn: làm rõ giọng trước khi nghe, nghe từng đoạn ngắn, rồi <b>nghe lại những chỗ có tiếng người mà chưa có phụ đề</b>${aiEng?.gemini ? " (bằng Gemini)" : ""}.
            Chậm hơn ~1,5 lần, tốn thêm lượt AI.</small></span><input type="checkbox" name="deep" ${squeezePref().deepSub === false ? "" : "checked"} /><span class="switch"></span></label>` : ""}
          ${resume || kind !== "studio" ? "" : `<fieldset class="sq-box ai-eng"><legend>Model nghe lời thoại</legend>
            <p class="muted small">Claude chỉ đọc chữ, không nghe được âm thanh — bước nghe dùng model nghe tốt nhất bạn có, rồi Claude dịch.</p>
            <label class="ai-eng-row"><input type="radio" name="hear" value="auto" checked /><span><b>Tự động <em class="ai-eng-best">Khuyên dùng</em></b>
              <small class="muted">${aiEng?.openai ? "OpenAI Whisper" : aiEng?.gemini ? "Gemini" : "Workers AI Whisper"} — lỗi / hết lượt thì tự chuyển model nghe khác</small></span></label>
            ${HEAR_WAYS.filter((w) => w[0] !== "gpt").map((w) => `<label class="ai-eng-row${hearOk(w) ? "" : " off"}"><input type="radio" name="hear" value="${w[0]}" ${hearOk(w) ? "" : "disabled"} />
              <span><b>${w[1]}</b><small class="muted">${w[2]}${hearOk(w) ? "" : ` · cần khoá ${KEY_NAMES[w[3]]}`}</small></span></label>`).join("")}</fieldset>
            <label class="ai-lang"><span><b>🗣 Ngôn ngữ gốc của phim</b><small class="muted">Chọn đúng ngôn ngữ để AI không nghe nhầm
            đoạn ồn / có nhạc thành tiếng khác. Để Tự nhận: AI nghe vài đoạn đầu rồi chốt một ngôn ngữ cho cả phim.</small></span>
            <select class="select" name="lang">${SRC_LANGS.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label>`}
          ${resume || kind === "upgrade" ? "" : `<fieldset class="sq-box"><legend>Chất lượng</legend><div class="seg">
            <label><input type="radio" name="q" value="best" checked /><b>Cao nhất <small>dịch + biên tập soát lại</small></b></label>
            <label><input type="radio" name="q" value="fast" /><b>Nhanh <small>1 lượt dịch, ít tốn lượt AI hơn</small></b></label></div></fieldset>`}
          ${resume ? "" : `<label class="switch-row"><span><b>🧪 AI tự chấm điểm bản dịch</b><small class="muted">Dịch xong, AI đọc lại toàn bộ như giám khảo: cho điểm /10 và
            <b>đánh dấu câu nghi lỗi</b> (sai nghĩa, thiếu ý, xưng hô, tên riêng, chính tả, câu cứng) kèm câu sửa đề xuất — bạn xem & bấm dùng khi duyệt. Tốn thêm ~1 lượt AI / 40 câu.</small></span>
            <input type="checkbox" name="grade" ${squeezePref().gradeSub === false ? "" : "checked"} /><span class="switch"></span></label>`}
          ${resume ? "" : `<p class="muted small">📥 Làm xong, phụ đề vào <b>Kho sub</b> chờ bạn xem lại & <b>duyệt</b> — duyệt rồi mọi tài khoản mới xem được.
            💾 Tiến độ được lưu sau từng bước: hết lượt AI giữa chừng thì sau 7:00 sáng vào Kho sub bấm <b>Làm tiếp</b>, không mất phần đã làm.</p>
          <p class="muted small">Khoảng <b data-sub-mins>${mins || "?"}</b> phút phim. Mỗi tập 45 phút tốn xấp xỉ một ngày lượt AI miễn phí của Cloudflare; gói Workers Paid khoảng 0,1–0,2 USD / tập. Giữ trang mở trong lúc làm.</p>`}
          <div class="btns"><button class="btn btn-red btn-sm">${F().icon(resume ? "play" : "spark")} ${resume ? "Làm tiếp" : "Bắt đầu"}</button><button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
        </form>`);
      const form = document.getElementById("aisub-form");
      let done = false;
      const finish = (v) => { if (!done) { done = true; resolve(v); } };
      if (pick) syncSqueezePick(form);
      // Dán khoá ngay trong hộp: lưu lên máy chủ (kiểm tra khoá) → bật luôn các model của hãng đó và chọn model đầu
      form.addEventListener("click", async (e) => {
        const b = e.target.closest("[data-key-save]");
        if (!b) return;
        const need = b.dataset.keySave, inp = form.querySelector(`[data-key-for="${need}"]`), key = inp?.value.trim();
        if (!key) { inp?.focus(); return; }
        b.disabled = true; b.textContent = "Đang kiểm tra…";
        try {
          const r = await post("/api/settings", { [KEY_FIELDS[need]]: key }, "PUT");
          aiEng = r.engines ? r : aiEng;
          if (!aiEng[need]) throw new Error("Khoá chưa được lưu");
          form.querySelector(`[data-key-box="${need}"]`)?.remove();
          let first = null;
          for (const en of aiEng.engines.filter((x) => x.needs === need)) {
            const radio = form.querySelector(`input[name="engine"][value="${en.id}"]`);
            if (!radio) continue;
            radio.disabled = false; radio.closest(".ai-eng-row")?.classList.remove("off");
            const sm = radio.closest(".ai-eng-row")?.querySelector("small");
            if (sm) sm.textContent = en.label.split(" · ").slice(1).join(" · ") + (en.paid ? ` · ~${en.cost < 0.1 ? en.cost.toFixed(2) : en.cost.toFixed(1)} USD / tập 45 phút` : "");
            first ||= radio;
          }
          if (first) first.checked = true;
          F().toast(r.message || "Đã lưu khoá");
        } catch (err) { F().toast(err.message, { error: true }); b.disabled = false; b.textContent = "Lưu khoá"; }
      });
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const chosen = pick ? (form.dataset.ids || "").split(",").filter(Boolean) : ids;
        if (!chosen.length) return;
        const o = { best: form.q ? form.q.value === "best" : true, kind, ids: chosen, engine: form.querySelector('input[name="engine"]:checked')?.value || null,
          deep: form.elements.deep ? form.elements.deep.checked : null, grade: form.elements.grade ? form.elements.grade.checked : null, lang: form.elements.lang?.value || null,
          hear: form.querySelector('input[name="hear"]:checked')?.value || null };
        try {
          localStorage.setItem("fimll:squeeze", JSON.stringify({ ...squeezePref(), ...(form.elements.deep ? { deepSub: form.elements.deep.checked } : {}),
            ...(form.elements.grade ? { gradeSub: form.elements.grade.checked } : {}) }));
        } catch {}
        F().closeModal(); finish(o);
      });
      const obs = new MutationObserver(() => { if (!document.body.contains(form)) { obs.disconnect(); finish(null); } });
      obs.observe(document.body, { childList: true, subtree: true });
    });
  }
  // Ngôn ngữ gốc chọn tay khi làm phụ đề studio (mã ISO gửi cho AI nghe)
  const SRC_LANGS = [["", "Tự nhận"], ["ja", "Tiếng Nhật"], ["ko", "Tiếng Hàn"], ["zh", "Tiếng Trung"], ["en", "Tiếng Anh"], ["th", "Tiếng Thái"],
    ["fr", "Tiếng Pháp"], ["es", "Tiếng Tây Ban Nha"], ["de", "Tiếng Đức"], ["ru", "Tiếng Nga"], ["id", "Tiếng Indonesia"], ["hi", "Tiếng Hindi"],
    ["pt", "Tiếng Bồ Đào Nha"], ["it", "Tiếng Ý"], ["tl", "Tiếng Philippines"], ["pl", "Tiếng Ba Lan"], ["nl", "Tiếng Hà Lan"], ["tr", "Tiếng Thổ Nhĩ Kỳ"],
    ["uk", "Tiếng Ukraina"], ["ar", "Tiếng Ả Rập"], ["ms", "Tiếng Malaysia"], ["vi", "Tiếng Việt"]];
  // Chọn model cho việc AI ở trang duyệt (chấm điểm, nghe lại): model dịch / chấm, cách nghe, ngôn ngữ gốc — nhớ lựa chọn lần trước
  const HEAR_WAYS = [["auto", "Tự động", "Thử lần lượt GPT → OpenAI Whisper → Gemini → Workers AI tới khi nghe ra"],
    ["gpt", "GPT-4o Transcribe", "Mô hình nghe mới của OpenAI: chính xác hơn Whisper, ít bịa lời, tách từng người nói · trả phí (~0,006 USD / phút)", "openai"],
    ["openai", "OpenAI Whisper", "Nghe tốt trong tiếng ồn · trả phí", "openai"],
    ["gemini", "Gemini", "Nghe tốt, miễn phí có giới hạn", "gemini"], ["whisper", "Workers AI Whisper", "Miễn phí (Cloudflare)"]];
  const pickPref = () => { try { return JSON.parse(localStorage.getItem("fimll:aiPick") || "{}"); } catch { return {}; } };
  const hearOrderOf = (way) => (way === "gpt" ? ["gpt"] : way === "openai" ? ["openai"] : way === "gemini" ? ["gemini"] : way === "whisper" ? ["whisper", "raw"] : hearOrder());
  function aiPickDialog({ title, desc = "", engine = true, engineLabel = "Model", hear = false, lang = null, n = 0, note = "", trial = null, avoid = null }) {
    return new Promise(async (resolve) => {
      if (!aiEng) await loadSettings().catch(() => {});
      const pref = pickPref(), engines = aiEng?.engines || [];
      const usable = (e) => !(e.needs && !aiEng[e.needs]);
      // avoid: model vừa lỗi → chọn sẵn model khác dùng được (ưu tiên model đã chọn lần trước, rồi theo thứ tự hay nhất)
      const engPick = engines.find((e) => e.id === pref.engine && usable(e) && e.id !== avoid)?.id
        || (avoid ? engines.find((e) => usable(e) && e.id !== avoid)?.id : aiEng?.studioEngine);
      const wayOk = (w) => !w[3] || aiEng?.[w[3]];
      const wayPick = HEAR_WAYS.find((w) => w[0] === pref.hear && wayOk(w))?.[0] || "auto";
      F().openModal(`
        <form class="form-pad" id="aipick-form">
          <h2>${title}</h2>${desc ? `<p class="muted small">${desc}</p>` : ""}
          ${lang !== null ? `<label class="ai-lang"><span><b>🗣 Ngôn ngữ gốc của phim</b><small class="muted">AI chỉ nghe đúng ngôn ngữ này</small></span>
            <select class="select" name="lang">${SRC_LANGS.filter(([k]) => k).map(([k, l]) => `<option value="${k}"${k === lang ? " selected" : ""}>${l}</option>`).join("")}
              ${lang && !SRC_LANGS.some(([k]) => k === lang) ? `<option value="${esc(lang)}" selected>${esc(lang)}</option>` : ""}</select></label>` : ""}
          ${hear ? `<fieldset class="sq-box ai-eng"><legend>Model nghe lại</legend>${HEAR_WAYS.map((w) => `
            <label class="ai-eng-row${wayOk(w) ? "" : " off"}"><input type="radio" name="hear" value="${w[0]}" ${w[0] === wayPick ? "checked" : ""} ${wayOk(w) ? "" : "disabled"} />
              <span><b>${w[1]}</b><small class="muted">${w[2]}${wayOk(w) ? "" : ` · cần khoá ${KEY_NAMES[w[3]]} (Cài đặt → Phụ đề studio)`}</small></span></label>`).join("")}</fieldset>` : ""}
          ${engine && engines.length ? `<fieldset class="sq-box ai-eng"><legend>${engineLabel}</legend>${engines.map((e) => `
            <label class="ai-eng-row${usable(e) ? "" : " off"}"><input type="radio" name="engine" value="${e.id}" ${e.id === engPick && usable(e) ? "checked" : ""} ${usable(e) ? "" : "disabled"} />
              <span><b>${esc(e.label.split(" · ")[0])}</b><small class="muted">${esc(e.label.split(" · ").slice(1).join(" · "))}${usable(e) ? "" : ` · cần khoá ${KEY_NAMES[e.needs]}`}</small></span></label>`).join("")}</fieldset>` : ""}
          ${note ? `<div class="callout ai-cost"><span>💰 ${note}</span></div>` : ""}
          ${trial !== null ? `<label class="toggle-row slim"><input type="checkbox" name="trial" ${trial ? "checked" : ""} /><span><b>Chạy thử 5 cụm trước</b> — xem AI nghe được gì rồi mới quyết định chạy hết (đỡ tốn tiền nếu model không hợp)</span></label>` : ""}
          ${n ? `<p class="muted small">${n} câu — tiến độ hiện ngay dưới khung Kiểm tra chất lượng, bấm Dừng bất cứ lúc nào (phần đã nghe / đã dịch được giữ lại, không tốn lại).</p>` : ""}
          <div class="btns"><button class="btn btn-red btn-sm">${F().icon("spark")} Bắt đầu</button><button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
        </form>`);
      const form = document.getElementById("aipick-form");
      let done = false;
      const finish = (x) => { if (!done) { done = true; resolve(x); } };
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const o = { engine: form.querySelector('input[name="engine"]:checked')?.value || null, hear: form.querySelector('input[name="hear"]:checked')?.value || null,
          lang: form.elements.lang?.value || null, trial: !!form.elements.trial?.checked };
        try { localStorage.setItem("fimll:aiPick", JSON.stringify({ ...pref, ...(o.engine ? { engine: o.engine } : {}), ...(o.hear ? { hear: o.hear } : {}) })); } catch {}
        F().closeModal(); finish(o);
      });
      const obs = new MutationObserver(() => { if (!document.body.contains(form)) { obs.disconnect(); finish(null); } });
      obs.observe(document.body, { childList: true, subtree: true });
    });
  }
  const engName = (id) => aiEng?.engines?.find((e) => e.id === id)?.label.split(" · ")[0] || id || "";
  const vttCues = (text) => String(text || "").replace(/\r/g, "").split(/\n\n+/).map((b) => {
    const lines = b.split("\n"), k = lines.findIndex((l) => l.includes("-->"));
    if (k < 0) return null;
    const sec = (x) => { const p = x.trim().split(" ")[0].replace(",", ".").split(":").map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };
    const raw = lines.slice(k + 1).join("\n"), fx = /<c\.fx-([a-z]+)((?:\.[a-z]+)*)>/i.exec(raw);
    const [a, z] = lines[k].split("-->"), t = raw.replace(/<[^>]+>/g, "").trim();
    // Hiệu ứng phụ đề: <c.fx-omni.mid>chữ</c> → { fx: "omni", fxPos: "mid" } (chữ giữ trơn để sửa)
    return t ? { s: sec(a), e: sec(z), t, ...(fx ? { fx: fx[1].toLowerCase(), fxPos: fx[2].split(".").find((x) => ["top", "mid", "bot"].includes(x)) || "bot" } : {}) } : null;
  }).filter(Boolean);
  const withFx = (c) => (c.fx ? `<c.fx-${c.fx}.${c.fxPos || "bot"}>${String(c.t).replace(/\n/g, " ")}</c>` : c.t);
  const FX_NAMES = { "": "Thường", omni: "✨ Biến hình (Omnitrix)", ultimate: "✨ Biến hình Ultimate", gold: "✨ Thẻ vàng", impact: "✨ Hét / va chạm" };
  const FX_POS = { bot: "Dưới (như phụ đề)", mid: "Giữa", top: "Trên" };
  // Câu Ben hô biến hình: tên người ngoài hành tinh (có thể kèm "Ultimate"), ngắn, thường có "!"
  const ALIENS = ["humungousaur", "swampfire", "echo echo", "big chill", "chromastone", "spidermonkey", "spider monkey", "goop", "jetray", "brainstorm", "way big",
    "lodestar", "rath", "nanomech", "water hazard", "armodrillo", "terraspin", "nrg", "amphibian", "ampfibian", "fasttrack", "chamalien", "clockwork", "diamondhead",
    "heatblast", "four arms", "xlr8", "upgrade", "ghostfreak", "stinkfly", "ripjaws", "grey matter", "wildmutt", "cannonbolt", "wildvine", "upchuck", "ditto", "eye guy",
    "alien x", "jury rigg", "eatle", "shocksquatch", "feedback", "bloxx", "gravattack", "crashhopper", "ball weevil", "kickin hawk", "atomix", "gutrot", "whampire",
    "toepick", "astrodactyl", "bullfrag", "juryrigg", "snare-oh", "frankenstrike", "blitzwolfer", "benwolf", "benmummy", "benvicktor", "buzzshock", "arctiguana", "spitter"];
  const isTransform = (t) => {
    const x = String(t).toLowerCase().replace(/[!.…?,"“”]/g, " ").replace(/\s+/g, " ").trim();
    if (x.length > 32) return false;
    const name = x.replace(/^(ultimate|tối thượng)\s+/, "");
    return ALIENS.some((a) => name === a || name === a.replace(/ /g, "")) || /^(it'?s hero time|đến giờ làm anh hùng( rồi)?)$/.test(x);
  };
  // Gọi AI có thử lại (mạng chập chờn / AI bận); hết lượt AI hoặc lỗi dữ liệu thì dừng ngay
  // timeout (ms): AI không trả lời kịp → huỷ yêu cầu, báo lỗi 504 để thử lại (không treo mãi)
  // signal: huỷ việc (bấm Huỷ) → thôi chờ ngay, không thử lại
  // Mã của tab này (giữ qua tải lại trang): máy chủ chặn 2 tab cùng làm một bản phụ đề
  const tabId = () => { try { let t = sessionStorage.getItem("fimll:tab"); if (!t) sessionStorage.setItem("fimll:tab", (t = Math.random().toString(36).slice(2, 12))); return t; } catch { return ""; } };
  const postRetry = async (path, body, method, { timeout = 0, signal = null } = {}) => {
    const cancelled = () => Object.assign(new Error("Đã huỷ"), { cancelled: true });
    for (let attempt = 0; ; attempt++) {
      if (signal?.aborted) throw cancelled();
      const ac = timeout || signal ? new AbortController() : null, tm = timeout && setTimeout(() => ac.abort(), timeout);
      const onCancel = () => ac?.abort();
      signal?.addEventListener("abort", onCancel, { once: true });
      try {
        return await api(path, { method: method || "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(packSubs(path, body ?? {})), ...(ac ? { signal: ac.signal } : {}) })
          .catch((e) => { throw e?.name !== "AbortError" ? e : signal?.aborted ? cancelled() : Object.assign(new Error(`AI không trả lời sau ${Math.round(timeout / 1000)} giây`), { status: 504 }); });
      } catch (e) {
        if (e.cancelled || e.quota || attempt >= 2 || [400, 402, 403, 404, 409, 413, 422].includes(e.status)) throw e;
        await new Promise((res) => setTimeout(res, 3000 * (attempt + 1)));
      } finally { clearTimeout(tm); signal?.removeEventListener("abort", onCancel); }
    }
  };
  const getText = async (url) => { const r = await fetch(url, { credentials: "same-origin" }); if (!r.ok) throw new Error("Không tải được phụ đề"); return r.text(); };
  function pumpAi() {
    if (aiBusy) return;
    const job = queue.find((j) => (j.ai || j.adscan) && !j.error && !j.cancelled && !j.begun);
    if (!job) return;
    job.begun = aiBusy = true;
    (job.adscan ? runAdScan(job) : runAi(job)).finally(() => { aiBusy = false; pumpAi(); });
  }
  async function runAi(job) {
    keepAwake();
    const remove = () => { const i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1); paintUploads(); keepAwake(); };
    const v = videos.find((x) => x.id === job.aiFor);
    let st = null;
    // Huỷ / lỗi: một tín hiệu chung cho mọi bước (nghe, dịch, đọc lại) → thôi chờ AI ngay
    job.abort = new AbortController();
    // Lưu tiến độ lên Kho sub (gộp: tối đa ~1 lần / 4 giây, trừ khi bắt buộc). Việc đã dừng (lỗi / huỷ) không lưu nữa
    // — đoạn nghe về muộn không ghi đè trạng thái "tạm dừng" hay tiến độ của lượt Làm tiếp mới
    let lastSave = 0;
    const save = async (force = false, extra = {}) => {
      if (job.dead && !extra.status) return;
      if (!job.subId || (!force && Date.now() - lastSave < 4000)) return;
      lastSave = Date.now();
      await post(`/api/subs/${job.subId}/state`, { state: st, pct: job.pct, lang: st.lang, ...extra }, "PUT").catch(() => {});
    };
    const step = (txt, pct) => { if (pct != null) job.pct = Math.max(job.pct || 0, Math.min(99, pct)); job.state = txt; paintUploads(); };
    const stop = () => { if (job.cancelled) throw Object.assign(new Error("Đã huỷ"), { cancelled: true }); };
    try {
      const open = await post("/api/subs", { video: job.aiFor, kind: job.kind, best: job.best, tab: tabId() });
      job.subId = open.id;
      if (open.resumed) job.best = open.best;
      st = open.state || { phase: job.kind === "studio" ? "listen" : "load", until: 0, src: [], old: null, bible: null, out: [], lang: null };
      job.pct = open.state ? open.pct || 0 : 0;
      // Model dịch được lưu cùng tiến độ; bấm "Làm tiếp" và chọn model khác (vd hết lượt Gemini) → dùng model mới chọn
      if (job.engine) st.engine = job.engine;
      if (job.hear) st.hear = job.hear; // model nghe đã chọn (auto | openai | gemini | whisper), nhớ cùng tiến độ
      if (job.deep != null) st.deep = job.deep; // nghe chuyên sâu: nhớ cùng tiến độ (Làm tiếp vẫn nghe kỹ)
      if (job.grade != null) st.grade = job.grade; // AI tự chấm bản dịch khi xong
      if (job.lang && !open.state) st.lang = job.lang; // ngôn ngữ gốc chọn tay: nghe cả phim đúng ngôn ngữ này
      // Gọi AI dịch: model có giới hạn lượt (Gemini / Claude) hết lượt giữa chừng → tự chuyển sang DeepSeek (Workers AI) và dịch tiếp
      // Mỗi lượt AI tối đa 3 phút (thử lại 2 lần); trong lúc chờ, nhãn tiến độ đếm giây để biết vẫn đang chạy
      const AI_WAIT = 180_000;
      const aiPost = async (path, body) => {
        const base = job.state, t0 = Date.now();
        const tick = setInterval(() => { const s = Math.round((Date.now() - t0) / 1000); if (s >= 10) { job.state = `${base} · AI đang trả lời ${s}s`; paintUploads(); } }, 5000);
        try { return await aiPostOnce(path, body); } finally { clearInterval(tick); job.state = base; }
      };
      // Model đã chọn (vd Claude) không chạy được (khoá sai, hết tiền, hết lượt, lỗi, từ chối) → dừng lại hỏi chọn model khác để dịch tiếp;
      // bấm Huỷ thì tạm dừng, phần đã làm nằm trong Kho sub
      const aiPostOnce = async (path, body) => {
        for (;;) {
          try { return await postRetry(path, { ...body, engine: st.engine }, "POST", { timeout: AI_WAIT, signal: job.abort.signal }); } catch (e) {
            if (e.cancelled || job.cancelled || job.abort.signal.aborted || !st.engine || job.noAsk) throw e;
            const from = engName(st.engine) || "Model đang dùng";
            const pick = await aiPickDialog({ title: `⚠️ ${esc(from)} không chạy được`, desc: `${esc(job.title)}: ${esc(e.message || "lỗi")}. Chọn model khác để dịch tiếp — phần đã làm giữ nguyên.`,
              engineLabel: "Dịch tiếp bằng", avoid: st.engine });
            if (!pick?.engine || job.cancelled) { job.noAsk = true; throw e; }
            st.engine = pick.engine;
            F().toast(`Dịch tiếp bằng ${engName(st.engine)}`);
            await save(true).catch(() => {});
          }
        }
      };
      // phần thanh tiến độ: nghe 0–40%, hồ sơ 40–43%, dịch 43–100% (có chấm điểm: dịch tới 95%, chấm 95–100%)
      const W = { listen: 40, translate: st.grade ? 52 : 57, grade: 5 };
      // ---- Bước 1: nghe lời thoại (chỉ khi làm từ đầu); lưu sau mỗi đoạn liền mạch ----
      if (st.phase === "listen") {
        const A = await import(new URL("js/aisub.js", document.baseURI).href);
        const done = new Map(); let nextN = 0;
        // Claude / ChatGPT không nghe được tiếng → đã chọn model trả phí mà có khoá OpenAI thì nghe bằng OpenAI Whisper
        // (không phụ thuộc lượt miễn phí của Workers AI / Gemini); máy chủ vẫn tự dùng OpenAI khi các model miễn phí hết lượt
        // Tự động: OpenAI → Gemini → Workers AI (máy chủ tự chuyển model nghe khác khi lỗi / hết lượt)
        const way = st.hear && st.hear !== "auto" ? st.hear : aiEng?.openai ? "openai" : aiEng?.gemini ? "gemini" : "whisper";
        const hear = way === "whisper" ? null : way;
        step(st.until ? `Phụ đề studio · nghe tiếp từ ${clock(st.until)}…` : "Phụ đề studio · đọc tiếng phim…");
        const res = await A.generate({
          url: job.src, signal: job.abort.signal, startAt: st.until || 0, lang: st.lang || undefined, deep: !!st.deep, hear,
          send: (chunk, o) => post("/api/ai/transcribe", { id: job.aiFor, ...chunk, translate: false }, "POST", o),
          onChunk: (c) => {
            if (job.dead) return;
            done.set(c.n, c);
            if (c.lang && !st.lang && c.cues.length) st.lang = c.lang;
            while (done.has(nextN)) { const x = done.get(nextN); done.delete(nextN); nextN++; st.src.push(...x.cues.map((q) => ({ s: q.s, e: q.e, t: q.src || q.t }))); st.until = x.end; }
            save();
          },
          onProgress: ({ pct, left }) => step(`Phụ đề studio · nghe lời thoại ${pct.toFixed(0)}%` + (left != null && pct > 3 ? ` · còn ${fmtDur(left) || "vài giây"}` : ""), (pct * W.listen) / 100),
        });
        st.lang ||= res.lang;
        if (!st.src.length) throw new Error("Không nghe được lời thoại nào trong phim");
        st.phase = st.deep ? "gaps" : /^vi/.test(st.lang || "") ? "done" : "bible";
        await save(true);
      }
      // ---- Bước 1b (nghe chuyên sâu): dò chỗ có tiếng người mà chưa có phụ đề → nghe lại riêng từng chỗ (ưu tiên Gemini) ----
      if (st.phase === "gaps") {
        stop();
        step("Phụ đề studio · dò chỗ có tiếng người bị sót…", W.listen);
        const [S, A] = await Promise.all([import(new URL("js/subsync.js", document.baseURI).href), import(new URL("js/aisub.js", document.baseURI).href)]);
        const vad = await S.speechMap(job.src, { signal: job.abort.signal, onProgress: (p) => step(`Phụ đề studio · dò chỗ bị sót ${Math.round(p)}%`, W.listen) });
        job.vad = vad; // giữ lại: làm xong tự căn khớp tiếng
        const ranges = speechGaps(st.src, vad);
        let found = 0;
        if (ranges.length) {
          const extra = await A.transcribeRanges({ url: job.src, ranges, lang: st.lang || undefined, signal: job.abort.signal, order: hearOrder(), sendBin: hearBin(job.aiFor), hint: hearHint(v, st.src.map((c) => c.t)),
            send: (chunk, o) => post("/api/ai/transcribe", { id: job.aiFor, ...chunk, translate: false }, "POST", o),
            onProgress: (p) => step(`Phụ đề studio · nghe lại ${ranges.length} chỗ bị sót ${Math.round(p)}%`, W.listen) });
          // Chỉ nhận câu mới không trùng câu đã có
          for (const q of extra) {
            const t = String(q.src || q.t || "").trim();
            if (!t || st.src.some((c) => q.s < c.e - 0.15 && q.e > c.s + 0.15)) continue;
            st.src.push({ s: q.s, e: Math.max(q.e, q.s + 0.8), t }); found++;
          }
          st.src.sort((a, b) => a.s - b.s);
        }
        st.gapsFound = found;
        st.phase = /^vi/.test(st.lang || "") ? "done" : "bible";
        await save(true);
        if (found) F().toast(`Nghe chuyên sâu: bắt thêm ${found} câu bị sót`);
      }
      // ---- Dịch lại / nâng cấp: lấy lời gốc hoặc phụ đề Việt có sẵn ----
      if (st.phase === "load") {
        if (job.kind === "retr") {
          st.src = vttCues(await getText(v.aiSub.src)); st.lang = v.aiSub.lang;
        } else {
          const cur = vttCues(await getText(v.subtitle || v.aiSub?.url));
          st.src = cur.map((c) => ({ s: c.s, e: c.e, t: c.t })); st.old = cur.map((c) => c.t); st.lang = "vi";
        }
        if (!st.src.length) throw new Error("Phim chưa có phụ đề / lời gốc để làm");
        st.phase = "bible"; await save(true);
      }
      const lines = st.src.map((c) => c.t);
      const name = job.kind === "upgrade" ? "Nâng cấp phụ đề" : "Phụ đề studio";
      // ---- Bước 2: hồ sơ phim (nhân vật, xưng hô, thuật ngữ) ----
      if (st.phase === "bible") {
        stop();
        step(`${name} · đọc cả phim để nắm nhân vật, xưng hô, thuật ngữ…`, W.listen + 1);
        st.bible = (await aiPost("/api/ai/bible", { id: job.aiFor, lang: st.lang, lines, engine: st.engine })).bible;
        st.phase = "translate"; await save(true);
      }
      // ---- Bước 3: dịch nháp + biên tập soát lại (hoặc biên tập phụ đề Việt có sẵn), lưu sau mỗi lô 30 câu ----
      if (st.phase === "translate") {
        const B = 30;
        for (let i = st.out.length; i < lines.length; i += B) {
          stop();
          const part = lines.slice(i, i + B), ctx = { id: job.aiFor, lang: st.lang, bible: st.bible, engine: st.engine, before: st.out.slice(-10), after: lines.slice(i + B, i + B + 4) };
          const pct = (k) => W.listen + 3 + ((i + part.length * k) / lines.length) * W.translate * (job.best !== false ? 0.8 : 1);
          let fin;
          if (job.kind === "upgrade") {
            step(`${name} · biên tập ${i + part.length}/${lines.length} câu`, pct(1));
            fin = (await aiPost("/api/ai/studio", { ...ctx, step: "upgrade", lines: part })).lines;
          } else {
            step(`${name} · dịch ${i + part.length}/${lines.length} câu`, pct(0.5));
            // AI trả thiếu / thừa câu (máy chủ giữ nguyên tiếng gốc, báo fallback) → chia đôi lô dịch lại; lô nhỏ vẫn lệch → dịch câu đơn giản
            const draftOf = async (pp, before) => {
              const r = await aiPost("/api/ai/studio", { ...ctx, before, lines: pp });
              if (!r.fallback) return r.lines;
              if (pp.length > 6) { const h = Math.ceil(pp.length / 2), a = await draftOf(pp.slice(0, h), before); return [...a, ...(await draftOf(pp.slice(h), [...before, ...a].slice(-10)))]; }
              const t = await postRetry("/api/ai/translate", { id: job.aiFor, lines: pp, context: before, lang: st.lang || "" }, "POST", { timeout: AI_WAIT, signal: job.abort.signal }).catch(() => null);
              return t?.lines?.length === pp.length ? t.lines : r.lines;
            };
            const draftLines = await draftOf(part, ctx.before);
            fin = draftLines;
            if (job.best !== false) {
              stop();
              step(`${name} · biên tập soát lại ${i + part.length}/${lines.length} câu`, pct(1));
              // Biên tập là bước làm đẹp: AI từ chối (vd phim 18+) / không trả lời → giữ bản nháp, đi tiếp
              try {
                const p = await aiPost("/api/ai/studio", { ...ctx, step: "polish", lines: part, draft: draftLines });
                if (p.lines?.length === part.length) fin = p.lines;
              } catch (e) {
                if (e.quota || e.cancelled || job.cancelled) throw e;
                job.revSkip = (job.revSkip || 0) + 1;
              }
            }
          }
          st.out.push(...fin);
          await save(true);
        }
        st.phase = job.best !== false ? "review" : st.grade ? "grade" : "done";
        st.rev = [];
        await save(true);
      }
      // ---- Bước 4 (bản chất lượng cao): tổng biên tập đọc lại liền từng đoạn 40 câu → thống nhất xưng hô, tên, giọng nhân vật giữa các lô ----
      if (st.phase === "review") {
        const R = 40;
        st.rev ||= [];
        for (let i = st.rev.length; i < st.out.length; i += R) {
          stop();
          step(`${name} · đọc lại toàn phim ${Math.min(i + R, st.out.length)}/${st.out.length} câu`, W.listen + 3 + W.translate * (0.8 + (0.2 * (i + R)) / st.out.length));
          const vi = st.out.slice(i, i + R);
          // Đọc lại chỉ là bước làm đẹp: đoạn nào AI từ chối (vd phim 18+) / không trả lời → giữ bản dịch, đi tiếp (không dừng cả bộ)
          let r = null;
          try {
            r = await aiPost("/api/ai/studio", { id: job.aiFor, lang: st.lang, bible: st.bible, engine: st.engine, step: "review", before: st.rev.slice(-8),
              vi, lines: job.kind === "upgrade" ? [] : lines.slice(i, i + R) });
          } catch (e) {
            if (e.quota || e.cancelled || job.cancelled) throw e;
            job.revSkip = (job.revSkip || 0) + 1;
          }
          st.rev.push(...(r?.lines?.length === vi.length ? r.lines : vi));
          await save(true);
        }
        st.out = st.rev; st.rev = null;
        st.phase = st.grade ? "grade" : "done";
      }
      // ---- Bước 5: AI tự chấm bản dịch như giám khảo: điểm /10 + câu nghi lỗi (lý do, câu sửa đề xuất) — chỉ để xem khi duyệt, không tự sửa ----
      if (st.phase === "grade") {
        const G = 40, q = (st.qa ||= { sum: 0, n: 0, skip: 0, pos: 0, issues: [] });
        for (let i = q.pos; i < st.out.length; i += G) {
          stop();
          step(`${name} · AI tự chấm bản dịch ${Math.min(i + G, st.out.length)}/${st.out.length} câu`, W.listen + 3 + W.translate + (W.grade * i) / st.out.length);
          const vi = st.out.slice(i, i + G);
          try {
            const r = await aiPost("/api/ai/studio", { id: job.aiFor, lang: st.lang, bible: st.bible, engine: st.engine, step: "grade", before: st.out.slice(Math.max(0, i - 4), i),
              vi, lines: job.kind === "upgrade" ? [] : lines.slice(i, i + G) });
            q.sum += r.score * vi.length; q.n += vi.length;
            for (const x of r.issues || []) { const k = i + x.i; if (st.src[k]) q.issues.push({ s: st.src[k].s, t: st.out[k], kind: x.kind, note: x.note, fix: x.fix }); }
          } catch (e) {
            if (e.cancelled || job.cancelled) throw e;
            // Hết lượt AI lúc chấm: bản dịch đã xong → vẫn gửi vào Kho sub, phần chưa chấm thì chấm lại ở trang duyệt
            if (e.quota) { q.skip += Math.ceil((st.out.length - i) / G); break; }
            q.skip++;
          }
          q.pos = i + G;
          await save(true);
        }
        st.phase = "done";
      }
      // ---- Bước cuối: canh giờ, gửi vào Kho sub chờ duyệt ----
      stop();
      step(`${name} · canh giờ & lưu vào Kho sub…`, 99);
      const out = st.out.length === st.src.length ? st.out : st.src.map((c) => c.t);
      let cues = splitCues(st.src.map((c, k) => ({ s: c.s, e: c.e, t: out[k] || c.t, src: job.kind === "upgrade" ? undefined : c.t, old: st.old?.[k] })));
      // Nghe chuyên sâu: tự căn khớp tiếng luôn (bản đồ tiếng nói đã dò ở bước nghe lại; làm tiếp sau khi tải lại trang thì bỏ qua)
      if (job.vad) {
        try { const S = await import(new URL("js/subsync.js", document.baseURI).href); cues = S.align(cues, job.vad).cues; } catch {}
        job.vad = null;
      }
      cues = fitTiming(cues);
      const q = st.qa?.n ? st.qa : null;
      const qa = q && { score: q.sum / q.n, n: q.n, skip: q.skip, issues: q.issues, engine: st.engine };
      const r = await postRetry(`/api/subs/${job.subId}/result`, { cues, lang: job.kind === "upgrade" ? null : st.lang, qa }, "PUT");
      remove();
      subsBadge = null; emit();
      F().toast(`“${job.title}”: ${r.lines} câu đã vào Kho sub — chờ duyệt${qa ? ` · AI chấm ${(Math.round(qa.score * 10) / 10).toFixed(1).replace(".", ",")}/10${qa.issues.length ? `, ${qa.issues.length} câu nghi lỗi` : ""}` : ""}`
        + `${job.revSkip ? ` (${job.revSkip} đoạn AI không biên tập / đọc lại được — giữ bản dịch)` : ""}`);
    } catch (e) {
      // Hết lượt AI / lỗi / huỷ: phần đã làm vẫn nằm trong Kho sub; dừng hẳn các đoạn còn đang chờ AI
      job.dead = true;
      job.abort?.abort();
      const paused = e.cancelled || job.cancelled;
      // Hết lượt: nói rõ hết lượt ở đâu (Workers AI / Gemini) theo thông báo của máy chủ
      if (job.subId && st) await save(true, { status: "paused", note: e.quota ? String(e.message || "Hết lượt AI").slice(0, 200) : paused ? "Đã dừng" : String(e.message || "Lỗi").slice(0, 200) });
      if (paused) return remove();
      job.error = true;
      job.state = (e.quota ? "Tạm dừng — hết lượt. Đã lưu " : "Lỗi — đã lưu ") + `${Math.round(job.pct || 0)}% vào Kho sub, bấm Làm tiếp ở đó: ${e.message}`;
      paintUploads();
      if (e.quota) F().toast(e.message, { error: true });
    } finally { job.abort = null; keepAwake(); }
  }
  // Canh giờ kiểu phụ đề rạp: đủ thời gian đọc (~15 ký tự / giây, 1–7 giây), không chồng câu sau; câu dài ngắt 2 dòng ở chỗ tự nhiên
  // Nghe chuyên sâu: khoảng có tiếng người (theo bản đồ tiếng nói) ≥ 0,6 giây mà không có câu phụ đề nào → [{ s, e }] để nghe lại
  function speechGaps(cues, { map, fps }) {
    const covered = (t) => cues.some((c) => t >= c.s - 0.3 && t <= c.e + 0.3);
    const raw = [];
    for (let i = 0; i < map.length;) {
      if (!map[i]) { i++; continue; }
      let j = i; while (j < map.length && map[j]) j++;
      const s = i / fps, e = j / fps;
      if (e - s >= 0.6) {
        // bỏ phần đã có phụ đề, giữ phần hở
        let a = null;
        for (let t = s; t <= e; t += 0.1) { const c = covered(t); if (!c && a == null) a = t; if ((c || t + 0.1 > e) && a != null) { if ((c ? t : e) - a >= 0.6) raw.push({ s: a, e: c ? t : e }); a = null; } }
      }
      i = j;
    }
    // gộp chỗ gần nhau, đệm 0,5 giây hai đầu, mỗi khoảng ≤ 14 giây (khoảng dài hơn cắt nhỏ), tối đa 80 khoảng (ưu tiên khoảng dài)
    const merged = [];
    for (const r0 of raw) for (let a = r0.s; a < r0.e - 0.3; a += 14) {
      const r = { s: a, e: Math.min(r0.e, a + 14) }, l = merged[merged.length - 1];
      if (l && r.s - l.e < 1.2 && r.e - l.s <= 14) l.e = r.e; else merged.push(r);
    }
    return merged.map((r) => ({ s: Math.max(0, r.s - 0.5), e: r.e + 0.5 })).sort((a, b) => (b.e - b.s) - (a.e - a.s)).slice(0, 80).sort((a, b) => a.s - b.s);
  }
  // Câu bị thiếu: lời AI nghe được (heard) / nghe lại riêng các chỗ có tiếng người mà phụ đề trống → dịch sang tiếng Việt → chèn vào
  // cues: phụ đề hiện tại; trả { cues (đã chèn), added: [{ s, t }] }
  // Thứ tự "đôi tai": khoá trả phí OpenAI (nghe tốt nhất trong tiếng ồn) → Gemini → Workers AI (giọng đã làm rõ) → Workers AI (âm thanh gốc, khung rộng)
  const hearOrder = () => [...(aiEng?.openai ? ["gpt", "openai"] : []), ...(aiEng?.gemini ? ["gemini"] : []), "whisper", "raw"];
  // Từ vựng gợi ý cho AI nghe: tên riêng trong lời gốc / phụ đề + tên dạng biến hình (phim Ben 10)
  function hearHint(v, texts = []) {
    const names = new Map();
    for (const t of texts) for (const w of String(t).replace(/<[^>]+>/g, "").match(/\b[A-Z][a-zA-Z'-]{2,}\b/g) || []) names.set(w, (names.get(w) || 0) + 1);
    const top = [...names].filter(([w, n]) => n >= 2 && !/^(The|And|But|What|That|This|You|Your|Yeah|Okay|Well|Now|Just|Hey|Come|Let|Don't|I'm|It's)$/.test(w))
      .sort((a, b) => b[1] - a[1]).slice(0, 30).map(([w]) => w);
    const series = String(v?.series || v?.title || "");
    const extra = /ben\s*10/i.test(series) ? ["Ben", "Gwen", "Kevin", "Omnitrix", "Ultimatrix", "Plumbers", "Humungousaur", "Spidermonkey", "Swampfire", "Echo Echo", "Big Chill",
      "Jetray", "Goop", "Brainstorm", "Chromastone", "Way Big", "Rath", "Armodrillo", "Water Hazard", "Nanomech", "Lodestar", "Terraspin", "NRG", "Ultimate"] : [];
    return [...new Set([...extra, ...top])].join(", ").slice(0, 500);
  }
  // Câu "ảo" Whisper hay bịa khi chỉ có nhạc / im lặng → không bao giờ thêm vào phụ đề
  const HALLU = /(subtitles? by|captions? by|transcribed by|transcript(ion)? by|amara\.org|castingwords|rev\.com|satsang|mooji|ghiền mì gõ|字幕|請不吝點贊|ご視聴ありがとう|продолжение следует|sous-titr|mbc 뉴스|untertitel|subscribe to (my|our|the) channel|like and subscribe|đăng k[ýí] kênh|www\.\S|\b[a-z0-9-]+\.(com|net|org|vn)\b|©|♪|♫|^\W*((please )?subscribe|don't forget to subscribe|please like|thank(s| you)( so much)? for (watching|listening)|(we'll|we will) be right back|stay tuned|see you (in the )?next (video|time)|bye[- ]bye|thank you( (very|so) much)?|cảm ơn các bạn đã (theo dõi|xem)( video)?|hẹn gặp lại các bạn( trong video sau)?|music|applause|laughter|silence|nhạc|tiếng nhạc)\W*$)/i;
  // Có tiếng người thật trong [s, e] (theo bản đồ tiếng nói) ít nhất 35% thời gian
  const voiced = (vad, s, e) => { if (!vad) return true; let k = 0, n = 0; for (let t = s; t < e; t += 1 / vad.fps) { n++; if (vad.map[Math.round(t * vad.fps)]) k++; } return n && k / n >= 0.35; };
  // Mảnh vụn (1 chữ thường như "of", "the"…) — dịch ra thành "của" vô nghĩa; giữ tiếng hô / tên riêng ("Ben!", "Spidermonkey")
  const fragment = (t) => { const w = t.split(/\s+/).filter(Boolean); return w.length < 2 && !(/[!?]$/.test(t) && t.length >= 4) && !/^\p{Lu}\p{L}{3,}/u.test(t); };
  const toks = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/<[^>]+>/g, " ").split(/[^\p{L}\p{N}']+/u).filter((w) => w.length > 1);
  async function fillMissing({ v, cues, vad, heard = [], lang, srcCues = [], onProgress }) {
    const A = await import(new URL("js/aisub.js", document.baseURI).href);
    const free = (q, list) => !list.some((c) => q.s < c.e - 0.2 && q.e > c.s + 0.2);
    // Trùng lời gốc của câu bên cạnh (±6 giây) → chỉ là đoạn sau / trước của câu đã có (giờ câu cũ hơi ngắn), không phải câu thiếu
    const dup = (t, q) => {
      const a = toks(t);
      if (a.length < 2) return false; // tiếng hô 1 chữ ("Ben!") không xét trùng
      const near = new Set([...srcCues, ...cues].filter((c) => c.e > q.s - 6 && c.s < q.e + 6).flatMap((c) => toks(c.src || c.t)));
      return a.filter((w) => near.has(w)).length / a.length >= 0.6;
    };
    const ok = (q) => { const t = String(q.src || q.t || "").trim(); return t && !HALLU.test(t) && !fragment(t) && !dup(t, q) && voiced(vad, q.s, q.e); };
    let found = heard.filter((q) => ok(q) && free(q, cues)).map((q) => ({ s: q.s, e: q.e, src: String(q.src || q.t).trim() }));
    // Chỗ có tiếng người mà cả phụ đề lẫn lời AI vừa nghe đều trống → nghe lại riêng từng chỗ (Gemini nếu có, giọng đã làm rõ)
    if (vad) {
      const known = [...cues, ...found];
      const ranges = speechGaps(known, vad);
      if (ranges.length) {
        const extra = await A.transcribeRanges({ url: new URL(v.video, location.href).href, ranges, lang, order: hearOrder(), sendBin: hearBin(v.id), hint: hearHint(v, cues.map((c) => c.src || c.t)),
          send: (chunk, o) => post("/api/ai/transcribe", { id: v.id, ...chunk, translate: false }, "POST", o), onProgress: (p) => onProgress?.(`Nghe lại ${ranges.length} chỗ thiếu (nhiều lớp)… ${Math.round(p)}%`) });
        for (const q of extra) { const t = String(q.src || q.t || "").trim(); if (ok(q) && free(q, [...cues, ...found])) found.push({ s: q.s, e: Math.max(q.e, q.s + 0.8), src: t }); }
        // Chắc chắn có người nói (≥ 0,8 giây) mà mọi cách đều không nghe ra → vẫn đặt câu "[không nghe rõ]" để điền tay, không bỏ trống
        for (const r of extra.unheard || []) {
          const s = r.s + 0.5, e = r.e - 0.5;
          if (e - s >= 0.8 && free({ s, e }, [...cues, ...found])) found.push({ s, e, src: "", blank: true });
        }
      }
    }
    if (!found.length) return { cues, added: [] };
    found.sort((a, b) => a.s - b.s);
    // Dịch theo lô, kèm câu phụ đề ngay trước làm ngữ cảnh; tiếng Việt sẵn thì giữ nguyên
    const vi = /^vi/.test(lang || "");
    for (let i = 0; i < found.length; i += 25) {
      onProgress?.(`Dịch ${Math.min(i + 25, found.length)} / ${found.length} câu bị thiếu…`);
      const part = found.slice(i, i + 25);
      part.filter((q) => q.blank).forEach((q) => { q.t = BLANK; });
      const todo = part.filter((q) => !q.blank);
      if (!todo.length) continue;
      if (vi) { todo.forEach((q) => { q.t = q.src; }); continue; }
      const before = cues.filter((c) => c.s < todo[0].s).slice(-5).map((c) => String(c.t).replace(/<[^>]+>/g, ""));
      const r = await postRetry("/api/ai/translate", { id: v.id, lines: todo.map((q) => q.src), context: before, lang: lang || "" }).catch(() => null);
      todo.forEach((q, k) => { q.t = r?.lines?.[k] || q.src; });
    }
    const all = [...cues, ...found.map((q) => ({ s: +q.s.toFixed(3), e: +q.e.toFixed(3), t: q.t }))].sort((a, b) => a.s - b.s);
    return { cues: all, added: found.map((q) => ({ s: q.s, t: q.t, src: q.src || "" })) };
  }
  const addedKey = (sid) => "fimll:subAdded:" + sid;
  // Trong lúc AI làm việc dài (căn chuyên sâu, nghe lại chỗ thiếu) khoá các ô sửa — chữ gõ lúc đó sẽ bị kết quả ghi đè
  const lockEdit = (page, on) => {
    page?.classList.toggle("ai-busy", on);
    page?.querySelectorAll(".sub-line textarea").forEach((t) => { t.readOnly = on; });
  };
  const BLANK = "[không nghe rõ]";

  // Hoàn tác thao tác tự động (chia câu, căn giờ, dời cả bộ): giữ bản ngay trước đó trên máy này
  const undoKey = (sid) => "fimll:subUndo:" + sid;
  const undoOf = (sid) => { try { return JSON.parse(sessionStorage.getItem(undoKey(sid)) || "null"); } catch { return null; } };
  const keepUndo = (sid, cues) => { try { sessionStorage.setItem(undoKey(sid), JSON.stringify(cues)); } catch {} };

  // ---------- Kiểm tra chất lượng phụ đề ----------
  // Đọc không kịp (> 21 ký tự / giây), quá 2 dòng, quá ngắn, chồng giờ, câu lặp, còn tiếng Anh chưa dịch, tên riêng viết lệch nhau
  const EN_WORDS = /\b(the|you|your|and|what|that|this|is|are|was|were|i'm|it's|don't|can't|we|they|have|with|for|not|just|get|got|go|know|right|yeah|okay|hey)\b/gi;
  function levenshtein(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  // Lời gốc lệch ngôn ngữ của phim (AI nghe nhầm đoạn ồn / có nhạc thành tiếng Nga, Bồ Đào Nha…): so theo hệ chữ → vị trí câu lệch
  const SCRIPT_RE = [["cjk", /[\u3040-\u30ff\u4e00-\u9fff]/], ["hangul", /[\uac00-\ud7af]/], ["cyr", /[\u0400-\u04ff]/], ["thai", /[\u0e00-\u0e7f]/],
    ["arab", /[\u0600-\u06ff]/], ["deva", /[\u0900-\u097f]/], ["latin", /[a-z]/i]];
  const LANG_SCRIPT = { ja: "cjk", zh: "cjk", ko: "hangul", ru: "cyr", uk: "cyr", th: "thai", ar: "arab", hi: "deva" };
  const scriptOf = (t) => SCRIPT_RE.find(([, re]) => re.test(t))?.[0] || null;
  const accented = /[À-ÖØ-öø-ÿĀ-ž]/; // chữ Latin có dấu kiểu châu Âu (veículo, Dziękuję)
  // Phim nói tiếng dùng chữ Latin: nhận ngôn ngữ từng câu theo từ hay gặp + chữ cái riêng của từng tiếng (đủ chắc mới kết luận)
  const LATIN_LANGS = {
    en: ["the you and is are i i'm it's to that what this was have not don't can just we be my me your for of he she they", null],
    fr: ["le la les et est je tu vous nous pas que qui une un des ce c'est il elle mais pour avec sur dans moi toi oui merci", /[èêëàâçœùûî]/i],
    es: ["el la los las y es yo tú que no un una de por para con pero qué está muy eso esto aquí sí gracias", /[ñ¿¡]/i],
    pt: ["o os as e é eu você não que um uma do da em para com mas isso está muito obrigado aqui sim", /[ãõ]/i],
    de: ["der die das und ist ich du nicht ein eine zu mit was es wir sie aber auch ja danke", /[äöüß]/i],
    it: ["il lo gli e è io tu non che un una di per con ma cosa sono questo grazie sì", null],
    pl: ["nie to jest ja ty się że co na w z do jak tak ale dziękuję", /[ąęłńśźżć]/i],
    id: ["aku kamu saya tidak yang ini itu ada dan di ke apa dia kita mereka sudah", null],
    nl: ["het een en is ik je niet dat wat van op met maar", null],
    tl: ["ang ng mga sa ako ka hindi ito na siya kami tayo po", null],
  };
  const LATIN_SETS = Object.entries(LATIN_LANGS).map(([k, [w, re]]) => [k, new Set(w.split(" ")), re]);
  function latinLang(t) {
    const words = String(t).toLowerCase().match(/[\p{L}']+/gu) || [];
    const sc = LATIN_SETS.map(([k, set, re]) => [k, words.filter((w) => set.has(w)).length + (re?.test(t) ? 2 : 0)]).sort((a, b) => b[1] - a[1]);
    return sc[0][1] >= 2 && sc[0][1] > sc[1][1] ? sc[0][0] : null;
  }
  const LOANS = /^(ok|okay|hi|bye|no|yes|oh|ah|eh|uh|um|hm+|wow|hey)[.!?…]*$/i;
  // → { want: hệ chữ của phim, film: mã ngôn ngữ (phim chữ Latin), idx: vị trí câu lệch }
  // forced: ngôn ngữ phim người duyệt đã chọn (chắc chắn) — có thì theo đúng ngôn ngữ đó, không tự đoán
  function offLang(texts, lang, forced = "") {
    const groups = texts.map((t) => (t && /\p{L}|\d/u.test(t) ? scriptOf(t) || "digit" : null)), count = {};
    for (const g of groups) if (g && g !== "digit") count[g] = (count[g] || 0) + 1;
    const code = String(lang || "").slice(0, 2);
    // Tự đoán: AI hay nghe nhầm tiếng Nhật / Hàn / Trung… thành chữ Latin (Ba Lan, Anh, Bồ Đào Nha…) nhưng gần như không nghe tiếng châu Âu
    // thành chữ Nhật → hệ chữ không phải Latin chiếm từ 20% câu trở lên là ngôn ngữ phim; còn lại theo số đông (mã đã lưu có thể sai)
    const total = Object.values(count).reduce((a, b) => a + b, 0);
    const nonLatin = Object.entries(count).filter(([g]) => g !== "latin").sort((a, b) => b[1] - a[1])[0];
    const fc = String(forced || "").slice(0, 2);
    const want = fc ? LANG_SCRIPT[fc] || "latin"
      : nonLatin && nonLatin[1] >= total * 0.2 ? nonLatin[0] : Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] || LANG_SCRIPT[code] || null;
    if (!want) return { want: null, film: null, idx: [] };
    let film = null;
    if (want === "latin") {
      // Tiếng của phim chữ Latin: tiếng có nhiều câu nhận chắc nhất (mã đã lưu chỉ dùng khi chưa đủ câu để đoán)
      const votes = {};
      texts.forEach((t, i) => { if (groups[i] === "latin") { const l = latinLang(t); if (l) votes[l] = (votes[l] || 0) + 1; } });
      const top = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
      film = fc && want === "latin" ? fc : top && top[1] >= 3 ? top[0] : LATIN_LANGS[code] ? code : top?.[0] || null;
    }
    const idx = groups.flatMap((g, i) => {
      const t = texts[i].trim();
      if (!g) return [];
      if (g === want) {
        if (want !== "latin" || !film) return [];
        const l = latinLang(t);
        return (l && l !== film) || (film === "en" && accented.test(t)) ? [i] : [];
      }
      // Phim không dùng chữ Latin mà câu chỉ có chữ Latin / chỉ có số (vd "U.S.", "Vcraper", "5") → AI nghe nhầm; trừ vài tiếng đệm quen thuộc ("OK", "Oh")
      if (g === "latin" || g === "digit") return LOANS.test(t) ? [] : [i];
      return [i];
    });
    return { want, film, idx };
  }
  // Câu chỉ là chú thích âm thanh (AI nghe nhạc / tiếng động thành chữ): "Nhạc", "Muzyka", "[Music]", "♪♪", "[Tiếng súng]"
  const SFX_WORD = /^[\s\-–—♪♫*.…]*[[(（【]?\s*(nhạc|âm nhạc|tiếng nhạc|nhạc nền|nhạc dạo|music|muzyka|musique|música|musica|musik|музыка|音楽|音乐|bgm|음악|vỗ tay|tiếng vỗ tay|applause|tiếng cười|cười|laughter|laughs|tiếng động|im lặng|silence|tiếng thở|thở dài|sigh|tiếng hát|hát|singing)\s*[\])）】]?[\s.!♪♫*…]*$/i;
  const isSfx = (t) => { t = String(t || "").trim(); return !!t && (SFX_WORD.test(t) || /^[\s♪♫]+$/.test(t) || /^\s*[[(（【][^\])）】]{1,40}[\])）】]\s*$/.test(t)); };
  // Sửa tự động các lỗi chắc chắn sửa được, không đổi lời: bỏ chú thích âm thanh, gộp câu lặp liền nhau,
  // giờ chồng / quá ngắn / đọc không kịp (kéo dài vào khoảng trống, không đè câu khác)
  const plainT = (t) => String(t).replace(/<[^>]+>/g, "").replace(/\n/g, " ").trim();
  function autoFix(cues, kinds) {
    let out = cues.map((c) => ({ ...c })).sort((a, b) => a.s - b.s);
    const n0 = out.length;
    if (kinds.has("sfx")) out = out.filter((c) => !(isSfx(plainT(c.t)) || (c.src && isSfx(c.src))));
    const removed = n0 - out.length;
    let merged = 0;
    if (kinds.has("dup")) {
      const res = [];
      for (const c of out) {
        const last = res[res.length - 1];
        if (last && plainT(last.t) === plainT(c.t) && plainT(c.t).length > 3) { last.e = Math.max(last.e, Math.min(c.e, last.s + 7)); merged++; continue; }
        res.push(c);
      }
      out = res;
    }
    let timed = 0, joined = 0;
    const dash = (t) => (/^\s*[-–—]/.test(t) ? t : "- " + t);
    if (kinds.has("time")) for (let i = 0; i < out.length; i++) {
      const c = out[i], prev = out[i - 1], next = out[i + 1], len = plainT(c.t).length, s0 = c.s, e0 = c.e;
      // đủ thời gian đọc: ~17 ký tự / giây, tối thiểu 1 giây, tối đa 7 giây
      const need = Math.min(7, Math.max(1, 0.6 + len * 0.06, len / 17));
      const room = next ? next.s - 0.05 : Infinity;
      if (c.e - c.s < need) c.e = Math.min(c.s + need, Math.max(room, c.e));
      if (c.e > room) c.e = room;
      // vẫn thiếu → hiện sớm hơn một chút (tối đa 0,6 giây, không đè câu trước)
      if (c.e - c.s < need) c.s = Math.max(prev ? prev.e + 0.05 : 0, Math.min(c.s, Math.max(c.s - 0.6, c.e - need)));
      // Câu sau hiện quá sát (câu này còn dưới 0,7 giây): lùi đầu câu sau nếu nó còn dư giờ; không thì gộp 2 câu thành 1 (lời 2 người: "- …")
      if (next && c.e - c.s < 0.7) {
        const ns = c.s + 0.75;
        if (next.e - (ns + 0.05) >= 0.7) { c.e = ns; next.s = +(ns + 0.05).toFixed(3); }
        else if (!/<c\./.test(c.t + next.t)) {
          c.t = `${dash(c.t)}\n${dash(next.t)}`; c.e = Math.max(c.e, next.e);
          if (c.src || next.src) c.src = [c.src, next.src].filter(Boolean).join(" ");
          out.splice(i + 1, 1); joined++; i--; continue; // xét lại câu vừa gộp
        }
      }
      if (!next && c.e - c.s < need) c.e = c.s + need;
      c.s = +c.s.toFixed(3); c.e = +c.e.toFixed(3);
      if (Math.abs(c.s - s0) > 0.01 || Math.abs(c.e - e0) > 0.01) timed++;
    }
    return { cues: out, removed, merged, timed, joined };
  }
  function subQa(cues) {
    const issues = [];
    const plain = (t) => String(t).replace(/<[^>]+>/g, "").replace(/\n/g, " ").trim();
    cues.forEach((c, i) => {
      const t = plain(c.t), dur = c.e - c.s, next = cues[i + 1];
      if (!t) return;
      if (t === BLANK) { issues.push({ i, kind: "blank", text: "Có người nói nhưng AI không nghe ra — điền tay" }); return; }
      if (isSfx(t) || (c.src && isSfx(c.src))) { issues.push({ i, kind: "sfx", text: "Chú thích âm thanh, không phải lời thoại" }); return; }
      if (t.length / Math.max(0.1, dur) > 21 && t.length > 12) issues.push({ i, kind: "cps", text: `Đọc không kịp (${Math.round(t.length / dur)} ký tự/giây)` });
      if (t.length > 84) issues.push({ i, kind: "long", text: `Quá dài (${t.length} ký tự, hơn 2 dòng)` });
      if (dur < 0.7) issues.push({ i, kind: "short", text: `Hiện quá ngắn (${dur.toFixed(1)} giây)` });
      if (next && c.e > next.s + 0.05) issues.push({ i, kind: "overlap", text: "Chồng giờ với câu sau" });
      if (next && plain(next.t) === t && t.length > 3) issues.push({ i, kind: "dup", text: "Lặp y hệt câu sau" });
      const en = (t.match(EN_WORDS) || []).length;
      if (en >= 2 && !/[ăâđêôơưáàảãạéèẻẽẹíìỉĩịóòỏõọúùủũụýỳỷỹỵ]/i.test(t)) issues.push({ i, kind: "en", text: "Có vẻ chưa dịch (còn tiếng Anh)" });
    });
    // Tên riêng viết lệch: từ viết hoa (≥ 4 chữ) giống nhau gần hết (vd Bivalvin / Bivalvan) → đề xuất thống nhất theo cách viết hay gặp hơn
    const count = new Map();
    for (const c of cues) for (const w of plain(c.t).match(/\b[A-Z][a-zA-Z]{3,}\b/g) || []) count.set(w, (count.get(w) || 0) + 1);
    const names = [...count.keys()], names2 = [];
    for (let a = 0; a < names.length; a++) for (let b = a + 1; b < names.length; b++) {
      const x = names[a], y = names[b];
      if (x[0] !== y[0] || Math.abs(x.length - y.length) > 2 || x.toLowerCase() === y.toLowerCase()) continue;
      if (levenshtein(x.toLowerCase(), y.toLowerCase()) <= (x.length >= 7 ? 2 : 1)) {
        const [rare, common] = count.get(x) >= count.get(y) ? [y, x] : [x, y];
        names2.push({ rare, common, n: count.get(rare) });
      }
    }
    return { issues, names: names2 };
  }

  // Chia câu quá dài: AI nghe đôi khi gộp 15 giây / nhiều lượt thoại thành một câu ("– A – B – C") → kín màn hình.
  // Tách theo lượt thoại (–), rồi theo câu (. ! ? …), rồi dấu phẩy, cuối cùng theo chữ cho tới ≤ 2 dòng; chia giờ theo độ dài chữ;
  // phần nào hiện quá lâu so với số chữ (vd 23 giây cho "Cậu không sao chứ?") thì cắt bớt đuôi.
  const SUB_MAX = 84, SUB_MAX_DUR = 7;
  const subTooLong = (c) => { const t = String(c.t).replace(/\n/g, " ").trim(); return t.length > SUB_MAX || /\S\s+[–—]\s/.test(t) || c.e - c.s > Math.max(SUB_MAX_DUR, 1.5 + t.length * 0.09); };
  function splitText(t) {
    if (t.length <= SUB_MAX) return [t];
    for (const re of [/(?<=[.!?…])\s+/, /(?<=[,;:])\s+/]) {
      const parts = t.split(re).filter(Boolean);
      if (parts.length > 1) {
        // gộp các mẩu nhỏ liền nhau lại cho đủ 1 câu phụ đề
        const out = [];
        for (const x of parts) { const l = out[out.length - 1]; if (l && (l + " " + x).length <= SUB_MAX) out[out.length - 1] = l + " " + x; else out.push(x); }
        if (out.length > 1) return out.flatMap(splitText);
      }
    }
    const words = t.split(" "), half = Math.ceil(t.length / Math.ceil(t.length / SUB_MAX));
    const out = [""];
    for (const w of words) { if (out[out.length - 1] && (out[out.length - 1] + " " + w).length > half) out.push(w); else out[out.length - 1] = (out[out.length - 1] + " " + w).trim(); }
    return out;
  }
  function splitCues(cues) {
    const res = [];
    for (const c of cues) {
      const text = String(c.t || "").replace(/\n/g, " ").replace(/\s+/g, " ").trim();
      if (c.fx || /<c\.fx-/.test(c.t) || !subTooLong({ ...c, t: text })) { res.push(c); continue; }
      const turns = text.split(/(?:^|\s+)[–—]\s+/).map((x) => x.trim()).filter(Boolean); // mỗi lượt thoại một câu, bỏ gạch đầu
      const parts = (turns.length ? turns : [text]).flatMap(splitText).filter(Boolean);
      const total = Math.max(0.5, c.e - c.s), weight = parts.map((x) => x.length + 6), sum = weight.reduce((a, b) => a + b, 0);
      let at = c.s;
      parts.forEach((t, k) => {
        const slot = (total * weight[k]) / sum, show = Math.min(slot, Math.max(1.2, Math.min(SUB_MAX_DUR, 1.2 + t.length * 0.075)));
        res.push({ ...c, s: +at.toFixed(3), e: +(at + show).toFixed(3), t, src: k === 0 ? c.src : undefined, old: k === 0 ? c.old : undefined });
        at += slot;
      });
    }
    return res;
  }
  function fitTiming(cues) {
    const breakLine = (t) => {
      if (t.length <= 42 || t.includes("\n") || t.includes("<c.fx-")) return t;
      const mid = t.length / 2;
      let best = -1, score = Infinity;
      for (let i = 1; i < t.length - 1; i++) {
        if (t[i] !== " ") continue;
        const punct = /[,.;:!?…–-]/.test(t[i - 1]) ? 0.6 : 1;
        const sc = Math.abs(i - mid) * punct;
        if (sc < score) { score = sc; best = i; }
      }
      return best > 0 ? t.slice(0, best) + "\n" + t.slice(best + 1) : t;
    };
    const list = [...cues].sort((a, b) => a.s - b.s);
    return list.map((c, i) => {
      const t = breakLine(String(c.t).trim());
      const need = Math.min(7, Math.max(1, t.replace(/\n/g, " ").length / 15));
      const next = list[i + 1]?.s ?? Infinity;
      // Đủ lâu để đọc, nhưng kết thúc trước câu sau (kể cả khi giờ gốc của câu đã lấn sang câu sau)
      let e = Math.min(Math.max(c.e, c.s + need), next - 0.08);
      e = Math.max(e, Math.min(c.s + 0.5, next - 0.05));
      return { ...c, t, e: Math.max(e, c.s + 0.2) };
    });
  }


  // ---------- Dò & cắt quảng cáo ----------
  document.addEventListener("click", (e) => {
    const form = e.target.closest?.("#ad-form");
    if (!form) return;
    const pv = e.target.closest("[data-ad-preview]");
    if (pv) {
      const i = pv.dataset.adPreview, a = unclock(form.elements["a" + i].value), b = unclock(form.elements["b" + i].value);
      const vid = form.querySelector(".ad-preview");
      vid.hidden = false;
      vid.src = `${form._video.video}#t=${Math.max(0, a || 0)}${b > a ? "," + b : ""}`;
      vid.play().catch(() => {});
      vid.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }
    if (e.target.closest("[data-ad-unskip]")) {
      const v = form._video;
      post(`/api/videos/${v.id}/skip`, { ranges: [] }).then(() => {
        v.adSkip = null; e.target.closest(".ad-skipnow")?.remove(); emit();
        F().toast("Đã thôi bỏ qua — trình phát sẽ phát cả các đoạn đó");
      }, (x) => F().toast(x.message, { error: true }));
      return;
    }
    if (e.target.closest("[data-ad-next]")) { // để phim này sau, duyệt phim kế tiếp
      const rest = queue.filter((j) => j.adscan && j.review && j.found?.segments?.length);
      const nx = rest[(rest.indexOf(form._job) + 1) % rest.length];
      if (nx && nx !== form._job) adReviewDialog(nx);
      return;
    }
    const nd = e.target.closest("[data-ad-nudge]");
    if (nd) { // chỉnh mép ±1 giây
      const inp = form.elements[nd.dataset.adNudge], t = unclock(inp?.value);
      if (!(inp && t >= 0)) return;
      const nt = Math.max(0, t + Number(nd.dataset.d)), vid = form.querySelector(".ad-preview");
      inp.value = clockD(nt);
      // Phát 2 giây quanh mép mới để thấy ngay đã đúng chỗ nối chưa
      vid.hidden = false; vid.src = `${form._video.video}#t=${Math.max(0, nt - 2)},${nt + 2}`; vid.play().catch(() => {});
      return;
    }
    if (e.target.closest("[data-ad-add]")) {
      const segs = form._job.found.segments, vid = form.querySelector(".ad-preview");
      const at = vid && !vid.hidden ? vid.currentTime : 0;
      segs.push({ a: at, b: at + 30, kind: "manual", text: "", thumb: null });
      form.querySelector(".ad-list").insertAdjacentHTML("beforeend", adSegRow(segs[segs.length - 1], segs.length - 1));
    }
  });
  // Mẫu hình ảnh quảng cáo dùng chung mọi máy của quản trị viên (lưu trên máy chủ)
  async function syncAdTpl(A, push) {
    try {
      if (push) A.adTemplates.merge(await post("/api/adtpl", { templates: A.adTemplates.all() }, "PUT"));
      else A.adTemplates.merge(await api("/api/adtpl"));
    } catch {}
  }
  async function paintAdTpls(form) {
    const box = form?.querySelector("[data-tpl-list]");
    if (!box) return;
    const A = await import(new URL("js/adcut.js", document.baseURI).href);
    await syncAdTpl(A, false);
    const list = A.adTemplates.list();
    form.querySelector("[data-tpl-n]").textContent = list.length;
    box.innerHTML = list.length ? list.map((t) => `<div class="ad-tpl-row"><b>${esc(t.raw)}${t.ok ? ` <em class="ad-sure">đã duyệt</em>` : ""}</b><small class="muted">${Math.round(t.len)} giây${t.at ? ` · học ${new Date(t.at).toLocaleDateString("vi-VN")}` : ""}</small>
        <button type="button" class="btn btn-gray btn-sm" data-tpl-del="${esc(t.key)}">${F().icon("trash")}</button></div>`).join("")
      : `<p class="muted small">Chưa có mẫu nào — dò một tập có quảng cáo dài ≥ 15 giây chứa từ khoá, máy sẽ tự học.</p>`;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-tpl-del]");
    if (!b) return;
    if (!confirm("Xoá mẫu quảng cáo này? Các tập sau sẽ không còn nhận ra quảng cáo đó bằng hình (vẫn dò được bằng chữ).")) return;
    const A = await import(new URL("js/adcut.js", document.baseURI).href);
    A.adTemplates.remove(b.dataset.tplDel);
    await api(`/api/adtpl?key=${encodeURIComponent(b.dataset.tplDel)}`, { method: "DELETE" }).catch(() => {});
    paintAdTpls(b.closest("form"));
  });
  // Quản trị viên đã duyệt các đoạn này là quảng cáo → học mẫu hình (giờ đã chỉnh đúng) cho các tập sau,
  // tên miền lạ vừa xác nhận thì thêm vào từ khoá riêng
  async function learnConfirmed(v, segs) {
    const fresh = segs.filter((g) => !/nhận ra bằng hình/.test(g.text || ""));
    const doms = [...new Set(fresh.filter((g) => g.kind === "domain").flatMap((g) => String(g.text || "").split(" · ")).map((x) => x.trim()).filter(Boolean))];
    if (doms.length) {
      const pref = squeezePref(), have = new Set((pref.adKeywords || []).map((x) => x.toLowerCase()));
      const add = doms.filter((d) => !have.has(d.toLowerCase()));
      if (add.length) {
        try { localStorage.setItem("fimll:squeeze", JSON.stringify({ ...pref, adKeywords: [...(pref.adKeywords || []), ...add] })); } catch {}
        F().toast(`Đã thêm ${add.join(", ")} vào từ khoá quảng cáo của bạn`, { type: "info" });
      }
    }
    if (!fresh.length) return;
    try {
      const A = await import(new URL("js/adcut.js", document.baseURI).href);
      const name = v.series ? `${v.series} · Tập ${v.episode ?? "?"}` : v.title;
      const learned = await A.learnAds({ url: new URL(v.video, location.href).href, ranges: fresh.map((g) => ({ a: g.a, b: g.b,
        word: g.kind === "keyword" || g.kind === "domain" ? String(g.text || "").split(" · ")[0] : "", label: `Quảng cáo trong ${name}`.slice(0, 80) })) });
      if (learned.length) { await syncAdTpl(A, true); F().toast(`Đã học ${learned.length} mẫu quảng cáo — tập sau nhận ra bằng hình`, { type: "info" }); }
    } catch {}
  }
  function startAdScan(ids, { auto = false, kw = null } = {}) {
    let n = 0;
    for (const id of ids) {
      const v = videos.find((x) => x.id === id);
      if (!v || v.storage === "link" || queue.some((j) => j.adFor === id)) continue;
      queue.push({ key: Math.random().toString(36).slice(2), adscan: true, adFor: id, auto, kw, title: v.series ? `${v.series} · Tập ${v.episode ?? "?"}` : v.title,
        file: { name: v.title, size: v.size || 0 }, src: new URL(v.video, location.href).href, pct: 0, state: "Chờ dò quảng cáo…" });
      n++;
    }
    paintUploads(); pump();
    return n;
  }
  async function runAdScan(job) {
    keepAwake();
    const remove = () => { const i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1); paintUploads(); keepAwake(); };
    try {
      job.state = "Đang đọc phim…"; paintUploads();
      const A = await import(new URL("js/adcut.js", document.baseURI).href);
      job.abort = new AbortController();
      const onProgress = ({ pct, left, state }) => {
        job.pct = pct = Math.max(job.pct || 0, pct);
        job.state = state || `${job.kw?.visual ? "So hình với mẫu đã học" : job.kw ? "Đọc chữ tìm từ khoá" : "Dò quảng cáo"} · ${pct.toFixed(0)}%` + (left != null && pct > 5 ? ` · còn ${fmtDur(left) || "vài giây"}` : "");
        paintUploads();
      };
      // Từ khoá: đọc chữ trên khung hình ngay trên máy (không tốn lượt AI); không thì AI xem từng khung
      if (job.kw) await syncAdTpl(A, false); // lấy mẫu quảng cáo đã học trên máy khác
      const r = job.kw
        ? await A.keywordScan({ url: job.src, signal: job.abort.signal, keywords: job.kw.words, domains: job.kw.domains, preset: job.kw.preset, visual: job.kw.visual, onProgress })
        : await A.scan({
          url: job.src, signal: job.abort.signal, onProgress,
          check: (image, count) => post("/api/ai/adscan", { image, count, engine: adEng() }),
          verify: (image) => post("/api/ai/adverify", { image, engine: adEng() }),
        });
      if (job.cancelled) return remove();
      if (job.kw) syncAdTpl(A, true); // gửi mẫu mới học (nếu có) lên máy chủ
      const over = r.overlay ? ` · ${r.overlay} khung có chữ quảng cáo đè lên phim (không cắt được)` : "";
      if (!r.segments.length) {
        remove();
        F().toast(`“${job.title}”: ${job.kw?.visual ? "không thấy quảng cáo nào giống mẫu đã học" : job.kw ? "không thấy từ khoá nào trong phim" : "không thấy đoạn quảng cáo chèn vào phim"}${over}`, { type: "info" });
        return;
      }
      // Tự cắt liên tục: đoạn chắc chắn cắt luôn (bản gốc vẫn giữ 7 ngày để xem lại / khôi phục); đoạn có thể nhầm để người xem duyệt
      if (job.auto) {
        const sure = r.segments.filter((x) => x.sure), rest = r.segments.filter((x) => !x.sure);
        if (sure.length) {
          startCut(job.adFor, sure.map((x) => [x.a, x.b]), { hq: true, mode: job.kw ? "keyword" : "auto", notes: sure.map((x) => x.text || "") });
          F().toast(`“${job.title}”: tự cắt ${sure.length} đoạn quảng cáo — xem lại ở “Đã cắt quảng cáo”`);
        }
        if (!rest.length) { remove(); return; }
        r.segments = rest;
        job.autoCut = sure.length;
      }
      job.found = r; job.review = true; job.pct = 100;
      const sum = r.segments.reduce((n, x) => n + x.b - x.a, 0), unsure = r.segments.filter((x) => !x.sure).length;
      job.state = (job.autoCut ? `Đã tự cắt ${job.autoCut} đoạn; còn ` : "Tìm thấy ") +
        `${r.segments.length} đoạn${job.autoCut ? " có thể nhầm" : " quảng cáo"} (${fmtDur(sum) || Math.round(sum) + " giây"})${!job.autoCut && unsure ? `, ${unsure} đoạn có thể nhầm` : ""}${over} — bấm “Xem & cắt”`;
      paintUploads();
      F().toast(`“${job.title}”: tìm thấy ${r.segments.length} đoạn quảng cáo — bấm “Xem & cắt” ở Phim của tôi`);
    } catch (e) {
      if (e.cancelled || job.cancelled) return remove();
      job.error = true;
      job.state = "Lỗi dò quảng cáo: " + e.message;
      // Hết lượt AI trong ngày: dừng luôn các tập đang chờ (khỏi báo lỗi từng tập), báo một lần
      if (e.quota) {
        for (const j of queue) if (j.adscan && !j.begun && !j.kw) { j.begun = true; j.error = true; j.state = "Tạm dừng — hết lượt AI hôm nay. Dò “Theo từ khoá” (đọc chữ ngay trên máy) không tốn lượt AI."; }
        F().toast(e.message, { error: true });
      }
      paintUploads();
    } finally { job.abort = null; keepAwake(); }
  }
  const clock = (t) => { t = Math.max(0, Math.round(t)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };
  // Giờ có phần mười giây (15:19,4) — mép dò được chính xác tới 0,1 giây, làm tròn thành giây thì cắt lệch tới 0,5 giây
  const clockD = (t) => { t = Math.max(0, Math.round(t * 10) / 10); const w = Math.floor(t), d = Math.round((t - w) * 10); return clock(w) + (d ? "," + d : ""); };
  const unclock = (s) => { const p = String(s).trim().replace(",", ".").split(":").map(Number); if (p.some((x) => !Number.isFinite(x))) return NaN; return p.reduce((n, x) => n * 60 + x, 0); };
  const adSegRow = (sg, i) => `
      <div class="ad-seg" data-i="${i}">
        <label class="ad-pick"><input type="checkbox" name="seg" value="${i}" ${sg.sure === false ? "" : "checked"} /></label>
        ${sg.thumb ? `<img src="${sg.thumb}" alt="" />` : `<span class="ad-noimg">${F().icon("film")}</span>`}
        <div class="ad-info">
          <b>${{ gambling: "Quảng cáo cờ bạc", manual: "Đoạn tự chọn", repeat: "Đoạn lặp lại giữa các tập", keyword: "Có từ khoá quảng cáo", domain: "Có tên miền lạ" }[sg.kind] || "Quảng cáo"}
            ${sg.sure === false ? `<em class="ad-unsure">Có thể nhầm — xem thử trước</em>` : sg.confidence ? `<em class="ad-sure">chắc ${Math.round(sg.confidence * 100)}%</em>` : ""}</b>
          ${sg.text ? `<small>“${esc(sg.text)}”</small>` : ""}
          ${sg.note ? `<small class="ad-note">${esc(sg.note)}</small>` : ""}
          <div class="ad-times"><input name="a${i}" value="${clockD(sg.a)}" aria-label="Bắt đầu" /><span class="ad-nudge"><button type="button" data-ad-nudge="a${i}" data-d="-1" title="Sớm 1 giây">−1</button><button type="button" data-ad-nudge="a${i}" data-d="1" title="Muộn 1 giây">+1</button></span> → <input name="b${i}" value="${clockD(sg.b)}" aria-label="Kết thúc" /><span class="ad-nudge"><button type="button" data-ad-nudge="b${i}" data-d="-1" title="Sớm 1 giây">−1</button><button type="button" data-ad-nudge="b${i}" data-d="1" title="Muộn 1 giây">+1</button></span>
            <button type="button" class="btn btn-gray btn-sm" data-ad-preview="${i}">${F().icon("play")} Xem thử</button></div>
        </div>
      </div>`;
  // Cắt xong → đọc lại file mới quanh mỗi chỗ nối; còn sót quảng cáo (khung rực / chữ quảng cáo sát chỗ nối) thì báo ngay
  const adLeft = new Map(); // phim → chỗ nối còn sót quảng cáo (kiểm tra sau khi cắt, trong phiên này)
  async function verifyCut(id, cuts) {
    try {
      await new Promise((r) => setTimeout(r, 3000));
      await loadVideos().catch(() => {});
      const v = videos.find((x) => x.id === id);
      if (!v || !cuts?.length) return; // bản chất lượng cao / bản Switch: không kiểm
      let gone = 0;
      const joins = cuts.slice().sort((x, y) => x[0] - y[0]).map(([a, b]) => { const j = a - gone; gone += b - a; return j; });
      const A = await import(new URL("js/adcut.js", document.baseURI).href);
      const r = await A.checkJoins({ url: new URL(v.video, location.href).href, joins, keywords: squeezePref().adKeywords || [] });
      const bad = r.filter((x) => x.after || x.before);
      const name = v.series ? `${v.series} · Tập ${v.episode ?? "?"}` : v.title;
      if (!bad.length) { adLeft.delete(id); F().toast(`“${name}”: đã kiểm tra chỗ nối — sạch quảng cáo`, { type: "info" }); return; }
      const txt = bad.map((x) => `${clock(x.j)}${x.after ? ` (sót ~${Math.round(x.after)} giây sau chỗ nối)` : ""}${x.before ? ` (sót ~${Math.round(x.before)} giây trước chỗ nối)` : ""}`).join(", ");
      F().toast(`“${name}” còn sót quảng cáo ở ${txt} — mở Đã cắt quảng cáo → Soát mép phim này để cắt lại`, { error: true, duration: 15000 });
      adLeft.set(id, bad); emit();
    } catch (e) { console.warn("kiểm tra sau khi cắt", e); }
  }
  // Duyệt xong một phim (Cắt / Bỏ qua khi phát) → mở luôn phim kế tiếp đang chờ duyệt, khỏi phải quay lại hàng chờ bấm từng phim
  function nextAdReview() {
    const rest = queue.filter((j) => j.adscan && j.review && j.found?.segments?.length);
    if (!rest.length) return;
    setTimeout(() => { adReviewDialog(rest[0]); F().toast(`Còn ${rest.length} phim chờ duyệt cắt quảng cáo`, { type: "info" }); }, 300);
  }
  function adReviewDialog(job) {
    const v = videos.find((x) => x.id === job.adFor);
    if (!v) return;
    const segRow = adSegRow;
    F().openModal(`
      <form class="form-pad" id="ad-form" data-job="${job.key}">
        <h2>Cắt quảng cáo — ${esc(job.title)}</h2>
        ${(() => { const rest = queue.filter((j) => j.adscan && j.review && j.found?.segments?.length); const k = rest.indexOf(job);
          return rest.length > 1 ? `<p class="ad-progress"><b>Phim ${k + 1}/${rest.length}</b> đang chờ duyệt · cắt xong phim này sẽ tự mở phim tiếp theo
            <button type="button" class="btn btn-gray btn-sm" data-ad-next>Phim tiếp ${F().icon("right")}</button></p>` : ""; })()}
        <p class="muted small">Tìm thấy các đoạn dưới đây. Bấm <b>Xem thử</b> để kiểm tra, sửa giờ (phút:giây) nếu cần, bỏ tick đoạn không phải quảng cáo.
          <b>Cắt</b>: ghép lại phim không nén (giữ nguyên chất lượng), phụ đề tự dời giờ. <b>Bỏ qua khi phát</b>: không đụng tới file —
          trình phát (web, ứng dụng, Switch) tự nhảy qua đoạn đó, đổi ý lúc nào cũng được.</p>
        ${v.adSkip?.length ? `<p class="muted small ad-skipnow">Đang bỏ qua khi phát ${v.adSkip.length} đoạn: ${v.adSkip.map(([a, b]) => `${clock(a)}–${clock(b)}`).join(", ")}
          <button type="button" class="btn btn-gray btn-sm" data-ad-unskip>Thôi bỏ qua</button></p>` : ""}
        <video controlslist="nodownload" class="ad-preview" controls playsinline preload="none" hidden></video>
        <div class="ad-list">${job.found.segments.map(segRow).join("")}</div>
        <button type="button" class="btn btn-gray btn-sm" data-ad-add>${F().icon("plus")} Thêm đoạn tự chọn</button>
        ${v.hq ? `<label class="switch-row ad-hq">Cắt cả bản chất lượng cao (ChillX)<input type="checkbox" name="hq" checked /><span class="switch"></span></label>` : ""}
        <p class="form-error" id="ad-error"></p>
        <div class="btns"><button class="btn btn-red btn-sm" name="act" value="cut">${F().icon("trash")} Cắt các đoạn đã chọn</button>
          <button class="btn btn-white btn-sm" name="act" value="skip">${F().icon("skip")} Bỏ qua khi phát</button>
          <button type="button" class="btn btn-gray btn-sm" data-close>Để sau</button></div>
      </form>`);
    const form = document.getElementById("ad-form");
    form._job = job; form._video = v;
  }
  // Xem lại các đoạn đã cắt (phát từ bản gốc còn giữ) → khôi phục nếu cắt nhầm, hoặc xoá bản gốc cho nhẹ
  // Hộp "Đã cắt quảng cáo" kiểu thẻ (như Nguồn lưu & chi phí): nhóm theo bộ, mỗi tập một thẻ gọn — tên + nhãn trạng thái,
  // giờ đã cắt, kết quả soát mép một dòng, nút biểu tượng nhỏ
  const crName = (v) => (v.series ? `Tập ${v.episode ?? "?"}` : v.title);
  const crDays = (t) => Math.max(0, Math.ceil((t - Date.now()) / 86_400_000));
  // Nhãn trạng thái trên thẻ: kind = ok | warn | wait | bad | info
  function crPill(sec, kind, text, title = "") {
    const el = sec?.querySelector(".cr-pill");
    if (el) { el.className = `cr-pill ${kind}`; el.textContent = text; el.title = title; }
  }
  function cutsReviewDialog(ids) {
    const list = (ids ? ids.map((id) => videos.find((v) => v.id === id)) : videos).filter((v) => v?.backup)
      .sort((a, b) => (a.series || a.title).localeCompare(b.series || b.title, "vi", { numeric: true }) || (a.episode ?? 0) - (b.episode ?? 0));
    const groups = [];
    for (const v of list) { const k = v.series || ""; const g = groups[groups.length - 1]; if (g && g.k === k) g.items.push(v); else groups.push({ k, items: [v] }); }
    const removed = (v) => v.backup.cuts.reduce((n, [a, b]) => n + b - a, 0);
    const total = list.reduce((n, v) => n + removed(v), 0);
    const until = list.length ? Math.min(...list.map((v) => v.backup.until)) : 0;
    const card = (v) => {
      const left = adLeft.get(v.id);
      return `
          <section class="cut-item cr-card" data-id="${v.id}">
            <div class="cr-head"><b>${esc(crName(v))}</b>${left?.length
              ? `<span class="cr-pill warn" title="Kiểm tra sau khi cắt">Còn sót QC</span>` : v.backup.ok ? `<span class="cr-pill ok" title="Đã soát mép: chuẩn / đã xác nhận">Chuẩn</span>` : `<span class="cr-pill info">Chờ soát</span>`}</div>
            <div class="cr-meta">bớt ${fmtDur(removed(v)) || Math.round(removed(v)) + " giây"} · bản gốc còn ${crDays(v.backup.until)} ngày</div>
            <div class="cut-segs">${v.backup.cuts.map(([a, b]) => `<button type="button" class="chip" data-cut-play="${v.id}" data-a="${a}" data-b="${b}" title="Xem lại đoạn đã cắt">${F().icon("play")} ${clock(a)} – ${clock(b)}</button>`).join("")}</div>
            <div class="cut-fix" data-fix="${v.id}" hidden></div>
            <div class="cr-btns">
              <button type="button" class="cr-ib" data-cut-refine="${v.id}" title="Soát mép phim này">${F().icon("search")}<span>Soát</span></button>
              <button type="button" class="cr-ib" data-cloud="cut-restore" data-id="${v.id}" title="Khôi phục bản gốc">${F().icon("replay")}<span>Khôi phục</span></button>
              <button type="button" class="cr-ib" data-cloud="cut-drop" data-id="${v.id}" title="Xoá bản gốc">${F().icon("trash")}<span>Xoá gốc</span></button>
            </div>
          </section>`;
    };
    F().openModal(`
      <div class="form-pad cr2" id="cuts-review">
        <h2>Đã cắt quảng cáo</h2>
        ${list.length ? `
        <div class="cr-sum">
          <div class="usage-head"><b>${list.length} phim</b><span class="muted">bớt ${fmtDur(total) || Math.round(total) + " giây"} · gốc còn ≥ ${crDays(until)} ngày</span></div>
          <div class="cut-refine-bar cr-actions"><button type="button" class="btn btn-white btn-sm" data-cut-refine>${F().icon("search")} Soát tất cả</button></div>
          <small class="muted">Soát: dò lại bản gốc, báo đoạn sót quảng cáo / lố vào phim · bấm giờ cắt để xem lại · soát mép bản 7</small>
        </div>` : ""}
        <video controlslist="nodownload" class="ad-preview" controls playsinline preload="none" hidden></video>
        ${list.length ? groups.map((g) => `
          ${g.k ? `<div class="cr-group"><b>${esc(g.k)}</b><span class="muted">${g.items.length} tập</span></div>` : ""}
          <div class="cr-grid">${g.items.map(card).join("")}</div>`).join("") : `<p class="empty">Chưa có phim nào vừa cắt quảng cáo (bản gốc chỉ giữ 7 ngày).</p>`}
        <div class="btns"><button type="button" class="btn btn-gray btn-sm" data-close>Đóng</button></div>
      </div>`);
  }
  // Lịch sử cắt quảng cáo: mọi lần cắt (tự động / dò thông minh / duyệt / thủ công), ai cắt, lúc nào, bớt bao nhiêu,
  // xem lại đúng đoạn đã cắt khi bản gốc còn, khôi phục; lần đã khôi phục hoặc bản gốc đã xoá vẫn được ghi lại
  const cutLog = { list: null, filter: "all" };
  const reopenCuts = () => { const el = document.getElementById("cuts-review"); if (el) el.dataset.log ? cutLogDialog() : cutsReviewDialog(null); };
  async function cutLogDialog(keep = false) {
    if (!keep || !cutLog.list) {
      try { cutLog.list = await api("/api/cutlog"); } catch (err) { F().toast(err.message, { error: true }); return; }
    }
    const MODES = { auto: ["Tự động", "red"], keyword: ["Từ khoá", "gold"], smart: ["Dò thông minh", "gold"], review: ["Duyệt đoạn AI", ""], manual: ["Thủ công", ""] };
    const F2 = [["all", "Tất cả"], ["kept", "Còn bản gốc"], ["restored", "Đã khôi phục"], ["auto", "Tự cắt"], ["manual", "Người cắt"]];
    const pass = (r) => ({ all: true, kept: !!r.backup, restored: !!r.restoredAt, auto: ["auto", "smart", "keyword"].includes(r.mode), manual: r.mode === "manual" || r.mode === "review" })[cutLog.filter];
    const rows = cutLog.list.filter(pass);
    const sum = (l, f) => l.reduce((n, r) => n + (f(r) || 0), 0);
    const live = cutLog.list.filter((r) => !r.restoredAt);
    const secs = sum(live, (r) => r.cuts.reduce((n, [a, b]) => n + b - a, 0));
    const saved = sum(live, (r) => (r.sizeBefore && r.sizeAfter ? r.sizeBefore - r.sizeAfter : 0));
    const when = (t) => new Date(t).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });
    const groups = [];
    for (const r of rows) { const k = new Date(r.at).toDateString(); if (groups[groups.length - 1]?.k !== k) groups.push({ k, t: r.at, items: [] }); groups[groups.length - 1].items.push(r); }
    const dayName = (t) => { const d = new Date(t), y = new Date(Date.now() - 86_400_000); return d.toDateString() === new Date().toDateString() ? "Hôm nay" : d.toDateString() === y.toDateString() ? "Hôm qua" : d.toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }); };
    F().openModal(`
      <div class="form-pad cutlog" id="cuts-review" data-log="1">
        <h2>Lịch sử cắt quảng cáo</h2>
        <div class="cl-stats">
          <div><b>${cutLog.list.length}</b><small>lần cắt</small></div>
          <div><b>${sum(live, (r) => r.cuts.length)}</b><small>đoạn đã bỏ</small></div>
          <div><b>${fmtDur(secs) || "0 giây"}</b><small>quảng cáo đã bỏ</small></div>
          <div><b>${fmtSize(saved) || "—"}</b><small>dung lượng giảm</small></div>
        </div>
        <div class="chips cl-filter">${F2.map(([k, l]) => `<button type="button" class="chip${cutLog.filter === k ? " active" : ""}" data-cloud="cut-log-filter" data-f="${k}">${l}</button>`).join("")}</div>
        <video controlslist="nodownload" class="ad-preview" controls playsinline preload="none" hidden></video>
        ${groups.length ? groups.map((g) => `<h3 class="cl-day">${esc(dayName(g.t))}</h3>${g.items.map((r) => {
          const v = videos.find((x) => x.id === r.video);
          const removed = r.cuts.reduce((n, [a, b]) => n + b - a, 0);
          const [ml, mc] = MODES[r.mode] || MODES.manual;
          const playable = r.backup && v?.backup;
          // Tự cắt mà đoạn quá ngắn (quảng cáo thường ≥ 15 giây) → có thể chỉ cắt được một phần, nên dò lại
          const short = !r.restoredAt && !r.gone && r.mode !== "manual" && r.cuts.some(([a, b]) => b - a < 12);
          return `<section class="cut-item cl-item${r.restoredAt ? " restored" : ""}">
            <div class="cut-head"><b>${esc(r.title || "Phim đã xoá")}</b><span class="up-tag ${mc}">${ml}</span>
              ${short ? `<span class="up-tag gold">Có thể cắt thiếu</span>` : ""}
              ${r.restoredAt ? `<span class="up-tag">Đã khôi phục ${esc(when(r.restoredAt))}</span>` : r.gone ? `<span class="up-tag">Phim đã xoá</span>` : !r.backup ? `<span class="up-tag">Đã xoá bản gốc</span>` : ""}</div>
            <small class="muted">${esc(when(r.at))}${r.by ? ` · ${esc(r.by)}` : ""} · ${r.cuts.length} đoạn, bớt ${fmtDur(removed) || Math.round(removed) + " giây"}
              ${r.durBefore && r.durAfter ? ` · ${clock(r.durBefore)} → ${clock(r.durAfter)}` : ""}${r.sizeBefore && r.sizeAfter ? ` · ${fmtSize(r.sizeBefore)} → ${fmtSize(r.sizeAfter)}` : ""}
              ${r.backup ? ` · giữ bản gốc tới ${new Date(r.backup.until).toLocaleDateString("vi-VN")}` : ""}</small>
            <div class="cut-segs">${r.cuts.map(([a, b], i) => {
              const [oa, ob] = r.orig[i] || [a, b], note = r.notes[i];
              return playable ? `<button type="button" class="chip" data-cut-play="${r.video}" data-a="${oa}" data-b="${ob}" title="Xem lại đoạn đã cắt">${F().icon("play")} ${clock(a)} – ${clock(b)}${note ? ` <small>${esc(note)}</small>` : ""}</button>`
                : `<span class="chip">${clock(a)} – ${clock(b)}${note ? ` <small>${esc(note)}</small>` : ""}</span>`;
            }).join("")}</div>
            <div class="btns">${playable ? `<button type="button" class="btn btn-gray btn-sm" data-cloud="cut-restore" data-id="${r.video}">Khôi phục bản gốc</button>` : ""}
              ${!r.gone && !r.restoredAt ? `<a class="btn btn-gray btn-sm" href="#/watch/u-${r.video}?t=${Math.max(0, Math.floor((r.cuts[0]?.[0] || 0) - 5))}" data-close>${F().icon("play")} Xem chỗ nối</a>` : ""}
              ${!r.gone && !r.restoredAt && v ? `<button type="button" class="btn ${short ? "btn-red" : "btn-gray"} btn-sm" data-cloud="cut-rescan" data-id="${r.video}">${F().icon("search")} Dò lại</button>` : ""}
              <button type="button" class="btn btn-gray btn-sm" data-cloud="cut-log-del" data-id="${r.id}" aria-label="Xoá khỏi lịch sử">${F().icon("trash")}</button></div>
          </section>`;
        }).join("")}`).join("") : `<p class="empty">${cutLog.list.length ? "Không có lần cắt nào khớp bộ lọc." : "Chưa cắt quảng cáo lần nào. Lịch sử bắt đầu ghi từ bản cập nhật này."}</p>`}
        <div class="btns"><button type="button" class="btn btn-gray btn-sm" data-close>Đóng</button></div>
      </div>`);
  }
  // Xác nhận mép chưa chắc (soát mép): mỗi đoạn chưa chắc một ô giờ đầu / cuối (giờ trên bản gốc), mép chưa chắc tô vàng
  const crAsk = (x) => x.na == null || x.sure === false || x.guess;
  // Mô tả thẻ "Đã cắt quảng cáo": phim chưa soát mép (số đỏ) / đã soát chuẩn
  function cutsNote(total, unchecked) {
    if (!total) return "Xem lại, soát mép, khôi phục";
    return unchecked ? `${unchecked} phim chờ soát mép${total > unchecked ? ` · ${total - unchecked} đã chuẩn` : ""}` : `${total} phim đã soát chuẩn`;
  }
  // Ghi nhận đã soát (mép chuẩn / người xem xác nhận) → không đếm vào số đỏ nữa
  function markCutOk(v) {
    if (!v?.backup || v.backup.ok) return;
    v.backup.ok = true;
    post(`/api/videos/${v.id}/cutok`, { on: true }).catch(() => { v.backup.ok = false; });
  }
  function crAskBox(v, r, ranges) {
    const need = r.some((x, i) => Math.abs(ranges[i][0] - x.a) >= 0.5 || Math.abs(ranges[i][1] - x.b) >= 0.5);
    const edge = (x, k, t, ok) => `<span class="cr-edge${ok ? "" : " q"}"><span class="cr-lbl">${k === "a" ? "Đầu" : "Cuối"}</span><button type="button" class="cr-ib sm" data-cr-edge title="Xem 4 giây quanh mép">${F().icon("play")}</button>
      <input name="${k}" value="${clockD(t)}" data-orig="${t}" aria-label="${k === "a" ? "Bắt đầu" : "Kết thúc"}" /><span class="ad-nudge"><button type="button" data-cr-nudge="${k}" data-d="-1">−1</button><button type="button" data-cr-nudge="${k}" data-d="1">+1</button></span></span>`;
    const items = r.map((x, i) => {
      if (!crAsk(x)) return "";
      const [a, b] = ranges[i], qa = !x.sa, qb = !x.sb;
      const which = qa && qb ? "cả hai mép" : qa ? "mép đầu" : "mép cuối";
      return `<div class="cr-ask" data-i="${i}"><small>Đoạn ${clock(x.a)}–${clock(x.b)} · <b>${which}</b> chưa chắc${x.na == null ? " (không đọc được chữ / màu quảng cáo)" : ""}</small>
        <div class="cr-ask-t">${edge(x, "a", a, !qa)}<span class="muted">→</span>${edge(x, "b", b, !qb)}</div></div>`;
    }).join("");
    return items + `<div class="cr-ask-btns"><button type="button" class="btn btn-white btn-sm" data-cr-ok="${v.id}">${F().icon("check")} Đúng Rồi</button>
      <button type="button" class="btn btn-red btn-sm" data-cr-fix="${v.id}" data-ranges='${JSON.stringify(ranges)}' ${need ? 'data-need="1"' : "disabled"}>${F().icon("trash")} Cắt Lại Theo Giờ Này</button></div>`;
  }
  document.addEventListener("click", async (e) => {
    const box = e.target.closest?.("#cuts-review .cut-fix");
    if (!box) return;
    const v = videos.find((x) => x.id === box.dataset.fix), vid = document.querySelector("#cuts-review .ad-preview");
    const ask = e.target.closest(".cr-ask"), at = (k) => unclock(ask?.querySelector(`input[name="${k}"]`)?.value);
    const show = (t) => { if (!v?.backup || !vid || !(t >= 0)) return; vid.hidden = false; vid.src = `${v.backup.video}#t=${Math.max(0, t - 4)},${t + 4}`; vid.play().catch(() => {}); vid.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
    const pl = e.target.closest("[data-cr-edge]");
    if (pl) return show(at(pl.closest(".cr-edge").querySelector("input").name));
    const nd = e.target.closest("[data-cr-nudge]");
    if (nd) {
      const inp = ask.querySelector(`input[name="${nd.dataset.crNudge}"]`), t = unclock(inp.value);
      if (!(t >= 0)) return;
      inp.value = clockD(Math.max(0, t + Number(nd.dataset.d)));
      crAskDirty(box);
      return show(unclock(inp.value));
    }
    // Cắt lại theo giờ trong các ô (đoạn chắc chắn giữ theo đề xuất)
    const fx = e.target.closest("[data-cr-fix]");
    if (fx) {
      const ranges = crAskRanges(box);
      if (!ranges) return F().toast("Giờ chưa đúng dạng (vd 15:38 hoặc 15:38,5)", { error: true });
      if (!confirm(`Cắt lại từ bản gốc ${ranges.length} đoạn (${ranges.map(([a, b]) => `${clockD(a)}–${clockD(b)}`).join(", ")})?`)) return;
      if (await redoCut(fx, fx.dataset.crFix, ranges, true)) {
        F().toast("Đang cắt lại phim này — duyệt tiếp các phim khác được");
        const v2 = videos.find((x) => x.id === fx.dataset.crFix);
        if (v2?.backup) learnCut(v2, v2.backup.video, ranges);
      }
      paintRedoAll();
      return;
    }
    const ok = e.target.closest("[data-cr-ok]");
    if (ok && v) { // mép cũ đúng → ghi nhận, học mẫu để tập sau tự xác minh
      const sec = box.closest(".cut-item"), ranges = crAskRanges(box) || [];
      crPill(sec, "ok", "Đã xác nhận", "Bạn đã xem và xác nhận mép đúng");
      box.hidden = true; box.innerHTML = "";
      if (v.backup) learnCut(v, v.backup.video, ranges);
      markCutOk(v); emit();
    }
  });
  function crAskDirty(box) {
    const changed = [...box.querySelectorAll(".cr-ask input")].some((i) => Math.abs((unclock(i.value) ?? -99) - Number(i.dataset.orig)) >= 0.05);
    const fx = box.querySelector("[data-cr-fix]");
    fx.disabled = !changed && fx.dataset.need !== "1";
    box.querySelector("[data-cr-ok]").disabled = changed;
  }
  function crAskRanges(box) {
    const fx = box.querySelector("[data-cr-fix]");
    if (!fx) return null;
    const ranges = JSON.parse(fx.dataset.ranges);
    for (const el of box.querySelectorAll(".cr-ask")) {
      const a = unclock(el.querySelector('input[name="a"]').value), b = unclock(el.querySelector('input[name="b"]').value);
      if (!(a >= 0 && b > a + 1)) return null;
      ranges[Number(el.dataset.i)] = [a, b];
    }
    return ranges;
  }
  // Học mẫu quảng cáo từ đoạn người xem đã xác nhận (trên bản gốc) → tập sau soát / dò tự nhận ra
  async function learnCut(v, url, ranges) {
    if (!url || !ranges.length) return;
    try {
      const A = await import(new URL("js/adcut.js", document.baseURI).href);
      const name = v.series ? `${v.series} · Tập ${v.episode ?? "?"}` : v.title;
      const learned = await A.learnAds({ url: new URL(url, location.href).href, ranges: ranges.map(([a, b]) => ({ a, b, word: "", label: `Quảng cáo trong ${name}`.slice(0, 80) })) });
      if (learned.length) { await syncAdTpl(A, true); F().toast(`Đã học ${learned.length} mẫu quảng cáo — tập sau tự xác minh mép`, { type: "info" }); }
    } catch {}
  }
  document.addEventListener("input", (e) => { const box = e.target.closest?.("#cuts-review .cut-fix"); if (box && e.target.closest(".cr-ask")) crAskDirty(box); });

  // Soát lại mép các phim đã cắt: dò mối nối trên bản gốc, đề xuất đoạn chuẩn
  let refining = false;
  document.addEventListener("click", async (e) => {
    const go = e.target.closest?.("[data-cut-refine]");
    if (go && refining) { F().toast("Đang soát phim khác — chờ xong rồi bấm lại", { type: "info" }); return; }
    if (go && !refining) {
      // data-cut-refine="<id>": chỉ soát phim đó (duyệt từng phim); để trống: soát tất cả
      const one = go.dataset.cutRefine;
      refining = true; go.disabled = true;
      const A = await import(new URL("js/adcut.js", document.baseURI).href);
      await syncAdTpl(A, false).catch(() => {}); // mẫu quảng cáo đã học ở máy khác → xác minh mép
      let fixable = 0, fresh = false;
      try {
        // Soát 2 phim cùng lúc (đọc phim qua mạng + đọc chữ chạy song song) — nhanh gần gấp đôi khi soát nhiều phim
        if (!fresh) { await loadVideos().catch(() => {}); fresh = true; }
        const boxes = [...document.querySelectorAll(one ? `#cuts-review .cut-fix[data-fix="${one}"]` : "#cuts-review .cut-fix")];
        const work = async (box) => {
          let v = videos.find((x) => x.id === box.dataset.fix);
          if (!v?.backup) return;
          box.hidden = false;
          paintFixProgress(box, 0, "Đang mở phim");
          crPill(box.closest(".cut-item"), "wait", "Đang soát");
          // Lấy lại thông tin bản gốc mới nhất (phim vừa cắt lại thì bản gốc cũ đã bị thay → link cũ báo 404)
          v = videos.find((x) => x.id === box.dataset.fix);
          if (!v?.backup) { crPill(box.closest(".cut-item"), "bad", "Mất bản gốc", "Vừa được cắt lại hoặc khôi phục — đóng hộp rồi mở lại để soát bản mới"); box.hidden = true; return; }
          box.scrollIntoView({ block: "nearest", behavior: "smooth" });
          try {
            // Đoạn cắt + phần lẻ "bỏ qua khi phát" ngay sau chỗ nối (cắt không nén chỉ cắt được tới khung chính) = đoạn quảng cáo đã xử lý
            const sorted = v.backup.cuts.slice().sort((x, y) => x[0] - y[0]);
            let gone = 0;
            const eff = sorted.map(([x, y]) => {
              const j = x - gone, sk = (v.adSkip || []).find(([p]) => Math.abs(p - j) < 0.3);
              gone += y - x;
              return [x, y + (sk ? sk[1] - sk[0] : 0)];
            });
            const r = await A.refineCuts({ url: new URL(v.backup.video, location.href).href, cuts: eff, keywords: squeezePref().adKeywords || [],
              onProgress: (p, stage) => paintFixProgress(box, p, stage) });
            const ranges = r.map((x) => (x.na != null ? [x.na, x.nb] : [x.a, x.b]));
            // Kết quả gọn: nhãn trạng thái trên thẻ + một dòng mỗi đoạn (giờ cũ → giờ đề xuất, nút xem) + nút cắt lại
            const cl = (t) => { const w = Math.floor(t), d = Math.floor((t - w) * 10 + 1e-6); return clock(w) + (d ? "," + d : ""); };
            const sec = box.closest(".cut-item");
            let miss = 0, over = 0, unsure = false, unread = false;
            const how = [...new Set(r.map((x) => (x.tpl ? "khớp mẫu quảng cáo đã học" : x.join ? "mối nối liền cảnh" : x.color ? "độ rực màu" : x.text ? "chữ quảng cáo" : "")).filter(Boolean))].join(", ");
            const rows = r.map((x) => {
              if (x.na == null) { unread = true; return ""; }
              const da = x.a - x.na, db = x.nb - x.b; // > 0: quảng cáo còn sót ở phía đó; < 0: đã cắt lẹm vào phim
              if (Math.abs(da) < 0.5 && Math.abs(db) < 0.5) { if (x.sure === false) unsure = true; return ""; }
              miss += Math.max(0, da) + Math.max(0, db); over += Math.max(0, -da) + Math.max(0, -db);
              if (x.sure === false || x.guess) unsure = true;
              return `<div class="cr-fix"><span>${clock(x.a)}–${clock(x.b)} ${F().icon("right")} <b>${cl(x.na)}–${cl(x.nb)}</b></span>
                <button type="button" class="cr-ib sm" data-cut-play="${v.id}" data-a="${x.na}" data-b="${x.nb}" title="Xem đoạn đề xuất">${F().icon("play")}</button></div>`;
            }).join("");
            const need = r.some((x) => x.na != null && (Math.abs(x.a - x.na) >= 0.5 || Math.abs(x.nb - x.b) >= 0.5));
            if (need) fixable++;
            // Chắc chắn = mọi mép đề xuất đã được xác minh (không phải "mép đoán" / "chưa chắc") → được cắt theo lượt "Cắt lại tất cả"
            const sure = r.every((x) => x.na == null || (x.sure !== false && !x.guess));
            const fmtS = (n) => String(Math.round(n * 10) / 10).replace(".", ",") + "s";
            if (!need) crPill(sec, unread ? "info" : unsure ? "info" : "ok", unread ? "Không đọc được" : unsure ? "Chưa chắc" : "Chuẩn",
              unread ? "Không đọc được chữ / màu quảng cáo quanh đoạn này — giữ nguyên" : unsure ? "Chữ quảng cáo chỉ hiện một phần, không khớp mẫu đã học, mối nối không liền cảnh — chưa đủ chắc để sửa" : "Mép đã chuẩn" + (how ? ` (xác minh bằng ${how})` : ""));
            else crPill(sec, sure ? "warn" : "info", [miss >= 0.5 ? "Sót " + fmtS(miss) : "", over >= 0.5 ? "Lố " + fmtS(over) : ""].filter(Boolean).join(" · ") + (sure ? "" : " ?"),
              (miss >= 0.5 ? `Còn sót ${fmtS(miss)} quảng cáo. ` : "") + (over >= 0.5 ? `Cắt lẹm ${fmtS(over)} phim. ` : "") + (sure ? "" : "Mép đề xuất chưa chắc — xem trước khi cắt."));
            box.innerHTML = need ? rows + `<button type="button" class="btn btn-red btn-sm cr-redo" data-cut-redo="${v.id}" data-sure="${sure ? 1 : 0}" data-ranges='${JSON.stringify(ranges)}'>${F().icon("trash")} Cắt lại theo mép chuẩn</button>` : "";
            box.hidden = !need;
            if (!need && !unsure && !unread) markCutOk(v); // soát báo chuẩn → không đếm vào số đỏ nữa
            // Mép chưa chắc / không đọc được → hiện ngay để người xem xác nhận: mép nào chưa chắc, giờ (sửa được ±1 giây), nút xem quanh mép
            if (r.some(crAsk)) {
              crPill(sec, "warn", "Cần xác nhận", "Máy chưa chắc mép — xem quanh mép rồi bấm Đúng hoặc sửa giờ và cắt lại");
              box.innerHTML = crAskBox(v, r, ranges);
              box.hidden = false;
            }
            paintRedoAll();
          } catch (err) {
            const nf = /\b404\b/.test(err.message);
            crPill(box.closest(".cut-item"), "bad", nf ? "Mất bản gốc" : "Lỗi", nf ? "Không mở được bản gốc (đã bị thay khi cắt lại, hoặc file trên nguồn lưu không còn). Đóng hộp, mở lại rồi soát lại." : err.message);
            box.hidden = false;
            box.innerHTML = `<small class="cr-err">${nf ? "Không mở được bản gốc — đóng hộp, mở lại rồi soát lại" : esc(err.message.slice(0, 120))}</small>`;
          }
                };
        let next = 0;
        await Promise.all([0, 1].map(async () => { while (next < boxes.length) await work(boxes[next++]); }));
        // Số phiên bản cách soát (đổi khi sửa thuật toán) — để biết máy đang chạy bản nào (bộ nhớ đệm cũ cho kết quả cũ)
        // Soát một phim: nhãn trên thẻ đã đủ; soát tất cả: báo tổng
        if (!one) F().toast(fixable ? `${fixable} phim nên cắt lại cho chuẩn — xem các thẻ có nhãn vàng` : "Đã soát xong — không phim nào cần cắt lại", { type: "info" });
      } finally { refining = false; go.disabled = false; emit(); } // cập nhật số đỏ "chờ soát mép"
      return;
    }
    const all = e.target.closest?.("[data-cut-redo-all]");
    if (all) { // cắt lại một lượt mọi phim có đề xuất chắc chắn
      const btns = [...document.querySelectorAll('#cuts-review [data-cut-redo][data-sure="1"]:not(:disabled)')];
      if (!btns.length) return;
      const names = btns.map((b) => b.closest(".cut-item")?.querySelector(".cut-head b")?.textContent || "").filter(Boolean);
      if (!confirm(`Cắt lại từ bản gốc theo mép chuẩn ${btns.length} phim?\n\n${names.join("\n")}`)) return;
      all.disabled = true;
      let ok = 0;
      for (const b of btns) if (await redoCut(b)) ok++;
      all.disabled = false; paintRedoAll();
      F().toast(`Đang cắt lại ${ok} phim theo mép chuẩn — xem tiến độ ở Phim của tôi; cắt xong máy tự kiểm tra chỗ nối`);
      return;
    }
    const redo = e.target.closest?.("[data-cut-redo]");
    if (redo) {
      const ranges = JSON.parse(redo.dataset.ranges);
      if (!confirm(`Cắt lại từ bản gốc ${ranges.length} đoạn theo mép chuẩn (${ranges.map(([a, b]) => `${clock(a)}–${clock(b)}`).join(", ")})?`)) return;
      if (await redoCut(redo)) F().toast("Đang cắt lại phim này — duyệt tiếp các phim khác được");
      paintRedoAll();
      return;
    }
  });
  // Thanh tiến độ soát mép: thanh chạy + bước đang làm + %; không đi lùi; vẽ một lần rồi chỉ cập nhật (thanh chạy mượt)
  function paintFixProgress(box, p, stage) {
    let el = box.querySelector(".cf-prog");
    if (!el) { box.innerHTML = `<div class="cf-prog"><div class="cf-bar"><i></i></div><div class="cf-line"><span class="cf-stage"></span><b class="cf-pct"></b></div><small class="muted cf-hint"></small></div>`; el = box.querySelector(".cf-prog"); el._p = 0; }
    el._p = Math.max(el._p, p || 0);
    const pct = Math.round(el._p * 100);
    el.querySelector(".cf-bar i").style.width = pct + "%";
    el.querySelector(".cf-stage").textContent = stage || "Đang soát mép";
    el.querySelector(".cf-pct").textContent = pct + "%";
    // Đọc chữ mà chưa nhích: lần đầu phải tải bộ đọc chữ
    el.querySelector(".cf-hint").textContent = /Đọc chữ/.test(stage || "") && pct <= 31 ? "Lần đầu cần tải bộ đọc chữ (~7 MB) — chờ chút" : "";
  }
  // Nút "Cắt lại tất cả theo mép chuẩn": đếm các phim đã soát có đề xuất chắc chắn
  function paintRedoAll() {
    const bar = document.querySelector("#cuts-review .cut-refine-bar");
    if (!bar) return;
    const sure = document.querySelectorAll('#cuts-review [data-cut-redo][data-sure="1"]:not(:disabled)').length;
    const unsure = document.querySelectorAll('#cuts-review [data-cut-redo][data-sure="0"]:not(:disabled)').length;
    let btn = bar.querySelector("[data-cut-redo-all]");
    if (!sure) { btn?.remove(); bar.querySelector(".redo-all-note")?.remove(); return; }
    if (!btn) { bar.querySelector("[data-cut-refine]").insertAdjacentHTML("afterend", `<button type="button" class="btn btn-red btn-sm" data-cut-redo-all></button>`); btn = bar.querySelector("[data-cut-redo-all]"); }
    btn.innerHTML = `${F().icon("trash")} Cắt lại tất cả ${sure} phim theo mép chuẩn`;
    bar.querySelector(".redo-all-note")?.remove();
    if (unsure) btn.insertAdjacentHTML("afterend", `<small class="muted redo-all-note">${unsure} phim mép chưa chắc — duyệt riêng từng phim</small>`);
  }
  // Cắt lại từ bản gốc theo đề xuất của một nút "Cắt lại theo mép chuẩn" → true nếu đã bắt đầu
  // Cắt lại theo mép chuẩn: cắt thẳng từ bản gốc đang lưu, xong mới thay bản đã cắt (không khôi phục trước) —
  // máy chủ quá tải / mất mạng / lỗi giữa chừng thì phim vẫn là bản đã cắt cũ, không lộ quảng cáo; bấm cắt lại lần nữa là được
  async function redoCut(redo, id = redo.dataset.cutRedo, ranges = JSON.parse(redo.dataset.ranges), verified = null) { // verified: giờ cắt đã soát chuẩn / người xem chọn
    redo.disabled = true;
    try {
      if (queue.some((j) => j.recut && j.parent === id && !j.error && !j.cancelled)) throw new Error("Phim này đang được cắt lại");
      await loadVideos(); // lấy link bản gốc mới nhất
      const v = videos.find((x) => x.id === id);
      if (!v?.backup) throw new Error("Không còn bản gốc để cắt lại");
      startCut(id, ranges, { hq: !!v.hq, mode: "review", notes: ranges.map(() => "Cắt lại theo mép chuẩn"), recut: true, verified: verified ?? redo.dataset.sure === "1" });
      // Giữ hộp mở để duyệt tiếp phim khác; phim này ghi "đang cắt lại"
      const sec = redo.closest(".cut-item");
      if (sec) {
        crPill(sec, "wait", "Đang cắt lại", "Xem tiến độ ở Phim của tôi — lỗi giữa chừng thì phim vẫn giữ bản đã cắt cũ");
        sec.querySelector(".cut-fix").innerHTML = `<small class="muted">Cắt lại ${ranges.map(([a, b]) => `${clock(a)}–${clock(b)}`).join(", ")} · xem tiến độ ở Phim của tôi</small>`;
        sec.querySelectorAll(".cr-btns button").forEach((b) => { b.disabled = true; });
      }
      return true;
    } catch (err) { redo.disabled = false; F().toast(err.message, { error: true }); return false; }
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-cut-play]");
    if (!b) return;
    const v = videos.find((x) => x.id === b.dataset.cutPlay), vid = document.querySelector("#cuts-review .ad-preview");
    if (!v?.backup || !vid) return;
    // Phát từ 3 giây trước đoạn cắt tới 3 giây sau, để thấy rõ chỗ nối
    const a = Number(b.dataset.a), z = Number(b.dataset.b);
    vid.hidden = false;
    vid.src = `${v.backup.video}#t=${Math.max(0, a - 3)},${z + 3}`;
    vid.play().catch(() => {});
    vid.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });

  // Cắt quảng cáo bản Switch 720p cho khớp phim gốc: máy chủ gộp mọi lần cắt phim gốc sau lúc tạo bản Switch (/nxcuts) → ghép lại không nén
  async function cutNx(id) {
    const v = videos.find((x) => x.id === id);
    if (!v?.lite || queue.some((j) => j.nxOf === id)) return false;
    const { cuts = [] } = await api(`/api/videos/${id}/nxcuts`);
    if (!cuts.length) return false;
    const name = v.series ? `${v.series} · Tập ${v.episode ?? "?"}` : v.title;
    queue.push({ key: Math.random().toString(36).slice(2), file: { name: v.title + ".mp4", size: v.lite.size || 0 }, pct: 0, state: "Chờ cắt quảng cáo bản Switch…",
      single: true, squeeze: { cut: cuts }, cutMode: "switch", nxOf: id, title: v.title, res: v.lite.res || 720,
      src: { url: new URL(v.video + (v.video.includes("?") ? "&" : "?") + "lite=1", location.href).href, size: v.lite.size || 0 },
      probe: { thumb: null, duration: v.duration || null, height: v.lite.res || 720 } });
    F().toast(`Đang cắt quảng cáo bản Switch của “${name}”`);
    paintUploads(); pump();
    return true;
  }

  // mode: auto (dò sâu tự cắt) | keyword (dò theo từ khoá) | smart (dò thông minh, bản cũ) | review (duyệt đoạn AI tìm) | manual; notes: chữ quảng cáo đọc được từng đoạn → lịch sử cắt
  // recut: cắt lại từ bản gốc đang lưu (đoạn theo giờ bản gốc), xong mới thay bản đã cắt — lỗi giữa chừng phim vẫn là bản đã cắt cũ
  function startCut(id, ranges, { hq = false, mode = "manual", notes = [], recut = false, verified = false } = {}) {
    const v = videos.find((x) => x.id === id);
    if (!v || (recut && !v.backup)) return false;
    const add = (vid, url, size, title, height) => queue.push({
      key: Math.random().toString(36).slice(2), file: { name: title + ".mp4", size: size || 0 }, pct: 0, state: recut ? "Chờ cắt lại từ bản gốc…" : "Chờ cắt quảng cáo…",
      single: true, squeeze: { cut: ranges }, cutMode: mode, cutNotes: notes, recut, verified, parent: vid, title, src: { url: new URL(url, location.href).href, size: size || 0 },
      probe: { thumb: null, duration: (recut ? null : v.duration) || null, height: height || null },
    });
    add(v.id, recut ? v.backup.video : v.video, recut ? v.backup.size : v.size, v.title, v.res);
    if (hq && v.hq && (!recut || v.hq.backup)) add(v.hq.id, recut ? v.hq.backup.video : v.hq.video, v.hq.size, v.title + " (bản chất lượng cao)", v.hq.res);
    paintUploads(); pump();
  }

  // Tên bộ đã có khớp với tên này (không phân biệt hoa thường, dấu, khoảng trắng): "Thanh tra mau muc" ↔ "Thanh Tra Mẫu Mực"
  function matchSeries(name) {
    if (!name) return null;
    const k = loose(name);
    return k ? videos.find((v) => v.series && loose(v.series) === k)?.series || null : null;
  }
  // Số tập đã dùng của một bộ: tập đã có + tập đang chờ / đang tải lên
  const episodesOf = (series) => [
    ...videos.filter((v) => v.series && loose(v.series) === loose(series)).map((v) => v.episode),
    ...queue.filter((j) => j.series && loose(j.series) === loose(series)).map((j) => j.episode),
  ].filter(Boolean);
  const nextEpisode = (series) => Math.max(0, ...episodesOf(series)) + 1;

  async function pump() {
    // Nén / phụ đề / dò quảng cáo / chuyển kho chạy độc lập với tải lên: trước đây gọi sau "if (starting) return" → một phim
    // đang kẹt ở bước chuẩn bị tải lên làm cả hàng nén đứng im ở "Chờ nén…"
    pumpSqueeze();
    pumpAi();
    pumpMove();
    if (starting) return;
    // Số phim tải cùng lúc: mạng tải lên của máy là có hạn — chia cho 5 phim thì phim nào cũng rùa bò, không phim nào xong sớm.
    // Tải ít phim một lúc: mỗi phim nhanh gấp mấy lần, tập nào xong là lên web luôn (tổng thời gian không đổi)
    const parallel = Math.min(Math.max(1, storages?.length || 1), fileLanes());
    const ready = (j) => !j.ai && !j.adscan && !j.move && !j.error && !j.cancelled && !j.begun && (!j.squeeze || j.squeezed);
    while (running < parallel) {
      const job = queue.find(ready);
      if (!job) break;
      job.begun = true;
      running++;
      // Chờ máy chủ chọn xong nguồn cho phim này rồi mới bắt đầu phim tiếp theo,
      // để phim sau thấy nguồn kia đang bận và được chia sang nguồn khác.
      starting = true;
      const started = new Promise((resolve) => { job.onStarted = resolve; });
      runJob(job).finally(() => { running--; job.onStarted?.(); pump(); });
      await started;
      starting = false;
    }
    const wait = queue.filter(ready);
    if (wait.length && running >= parallel) {
      wait.forEach((j, i) => { j.state = `Chờ lượt tải · thứ ${i + 1} — đang tải ${running} phim cùng lúc cho nhanh`; });
      paintUploads();
    }
  }
  // Máy tính 3 phim, điện thoại 2, mạng yếu / tiết kiệm dữ liệu 1. Chỉnh tay: localStorage "fimll:upFiles"
  function fileLanes() {
    let set = 0;
    try { set = Number(localStorage.getItem("fimll:upFiles")); } catch {}
    return set >= 1 && set <= 6 ? set : fileLanesAuto();
  }
  function fileLanesAuto() {
    const c = navigator.connection;
    if (c?.saveData || /(^|-)(2g|3g)$/.test(c?.effectiveType || "")) return 1;
    return matchMedia("(pointer: coarse)").matches ? 2 : 3;
  }

  // Tải thẳng lên phiên Google Drive: gửi tuần tự từng đoạn (Content-Range), Google trả 308 = nhận xong đoạn, 200/201 = đủ file.
  // Lỗi → hỏi máy chủ Google đã nhận tới đâu rồi gửi tiếp từ đó. Đoạn đầu tiên đã hỏng ngay (Google chặn trình duyệt) → false: qua máy chủ.
  async function driveDirectUpload(job, file, report, inflight) {
    const { uploadId, chunkSize, session } = job.start;
    const status = () => api(`/api/upload/${uploadId}/status`);
    let at = job.done.size ? (await status().catch(() => null))?.received ?? 0 : 0, okOnce = false, fails = 0;
    if (at >= file.size) return true;
    job.direct = true;
    while (at < file.size) {
      if (job.cancelled) throw Object.assign(new Error("Đã huỷ"), { cancelled: true });
      const end = Math.min(file.size, at + chunkSize);
      try {
        await putPart(job, session, file.slice(at, end), (loaded) => { inflight.set("d", loaded); report(); }, { "content-range": `bytes ${at}-${end - 1}/${file.size}` }, [308]);
        inflight.delete("d");
        at = end; okOnce = true; fails = 0;
        const full = at >= file.size ? Math.ceil(file.size / chunkSize) : Math.floor(at / chunkSize);
        for (let n = 1; n <= full; n++) job.done.add(n);
        post(`/api/upload/${uploadId}/part?direct=1&bytes=${at}`, {}).catch(() => {}); // để "Tải tiếp" biết đã tới đâu
        report();
      } catch (e) {
        inflight.delete("d");
        if (e.cancelled) throw e;
        const st = await status().catch(() => null);
        if (st?.done) return true;
        const got = st?.received ?? at;
        if (!okOnce && got <= at) { // chưa đoạn nào qua được → Google không cho trình duyệt này tải thẳng
          job.driveDirect = false; job.direct = false;
          job.done = new Set(Array.from({ length: Math.floor(got / chunkSize) }, (_, i) => i + 1));
          return false;
        }
        if (got > at) { at = got; okOnce = true; fails = 0; continue; }
        if (++fails >= 5) throw Object.assign(e, { resumable: true });
        job.state = `Lỗi mạng, thử lại (${fails}/5)…`; paintUploads();
        await new Promise((r) => setTimeout(r, 2000 * fails));
      }
    }
    return true;
  }

  function putPart(job, url, blob, onProgress, headers = {}, okStatus = []) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      (job.xhrs ||= new Set()).add(xhr);
      xhr.addEventListener("loadend", () => job.xhrs.delete(xhr));
      xhr.open("PUT", url);
      for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
      xhr.upload.onprogress = (e) => onProgress(e.loaded);
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText); } catch {}
        xhr.status && (xhr.status < 300 || okStatus.includes(xhr.status)) ? resolve(data) : reject(Object.assign(new Error(data.error || "Lỗi " + xhr.status), { status: xhr.status }));
      };
      xhr.onerror = () => reject(new Error("Mất kết nối mạng"));
      xhr.onabort = () => reject(Object.assign(new Error("Đã huỷ"), { cancelled: true }));
      xhr.send(blob);
    });
  }

  async function runJob(job) {
    const { file } = job;
    const remove = () => {
      const i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1);
      job.squeezeDone?.cleanup(); // xoá bản nén tạm trên máy
      paintUploads(); keepAwake();
    };
    keepAwake();
    try {
      job.error = false;
      job.state = "Đang chuẩn bị…"; paintUploads();
      const { thumb: thumb0, duration, height } = job.probe || (job.probe = await probe(file));
      const thumb = job.hqOf || job.parent || job.nxOf ? null : thumb0; // bản gắn kèm không cần ảnh bìa riêng
      if (job.cancelled) return remove();
      const ext = ((file.name.match(/\.([a-z0-9]{1,5})$/i) || [])[1] || "mp4").toLowerCase();
      let title = job.resume?.title || job.title || fileTitle(file.name);
      const attach = job.hqOf || job.parent || job.nxOf || null; // tải lên để gắn vào một phim có sẵn (ẩn khỏi danh sách)
      if (job.resume) { // tải tiếp lượt tải dở: dùng lại phiên cũ, bỏ qua các phần đã xong
        job.start ||= { id: job.resume.id, uploadId: job.resume.uploadId, chunkSize: job.resume.chunkSize, storageName: job.resume.storageName, session: job.resume.session };
        job.done ||= new Set(job.resume.done);
        job.onStarted?.(); job.onStarted = null;
      }
      if (!job.start) {
        if (!job.series && !job.single && !attach) {
          const p = parseName(file.name);
          // Gộp vào bộ đã có khi tên bộ đọc từ file khớp (kể cả khác dấu / hoa thường),
          // hoặc khi phim không có số tập nhưng tên trùng một bộ đã có → thành tập tiếp theo.
          const known = matchSeries(p.series) || (!p.series && matchSeries(p.title));
          job.series = known || p.series;
          job.episode = p.series && !(known && episodesOf(known).includes(p.episode)) ? p.episode
            : known ? nextEpisode(known) : null;
        }
        const { series = null, episode = null } = job;
        // Tên file bị Android đổi thành số (1000187335.mp4) mà đã vào một bộ → đặt tên "Tập N" thay cho dãy số
        if (numericName(file) && series && episode) title = `Tập ${episode}`;
        job.start = await post("/api/upload/start", {
          title: job.nxOf ? `${title} (bản Switch)` : job.parent ? `${title} (${job.cutInfo ? "đã cắt quảng cáo" : "bản nén"})` : title, series, episode, ext, type: file.type || "video/" + ext, size: file.size, duration,
          filename: file.name, res: job.res || height || null, hqOf: job.nxOf ? null : attach, nxOf: job.nxOf || null, replace: !!job.cutInfo, publishAt: attach ? null : job.publishAt || null, adult: !!job.adult,
        }).finally(() => { job.onStarted?.(); job.onStarted = null; });
      }
      job.onStarted?.(); job.onStarted = null;
      if (job.cancelled) throw Object.assign(new Error("Đã huỷ"), { cancelled: true }); // huỷ trong lúc máy chủ đang tạo phiên
      if (job.bgTried) { // các phần đã tải dưới nền: hỏi máy chủ để không tải lại
        const p = (await api("/api/uploads").catch(() => [])).find((x) => x.uploadId === job.start.uploadId);
        if (p) job.done = new Set(p.done);
      }
      job.done ||= new Set();
      const { uploadId, chunkSize } = job.start;
      job.target = job.start.storageName;
      const total = Math.ceil(file.size / chunkSize);
      // Tải dưới nền: giao các phần còn lại cho trình duyệt, tải tiếp kể cả khi tắt màn hình / đóng trang
      if (bgOn() && !job.bgFailed && (job.start.parallel ?? job.resume?.parallel)) {
        if (thumb && !job.thumbSent) { job.thumbSent = true; await api(`/api/videos/${job.start.id}/thumb`, { method: "PUT", body: thumb }).catch(() => {}); }
        try {
          await startBackground(job, title, total, chunkSize);
          if (job.cancelled) { // bấm Huỷ đúng lúc đang giao cho trình duyệt
            await job.bg?.abort().catch(() => {});
            try { localStorage.removeItem("fimll:bg:" + uploadId); } catch {}
            throw Object.assign(new Error("Đã huỷ"), { cancelled: true });
          }
          return;
        } catch (e) {
          if (e.cancelled) throw e;
          if (job.cancelled) throw Object.assign(new Error("Đã huỷ"), { cancelled: true });
          job.bgFailed = true; // trình duyệt từ chối → tải như bình thường
        }
      }
      const t0 = Date.now();
      const doneBytes = () => [...job.done].reduce((a, n) => a + Math.min(chunkSize, file.size - (n - 1) * chunkSize), 0);
      const base0 = doneBytes();
      // Tải nhiều phần cùng lúc (R2 / S3); Google Drive phải tải tuần tự
      const todo = Array.from({ length: total }, (_, i) => i + 1).filter((n) => !job.done.has(n));
      const inflight = new Map(); // phần đang gửi → số byte đã gửi
      const marks = []; // [lúc, số byte] trong 20 giây gần nhất → tốc độ hiện tại (không phải trung bình từ đầu, vốn tính cả lúc chờ)
      const report = () => {
        const done = doneBytes() + [...inflight.values()].reduce((a, x) => a + x, 0);
        // Không cho % đi lùi khi một phần gửi lỗi phải gửi lại (phần đó được tính lại từ đầu)
        job.pct = Math.max(job.pct || 0, Math.min(100, (done / file.size) * 100));
        const now = Date.now();
        marks.push([now, done]);
        while (marks.length > 2 && now - marks[0][0] > 20000) marks.shift();
        const span = (now - marks[0][0]) / 1000;
        const speed = span >= 3 ? Math.max(0, done - marks[0][1]) / span : (done - base0) / Math.max(1, (now - t0) / 1000);
        const left = (file.size - done) / Math.max(1, speed);
        job.state = `→ ${job.target}${job.direct ? (job.start.session ? " (thẳng tới Google)" : " (thẳng tới kho)") : ""} · ${job.pct.toFixed(0)}% · ${(speed / 1e6).toFixed(1)} MB/s · còn ${fmtDur(left) || "vài giây"}` +
          (inflight.size > 1 ? ` · ${inflight.size} luồng` : "") + (job.retrying ? ` · đang gửi lại ${job.retrying} phần lỗi mạng` : "");
        paintUploads();
      };
      let next = 0, failed = null;
      // Tải thẳng lên kho (S3 / R2 có khoá): xin sẵn link có chữ ký theo lô; kho không cho (CORS, kho tích hợp, Drive) → qua máy chủ như cũ
      const parallelOk = !(job.start.parallel === false || job.resume?.parallel === false);
      if (job.direct === undefined) job.direct = parallelOk ? null : false;
      job.urls ||= new Map();
      const directUrl = async (n) => {
        const hit = job.urls.get(n);
        if (hit && hit.exp > Date.now()) return hit.url;
        const want = todo.filter((x) => !job.done.has(x) && x >= n).slice(0, 40);
        const r = await post(`/api/upload/${uploadId}/urls`, { parts: want.length ? want : [n] }).catch(() => ({ direct: false }));
        if (!r.direct) { job.direct = false; return null; }
        for (const [k, u] of Object.entries(r.urls)) job.urls.set(Number(k), { url: u, exp: Date.now() + 5 * 3_600_000 });
        return job.urls.get(n)?.url || null;
      };
      let directOk = 0;
      const sendPart = async (n) => {
        const offset = (n - 1) * chunkSize;
        const blob = file.slice(offset, Math.min(file.size, offset + chunkSize));
        for (let attempt = 0; attempt < 5; attempt++) {
          if (job.cancelled) throw Object.assign(new Error("Đã huỷ"), { cancelled: true });
          if (failed) return;
          const du = job.direct !== false ? await directUrl(n) : null;
          if (du) {
            try {
              await putPart(job, du, blob, (loaded) => { inflight.set(n, loaded); report(); });
              await post(`/api/upload/${uploadId}/part?n=${n}&direct=1`, {});
              directOk++; job.direct = true;
              inflight.delete(n); job.done.add(n); report();
              return;
            } catch (e) {
              inflight.delete(n);
              if (e.cancelled) throw e;
              job.urls.delete(n);
              // Chưa phần nào tải thẳng được (kho chặn trình duyệt) → chuyển hẳn sang đường qua máy chủ, gửi lại ngay phần này
              if (!directOk && (!e.status || e.status === 403)) { job.direct = false; attempt--; continue; }
              if (attempt === 4) throw Object.assign(e, { resumable: true });
              job.state = `Lỗi mạng, thử lại (${attempt + 1}/5)…`; paintUploads();
              await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
              continue;
            }
          }
          try {
            await putPart(job, `/api/upload/${uploadId}/part?n=${n}`, blob, (loaded) => { inflight.set(n, loaded); report(); });
            inflight.delete(n);
            job.done.add(n);
            report();
            return;
          } catch (e) {
            inflight.delete(n);
            if (e.cancelled || e.status === 400 || e.status === 404) throw e;
            if (attempt === 4) throw Object.assign(e, { resumable: true });
            job.state = `Lỗi mạng, thử lại (${attempt + 1}/5)…`; paintUploads();
            job.retrying = (job.retrying || 0) + 1;
            await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
            job.retrying--;
          }
        }
      };
      // Google Drive: trình duyệt gửi thẳng tới Google (không vòng qua máy chủ) — Google chặn thì tải qua máy chủ như cũ
      if (job.start.session && job.driveDirect !== false) {
        const ok = await driveDirectUpload(job, file, report, inflight);
        if (ok) { todo.length = 0; for (let n = 1; n <= total; n++) job.done.add(n); }
        else { // chuyển sang tải qua máy chủ, tiếp từ phần Google đã nhận đủ
          const left = Array.from({ length: total }, (_, i) => i + 1).filter((n) => !job.done.has(n));
          todo.splice(0, todo.length, ...left);
        }
      }
      const lanes = job.start.parallel === false || job.resume?.parallel === false ? 1 : uploadLanes();
      await Promise.all(Array.from({ length: Math.min(lanes, todo.length) }, async () => {
        while (next < todo.length && !failed) {
          try { await sendPart(todo[next++]); } catch (e) {
            if (!failed) { failed = e; for (const x of job.xhrs || []) x.abort(); }
          }
        }
      }));
      if (failed) throw failed;
      if (job.cancelled) throw Object.assign(new Error("Đã huỷ"), { cancelled: true });
      job.state = "Đang hoàn tất…"; paintUploads();
      await post(`/api/upload/${uploadId}/complete`);
      if (job.cancelled) { // bấm Huỷ khi máy chủ đang ghép file: xoá luôn phim vừa tạo
        await api(`/api/videos/${job.start.id}`, { method: "DELETE" }).catch(() => {});
        return remove();
      }
      if (thumb) await api(`/api/videos/${job.start.id}/thumb`, { method: "PUT", body: thumb }).catch(() => {});
      if (attach) {
        // Nén phim đã có: đổi file → phim giữ nguyên mọi thứ nhưng phát bản nén; file gốc thành bản chất lượng cao (hoặc xoá)
        if (job.parent) {
          try {
            if (job.cutInfo) {
              const body = { with: job.start.id, ...job.cutInfo, mode: job.cutMode, notes: job.cutNotes, recut: !!job.recut, verified: !!job.verified };
              // Máy chủ quá tải lúc thay file: thử lại sau 3 giây; lần đầu thực ra đã xong (file tạm đã thuộc phim) thì coi như xong
              const r = await post(`/api/videos/${job.parent}/replace`, body).catch(async (e) => {
                if (![502, 503, 504].includes(e.status)) throw e;
                await new Promise((res) => setTimeout(res, 3000));
                return post(`/api/videos/${job.parent}/replace`, body).catch((e2) => {
                  if (e2.status === 400 && /không thuộc/.test(e2.message)) return {};
                  throw e2;
                });
              });
              verifyCut(job.parent, job.cutInfo.cuts); // kiểm tra file mới còn sót quảng cáo quanh chỗ nối không (chạy ngầm)
              // Phim có bản Switch: cắt tiếp bản Switch cùng các đoạn (ghép không nén) để hai bản khớp giờ phụ đề
              if (r?.nxPending) { await loadVideos().catch(() => {}); cutNx(job.parent).catch(() => {}); }
            }
            else await post(`/api/videos/${job.parent}/swap`, { with: job.start.id, dropOriginal: job.squeeze.mode === "only" });
          } catch (e) { // không đổi được → bỏ bản nén vừa tải, phim giữ nguyên
            await api(`/api/videos/${job.start.id}`, { method: "DELETE" }).catch(() => {});
            remove();
            throw Object.assign(e, { cancelled: true, notice: true });
          }
        }
        remove();
        pending = pending.filter((p) => p.uploadId !== uploadId);
        await Promise.all([loadVideos(), loadStorages()]);
        emit();
        F().toast(job.nxOf && job.cutInfo
          ? `Đã cắt ${job.cutInfo.cuts.length} đoạn quảng cáo khỏi bản Switch của “${title}”`
          : job.nxOf
          ? `Đã tạo bản Switch ${resLabel(job.res)} cho “${title}” (${fmtSize(file.size)}) — trình duyệt Switch tự phát bản này, máy khác vẫn xem bản gốc`
          : job.cutInfo
          ? `Đã cắt ${job.cutInfo.cuts.length} đoạn quảng cáo khỏi “${title}” (bớt ${fmtDur(job.cutInfo.cuts.reduce((n, [a, b]) => n + b - a, 0)) || "vài giây"})`
          : job.parent
          ? `Đã nén “${title}”: ${fmtSize(job.orig.size)} → ${fmtSize(file.size)}${job.squeeze.mode === "only" ? " (đã xoá bản gốc)" : " · bản gốc thành bản chất lượng cao cho ChillX"}`
          : `Đã gắn bản gốc chất lượng cao (${resLabel(job.res) || "gốc"}) cho “${title}” — chỉ ChillX xem được`);
        return;
      }
      if (job.replaceId) { // tải lại file hỏng: bản mới đã lên → xoá bản hỏng, chuyển tiến độ xem sang bản mới
        await api(`/api/videos/${job.replaceId}`, { method: "DELETE" }).catch(() => {});
        delete check.results[job.replaceId]; delete check.play[job.replaceId];
        F().forget?.(["u-" + job.replaceId]);
      }
      await (job.adult ? fanzaAuto(job.start.id) : autoLookupFor(job.start.id)).catch(() => {});
      if (job.vip) await post(`/api/videos/${job.start.id}/publish`, { at: job.publishAt || null, vip: job.vip }, "PUT").catch(() => {});
      // Nén + giữ bản gốc: tải tiếp bản gốc (xếp cuối hàng, để các tập nén xong được lên web trước) rồi gắn làm bản chất lượng cao
      if (job.orig && job.squeeze?.mode === "keep") {
        queue.push({ key: Math.random().toString(36).slice(2), file: job.orig, pct: 0, state: "Chờ tải bản gốc…", single: true,
          hqOf: job.start.id, title, res: job.probe?.height || null, probe: { thumb: null, duration, height: job.probe?.height } });
      }
      remove();
      pending = pending.filter((p) => p.uploadId !== uploadId);
      await Promise.all([loadVideos(), loadStorages()]);
      emit();
      scheduleOrderCheck(videos.find((v) => v.id === job.start.id)?.series);
      F().toast(`Đã tải “${title}” lên ${job.target}` + (job.orig ? ` (bản nén ${resLabel(job.res)}, ${fmtSize(file.size)})` : "")
        + (job.publishAt > Date.now() ? ` · công chiếu ${premWhen(job.publishAt)}` : ""));
    } catch (e) {
      // Mất mạng / máy ngủ giữa chừng: giữ phiên tải để bấm "Tải tiếp" (không phải tải lại từ đầu)
      const keep = job.start && !e.cancelled && !job.cancelled && (e.resumable || !e.status || e.status >= 500);
      if (job.start && !keep) post(`/api/upload/${job.start.uploadId}/abort`).catch(() => {});
      if (e.notice) F().toast(`Không thay được bản nén cho “${job.title || fileTitle(job.file.name)}”: ${e.message}`, { error: true });
      if (e.cancelled || job.cancelled) return remove();
      if (e.status === 401) { status.authed = false; updateChrome(); emit(); }
      job.error = true;
      job.resumable = keep;
      job.state = "Lỗi: " + e.message + (keep ? " — bấm “Tải tiếp” để tải nốt phần còn lại" : "");
      paintUploads();
      keepAwake();
    }
  }

  // ---------- Nhận diện & sửa thứ tự tập ----------
  // Số tập lấy từ tên file gốc (hoặc tên phim nếu là phim cũ); tập trùng số / thiếu số được xếp nối tiếp theo tên file.
  const natural = (a, b) => a.localeCompare(b, "vi", { numeric: true, sensitivity: "base" });
  const loose = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, "");
  function orderProposal(show) {
    const seen = new Set();
    const rows = show.episodes.map((e) => {
      const p = parseName(e.source || e.title);
      // Tên file gốc: tin số tập trong đó. Phim cũ (chỉ có tên): chỉ tin khi tên bộ khớp, tránh nhầm tên tập lấy từ TMDB.
      const sameShow = p.series && (loose(show.title).startsWith(loose(p.series)) || loose(p.series).startsWith(loose(show.title)));
      const ok = p.series && (e.source || sameShow);
      const dup = !!e.source && seen.has(e.source.toLowerCase());
      if (e.source) seen.add(e.source.toLowerCase());
      return { e, det: ok ? p.episode : null, fromFile: !!(e.source && p.series), dup };
    });
    const sorted = [...rows].sort((a, b) => (a.det ?? a.e.episode ?? 1e9) - (b.det ?? b.e.episode ?? 1e9)
      || natural(a.e.source || a.e.title, b.e.source || b.e.title) || a.e.created - b.e.created);
    let prev = 0;
    for (const r of sorted) {
      const want = r.det ?? r.e.episode;
      r.to = want && want > prev ? want : prev + 1;
      prev = r.to;
    }
    const changes = sorted.filter((r) => r.to !== r.e.episode);
    changes.dups = rows.filter((r) => r.dup).length;
    return changes;
  }
  async function applyOrder(show, changes, { quiet = false } = {}) {
    await post("/api/videos/bulk", { action: "renumber", ids: changes.map((r) => r.e.cloudId), episodes: changes.map((r) => r.to) });
    await loadVideos();
    // Bộ đã liên kết TMDB: cập nhật lại tên / mô tả tập theo số tập mới
    const fresh = library().find((m) => m.show && m.title === show.title);
    if (fresh?.meta?.tmdbId) await resync(fresh, { quiet: true }).catch(() => {});
    emit();
    if (!quiet) F().toast(`Đã sắp xếp lại ${changes.length} tập của “${show.title}”`);
  }
  // Sau khi tải lên: tự sửa nếu số tập nhận diện từ tên file khác số đang lưu
  const touchedSeries = new Set();
  let orderTimer;
  function scheduleOrderCheck(series) {
    if (!series) return;
    touchedSeries.add(series.toLowerCase());
    clearTimeout(orderTimer);
    orderTimer = setTimeout(async () => {
      if (queue.some((j) => !j.error && !j.cancelled)) return scheduleOrderCheck(series); // chờ tải xong hết
      for (const key of [...touchedSeries]) {
        touchedSeries.delete(key);
        const show = library().find((m) => m.show && m.title.toLowerCase() === key);
        if (!show) continue;
        const changes = orderProposal(show);
        if (changes.dups) F().toast(`“${show.title}” có ${changes.dups} tập bị tải trùng file — vào trang bộ phim → Kiểm tra thứ tự tập`);
        else if (changes.length && changes.every((r) => r.fromFile)) {
          await applyOrder(show, changes, { quiet: true }).catch(() => {});
          F().toast(`Đã tự sửa thứ tự ${changes.length} tập của “${show.title}” theo tên file`);
        }
      }
    }, 2500);
  }
  function orderDialog(show) {
    const changes = orderProposal(show);
    if (!changes.length) return F().toast(changes.dups ? `Thứ tự tập đúng, nhưng có ${changes.dups} tập bị tải trùng file` : "Thứ tự tập đã đúng ✓");
    F().openModal(`<button class="modal-close" data-close aria-label="Đóng">${F().icon("close")}</button>
      <div class="modal-body"><h2>Sắp xếp lại tập — ${esc(show.title)}</h2>
        <p class="muted">Nhận diện từ tên file gốc. Kiểm tra rồi bấm Áp dụng.</p>
        ${changes.dups ? `<p class="form-error">Có ${changes.dups} tập tải trùng cùng một file (đánh dấu “trùng”) — nên xoá bớt bản trùng.</p>` : ""}
        <table class="order-table"><thead><tr><th>Tên file</th><th>Hiện tại</th><th></th><th>Đúng</th></tr></thead><tbody>
          ${changes.map((r) => `<tr><td>${esc(r.e.source || r.e.title)}${r.dup ? ` <span class="order-dup">trùng</span>` : ""}</td><td>${r.e.episode ?? "?"}</td><td>→</td><td><b>${r.to}</b></td></tr>`).join("")}
        </tbody></table>
        <div class="btns"><button class="btn btn-red" data-cloud="apply-order" data-item="${esc(show.id)}">Áp dụng (${changes.length} tập)</button>
          <button class="btn btn-gray" data-close>Để sau</button></div>
      </div>`, { narrow: true });
  }

  // Số luồng tải song song: máy tính 6, điện thoại 4; mạng tiết kiệm / 2G-3G 2.
  // Mạng nhanh (đo được ≥ 20 Mbps) thêm 2 luồng — mỗi luồng là một phần 20 MB gửi qua máy chủ tới kho.
  function uploadLanes() {
    const c = navigator.connection;
    if (c?.saveData || /(^|-)(2g|3g)$/.test(c?.effectiveType || "")) return 2;
    const base = matchMedia("(pointer: coarse)").matches ? 4 : 6;
    return base + (c?.downlink >= 20 ? 2 : 0);
  }

  // ---------- Tải dưới nền (Background Fetch: Chrome / Edge trên Android và máy tính) ----------
  const bgSupported = () => "BackgroundFetchManager" in window && "serviceWorker" in navigator && /^https?:$/.test(location.protocol);
  const bgOn = () => { try { return bgSupported() && localStorage.getItem("fimll:bgUpload") !== "0"; } catch { return bgSupported(); } };
  async function startBackground(job, title, total, chunkSize) {
    const { file } = job, { uploadId } = job.start;
    const reg = await navigator.serviceWorker.ready;
    const requests = [];
    for (let n = 1; n <= total; n++) {
      if (job.done.has(n)) continue;
      const offset = (n - 1) * chunkSize;
      requests.push(new Request(`/api/upload/${uploadId}/part?n=${n}`, {
        method: "PUT", credentials: "same-origin", body: file.slice(offset, Math.min(file.size, offset + chunkSize)),
      }));
    }
    const base = [...job.done].reduce((a, n) => a + Math.min(chunkSize, file.size - (n - 1) * chunkSize), 0);
    job.bgTried = true;
    const bg = await reg.backgroundFetch.fetch(`up-${uploadId}-${Date.now().toString(36)}`, requests, {
      title: `Đang tải lên “${title}”`, icons: [{ src: "icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    });
    try { localStorage.setItem("fimll:bg:" + uploadId, JSON.stringify({ title, size: file.size, base, id: job.start.id, target: job.target })); } catch {}
    watchBackground(job, bg, base);
  }
  function watchBackground(job, bg, base) {
    job.bg = bg;
    const paint = () => {
      const done = base + (bg.uploaded || 0);
      job.pct = Math.max(job.pct || 0, Math.min(100, (done / job.file.size) * 100)); // trình duyệt gửi lại phần lỗi: % không lùi
      if (!bg.result) job.state = bg.uploaded ? `Đang tải dưới nền → ${job.target || "R2"} · ${job.pct.toFixed(0)}% — có thể tắt màn hình hoặc rời trang`
        : "Đang chờ tải dưới nền (trình duyệt tải lần lượt từng phim)…";
      else if (bg.result === "success") job.state = "Đang hoàn tất…";
      else {
        job.error = true; job.resumable = !!job.file.slice; job.bg = null;
        job.state = "Tải dưới nền bị gián đoạn — đang kiểm tra…"; // service worker báo lỗi chi tiết ngay sau
      }
      paintUploads();
    };
    bg.addEventListener("progress", paint);
    paint();
  }
  // Trình duyệt báo xong (service worker đã gọi hoàn tất)
  navigator.serviceWorker?.addEventListener("message", async (e) => {
    const m = e.data;
    if (m?.type !== "bg-upload") return;
    try { localStorage.removeItem("fimll:bg:" + m.uploadId); } catch {}
    const job = queue.find((j) => j.start?.uploadId === m.uploadId);
    if (m.ok) {
      if (job) { queue.splice(queue.indexOf(job), 1); paintUploads(); }
      pending = pending.filter((p) => p.uploadId !== m.uploadId);
      await Promise.all([loadVideos(), loadStorages()]);
      if (m.id) await autoLookupFor(m.id).catch(() => {});
      emit();
      scheduleOrderCheck(videos.find((v) => v.id === m.id)?.series);
      F().toast(`Đã tải xong “${job?.file.name ? fileTitle(job.file.name) : "phim"}”`);
    } else if (job && job.file.slice) {
      // Tải dưới nền lỗi nhưng trang còn mở: tự tải tiếp trực tiếp các phần còn thiếu
      job.bg = null; job.bgFailed = true;
      job.error = false; job.resumable = true;
      job.state = "Tải dưới nền gặp lỗi (" + (m.error || "mất kết nối") + ") — đang tải tiếp trực tiếp…";
      paintUploads();
      retryJob(job);
    } else if (job) {
      job.error = true; job.resumable = false; job.bg = null;
      job.state = "Chưa tải xong (" + (m.error || "mất kết nối") + ") — vào mục Phim tải dở, chọn lại file để tải tiếp";
      paintUploads();
      loadPending();
    } else loadPending();
  });
  // Mở lại trang: hiện các phim đang tải dưới nền
  async function restoreBackground() {
    if (!bgSupported()) return;
    try {
      const reg = await navigator.serviceWorker.ready;
      for (const id of await reg.backgroundFetch.getIds()) {
        if (!id.startsWith("up-")) continue;
        const bg = await reg.backgroundFetch.get(id);
        const uploadId = id.split("-")[1];
        if (!bg || bg.result || queue.some((j) => j.start?.uploadId === uploadId)) continue;
        let info = {};
        try { info = JSON.parse(localStorage.getItem("fimll:bg:" + uploadId)) || {}; } catch {}
        const job = { key: Math.random().toString(36).slice(2), file: { name: info.title || "Phim", size: info.size || bg.uploadTotal || 1 },
          pct: 0, state: "", begun: true, start: { uploadId, id: info.id }, target: info.target };
        queue.push(job);
        watchBackground(job, bg, info.base || 0);
      }
      paintPending();
    } catch {}
  }

  // Giữ màn hình sáng khi đang tải (điện thoại tắt màn hình sẽ làm trình duyệt dừng tải)
  let wakeLock = null;
  async function keepAwake() {
    const busy = queue.some((j) => !j.error && !j.cancelled && !j.bg);
    try {
      if (busy && !wakeLock && document.visibilityState === "visible" && navigator.wakeLock) {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => { wakeLock = null; });
      } else if (!busy && wakeLock) { await wakeLock.release(); wakeLock = null; }
    } catch { wakeLock = null; }
  }
  // Quay lại trang: giữ màn hình sáng lại và tự tải tiếp các phim bị gián đoạn
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    keepAwake();
    for (const j of queue) if (j.error && j.resumable && j.file.slice && !j.bgFailed && !bgOn()) retryJob(j);
  });
  function retryJob(job) {
    job.error = false; job.begun = false; job.state = "Đang tải tiếp…";
    paintUploads();
    pump();
  }

  // Lượt tải dở trên máy chủ (đóng trang / tắt máy giữa chừng) → chọn lại đúng file để tải tiếp
  let pending = [];
  async function loadPending() {
    try { pending = await api("/api/uploads"); } catch { pending = []; }
    paintPending();
  }
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "vừa xong" : m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.round(m / 60)} giờ trước` : `${Math.round(m / 1440)} ngày trước`; };
  function pendingHtml() {
    const mine = new Set(queue.map((j) => j.start?.uploadId || j.resume?.uploadId).filter(Boolean));
    const list = pending.filter((p) => !mine.has(p.uploadId));
    if (!list.length) return "";
    const left = list.reduce((n, p) => n + Math.max(0, p.size - p.done.length * p.chunkSize), 0);
    return `<section class="pending-box">
      <div class="pending-head">
        <div><b>${F().icon("clock")} ${list.length} phim tải dở</b>
          <small class="muted">Còn khoảng ${fmtSize(left)} · phần đã tải được giữ lại, chọn lại đúng file trên máy để tải nốt</small></div>
        <span class="pending-btns">
          ${list.length > 1 ? `<label class="btn btn-red btn-sm">${F().icon("upload")} Tải tiếp tất cả
            <input type="file" accept="${VIDEO_ACCEPT}" multiple hidden data-resume-all /></label>` : ""}
          ${list.length > 1 ? `<button class="btn btn-gray btn-sm" data-cloud="pending-abort-all">Huỷ tất cả</button>` : ""}
        </span>
      </div>
      ${list.map((p) => {
        const pct = Math.round((p.done.length / Math.max(1, p.total)) * 100);
        const rest = Math.max(0, p.size - p.done.length * p.chunkSize);
        return `<div class="upload-item pending">
          <div class="upload-name"><b>${esc(p.series ? `${p.series} · Tập ${p.episode ?? "?"}` : p.title)}</b>
            ${p.source ? `<small class="muted">File gốc: ${esc(p.source)}</small>` : ""}</div>
          <span class="pending-btns">
            <label class="btn btn-red btn-sm">${F().icon("upload")} Tải tiếp
              <input type="file" accept="${VIDEO_ACCEPT}" hidden data-resume="${p.uploadId}" /></label>
            <button class="btn btn-gray btn-sm" data-cloud="pending-abort" data-upload="${p.uploadId}">Huỷ</button>
          </span>
          <div class="upload-bar"><i style="width:${pct}%"></i></div>
          <div class="upload-state">${pct}% · còn ${fmtSize(rest) || "ít"} / ${fmtSize(p.size)} · ${esc(p.storageName)} · bắt đầu ${ago(p.created)}</div>
        </div>`;
      }).join("")}
    </section>`;
  }
  // Khớp file trên máy với phim tải dở: cùng dung lượng (ưu tiên trùng cả tên file gốc)
  function matchPending(file, used = new Set()) {
    const free = pending.filter((p) => !used.has(p.uploadId) && p.size === file.size &&
      !queue.some((j) => (j.resume?.uploadId || j.start?.uploadId) === p.uploadId));
    return free.find((p) => p.source === file.name) || (free.length === 1 || !free.some((p) => p.source) ? free[0] : null) || null;
  }
  function resumeWith(p, file) {
    queue.push({ key: Math.random().toString(36).slice(2), file, pct: (p.done.length / p.total) * 100, state: "Đang chờ tải tiếp…", resume: p });
  }
  function paintPending() {
    const box = document.getElementById("pending-uploads");
    if (box) box.innerHTML = pendingHtml();
  }
  document.addEventListener("change", (e) => {
    if (e.target.form?.id === "move-form" && !e.target.closest(".sq-pick")) { syncSqueezePick(e.target.form); return; }
    // Mọi bảng chọn phim / tập (nén, dò quảng cáo, phụ đề AI, hẹn giờ, chuyển kho, xuất phụ đề, kiểm tra định dạng, tập sạch quảng cáo…)
    if (e.target.form && e.target.closest(".sq-pick")) {
      const t = e.target, form = t.form;
      if (t.matches("[data-sq-all]")) form.querySelectorAll('.sq-pick input[name="v"]').forEach((b) => { b.checked = t.checked; });
      if (t.matches("[data-sq-group]")) t.closest(".sq-pick-group").querySelectorAll('input[name="v"]').forEach((b) => { b.checked = t.checked; });
      syncSqueezePick(form);
      return;
    }
    if (e.target.matches?.("[data-enc-toggle]")) {
      try {
        localStorage.setItem("fimll:enc", e.target.checked ? "1" : "0");
        localStorage.removeItem("fimll:encFail"); localStorage.removeItem("fimll:encFails"); sessionStorage.removeItem("fimll:encOff");
      } catch {}
      F().encSetup?.();
      F().toast(e.target.checked ? "Đã bật mã hoá phim khi phát trên máy này" : "Đã tắt mã hoá phim trên máy này");
      return;
    }
    if ((e.target.name === "sq" || e.target.name === "sqPreset") && e.target.form?.querySelector(".sq-box")) {
      const form = e.target.form;
      paintSqueezeEstimate(form, form._sqItems || chosenFiles.map((file) => ({ file }))).catch(() => {});
      return;
    }
    if (e.target.matches?.("[data-up-files]")) {
      try { if (e.target.value) localStorage.setItem("fimll:upFiles", e.target.value); else localStorage.removeItem("fimll:upFiles"); } catch {}
      F().toast(`Tải lên ${e.target.value ? e.target.value + " phim" : fileLanesAuto() + " phim (tự động)"} cùng lúc`);
      pump();
      return;
    }
    if (e.target.matches?.("[data-bg-upload]")) {
      try { localStorage.setItem("fimll:bgUpload", e.target.checked ? "1" : "0"); } catch {}
      F().toast(e.target.checked ? "Đã bật tải dưới nền" : "Đã tắt tải dưới nền — giữ trang mở khi tải");
      return;
    }
    if (e.target.matches?.("[data-resume-all]") && e.target.files?.length) {
      const used = new Set();
      let ok = 0;
      for (const f of e.target.files) { const p = matchPending(f, used); if (p) { used.add(p.uploadId); resumeWith(p, f); ok++; } }
      const miss = e.target.files.length - ok;
      e.target.value = "";
      paintUploads(); paintPending(); pump();
      F().toast(ok ? `Đang tải tiếp ${ok} phim${miss ? ` · ${miss} file không khớp phim tải dở nào` : ""}` : "Không file nào khớp phim tải dở (cần đúng file gốc, đúng dung lượng)", { error: !ok });
      return;
    }
    const input = e.target.closest?.("[data-resume]");
    if (!input || !input.files?.[0]) return;
    const p = pending.find((x) => x.uploadId === input.dataset.resume);
    const file = input.files[0];
    input.value = "";
    if (!p) return;
    if (file.size !== p.size) {
      F().toast(`File này khác file đang tải dở (cần đúng ${fmtSize(p.size)}). Hãy chọn đúng file gốc.`, { error: true });
      return;
    }
    queue.push({ key: Math.random().toString(36).slice(2), file, pct: (p.done.length / p.total) * 100, state: "Đang chờ tải tiếp…", resume: p });
    paintUploads(); paintPending();
    pump();
  });

  // Việc trong hàng đợi: đang chạy (đang tải / nén / làm phụ đề…) hay đang chờ tới lượt
  const jobLive = (j) => !j.error && !j.cancelled && !j.review;
  const jobRunning = (j) => jobLive(j) && !!(j.begun || j.squeezeBusy);
  const jobWaiting = (j) => jobLive(j) && !jobRunning(j);
  const jobVideos = (j) => [j.parent, j.nxOf, j.aiFor, j.adFor, j.move?.id, j.hqOf, j.start?.id].filter(Boolean);
  const jobShown = (j) => mineFilter === "running" ? jobRunning(j) : mineFilter === "waiting" ? jobWaiting(j) : true;
  function jobChipsHtml() {
    const run = queue.filter(jobRunning).length, wait = queue.filter(jobWaiting).length;
    if (!run && !wait && !["running", "waiting"].includes(mineFilter)) return "";
    return `<button class="chip job-chip ${mineFilter === "running" ? "active" : ""}" data-cloud="filter" data-value="running">${run ? `<i class="live-dot"></i>` : ""}Đang chạy (${run})</button>
      <button class="chip job-chip ${mineFilter === "waiting" ? "active" : ""}" data-cloud="filter" data-value="waiting">Đang chờ (${wait})</button>`;
  }
  function uploadsHtml() {
    const active = queue.some((j) => !j.error && !j.cancelled && !j.bg);
    const list = queue.filter(jobShown);
    const waiting = queue.filter(jobWaiting), nxWait = waiting.filter((j) => j.nxOf);
    return (waiting.length > 1 ? `<div class="up-bulk">${nxWait.length > 1 ? `<button class="btn btn-gray btn-sm" data-cloud="cancel-waiting" data-nx="1">${F().icon("close")} Huỷ ${nxWait.length} bản Switch đang chờ</button>` : ""}
      <button class="btn btn-gray btn-sm" data-cloud="cancel-waiting">${F().icon("close")} Huỷ cả ${waiting.length} việc đang chờ</button></div>` : "") +
      (active ? `<p class="upload-hint">${F().icon("info")} Giữ trang này mở và màn hình sáng cho tới khi tải xong.
      Nếu bị gián đoạn, phim sẽ nằm ở mục “Phim tải dở” để tải tiếp — không mất phần đã tải.</p>` : "") +
      (!list.length && mineFilter === "running" ? `<p class="empty">Không có việc nào đang chạy.</p>` : !list.length && mineFilter === "waiting" ? `<p class="empty">Không có việc nào đang chờ.</p>` : "") + list.map((j) => `
      <div class="upload-item ${j.error ? "failed" : ""}" data-up="${j.key}">
        <div class="upload-name">${esc(j.parent || j.ai || j.adscan || j.move ? j.title : j.file.name)} ${j.ai || j.adscan ? "" : `<span class="muted">· ${fmtSize(j.file.size)}</span>`}
          ${j.move ? `<span class="up-tag">Chuyển kho → ${esc(j.move.toName)}</span>` : j.adscan ? `<span class="up-tag red">Dò quảng cáo</span>` : j.squeeze?.cut ? `<span class="up-tag red">Cắt quảng cáo</span>` : j.nxOf ? `<span class="up-tag">Bản Switch 720p</span>` : j.ai ? `<span class="up-tag gold">Phụ đề AI</span>` : j.hqOf ? `<span class="up-tag gold">Bản gốc · ChillX</span>` : j.publishAt ? `<span class="up-tag">Công chiếu ${premWhen(j.publishAt)}</span>` : j.squeeze && !j.squeezeSkipped ? `<span class="up-tag">Nén ${j.squeeze.preset}p</span>` : ""}</div>
        <span class="pending-btns">
          ${j.error && j.resumable && j.file.slice ? `<button class="btn btn-red btn-sm" data-cloud="retry" data-job="${j.key}">Tải tiếp</button>` : ""}
          ${j.review ? `<button class="btn btn-red btn-sm" data-cloud="ad-review" data-job="${j.key}">Xem &amp; cắt</button>` : ""}
          <button class="btn btn-gray btn-sm" data-cloud="${j.error || j.review ? "dismiss" : "cancel"}" data-job="${j.key}">
            ${j.error ? "Đóng" : j.review ? "Bỏ qua" : "Huỷ"}</button></span>
        <div class="upload-bar"><i style="width:${j.pct.toFixed(1)}%"></i></div>
        <div class="upload-state">${esc(j.state)}</div>
      </div>`).join("");
  }
  // Chỉ vẽ lại cả danh sách khi có thay đổi (thêm / bớt phim, lỗi…); còn % và trạng thái thì cập nhật tại chỗ
  // → nút Huỷ / Tải tiếp không bị thay mới giữa lúc đang bấm.
  let uploadsSig = "";
  function paintUploads() {
    const sig = mineFilter + queue.map((j) => `${j.key}:${j.error ? 1 : 0}${j.resumable ? 1 : 0}${j.cancelled ? 1 : 0}${j.bg ? 1 : 0}${j.review ? 1 : 0}${jobRunning(j) ? 1 : 0}`).join("|");
    const changed = sig !== uploadsSig;
    if (changed) queueMicrotask(() => F().paintBell?.()); // thêm / bớt phim đang tải → chuông tính lại (ở mọi trang)
    const chips = document.getElementById("job-chips");
    if (chips && changed) chips.innerHTML = jobChipsHtml();
    const box = document.getElementById("uploads");
    if (!box) { uploadsSig = sig; return; }
    if (changed || box.children.length === 0 && queue.length) {
      uploadsSig = sig;
      box.innerHTML = uploadsHtml();
      return;
    }
    for (const j of queue.filter(jobShown)) {
      const row = box.querySelector(`[data-up="${j.key}"]`);
      if (!row) { box.innerHTML = uploadsHtml(); return; }
      row.querySelector(".upload-bar i").style.width = `${j.pct.toFixed(1)}%`;
      const st = row.querySelector(".upload-state");
      if (st.textContent !== j.state) st.textContent = j.state;
    }
  }

  // ---------- Trang ----------
  // Khung xám chờ tải (hiện ngay khi bấm vào trang, không để trang cũ đứng yên)
  function pageSkeleton(title, n = 5) {
    return `<div class="page"><div class="page-head"><h1>${esc(title)}</h1></div>
      <div class="sk-list">${Array.from({ length: n }, () => `<div class="sk sk-row"></div>`).join("")}</div></div>`;
  }
  function messagePage(app, title, text) {
    app.innerHTML = `<div class="page"><h1>${esc(title)}</h1><p class="empty">${text}</p></div>`;
  }

  // Đăng nhập (giống ứng dụng Android): tường poster nghiêng trôi chậm, ánh đỏ / tím, khung kính mờ
  // ---------- Xin cấp tài khoản (khách chưa có tài khoản) ----------
  // Gửi xong lưu mã yêu cầu trên máy → trang đăng nhập hiện "đang chờ duyệt" / "đã duyệt, đăng nhập được"
  const ACC_REQ_KEY = "fimll:accReq";
  const accReqGet = () => { try { return JSON.parse(localStorage.getItem(ACC_REQ_KEY) || "null"); } catch { return null; } };
  const accReqSet = (v) => { try { v ? localStorage.setItem(ACC_REQ_KEY, JSON.stringify(v)) : localStorage.removeItem(ACC_REQ_KEY); } catch {} };
  const accReqTo = () => window.NETCHILL_CONFIG?.contactEmail || "lienhe@netchill.id.vn";
  // Mail khách gửi cho quản trị viên: có link duyệt riêng — quản trị viên mở link thì yêu cầu mới hiện trong trang duyệt
  const accReqMailto = (r) => `mailto:${accReqTo()}?subject=${encodeURIComponent(`Xin cấp tài khoản Net & Chill: ${r.username}`)}&body=${encodeURIComponent(
    `Chào quản trị viên,\n\nMình xin cấp tài khoản Net & Chill:\n- Họ tên: ${r.name}\n- Tên đăng nhập: ${r.username}\n- Liên hệ: ${r.contact}\n` +
    (r.note ? `- Lời nhắn: ${r.note}\n` : "") + `\nBấm link này để xem và duyệt: ${location.origin}/#/users/${r.id}\n\nCảm ơn!`)}`;
  function accReqBoxHtml(st) {
    const r = accReqGet(), I = F().icon;
    if (r && (st || r.status) === "mail") return `<div class="acc-wait bad">${I("send")}<span><b>Chưa gửi mail yêu cầu “${esc(r.username)}”</b>
      <small>Yêu cầu chỉ tới quản trị viên khi bạn gửi mail. Bấm Gửi Mail, rồi bấm Gửi trong ứng dụng mail.</small></span>
      <a class="login-link" href="${esc(accReqMailto(r))}">Gửi Mail</a></div>`;
    if (r && (st || r.status) === "pending") return `<div class="acc-wait">${I("clock")}<span><b>Đã gửi yêu cầu cấp tài khoản “${esc(r.username)}”</b>
      <small>Đang chờ quản trị viên duyệt. Duyệt xong bạn đăng nhập bằng tên và mật khẩu đã chọn.</small></span>
      <button type="button" class="login-link" data-acc-req-check>Kiểm tra</button></div>`;
    if (r && st === "approved") return `<div class="acc-wait ok">${I("check")}<span><b>Tài khoản “${esc(r.username)}” đã được duyệt</b>
      <small>Đăng nhập bằng tên và mật khẩu bạn đã chọn.</small></span></div>`;
    if (r && st === "rejected") return `<div class="acc-wait bad">${I("info")}<span><b>Yêu cầu “${esc(r.username)}” chưa được duyệt</b>
      <small>Liên hệ ${esc(window.NETCHILL_CONFIG?.contactEmail || "lienhe@netchill.id.vn")} hoặc gửi lại yêu cầu khác.</small></span>
      <button type="button" class="login-link" data-acc-req>Gửi lại</button></div>`;
    return `<p class="login-note">Chưa có tài khoản?</p><button type="button" class="login-req-btn" data-acc-req>${I("user")} Xin Cấp Tài Khoản</button>`;
  }
  async function accReqRefresh(manual = false) {
    const r = accReqGet(), box = document.querySelector("[data-acc-req-box]");
    if (!r || !box) return;
    try {
      const st = (await api(`/api/acc-request?id=${encodeURIComponent(r.id)}`)).status;
      if (st === "gone") { accReqSet(null); box.innerHTML = accReqBoxHtml(); return; }
      box.innerHTML = accReqBoxHtml(st);
      if (st === "pending" && r.status !== "pending") accReqSet({ ...r, status: "pending" });
      if (st === "approved") { const u = document.querySelector('#login-form [name="username"]'); if (u && !u.value) u.value = r.username; accReqSet(null); }
      if (st === "rejected") accReqSet(null);
      if (manual && st === "pending") F().toast("Vẫn đang chờ duyệt", { type: "info" });
    } catch {}
  }
  function accReqDialog() {
    F().openModal(`
      <form class="form-pad acc-req-form" id="acc-req-form">
        <h2>Xin Cấp Tài Khoản</h2>
        <p class="muted">Điền thông tin rồi gửi mail cho quản trị viên (bắt buộc). Duyệt xong bạn đăng nhập bằng tên và mật khẩu chọn dưới đây.</p>
        <label class="field"><span>Họ tên</span><input name="name" maxlength="60" required autocomplete="name" /></label>
        <label class="field"><span>Liên hệ</span><input name="contact" maxlength="120" required placeholder="Email, số điện thoại hoặc Zalo" /></label>
        <label class="field"><span>Tên đăng nhập</span><input name="username" maxlength="32" required pattern="[a-z0-9._\-]{2,32}" autocapitalize="none" spellcheck="false" autocomplete="username"
          placeholder="chữ thường không dấu, số, . _ -" /></label>
        <label class="field"><span>Mật khẩu</span><input type="password" name="password" minlength="6" maxlength="200" required autocomplete="new-password" placeholder="Ít nhất 6 ký tự" /></label>
        <label class="field"><span>Lời nhắn</span><textarea name="note" rows="3" maxlength="500" placeholder="Bạn là ai, biết trang qua đâu… (không bắt buộc)"></textarea></label>
        <p class="form-error" id="acc-req-error"></p>
        <div class="btns"><button class="btn btn-red btn-sm">${F().icon("send")} Gửi Yêu Cầu Qua Mail</button><button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
      </form>`, { narrow: true });
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest?.("[data-acc-req]")) { e.preventDefault(); accReqDialog(); }
    else if (e.target.closest?.("[data-acc-req-check]")) accReqRefresh(true);
  });
  document.addEventListener("submit", async (e) => {
    const form = e.target;
    if (form.id !== "acc-req-form") return;
    e.preventDefault();
    const btn = form.querySelector("button:not([type])"), f = form.elements;
    const body = { name: f.name.value.trim(), contact: f.contact.value.trim(), username: f.username.value.trim().toLowerCase(), password: f.password.value, note: f.note.value.trim() };
    btn.disabled = true;
    try {
      const r = await post("/api/acc-request", body);
      const saved = { id: r.id, name: body.name, contact: body.contact, note: body.note, username: body.username, status: "mail" };
      accReqSet(saved);
      const box = document.querySelector("[data-acc-req-box]");
      if (box) box.innerHTML = accReqBoxHtml("mail");
      // Bắt buộc gửi mail: yêu cầu chỉ hiện với quản trị viên khi họ mở link duyệt trong mail này
      const mail = accReqMailto(saved);
      form.innerHTML = `<h2>Bước Cuối: Gửi Mail</h2>
        <p class="muted">Ứng dụng mail đang mở với nội dung điền sẵn gửi tới <b>${esc(accReqTo())}</b> — bấm <b>Gửi</b>.
          Yêu cầu chỉ tới quản trị viên khi bạn gửi mail này. Không thấy ứng dụng mail mở thì bấm nút dưới.</p>
        <div class="btns"><a class="btn btn-red btn-sm" href="${esc(mail)}">${F().icon("send")} Mở Lại Mail</a>
          <button type="button" class="btn btn-gray btn-sm" data-close>Đã Gửi Xong</button></div>`;
      location.href = mail;
    } catch (err) { document.getElementById("acc-req-error").textContent = err.message; btn.disabled = false; }
  });

  function renderLogin(app, next = "", reason = "") {
    const I = F().icon;
    app.innerHTML = `
      <div class="login-wrap">
        <div class="login-bg" aria-hidden="true"><div class="login-wall"></div></div>
        <div class="login-glow" aria-hidden="true"></div>
        <div class="login-inner">
          <img class="login-mark" src="icons/icon-192.png" alt="" width="84" height="84" />
          <div class="login-brand"><b>NET</b><i>&amp;</i><span>CHILL</span></div>
          <p class="login-tag">Phim hay mỗi tối · Phụ đề studio · Xem chung với bạn bè</p>
          <form class="login-box" id="login-form" data-next="${esc(next)}">
            <h1>Chào mừng trở lại 👋</h1>
            <p class="muted">${esc(reason || "Đăng nhập để xem tiếp phim của bạn")}</p>
            <label class="login-field">${I("user")}
              <input name="username" placeholder="Tên đăng nhập" autocomplete="username" autocapitalize="none" spellcheck="false" required autofocus /></label>
            <label class="login-field">${I("lock")}
              <input type="password" name="password" placeholder="Mật khẩu" autocomplete="current-password" required />
              <button type="button" class="login-eye" data-login-eye aria-label="Hiện mật khẩu" title="Hiện mật khẩu">${I("eye")}</button></label>
            <p class="form-error" id="login-error"></p>
            <button class="login-submit">Đăng nhập ${I("right")}</button>
            <div class="login-req" data-acc-req-box>${accReqBoxHtml()}</div>
          </form>
          <div class="login-feats">
            <span>${I("star")}4K</span><span>${I("cc")}Phụ đề Việt</span><span>${I("download")}Xem offline</span><span>${I("users")}Xem chung</span>
          </div>
        </div>
      </div>`;
    // Tường poster: phim công khai (nếu chủ trang bật danh sách công khai)
    api("/api/public/videos").then((list) => {
      const pics = [...new Set(list.map((v) => v.vposter || v.thumb).filter(Boolean))].sort(() => Math.random() - 0.5).slice(0, 24);
      const wall = app.querySelector(".login-wall");
      if (!pics.length || !wall) return;
      wall.innerHTML = Array.from({ length: 6 }, (_, c) => `<div class="login-col">${Array.from({ length: 10 }, (_, k) =>
        `<i style="background-image:url('${esc(pics[(c * 7 + k * 3) % pics.length])}')"></i>`).join("")}</div>`).join("");
      wall.classList.add("on");
    }).catch(() => {});
    accReqRefresh();
  }

  // Trả về true nếu trang đã được hiển thị (chưa sẵn sàng / chưa đăng nhập / lỗi cấu hình).
  async function gate(app) {
    if (!ready) {
      app.innerHTML = `<div class="page"><p class="empty">Đang tải…</p></div>`;
      await readyPromise;
      F().rerender();
      return true;
    }
    if (!status) {
      messagePage(app, "Phim của tôi", "Tính năng tải phim cần chạy Net & Chill trên Cloudflare Workers. Xem hướng dẫn trong README.");
      return true;
    }
    if (!status.configured) {
      messagePage(app, "Phim của tôi", "Máy chủ chưa đặt mật khẩu. Hãy thêm secret <code>FIMLL_PASSWORD</code> cho Worker (xem README).");
      return true;
    }
    if (!status.db) {
      messagePage(app, "Phim của tôi", "Worker chưa gắn cơ sở dữ liệu D1 (binding <code>DB</code>). Xem README.");
      return true;
    }
    if (!status.authed) { renderLogin(app, location.hash); return true; } // đăng nhập xong quay lại đúng trang (vd link duyệt trong mail)
    if (!canEdit()) {
      messagePage(app, "Không có quyền", `Tài khoản <b>${esc(status.user?.username || "")}</b> chỉ có quyền xem phim, không quản lý được phim hay cài đặt.`);
      return true;
    }
    return false;
  }

  // ----- Lọc / sắp xếp / chọn nhiều -----
  let mineFilter = "all";
  let uploadChoice = "auto"; // lựa chọn lần trước trong cửa sổ "Gộp vào đâu?"
  let mineSort = "new";
  let selecting = false;
  const selected = new Set(); // id thẻ: "u-…" (phim lẻ) hoặc "s-…" (bộ phim)
  const collator = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });
  const SORTS = {
    new: { label: "Mới nhất", fn: (a, b) => b.created - a.created },
    old: { label: "Cũ nhất", fn: (a, b) => a.created - b.created },
    az: { label: "Tên A → Z", fn: (a, b) => collator.compare(a.title, b.title) },
    za: { label: "Tên Z → A", fn: (a, b) => collator.compare(b.title, a.title) },
  };

  function mineCard(m) {
    const html = F().card(m);
    const extra = selecting
      ? `<span class="card-check${selected.has(m.id) ? " on" : ""}" aria-hidden="true">${F().icon("check")}</span>`
      : `<span class="card-edit" role="button" tabindex="0" data-cloud="edit-item" data-item="${m.id}"
           title="Đổi tên / sửa thông tin" aria-label="Đổi tên ${esc(m.title)}">${F().icon("edit")}</span>`;
    return html.replace('<button class="card"', `<button class="card${selecting && selected.has(m.id) ? " selected" : ""}"`)
      .replace("</button>", extra + "</button>");
  }

  // Các phim (id trong cơ sở dữ liệu) ứng với những thẻ đang chọn, giữ thứ tự tập trong mỗi bộ.
  function selectedVideos() {
    const lib = library();
    return [...selected].flatMap((key) => {
      const m = lib.find((x) => x.id === key);
      return !m ? [] : m.show ? m.episodes : [m];
    });
  }

  function selectBarHtml() {
    const vids = selectedVideos();
    const hasSeries = vids.some((v) => v.series);
    return `
      <div class="select-bar">
        <span><b>${selected.size}</b> mục · ${vids.length} phim</span>
        <div class="btns">
          <button class="btn btn-white btn-sm" data-cloud="merge" ${vids.length ? "" : "disabled"}>Gộp thành bộ phim</button>
          ${hasSeries ? `<button class="btn btn-gray btn-sm" data-cloud="unmerge">Tách thành phim lẻ</button>` : ""}
          <button class="btn btn-gray btn-sm" data-cloud="adscan-selected" ${vids.length ? "" : "disabled"}>${F().icon("search")} Dò quảng cáo</button>
          <button class="btn btn-gray btn-sm" data-cloud="ai-sub-selected" ${vids.length ? "" : "disabled"}>${F().icon("spark")} Phụ đề AI</button>
          ${vids.some((v) => v.aiSub?.src) ? `<button class="btn btn-gray btn-sm" data-cloud="ai-retr-selected">${F().icon("spark")} Dịch lại sát nghĩa</button>` : ""}
          ${vids.some((v) => v.subtitle || v.aiSub) ? `<button class="btn btn-gray btn-sm" data-cloud="sub-upgrade-selected">${F().icon("spark")} Nâng cấp phụ đề</button>` : ""}
          ${canSqueeze() ? `<button class="btn btn-gray btn-sm" data-cloud="squeeze-selected" ${vids.length ? "" : "disabled"}>${F().icon("film")} Nén phim</button>` : ""}
          <button class="btn btn-gray btn-sm" data-cloud="probe-selected" ${vids.length ? "" : "disabled"}>${F().icon("search")} Kiểm tra định dạng</button>
          <button class="btn btn-gray btn-sm" data-cloud="bulk-delete" ${vids.length ? "" : "disabled"}>${F().icon("trash")} Xoá</button>
          <button class="btn btn-gray btn-sm" data-cloud="select-mode">Huỷ</button>
        </div>
      </div>`;
  }

  // Phần chung dài nhất của các tên, dùng làm gợi ý tên bộ phim khi gộp.
  function commonTitle(titles) {
    if (!titles.length) return "";
    let prefix = titles[0];
    for (const t of titles) while (!t.toLowerCase().startsWith(prefix.toLowerCase())) prefix = prefix.slice(0, -1);
    return prefix.replace(/[\s\-_.]*(tập|tap|ep|e|phần|phan)?\s*\d*$/i, "").trim();
  }

  function mergeForm() {
    const vids = selectedVideos();
    const existing = [...new Set(vids.map((v) => v.series).filter(Boolean))];
    const suggestion = existing[0] || commonTitle(vids.map((v) => v.title)) || "";
    const allSeries = [...new Set(videos.map((v) => v.series).filter(Boolean))];
    F().openModal(`
      <form class="form-pad" id="merge-form">
        <h2>Gộp ${vids.length} phim thành một bộ</h2>
        <label class="field"><span>Tên bộ phim</span>
          <input name="series" required maxlength="200" list="merge-series" value="${esc(suggestion)}" placeholder="Ví dụ: Thanh tra mẫu mực" />
          <datalist id="merge-series">${allSeries.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
          <small>Chọn tên một bộ đã có để thêm các phim này vào bộ đó.</small></label>
        <label class="field"><span>Đánh số tập theo</span>
          <select name="order" class="select" style="width:100%">
            <option value="name">Tên phim (tập 1, 2, 3… tự nhận theo số trong tên)</option>
            <option value="date">Ngày tải lên (cũ trước)</option>
            <option value="keep">Giữ số tập hiện có, phim chưa có số xếp cuối</option>
          </select></label>
        <label class="field"><span>Bắt đầu từ tập</span><input name="start" type="number" min="1" max="9999" value="1" /></label>
        <ol class="merge-preview" id="merge-preview"></ol>
        <p class="form-error" id="merge-error"></p>
        <div class="btns">
          <button class="btn btn-red btn-sm" type="submit">Gộp</button>
          <button class="btn btn-gray btn-sm" type="button" data-close>Huỷ</button>
        </div>
      </form>`, { narrow: true });
    const form = document.getElementById("merge-form");
    const preview = () => {
      const start = Math.max(1, Number(form.elements.start.value) || 1);
      document.getElementById("merge-preview").innerHTML = orderVideos(vids, form.elements.order.value)
        .map((v, i) => `<li><b>Tập ${start + i}</b> — ${esc(v.title)}</li>`).join("");
    };
    form.addEventListener("input", preview);
    preview();
  }

  function orderVideos(vids, how) {
    const list = [...vids];
    // Theo tên: ưu tiên số tập ghi trong tên ("tập 1", "ep 2", "S01E03"), còn lại xếp theo tên tự nhiên.
    const epOf = (v) => parseName(v.title + ".x").episode ?? Infinity;
    if (how === "name") list.sort((a, b) => epOf(a) - epOf(b) || collator.compare(a.title, b.title));
    else if (how === "date") list.sort((a, b) => a.created - b.created);
    else list.sort((a, b) => (a.episode ?? 1e9) - (b.episode ?? 1e9) || collator.compare(a.title, b.title));
    return list;
  }

  // Ô chọn file: thêm application/octet-stream để Chrome Android mở trình quản lý tệp (giữ nguyên tên file)
  // thay vì trình chọn ảnh/video của Android (đổi tên thành số, vd 1000187335.mp4). File không phải video bị lọc bỏ.
  const VIDEO_ACCEPT = "video/*,.mp4,.mkv,.mov,.webm,.m4v,application/octet-stream";
  const isVideo = (f) => f.type.startsWith("video/") || /\.(mp4|mkv|mov|webm|m4v|avi|ts|3gp)$/i.test(f.name);
  function onlyVideos(files) {
    const ok = files.filter((f) => f.size && isVideo(f));
    if (ok.length < files.length) F().toast(`Bỏ qua ${files.length - ok.length} file không phải video`, { error: !ok.length });
    return ok;
  }
  const numericName = (f) => /^\d{6,}\.[a-z0-9]+$/i.test(f.name);

  // Lựa chọn nén lần trước (nhớ trên máy này)
  const squeezePref = () => { try { return JSON.parse(localStorage.getItem("fimll:squeeze")) || {}; } catch { return {}; } };
  const SQ_MODES = [
    ["off", "Không nén", "Tải nguyên bản lên"],
    ["keep", "Nén + giữ bản gốc", "Mọi người xem bản nén · bản gốc chất lượng cao chỉ cho ChillX"],
    ["only", "Chỉ bản nén", "Tiết kiệm dung lượng nhất · không giữ bản gốc"],
  ];
  function squeezeHtml({ mode, preset } = squeezePref(), { modes = SQ_MODES } = {}) {
    mode = modes.some(([k]) => k === mode) ? mode : modes[0][0];
    preset = [1080, 720, 480].includes(preset) ? preset : 720;
    if (!canSqueeze()) return `<p class="muted small sq-off">${F().icon("info")} Muốn nén phim trước khi tải lên? Hãy mở trang bằng Chrome / Edge
      trên máy tính — trình duyệt này chưa hỗ trợ nén video.</p>`;
    return `
      <fieldset class="sq-box" data-mode="${mode}">
        <legend>${F().icon("film")} Nén phim <small class="muted">— ngay trên máy bạn, không tốn phí</small></legend>
        <div class="seg sq-modes">${modes.map(([k, l, sub]) => `
          <label title="${esc(sub)}"><input type="radio" name="sq" value="${k}" ${k === mode ? "checked" : ""} /><b>${l}</b></label>`).join("")}</div>
        <p class="muted small sq-sub">${esc(modes.find(([k]) => k === mode)[2])}</p>
        <label class="field sq-on"><span>Chất lượng bản nén (cho mọi người)</span>
          <select name="sqPreset" class="select">
            <option value="1080" ${preset === 1080 ? "selected" : ""}>1080p · nét (≈ 1,2 GB / giờ)</option>
            <option value="720" ${preset === 720 ? "selected" : ""}>720p · cân bằng (≈ 650 MB / giờ) — khuyên dùng</option>
            <option value="480" ${preset === 480 ? "selected" : ""}>480p · siêu nhẹ (≈ 370 MB / giờ)</option>
          </select></label>
        <p class="sq-est muted small" aria-live="polite"></p>
      </fieldset>`;
  }
  // Ước tính dung lượng sau khi nén (độ dài lấy từ file; file trình duyệt không đọc được thì ước theo dung lượng)
  const durCache = new WeakMap();
  const durationOf = (file) => {
    if (!durCache.has(file)) durCache.set(file, new Promise((resolve) => {
      const v = document.createElement("video"), url = URL.createObjectURL(file);
      let fired = false;
      const done = (d) => { if (fired) return; fired = true; URL.revokeObjectURL(url); v.removeAttribute("src"); v.load(); resolve(Number.isFinite(d) && d > 0 ? d : null); };
      v.preload = "metadata"; v.muted = true; v.onloadedmetadata = () => done(v.duration); v.onerror = () => done(null);
      setTimeout(() => done(null), 8000); v.src = url;
    }));
    return durCache.get(file);
  };
  async function paintSqueezeEstimate(form, items) {
    const box = form.querySelector(".sq-box"), out = form.querySelector(".sq-est");
    if (!box || !out) return;
    const mode = form.elements.sq.value, preset = Number(form.elements.sqPreset.value);
    box.dataset.mode = mode;
    const sub = form.querySelector(".sq-sub"), m = SQ_MODES.find(([k]) => k === mode);
    if (sub && m) sub.textContent = m[2];
    try { localStorage.setItem("fimll:squeeze", JSON.stringify({ ...squeezePref(), mode, preset })); } catch {}
    if (mode === "off") { out.textContent = ""; return; }
    const C = await compressor();
    const secs = await Promise.all(items.map((x) => x.seconds || (x.file ? durationOf(x.file) : null)));
    if (form.elements.sq.value !== mode || Number(form.elements.sqPreset.value) !== preset) return; // đã đổi lựa chọn
    let before = 0, after = 0, kept = 0, light = 0, total = 0;
    items.forEach((x, i) => {
      const size = x.size ?? x.file.size, sec = secs[i];
      const est = sec ? C.estimate(sec, preset) : size * 0.6;
      before += size; total += sec || 0;
      if (est > size * 0.8) { light++; after += size; } else { after += est; kept += size; }
    });
    const save = Math.max(0, Math.round((1 - after / before) * 100));
    out.innerHTML = `${items.length} phim · ${fmtSize(before)}${total ? ` · ${fmtDur(total)} · ${((before * 8) / total / 1e6).toFixed(1)} Mbps` : ""}
      → bản nén ≈ <b>${fmtSize(after)}</b>${save ? ` <span class="sq-save">−${save}%</span>` : ""}.
      ${mode === "keep" && kept ? `Giữ thêm bản gốc cho ChillX: tổng lưu ≈ <b>${fmtSize(after + kept)}</b>.` : ""}
      ${light ? `<br>${light === items.length ? "Phim đã khá nhẹ" : `${light} phim đã khá nhẹ`} — nén ${C.PRESETS[preset].label} không bớt được bao nhiêu nên
        ${light === items.length ? "sẽ giữ nguyên bản" : "những phim đó giữ nguyên bản"}${preset > 480 ? "; chọn mức thấp hơn nếu muốn tiết kiệm" : ""}.` : ""}
      ${light < items.length ? `<br>Nén mất khoảng ${total ? `${fmtDur(total / 5)}–${fmtDur(total / 1.5)}` : "vài phút mỗi phim"} tuỳ máy — giữ trang mở trong lúc nén.` : ""}`;
  }

  // Chọn file xong → hỏi gộp vào đâu: bộ có sẵn (tập nối tiếp), bộ mới, phim lẻ, hoặc tự nhận theo tên file.
  let chosenFiles = [];
  function uploadDialog(files) {
    files = onlyVideos(files);
    if (!files.length) return;
    // File đang tải dở (cùng tên gốc + dung lượng) → tải tiếp phần còn lại thay vì tải lại từ đầu
    const used = new Set();
    const again = files.map((f) => [f, pending.find((p) => !used.has(p.uploadId) && p.source === f.name && p.size === f.size &&
      !queue.some((j) => (j.resume?.uploadId || j.start?.uploadId) === p.uploadId) && used.add(p.uploadId))]).filter(([, p]) => p);
    if (again.length) {
      for (const [f, p] of again) resumeWith(p, f);
      paintUploads(); paintPending(); pump();
      F().toast(`${again.length} phim đang tải dở — tải tiếp phần còn lại, không tải lại từ đầu`);
      files = files.filter((f) => !again.some(([g]) => g === f));
      if (!files.length) return;
    }
    // Bộ đã hoàn thành không hiện ở đây (không gộp thêm tập)
    const shows = library().filter((m) => m.show && !m.done && !!m.adult === onAdultMine()).sort((a, b) => b.created - a.created);
    const parsed = files.map((f) => parseName(f.name));
    const known = parsed.filter((p) => p.series).length;
    if (!shows.some((m) => "s:" + m.title === uploadChoice) && uploadChoice.startsWith("s:")) uploadChoice = "auto";
    chosenFiles = files;
    // File không có tên bộ (vd 1000187335.mp4) → chọn sẵn bộ mới nhất thay vì để thành phim lẻ
    const choice = uploadChoice === "auto" && !known && shows.length ? "s:" + shows[0].title : uploadChoice;
    const row = (value, title, sub, extra = "") => `
      <label class="pick-row"><input type="radio" name="to" value="${esc(value)}" ${choice === value ? "checked" : ""} />
        <span><b>${title}</b>${sub ? `<small class="muted">${sub}</small>` : ""}${extra}</span></label>`;
    F().openModal(`
      <form class="form-pad" id="upload-to-form">
        <h2>${onAdultMine() ? `<b class="tag-18">18+</b> ` : ""}Tải ${files.length} phim lên — gộp vào đâu?</h2>
        <div class="pick-list">
          ${shows.map((m) => row("s:" + m.title, esc(m.title),
            `${m.episodes.length} tập → tập ${nextEpisode(m.title)}${files.length > 1 ? `–${nextEpisode(m.title) + files.length - 1}` : ""}`)).join("")}
          ${row("new", "Bộ phim mới", "", `<input name="newName" maxlength="200" placeholder="Tên bộ phim, ví dụ: Thanh Tra Mẫu Mực"
            value="${esc(parsed.find((p) => p.series)?.series || "")}" />`)}
          ${row("single", "Phim lẻ", "mỗi file một phim")}
          ${row("auto", "Tự nhận theo tên file", known
            ? `Nhận ra tên bộ ở ${known}/${files.length} file (ví dụ “${esc(parsed.find((p) => p.series).series)}” tập ${parsed.find((p) => p.series).episode})`
            : "Không file nào có tên bộ / số tập — sẽ thành phim lẻ")}
        </div>
        ${files.some(numericName) ? `<p class="muted small">Tên file đang là số (vd ${esc(files.find(numericName).name)}) do điện thoại đổi khi chọn từ
          Thư viện ảnh / video. Muốn giữ tên gốc: bấm Tải phim lên → chọn mục <b>Tệp</b> / <b>Downloads</b> thay vì Ảnh.</p>` : ""}
        ${squeezeHtml()}
        <ul class="muted small pick-files">${files.slice(0, 5).map((f) => `<li>${esc(f.name)}</li>`).join("")}${files.length > 5 ? `<li>… và ${files.length - 5} file khác</li>` : ""}</ul>
        <p class="form-error" id="upload-to-error"></p>
        <div class="btns">
          <button class="btn btn-red btn-sm" type="submit">${F().icon("upload")} Tải lên</button>
          <button class="btn btn-gray btn-sm" type="button" data-close>Huỷ</button>
        </div>
      </form>`, { narrow: true });
    const form = document.getElementById("upload-to-form");
    if (form?.elements.sq) paintSqueezeEstimate(form, files.map((file) => ({ file }))).catch(() => {});
  }

  // Nút chọn video để tải thêm tập vào một bộ (đánh số nối tiếp)
  const addEpisodesBtn = (name) => storages?.length === 0 ? "" : `
    <label class="btn btn-gray btn-sm">${F().icon("upload")} Tải thêm tập
      <input type="file" accept="${VIDEO_ACCEPT}" multiple hidden data-upload-to="${esc(name)}" /></label>`;

  // Ai được xem: mọi người / chỉ ChillX / ChillX xem trước đến ngày… / chỉ quản trị viên
  const VIP_HELP = {
    all: "Mọi tài khoản đều xem được.",
    chillx: "Người chưa có ChillX thấy phim nhưng bị khoá, kèm lời mời nâng cấp. Máy chủ chặn luôn file phim.",
    early: "Thành viên ChillX xem ngay; tới ngày đã chọn thì mở cho mọi người.",
    admin: "Chỉ tài khoản Quản trị viên thấy và xem được — thành viên không thấy trong danh sách, tìm kiếm, lịch chiếu, cũng không nhận thông báo. Hợp để duyệt phim trước khi đăng, hoặc gửi riêng bằng link chia sẻ.",
    keep: "Giữ nguyên cài đặt riêng của từng tập.",
  };
  function vipField(cur, { mixed = false } = {}) {
    const mode = mixed ? "keep" : !cur ? "all" : cur.admin ? "admin" : cur.until ? "early" : "chillx";
    const day = cur?.until ? new Date(cur.until).toISOString().slice(0, 10) : new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    return `
      <div class="field vip-field"><span>${F().icon("spark")} Ai được xem</span>
        <select name="vip" class="select" style="width:100%">
          ${mixed ? `<option value="keep" selected>Giữ nguyên từng tập (đang có tập độc quyền)</option>` : ""}
          <option value="all"${mode === "all" ? " selected" : ""}>Mọi người</option>
          <option value="chillx"${mode === "chillx" ? " selected" : ""}>Độc quyền ChillX</option>
          <option value="early"${mode === "early" ? " selected" : ""}>ChillX xem trước, mở cho mọi người từ ngày…</option>
          <option value="admin"${mode === "admin" ? " selected" : ""}>Chỉ Quản trị viên (ẩn hẳn với mọi tài khoản khác)</option>
        </select>
        <input type="date" name="vipUntil" value="${day}" min="${new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)}" ${mode === "early" ? "" : "hidden"} />
        <small data-vip-help>${VIP_HELP[mode] || VIP_HELP.chillx}</small></div>`;
  }

  // Phim 18+: ẩn khỏi trang chủ / tìm kiếm; chỉ nằm trong mục "Phim 18+" của tài khoản được cấp quyền
  // x: độc quyền Góc 18+ ("coin" mua lẻ | "chillx" | null), xprice: giá riêng (null = giá mặc định trong Cài đặt)
  // Góc 18+ đang tắt: ẩn hẳn mục này nhưng vẫn giữ giá trị cũ trong form (lưu không làm phim 18+ lộ ra danh sách thường)
  const adultField = (on, { mixed = false, x = null, xprice = null } = {}) => `<div${F().ADULT_ZONE ? "" : " hidden"}>
      <label class="toggle-row adult-row"><span><span><b class="tag-18">18+</b> Phim 18+${mixed ? " <small class='muted'>(đang có tập 18+)</small>" : ""}</span>
        <small>Chỉ Quản trị viên và tài khoản được cấp quyền “Xem phim 18+” mới thấy và xem được. Không hiện ở trang chủ, tìm kiếm, thông báo; hồ sơ trẻ em không bao giờ thấy.</small></span>
        <input type="checkbox" name="adult" ${on ? "checked" : ""} /></label>
      <div class="field adult-x"${on ? "" : " hidden"}><span>${F().icon("spark")} Độc quyền Góc 18+</span>
        <select name="adultX" class="select">
          <option value=""${!x ? " selected" : ""}>Không — xem miễn phí</option>
          <option value="coin"${x === "coin" ? " selected" : ""}>Độc quyền — mua bằng Coin</option>
          <option value="chillx"${x === "chillx" ? " selected" : ""}>Độc quyền — chỉ tài khoản ChillX</option>
        </select>
        <input name="adultXPrice" type="number" min="0" step="1000" placeholder="Giá Coin — để trống = giá mặc định" value="${xprice ?? ""}"${x === "coin" ? "" : " hidden"} />
        <small>Phim bộ: mua một lần xem cả bộ. Thành viên có gói VIP 18+ xem được mọi phim độc quyền.</small></div></div>`;
  const vipBody = (form) => ({ vip: form.elements.vip.value,
    vipUntil: form.elements.vip.value === "early" ? new Date(form.elements.vipUntil.value + "T00:00:00").getTime() : null });

  function seriesForm(show) {
    F().openModal(`
      <form class="form-pad" id="series-form" data-ids="${show.episodes.map((e) => e.cloudId).join(",")}" data-from="${esc(show.title)}" data-intro="${show.introEnd || ""}">
        <h2>Sửa bộ phim</h2>
        <label class="field"><span>Tên bộ phim</span>
          <input name="series" required maxlength="200" value="${esc(show.title)}" /></label>
        <label class="field"><span>Mô tả</span>
          <textarea name="description" rows="3" maxlength="2000" placeholder="Nội dung bộ phim… (không bắt buộc)">${esc(show.userDescription || "")}</textarea></label>
        ${coverField(show.poster, show.customPoster ? "Đang dùng ảnh bìa riêng của bộ." : "Đang dùng ảnh của tập đầu. Chọn ảnh để đặt ảnh bìa riêng cho cả bộ.")}
        ${vipField(show.vip, { mixed: show.vipEps > 0 && !show.vip })}
        ${adultField(show.adult, { mixed: show.adult && show.adultEps < show.episodes.length, x: show.excl, xprice: videos.find((x) => x.id === show.episodes[0]?.cloudId)?.xprice ?? null })}
        ${metaFields(show.meta || {}, { series: true })}
        <label class="toggle-row"><span><b>✓ Đã hoàn thành (trọn bộ)</b>
          <small>Bộ đã chiếu hết. Khi tải phim lên, bộ này không còn trong danh sách “gộp vào đâu”.</small></span>
          <input type="checkbox" name="done" ${show.done ? "checked" : ""} /></label>
        ${show.customPoster ? `<label class="check"><input type="checkbox" name="resetCover" /> Bỏ ảnh bìa riêng, dùng ảnh của tập đầu</label>` : ""}
        <label class="field"><span>Phần mở đầu kết thúc lúc (phút:giây)</span>
          <input name="introEnd" placeholder="Ví dụ 1:30 — để trống nếu không có" value="${show.introEnd ? fmtClock(show.introEnd) : ""}"
            pattern="\\d{1,2}(:\\d{1,2})?" />
          <small>Mỗi tập sẽ có nút “Bỏ qua phần mở đầu”. Cũng có thể đặt khi đang xem: nút “Mốc mở đầu”.</small></label>
        <p class="muted">${show.episodes.length} tập. Muốn đổi tên hoặc số của từng tập, mở bộ phim rồi bấm biểu tượng bút ở tập đó.</p>
        <p class="form-error" id="series-error"></p>
        <div class="btns">
          <button class="btn btn-red btn-sm" type="submit">Lưu</button>
          <button class="btn btn-gray btn-sm" type="button" data-cloud="unmerge-show" data-ids="${show.episodes.map((e) => e.cloudId).join(",")}">Tách thành phim lẻ</button>
          ${show.done ? "" : addEpisodesBtn(show.title)}
          <button class="btn btn-gray btn-sm" type="button" data-cloud="delete-show" data-item="${show.id}">${F().icon("trash")} Xoá cả bộ</button>
          <button class="btn btn-gray btn-sm" type="button" data-close>Huỷ</button>
        </div>
      </form>`, { narrow: true });
  }

  const bulk = (action, ids, extra = {}) => post("/api/videos/bulk", { action, ids, ...extra });
  const fmtClock = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, "0")}`;
  const parseClock = (v) => {
    const m = String(v || "").trim().match(/^(\d{1,2})(?::(\d{1,2}))?$/);
    if (!m) return null;
    return m[2] === undefined ? Number(m[1]) * 60 : Number(m[1]) * 60 + Number(m[2]);
  };
  const setIntro = (name, introEnd) => post("/api/series/intro", { name, introEnd }, "PUT");

  // Trang "Mới cập nhật": phim và tập mới tải lên, nhóm theo thời gian.
  async function renderNew(app) {
    if (await gate(app)) return;
    const lib = library().filter((m) => !m.adult);
    const day = 86_400_000, now = Date.now();
    const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
    const groups = [
      ["Hôm nay", (m) => m.created >= startToday.getTime()],
      ["7 ngày qua", (m) => m.created >= now - 7 * day],
      ["30 ngày qua", (m) => m.created >= now - 30 * day],
      ["Trước đó", () => true],
    ];
    const used = new Set();
    const sections = groups.map(([label, test]) => {
      const list = lib.filter((m) => !used.has(m.id) && test(m));
      list.forEach((m) => used.add(m.id));
      return list.length ? `<h2 class="section new-group">${label}</h2><div class="grid">${list.map((m) => F().card(m)).join("")}</div>` : "";
    }).join("");
    app.innerHTML = `
      <div class="page">
        <div class="page-head"><h1>Mới cập nhật</h1>
          <a class="btn btn-red btn-sm" href="#/mine">${F().icon("upload")} Tải phim lên</a></div>
        ${sections || `<p class="empty">Chưa có phim nào. Vào <a href="#/mine"><u>Phim của tôi</u></a> để tải phim lên.</p>`}
      </div>`;
  }

  // Đang ở trang quản lý phim 18+ (#/adult-mine): phim tải lên ở đây tự là 18+, danh sách tách riêng khỏi Phim của tôi
  const onAdultMine = () => /^#\/adult-mine/.test(location.hash);
  async function renderMine(app, { adult = false } = {}) {
    if (await gate(app)) return;
    if (!storages) {
      app.innerHTML = `<div class="page"><p class="empty">Đang tải…</p></div>`;
      await loadStorages();
      return F().rerender();
    }
    if (!renderMine.pendingAt || Date.now() - renderMine.pendingAt > 15_000) { renderMine.pendingAt = Date.now(); loadPending(); }
    const all = library().filter((m) => !!m.adult === adult), vids = videos.filter((v) => !!v.adult === adult);
    // Lọc "Đang chạy / Đang chờ": phim (bộ) có việc tương ứng trong hàng đợi
    const jobIds = ["running", "waiting"].includes(mineFilter) ? new Set(queue.filter(jobShown).flatMap(jobVideos)) : null;
    const movies = all
      .filter((m) => jobIds ? (m.show ? m.episodes : [m]).some((e) => jobIds.has(e.cloudId)) : mineFilter === "all" || (mineFilter === "series" ? m.show : !m.show))
      .sort(SORTS[mineSort].fn);
    const count = (f) => all.filter((m) => f === "all" || (f === "series" ? m.show : !m.show)).length;
    // Phim lẻ trùng tên một bộ đã có (thường do tải từ điện thoại) → gợi ý gộp vào bộ
    const strays = all.filter((m) => !m.show && matchSeries(m.title));
    // Tập trong bộ có tên là dãy số (Android đổi tên file) → gợi ý đổi thành "Tập N"
    const numericEps = videos.filter((v) => v.series && v.episode && /^\d{6,}$/.test(v.title.trim()));
    // Lỗi đã biết (thiếu / trùng tập, file hỏng ở lần dò trước) → số trên nút "Dò tập lỗi"
    const gapCount = checkIssues().reduce((n, g) => n + g.items.filter((i) => i.sev === "bad").length, 0);
    app.innerHTML = `
      <div class="page${selecting ? " selecting" : ""}" data-page="mine">
        <div class="mine-head">
          <div class="mine-title"><h1>${adult ? "Phim 18+ của tôi" : "Phim của tôi"}</h1>
            <p class="muted">${all.filter((m) => !m.show).length} phim lẻ · ${all.filter((m) => m.show).length} bộ (${vids.filter((v) => v.series).length} tập) · ${fmtSize(vids.reduce((n, v) => n + (v.size || 0), 0)) || "0 MB"}${adult ? " · tải lên ở đây tự thành phim 18+" : ""}</p></div>
          <div class="mine-actions">
            ${storages.length ? `
              <label class="btn btn-red" id="upload-btn">${F().icon("upload")} Tải phim lên
                <input type="file" id="file-input" accept="${VIDEO_ACCEPT}" multiple hidden />
              </label>` : ""}
            <button class="btn btn-gray" data-cloud="add-link">${F().icon("link")} Liên kết</button>
            ${F().ADULT_ZONE ? `<a class="btn btn-gray" href="${adult ? "#/mine" : "#/adult-mine"}">${adult ? `${F().icon("film")} Phim thường` : `<b class="tag-18">18+</b> Phim 18+`}</a>` : ""}
            ${all.length ? `<button class="btn btn-gray${selecting ? " on" : ""}" data-cloud="select-mode">${F().icon("check")} ${selecting ? "Xong" : "Chọn nhiều"}</button>` : ""}
            ${bgSupported() && storages.length ? `<label class="switch-row bg-toggle" title="Trình duyệt tự tải tiếp kể cả khi tắt màn hình hoặc đóng trang">Tải dưới nền
              <input type="checkbox" data-bg-upload ${bgOn() ? "checked" : ""} /><span class="switch"></span></label>` : ""}
            ${storages.length ? (() => { const cur = localStorage.getItem("fimll:upFiles") || ""; return `<label class="up-lanes" title="Mạng tải lên của máy có hạn: tải ít phim một lúc thì mỗi phim nhanh hơn, tập nào xong lên web trước">Tải cùng lúc
              <select class="select" data-up-files>${[["", `Tự động (${fileLanesAuto()})`], ["1", "1 phim"], ["2", "2 phim"], ["3", "3 phim"], ["4", "4 phim"]].map(([v, l]) => `<option value="${v}"${v === cur ? " selected" : ""}>${l}</option>`).join("")}</select></label>`; })() : ""}
          </div>
        </div>
        ${storages.length ? "" : `
          <div class="callout">
            <span>Chưa có nguồn lưu để tải phim lên. Thêm Cloudflare R2 (10 GB miễn phí).</span>
            <a class="btn btn-white btn-sm" href="#/settings">Thêm nguồn lưu</a>
          </div>`}
        ${(loadSubsBadge(), "")}${all.length ? (() => {
          const backups = videos.filter((v) => v.backup).length, unchecked = videos.filter((v) => v.backup && !v.backup.ok).length, noSub = noSubIds().length;
          const used = storages.reduce((n, st) => n + (st.usage?.used || 0), 0), cap = storages.reduce((n, st) => n + (st.usage?.limit || 0), 0);
          // Thẻ công cụ: [thuộc tính bấm, biểu tượng, màu, tên, mô tả, số đếm]
          // Số đỏ: chỉ phim 18+ chưa dò lần nào (đã dò mà còn thiếu thông tin thì vẫn bấm được để bổ sung, nhưng không báo số)
          const fzNew = adult ? fanzaTodo().filter((v) => !v.meta?.code) : [];
          const tools = [
            ...(adult ? [['data-cloud="fz-bulk"', "search", "gold", "Dò mã phim 18+", "Điền diễn viên, thể loại, ảnh bìa theo mã", fzNew.length]] : []),
            ['href="#/premiere"', "clock", "red", "Công chiếu hẹn giờ", "Hẹn giờ lên sóng, báo người xem", videos.filter((v) => v.publishAt > Date.now()).length],
            ['href="#/subs"', "cc", "gold", "Kho phụ đề", "Duyệt, sửa & đăng phụ đề AI", subsBadge],
            ['data-cloud="sub-export"', "download", "violet", "Xuất phụ đề", "Việt / gốc / song ngữ (.zip)"],
            ...(noSub ? [['data-cloud="ai-sub-missing"', "spark", "violet", "Làm phụ đề còn thiếu", `${noSub} phim / tập chưa có phụ đề`]] : []),
            ...(storages.length > 1 ? [['data-cloud="move-pick"', "upload", "blue", "Chuyển kho", "Dời phim sang nguồn lưu khác"]] : []),
            ['href="#/check"', "search", "orange", "Dò tập lỗi", "Tập thiếu, trùng, file hỏng", gapCount],
            ...(canSqueeze() ? [['data-cloud="squeeze-pick"', "film", "blue", "Nén phim", "Giảm dung lượng, giữ bản gốc"]] : []),
            ['href="#/settings"', "gear", "gray", "Nguồn lưu", used && cap ? `Đã dùng ${fmtSize(used)} / ${fmtSize(cap)}` : "R2, Backblaze, Google Drive…"],
          ];
          // Quảng cáo (bản trình duyệt) và Định dạng & Switch (bản 720p riêng)
          const browserTools = [
            ['data-cloud="adscan-pick"', "search", "red", "Dò quảng cáo", "Theo từ khoá (9922.com…) & cắt bỏ"],
            ['data-cloud="cuts-review"', "check", "green", "Đã cắt quảng cáo", cutsNote(backups, unchecked), unchecked], // số đỏ: phim chưa soát mép
            ['data-cloud="cut-log"', "clock", "teal", "Lịch sử cắt", "Mọi lần cắt, khôi phục khi nhầm"],
            ['data-cloud="adclean"', "check", "gray", "Tập sạch quảng cáo", videos.some((v) => v.adClean) ? `${videos.filter((v) => v.adClean).length} tập — bỏ qua khi dò` : "Đánh dấu để khỏi dò lại"],
          ];
          const nxCount = videos.filter((v) => v.lite).length, nxWait = videos.filter((v) => v.nxNeed && v.lite).length;
          const switchTools = [
            ['data-cloud="probe-pick"', "search", "orange", "Kiểm tra định dạng", nxCount ? `${nxCount} tập đã có bản Switch 720p` : "Tạo bản Switch 720p khi cần"],
            ['data-cloud="nx-cut"', "film", "red", "Cắt quảng cáo bản Switch", nxWait ? `${nxWait} tập chờ cắt cho khớp` : "Không có tập nào chờ", nxWait],
          ];
          const card = ([attr, ic, color, title, desc, badge]) => {
            const tag = attr.startsWith("href") ? "a" : "button";
            return `<${tag} class="tool-card tc-${color}" ${attr} title="${desc}"><i class="tool-ic">${F().icon(ic)}</i><span class="tool-txt"><b>${title}</b><small>${desc}</small></span>${badge ? `<em class="tool-badge">${badge}</em>` : ""}</${tag}>`;
          };
          const grid = (name, list) => `<h2 class="mine-tools-title">${name}</h2><div class="tool-grid">${list.map(card).join("")}</div>`;
          return `<section class="mine-tools">${grid("Công cụ", tools)}${grid("Quảng cáo & Switch", [...browserTools, ...switchTools])}</section>`;
        })() : ""}
        ${storages.length ? `<details class="mine-storage"><summary>${F().icon("gear")} Nguồn lưu & chi phí</summary><div class="usage-row">${storages.map(usageHtml).join("")}</div>${r2CostHtml()}</details>` : ""}
        ${strays.map((m) => `
          <div class="callout">
            <span>Phim lẻ “${esc(m.title)}” trùng tên bộ phim “${esc(matchSeries(m.title))}”.</span>
            <button class="btn btn-white btn-sm" data-cloud="merge-into" data-id="${m.cloudId}" data-series="${esc(matchSeries(m.title))}">Gộp vào bộ (tập ${nextEpisode(matchSeries(m.title))})</button>
          </div>`).join("")}
        ${numericEps.length ? `
          <div class="callout">
            <span>${numericEps.length} tập có tên là dãy số (vd “${esc(numericEps[0].title)}” — ${esc(numericEps[0].series)} tập ${numericEps[0].episode}).</span>
            <button class="btn btn-white btn-sm" data-cloud="fix-numeric">Đổi thành “Tập N”</button>
          </div>` : ""}
        <div id="pending-uploads">${pendingHtml()}</div>
        <div class="uploads" id="uploads">${uploadsHtml()}</div>
        ${all.length ? `
          <div class="mine-filters">
            <div class="chips">
              ${[["all", "Tất cả"], ["series", "Phim bộ"], ["single", "Phim lẻ"]].map(([k, label]) =>
                `<button class="chip ${mineFilter === k ? "active" : ""}" data-cloud="filter" data-value="${k}">${label} (${count(k)})</button>`).join("")}
              <span id="job-chips" class="job-chips">${jobChipsHtml()}</span>
            </div>
            <label class="muted">Sắp xếp
              <select class="select" data-cloud-sort>
                ${Object.entries(SORTS).map(([k, o]) => `<option value="${k}" ${k === mineSort ? "selected" : ""}>${o.label}</option>`).join("")}
              </select>
            </label>
          </div>
          ${selecting ? `<p class="muted select-hint">Bấm vào phim để chọn. Chọn một bộ phim là chọn tất cả các tập của bộ đó.</p>` : ""}` : ""}
        ${movies.length
          ? `<div class="grid">${movies.map(mineCard).join("")}</div>`
          : jobIds ? "" : `<p class="empty">${all.length ? "Không có phim nào trong mục này." : `Chưa có phim nào.${storages.length ? " Kéo thả video vào trang này hoặc bấm “Tải phim lên”." : ""}`}</p>`}
        ${selecting ? selectBarHtml() : ""}
      </div>`;
  }

  // ---------- Dò tập lỗi ----------
  // Thiếu / trùng số tập (tính ngay trên máy), file mất / hỏng trên nguồn lưu (máy chủ đọc thử từng file),
  // và tuỳ chọn phát thử trên trình duyệt này. Mỗi lỗi có nút bổ sung: tải tập còn thiếu, tải lại file hỏng.
  let check = { running: false, done: 0, total: 0, results: {}, play: {}, deep: false, at: 0 };
  const PROBLEM = {
    missing: ["bad", "Mất file trên nguồn lưu (đã bị xoá hoặc tải lên không trọn)"],
    nostorage: ["bad", "Nguồn lưu chứa phim này đã bị gỡ khỏi Cài đặt"],
    size: ["bad", "File trên nguồn lưu bị thiếu dữ liệu (dung lượng không khớp)"],
    notvideo: ["bad", "Liên kết không còn trỏ tới file video"],
    gone: ["bad", "Phim không còn trên máy chủ"],
    play: ["bad", "Trình duyệt này không phát được (định dạng / mã hoá không hỗ trợ — nên dùng MP4 H.264)"],
    slow: ["warn", "Mở phim quá lâu (hơn 20 giây) — file có thể hỏng hoặc nguồn lưu đang chậm"],
    duration: ["warn", "Chưa đọc được thời lượng"],
  };
  const problemOf = (p) => PROBLEM[p] || (p.startsWith("storage:") ? ["bad", `Nguồn lưu báo lỗi khi đọc file (${p.slice(8)})`] : ["warn", p]);

  function checkIssues() {
    const groups = [];
    for (const m of library()) {
      const eps = m.show ? m.episodes : [m];
      const items = [];
      if (m.show) {
        const nums = eps.map((e) => e.episode).filter((n) => Number.isInteger(n) && n > 0);
        const have = new Set(nums);
        const max = Math.max(0, ...nums);
        const uploading = new Set([
          ...pending.filter((p) => p.series && loose(p.series) === loose(m.title)).map((p) => p.episode),
          ...queue.filter((j) => j.series && loose(j.series) === loose(m.title) && !j.error).map((j) => j.episode),
        ]);
        for (let n = 1; n <= max; n++) if (!have.has(n)) items.push({ kind: "gap", sev: uploading.has(n) ? "info" : "bad", n, busy: uploading.has(n) });
        const count = {};
        for (const n of nums) count[n] = (count[n] || 0) + 1;
        for (const [n, c] of Object.entries(count)) if (c > 1) items.push({ kind: "dup", sev: "warn", n: Number(n), c });
        for (const e of eps.filter((e) => !Number.isInteger(e.episode))) items.push({ kind: "nonum", sev: "warn", ep: e });
      }
      for (const e of eps) {
        const probs = [...(check.results[e.cloudId] || []), ...(check.play[e.cloudId] ? [check.play[e.cloudId]] : [])];
        for (const p of probs) {
          if (p === "duration") continue; // thiếu thời lượng không làm hỏng phim — không báo
          const [sev, label] = problemOf(p);
          items.push({ kind: "file", sev, ep: e, p, label });
        }
      }
      if (items.length) {
        items.sort((a, b) => ({ bad: 0, warn: 1, info: 2 }[a.sev] - { bad: 0, warn: 1, info: 2 }[b.sev]) || (a.n ?? a.ep?.episode ?? 0) - (b.n ?? b.ep?.episode ?? 0));
        groups.push({ m, items });
      }
    }
    return groups;
  }
  const epName = (e) => (e.series ? `Tập ${e.episode ?? "?"}` : "Phim") + (e.title && !/^Tập \d+$/.test(e.title) ? ` — ${e.title}` : "");

  function issueRow(m, it) {
    const fileBtn = (attrs, label) => `<label class="btn btn-red btn-sm">${F().icon("upload")} ${label}
      <input type="file" accept="${VIDEO_ACCEPT}" hidden ${attrs} /></label>`;
    let text, acts = "";
    if (it.kind === "gap") {
      text = it.busy ? `Thiếu tập ${it.n} — đang tải lên / tải dở` : `Thiếu tập ${it.n}`;
      if (!it.busy && storages?.length) acts = fileBtn(`data-fix-gap="${esc(m.title)}" data-ep="${it.n}"`, `Tải tập ${it.n}`);
    } else if (it.kind === "dup") {
      text = `Có ${it.c} file cùng là tập ${it.n} (tải trùng)`;
      acts = `<a class="btn btn-gray btn-sm" href="#/title/${encodeURIComponent(m.id)}">Kiểm tra thứ tự tập</a>`;
    } else if (it.kind === "nonum") {
      text = `“${esc(it.ep.title)}” chưa có số tập`;
      acts = `<button class="btn btn-gray btn-sm" data-cloud="edit-video" data-id="${it.ep.cloudId}">Đặt số tập</button>`;
    } else {
      text = `${esc(epName(it.ep))}: ${esc(it.label)}`;
      if (it.sev === "bad" && storages?.length) acts += fileBtn(`data-fix-replace="${it.ep.cloudId}"`, "Tải lại file");
      if (it.p !== "duration") acts += `<button class="btn btn-gray btn-sm" data-cloud="check-one" data-id="${it.ep.cloudId}">Kiểm tra lại</button>`;
      if (it.sev === "bad") acts += `<button class="btn btn-gray btn-sm" data-cloud="delete" data-id="${it.ep.cloudId}">${F().icon("trash")} Xoá</button>`;
    }
    return `<div class="ck-item ${it.sev}"><i class="ck-dot"></i><span class="ck-text">${text}</span><span class="ck-acts">${acts}</span></div>`;
  }

  function checkBodyHtml() {
    const groups = checkIssues();
    const all = library();
    const epCount = all.reduce((n, m) => n + (m.show ? m.episodes.length : 1), 0);
    const bad = groups.reduce((n, g) => n + g.items.filter((i) => i.sev === "bad").length, 0);
    const warn = groups.reduce((n, g) => n + g.items.filter((i) => i.sev === "warn").length, 0);
    const scanned = Object.keys(check.results).length;
    const pct = check.total ? Math.round((check.done / check.total) * 100) : 0;
    return `
      ${check.running ? `<div class="ck-progress"><div class="upload-bar"><i style="width:${pct}%"></i></div>
        <span>Đang dò ${check.done}/${check.total}${check.deep ? " (gồm phát thử)" : ""}…</span>
        <button class="btn btn-gray btn-sm" data-cloud="check-stop">Dừng</button></div>` : ""}
      <div class="ck-summary">
        <div><b>${epCount}</b><small>tập / phim</small></div>
        <div class="${bad ? "bad" : "ok"}"><b>${bad}</b><small>lỗi cần sửa</small></div>
        <div class="${warn ? "warn" : "ok"}"><b>${warn}</b><small>cảnh báo</small></div>
        <div><b>${scanned ? (check.at ? new Date(check.at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "…") : "—"}</b><small>${scanned ? "lần dò gần nhất" : "chưa dò file"}</small></div>
      </div>
      ${!scanned && !check.running ? `<p class="muted small">Thiếu / trùng tập được tính ngay. Bấm “Bắt đầu dò” để kiểm tra thêm file trên nguồn lưu.</p>` : ""}
      ${groups.length ? groups.map(({ m, items }) => `
        <section class="ck-group">
          <div class="ck-head">
            <span ${m.poster ? `style="background-image:url('${esc(m.poster)}')"` : ""} class="ck-thumb"></span>
            <div><a href="#/title/${encodeURIComponent(m.id)}"><b>${esc(m.title)}</b></a>
              <small class="muted">${m.show ? `Bộ phim · ${m.episodes.length} tập` : "Phim lẻ"}</small></div>
          </div>
          ${items.map((it) => issueRow(m, it)).join("")}
        </section>`).join("")
        : !check.running && scanned ? `<div class="ck-ok">${F().icon("check")} Không phát hiện tập nào bị lỗi.</div>` : ""}`;
  }

  async function renderCheck(app) {
    if (await gate(app)) return;
    if (!storages) await loadStorages();
    loadPending();
    app.innerHTML = `
      <div class="page ck-page" data-page="check">
        <div class="page-head"><h1>Dò tập lỗi</h1><a class="btn btn-gray btn-sm" href="#/mine">${F().icon("back")} Phim của tôi</a></div>
        <p class="muted" style="margin-top:-6px">Tìm tập bị thiếu, trùng số tập, file mất / hỏng trên nguồn lưu, và (tuỳ chọn) phát thử từng tập trên trình duyệt này.
          Mỗi lỗi có nút để bổ sung ngay.</p>
        <div class="ck-bar">
          <button class="btn btn-red btn-sm" data-cloud="check-run" ${check.running ? "disabled" : ""}>${F().icon("search")} ${Object.keys(check.results).length ? "Dò lại" : "Bắt đầu dò"}</button>
          <label class="check"><input type="checkbox" data-check-deep ${check.deep ? "checked" : ""} /> Phát thử từng tập (chậm hơn, tốn ít dữ liệu)</label>
        </div>
        <div id="check-body">${checkBodyHtml()}</div>
        <div id="pending-uploads">${pendingHtml()}</div>
        <div class="uploads" id="uploads">${uploadsHtml()}</div>
      </div>`;
  }
  function paintCheck() {
    const box = document.getElementById("check-body");
    if (box) box.innerHTML = checkBodyHtml();
    const run = document.querySelector('[data-cloud="check-run"]');
    if (run) run.disabled = check.running;
  }

  // Phát thử: chỉ đọc phần đầu (metadata) của phim, không tải cả phim
  function playProbe(src) {
    return new Promise((resolve) => {
      const v = document.createElement("video");
      v.muted = true; v.preload = "metadata"; v.playsInline = true;
      const done = (r) => { clearTimeout(t); v.removeAttribute("src"); v.load(); resolve(r); };
      const t = setTimeout(() => done("slow"), 20000);
      v.onloadedmetadata = () => done(v.videoWidth || v.duration ? null : "play");
      v.onerror = () => done(v.error?.code === 4 || v.error?.code === 3 ? "play" : "slow");
      v.src = src;
    });
  }
  async function runCheck(ids = null) {
    if (check.running) return;
    const deep = !!document.querySelector("[data-check-deep]")?.checked;
    const list = ids || videos.map((v) => v.id);
    check = { ...check, running: true, deep, done: 0, total: list.length * (deep ? 2 : 1) };
    if (!ids) { check.results = {}; check.play = {}; }
    paintCheck();
    try {
      for (let i = 0; i < list.length && check.running; i += 12) {
        const part = list.slice(i, i + 12);
        for (const r of await post("/api/videos/check", { ids: part })) check.results[r.id] = r.problems;
        check.done += part.length;
        paintCheck();
      }
      if (deep) {
        const todo = list.filter((id) => !(check.results[id] || []).some((p) => problemOf(p)[0] === "bad"));
        check.done += list.length - todo.length;
        let next = 0;
        await Promise.all([0, 1].map(async () => {
          while (next < todo.length && check.running) {
            const id = todo[next++];
            const v = videos.find((x) => x.id === id);
            if (v?.video) {
              const r = await playProbe(v.video);
              if (r) check.play[id] = r; else delete check.play[id];
              if (!r) check.results[id] = (check.results[id] || []).filter((p) => p !== "duration");
            }
            check.done++;
            paintCheck();
          }
        }));
      }
    } catch (err) { F().toast(err.message, { error: true }); }
    const stopped = !check.running;
    check.running = false; check.at = Date.now();
    paintCheck();
    if (!ids && !stopped) {
      const n = checkIssues().reduce((a, g) => a + g.items.filter((i) => i.sev === "bad").length, 0);
      F().toast(n ? `Dò xong: ${n} lỗi cần sửa` : "Dò xong: không phát hiện tập lỗi", { error: false, type: n ? "error" : "ok" });
    }
  }

  // Bổ sung: tải tập còn thiếu (đúng số tập) hoặc tải lại file hỏng (xong thì xoá bản hỏng)
  function enqueueFix(file, { series, episode, replace }) {
    const old = replace ? videos.find((v) => v.id === replace) : null;
    queue.push({
      key: Math.random().toString(36).slice(2), file, pct: 0, state: "Đang chờ…",
      series: old ? old.series || null : series, episode: old ? old.episode ?? null : episode,
      single: old ? !old.series : false, title: old?.title || null, replaceId: old?.id || null,
    });
    paintUploads();
    pump();
    F().toast(old ? `Đang tải lại “${old.series ? `${old.series} · Tập ${old.episode}` : old.title}”` : `Đang tải ${series} · Tập ${episode}`);
  }

  // Chi phí R2 ước tính theo dung lượng đang dùng (giá Cloudflare: $0,015 / GB / tháng, 10 GB đầu miễn phí — tính chung
  // mọi bucket R2 của tài khoản; ra mạng miễn phí; thao tác ghi / đọc có hạn mức miễn phí đủ dùng cho web gia đình)
  function r2CostHtml({ detail = false } = {}) {
    const r2 = (storages || []).filter((s) => ["r2b", "r2"].includes(presetOf(s)));
    if (!r2.length) return "";
    const gb = r2.reduce((n, s) => n + (s.usage?.used || 0), 0) / 1e9;
    const usd = Math.max(0, gb - 10) * 0.015;
    return `<div class="r2-cost">
      ${F().icon("info")}<span><b>Chi phí R2 ước tính: ${usd ? `≈ $${usd < 0.01 ? "0,01" : usd.toFixed(2).replace(".", ",")} / tháng` : "Miễn phí"}</b>
        <small>Đang dùng ${gb.toFixed(gb >= 10 ? 1 : 2).replace(".", ",")} GB · 10 GB đầu miễn phí, sau đó $0,015 / GB / tháng (100 GB ≈ $1,35) · xem phim không tốn phí băng thông</small>
        ${detail ? `<small>Thao tác miễn phí mỗi tháng: 1 triệu lần ghi (mỗi 20 MB phim tải lên = 1 lần) và 10 triệu lần đọc (mỗi lần tua / tải đoạn phim = 1 lần).
          Vượt mức: $4,5 / triệu lần ghi, $0,36 / triệu lần đọc.</small>` : ""}</span>
    </div>`;
  }

  function usageHtml(s) {
    const p = PRESETS[presetOf(s)];
    const u = s.usage || {};
    const pct = u.limit ? Math.min(100, (u.used / u.limit) * 100) : 0;
    const gb = (b) => (b / 1e9).toFixed(b >= 1e10 ? 0 : 1);
    return `
      <div class="usage" title="${esc(s.name)}">
        <div class="usage-head">
          ${logoHtml(p, "sm")}
          <b>${esc(s.name)}</b>
          <span class="muted">${u.limit ? `${gb(u.used)} / ${gb(u.limit)} GB` : u.used ? gb(u.used) + " GB" : ""}</span>
        </div>
        ${u.limit ? `<div class="upload-bar"><i style="width:${pct.toFixed(1)}%;background:${pct > 90 ? "#e87c03" : p.color}"></i></div>` : ""}
        ${u.active ? `<small class="muted">Đang tải lên ${u.active} phim</small>` : ""}
      </div>`;
  }

  function storageCard(s) {
    const p = PRESETS[presetOf(s)];
    const detail = s.kind === "r2b" ? "Bucket fimll-media gắn sẵn vào Worker"
      : s.kind === "gdrive"
      ? (s.config.folderId ? "Thư mục " + s.config.folderId : "Thư mục gốc của Drive")
      : `${s.config.bucket} · ${(s.config.endpoint || "").replace(/^https?:\/\//, "")}`;
    return `
      <div class="storage-card">
        <div class="storage-head">
          ${logoHtml(p)}
          <div><b>${esc(s.name)}</b><small>${p.label}</small></div>
        </div>
        <div class="storage-detail">${esc(detail)}${s.kind === "gdrive" ? " · dung lượng dùng chung với Gmail" : ""}</div>
        ${usageHtml(s).replace('class="usage"', 'class="usage flat"')}
        <div class="btns">
          <button class="btn btn-gray btn-sm" data-cloud="test" data-id="${s.id}">Kiểm tra</button>
          <button class="btn btn-gray btn-sm" data-cloud="edit" data-id="${s.id}">Sửa</button>
          ${(storages || []).length > 1 && videos.some((v) => v.storage === s.id) ? `<button class="btn btn-gray btn-sm" data-cloud="move-from" data-id="${s.id}">${F().icon("upload")} Chuyển phim ra</button>` : ""}
          <button class="btn btn-gray btn-sm" data-cloud="remove-storage" data-id="${s.id}">Xoá</button>
        </div>
      </div>`;
  }

  // Trạng thái kết nối khoá API: chỉ hiện Đã kết nối / Chưa kết nối; đổi khoá nằm trong nút gọn
  const connPill = (on) => `<span class="conn-pill ${on ? "on" : ""}">${on ? "● Đã kết nối" : "○ Chưa kết nối"}</span>`;
  const keyForm = (id, placeholder) => `<form id="${id}" class="tmdb-form">
      <input name="key" type="password" autocomplete="off" placeholder="${placeholder}" />
      <button class="btn btn-red btn-sm">Lưu</button></form>`;
  const logoGemini = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4E8BF5" d="M12 2c.6 5.3 4.7 9.4 10 10-5.3.6-9.4 4.7-10 10-.6-5.3-4.7-9.4-10-10 5.3-.6 9.4-4.7 10-10z"/></svg>`;
  const keyChange = (id, placeholder) => `<details class="key-change"><summary>Đổi khoá</summary>${keyForm(id, placeholder)}</details>`;

  async function renderSettings(app) {
    if (await gate(app)) return;
    // Quay về từ đăng nhập Google: #/settings/gdrive-ok/<thông báo> hoặc #/settings/gdrive-err/<lỗi>
    const gd = location.hash.match(/^#\/settings\/gdrive-(ok|err)\/(.*)$/);
    if (gd) {
      let msg = gd[2]; try { msg = decodeURIComponent(msg); } catch {}
      history.replaceState(null, "", "#/settings");
      F().toast(gd[1] === "ok" ? `Đã thêm Google Drive — ${msg}` : msg, { error: gd[1] !== "ok" });
      storages = null; // tải lại danh sách nguồn lưu
    }
    if (tmdbOn == null || !storages) {
      // Hiện khung trang ngay rồi tải song song (trước đây trang cũ đứng yên tới khi tải xong)
      app.innerHTML = pageSkeleton("Cài đặt");
      await Promise.all([tmdbOn == null && loadSettings(), !storages && loadStorages()]);
      if (location.hash.replace(/^#\/?/, "").split("/")[0] === "settings") renderSettings(app);
      return;
    }
    app.innerHTML = `
      <div class="page">
        <div class="page-head"><h1>Cài đặt</h1></div>
        <h2 class="section">Ai được xem gì</h2>
        <label class="toggle-row">
          <input type="checkbox" data-public-catalog ${status.publicCatalog ? "checked" : ""} />
          <span><b>Hiện danh sách phim cho khách chưa đăng nhập</b><br />
            <small class="muted">Khách thấy tên, ảnh bìa, mô tả và danh sách tập. Muốn xem phim vẫn phải đăng nhập —
              file phim và phụ đề không bao giờ phát cho người chưa đăng nhập.</small></span>
        </label>
        ${F().ADULT_ZONE ? `
        <h2 class="section" style="margin-top:32px"><b class="tag-18">18+</b> Giá Góc 18+</h2>
        <form class="adult-price-form" id="adult-price-form">
          <label class="field"><span>Phim độc quyền (mua lẻ) — giá mặc định, Coin</span>
            <input name="excl" type="number" min="0" step="1000" required value="${aiEng?.adultPrices?.excl ?? 50000}" /></label>
          <label class="field"><span>Gói VIP 18+ — Coin / tháng (3 tháng ×2,7 · 6 tháng ×5)</span>
            <input name="vip" type="number" min="0" step="1000" required value="${aiEng?.adultPrices?.vip ?? 99000}" /></label>
          <label class="field"><span>Mở khoá phụ đề (phim lẻ hoặc cả bộ) — Coin</span>
            <input name="sub" type="number" min="0" step="1000" required value="${aiEng?.adultPrices?.sub ?? 20000}" /></label>
          <button class="btn btn-red btn-sm" type="submit">Lưu giá</button>
          <small class="muted">0 = miễn phí. Quản trị viên luôn xem miễn phí. Cấp quyền vào Góc 18+ cho từng tài khoản ở Quản trị → Tài khoản.</small>
        </form>
        <h3 class="section-sub"><b class="tag-18">18+</b> Tự tìm thông tin phim 18+ theo mã (FANZA)</h3>
        <p class="muted" style="max-width:760px;margin:0 0 10px">Dùng API chính thức của FANZA (DMM Affiliate API — đăng ký miễn phí tại affiliate.dmm.com, lấy <b>API ID</b> và <b>Affiliate ID</b>).
          Phim tải lên ở “Phim 18+ của tôi” tự nhận mã trong tên file (vd <b>JUFD-832</b>). <b>Không có khoá vẫn dùng được</b>: lấy ảnh bìa & poster theo mã, tên lấy từ tên file.
          Có khoá thì điền thêm tên gốc, diễn viên, thể loại, hãng, ngày phát hành. (Trang đăng ký của DMM chặn truy cập từ ngoài Nhật Bản.)</p>
        <p class="callout-lite" style="max-width:760px">${aiEng?.gemini || aiEng?.openai
          ? `${F().icon("check")} Không có khoá FANZA thì <b>AI tìm trên web</b> (${[aiEng?.gemini && "Gemini + Google Search", aiEng?.openai && "ChatGPT"].filter(Boolean).join(", lỗi thì ")}) sẽ lấy <b>diễn viên, thể loại, hãng, ngày phát hành</b>.`
          : `${F().icon("info")} Muốn có <b>diễn viên, thể loại, hãng, ngày phát hành</b> mà không cần khoá FANZA: lấy khoá <b>Gemini miễn phí</b> tại <b>aistudio.google.com</b> (dùng được ở Việt Nam) → dán vào mục <b>Phụ đề studio</b> bên dưới. AI sẽ tự tìm trên Google theo mã phim.`}</p>
        ${aiEng?.fanzaSecret ? `<p class="muted">${F().icon("check")} Đang dùng khoá FANZA trong Cloudflare Secrets.</p>` : `
        <form class="adult-price-form" id="fanza-form">
          <label class="field"><span>API ID ${aiEng?.fanza ? `<small class="gold">✓ đã lưu</small>` : ""}</span><input name="apiId" autocomplete="off" placeholder="${aiEng?.fanza ? "Để trống + Lưu để xoá khoá" : "API ID"}" /></label>
          <label class="field"><span>Affiliate ID</span><input name="affiliateId" autocomplete="off" placeholder="vd tenban-990" /></label>
          <button class="btn btn-red btn-sm" type="submit">Lưu & kiểm tra</button>
        </form>`}
        ` : ""}
        <h2 class="section" style="margin-top:32px">Chặn tải phim</h2>
        <p class="muted" style="max-width:760px;margin:-8px 0 12px">Phim chỉ phát trong trình phát của Net & Chill. Mở link phim trực tiếp, nút
          Tải của Cốc Cốc, IDM, ADM, trang khác nhúng phim… đều bị chặn. Danh sách dưới là các lần thử tải bị chặn trong 30 ngày.</p>
        <label class="toggle-row" style="max-width:760px">
          <input type="checkbox" data-enc-toggle ${(() => { try { return localStorage.getItem("fimll:enc") !== "0"; } catch { return true; } })() ? "checked" : ""} />
          <span><b>Mã hoá dữ liệu phim khi phát (trên máy này)</b><br />
            <small class="muted">Máy chủ gửi phim đã mã hoá, trình phát tự giải mã — bắt được đường truyền cũng chỉ có dữ liệu vô dụng.
              ${navigator.serviceWorker?.controller ? (document.cookie.includes("fimll_enc=1") ? "Đang bật." : "Chưa bật được trên máy này (đã tự chuyển về cách phát thường).")
                : "Trình duyệt này chưa bật được (cần mở lại trang một lần)."} Máy không hỗ trợ sẽ tự phát cách thường.</small></span>
        </label>
        <div id="dl-blocks" class="dl-blocks"><p class="muted small">Đang tải…</p></div>
        <details class="mine-storage app-crashes" id="app-crashes"><summary>${F().icon("info")} Báo lỗi ứng dụng (Android · Switch) <small class="muted" data-crash-n></small></summary>
          <div data-crash-list><p class="muted small">Đang tải…</p></div></details>
        <h2 class="section conn-head" style="margin-top:32px">Tự tìm thông tin phim ${connPill(tmdbOn)}</h2>
        <div class="tmdb-box">
          ${tmdbOn ? `
            <label class="toggle-row slim">
              <input type="checkbox" data-auto-lookup ${autoLookupOn() ? "checked" : ""} />
              <span><b>Tự nhập thông tin khi tải phim lên</b></span>
            </label>
            <div class="btns">
              <button class="btn btn-white btn-sm" data-bulk-lookup>${F().icon("search")} Tự nhập cho tất cả phim chưa có thông tin</button>
              <button class="btn btn-gray btn-sm" data-bulk-resync>↻ Cập nhật lại các phim đã liên kết</button>
            </div>
            <div class="bulk-log" id="bulk-log"></div>
            ${tmdbSecret ? "" : keyChange("tmdb-form", "Dán khoá TMDB mới (để trống + Lưu để xoá)")}` : `
            <ol class="steps">
              <li>Đăng ký miễn phí tại <a href="https://www.themoviedb.org/signup" target="_blank" rel="noopener">themoviedb.org</a>.</li>
              <li>Vào <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">Settings → API</a>, tạo <b>API Key</b> rồi dán vào ô dưới.</li>
            </ol>
            ${keyForm("tmdb-form", "Dán API Key của TMDB")}`}
          <p class="form-error" id="tmdb-error"></p>
        </div>
        <h2 class="section conn-head" style="margin-top:32px">Điểm IMDb ${connPill(omdbOn)}</h2>
        ${omdbOn && omdbSecret ? "" : `<div class="tmdb-box">
          ${omdbOn ? keyChange("omdb-form", "Dán khoá OMDb mới (để trống + Lưu để xoá)") : `
            <ol class="steps">
              <li>Lấy khoá miễn phí tại <a href="https://www.omdbapi.com/apikey.aspx" target="_blank" rel="noopener">omdbapi.com</a> (chọn FREE, bấm link kích hoạt trong email).</li>
              <li>Dán khoá vào ô dưới.</li>
            </ol>
            ${keyForm("omdb-form", "Dán khoá OMDb")}`}
          <p class="form-error" id="omdb-error"></p>
        </div>`}
        ${aiEng ? `<h2 class="section conn-head" style="margin-top:32px">Phụ đề studio · model dịch ${connPill(aiEng.claude || aiEng.gemini || aiEng.openai)}</h2>
        <div class="tmdb-box">
          <p class="muted small" style="max-width:760px">Model dùng mặc định khi làm phụ đề studio (đổi được cho từng lần làm). <b>Claude</b> (Anthropic) viết tiếng Việt
            tự nhiên nhất, trả phí theo lượng dùng. <b>Gemini 3.8 Flash</b> (Google) hay nhất trong các lựa chọn <b>miễn phí</b> — chỉ cần khoá AI Studio.
            Các model <b>Workers AI</b> (DeepSeek, GPT-OSS…) miễn phí trong hạn mức hằng ngày, không cần khoá.</p>
          <label class="field"><span>Model mặc định</span><select class="select" data-studio-engine style="max-width:520px">
            ${aiEng.engines.map((e) => { const off = e.needs && !aiEng[e.needs]; return `<option value="${e.id}" ${e.id === aiEng.studioEngine ? "selected" : ""} ${off ? "disabled" : ""}>${esc(e.label)}${off ? " — cần khoá" : ""}</option>`; }).join("")}
          </select></label>
          <h3 class="ai-key-h">${logoGemini} Gemini — miễn phí ${connPill(aiEng.gemini)}</h3>
          ${aiEng.geminiSecret ? `<p class="muted small">Đang dùng khoá Gemini cố định trên Cloudflare (Secret <code>GEMINI_API_KEY</code>).</p>`
            : aiEng.gemini ? keyChange("gemini-form", "Dán khoá Gemini mới (để trống + Lưu để xoá)") : `
            <ol class="steps">
              <li>Mở <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>, đăng nhập Google.</li>
              <li>Bấm <b>Create API key</b> (Tạo khoá API), chọn project bất kỳ → chép khoá (dạng <code>AIza…</code>) dán vào ô dưới. Không cần thẻ.</li>
            </ol>
            ${keyForm("gemini-form", "Dán khoá Gemini (AIza…)")}`}
          <p class="form-error" id="gemini-error"></p>
          <p class="muted small">Gói miễn phí giới hạn số lượt mỗi phút / ngày; hết lượt giữa chừng thì tiến độ được lưu, lúc sau bấm <b>Làm tiếp</b> ở Kho sub.
            Nội dung gửi qua gói miễn phí có thể được Google dùng để cải thiện dịch vụ.</p>
          <h3 class="ai-key-h">Claude — trả phí ${connPill(aiEng.claude)}</h3>
          ${aiEng.claudeSecret ? `<p class="muted small">Đang dùng khoá Claude cố định trên Cloudflare (Secret <code>ANTHROPIC_API_KEY</code>).</p>`
            : aiEng.claude ? keyChange("claude-form", "Dán khoá API Claude mới (để trống + Lưu để xoá)") : `
            <ol class="steps">
              <li>Tạo tài khoản tại <a href="https://console.anthropic.com" target="_blank" rel="noopener">console.anthropic.com</a>, nạp tiền (Plans &amp; Billing).</li>
              <li>Vào <b>API Keys</b> → <b>Create Key</b>, dán khoá vào ô dưới. Khoá được giữ trên máy chủ của bạn, không lộ ra trình duyệt.
                Hoặc đặt Secret <code>ANTHROPIC_API_KEY</code> cho Worker trên Cloudflare.</li>
            </ol>
            ${keyForm("claude-form", "Dán khoá API Claude (sk-ant-…)")}`}
          <p class="form-error" id="claude-error"></p>
          <h3 class="ai-key-h">ChatGPT (OpenAI) — trả phí ${connPill(aiEng.openai)}</h3>
          <p class="muted small" style="max-width:760px"><b>GPT-6.1 Sol</b>: dịch rất hay, ~1,3 USD / tập 45 phút. <b>GPT-6 Luna</b>: nhanh, rất rẻ (~0,07 USD / tập) nhưng kém tự nhiên hơn.</p>
          ${aiEng.openaiSecret ? `<p class="muted small">Đang dùng khoá OpenAI cố định trên Cloudflare (Secret <code>OPENAI_API_KEY</code>).</p>`
            : aiEng.openai ? keyChange("openai-form", "Dán khoá API OpenAI mới (để trống + Lưu để xoá)") : `
            <ol class="steps">
              <li>Vào <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener">platform.openai.com/api-keys</a> (tài khoản đã nạp tiền API — gói ChatGPT Plus không dùng được cho API).</li>
              <li>Bấm <b>Create new secret key</b>, chép khoá (dạng <code>sk-…</code>) dán vào ô dưới. Khoá giữ trên máy chủ của bạn, không lộ ra trình duyệt.</li>
            </ol>
            ${keyForm("openai-form", "Dán khoá API OpenAI (sk-…)")}`}
          <p class="form-error" id="openai-error"></p>
        </div>` : ""}
        <h2 class="section" style="margin-top:32px">Nguồn lưu phim</h2>
        <p class="muted" style="max-width:760px;margin:-8px 0 24px">
          Phim tải lên được lưu vào các nguồn lưu dưới đây. Thêm nhiều nguồn miễn phí (R2, Backblaze B2, IDrive e2, Synology C2,
          Tigris, Google Drive…) để cộng dồn dung lượng; phim được tự chia vào nguồn còn trống và tải song song. Khoá truy cập được giữ trên máy chủ của bạn
          và không bao giờ gửi lại trình duyệt.
        </p>
        ${storages.length ? `<div class="storages">${storages.map(storageCard).join("")}</div>${r2CostHtml({ detail: true })}` : ""}
        <h2 class="section">Thêm nguồn lưu</h2>
        <div class="providers">
          ${ADDABLE.map((key) => [key, PRESETS[key]]).map(([key, p]) => `
            <button class="provider" data-cloud="add-storage" data-preset="${key}">
              <span class="storage-head">${logoHtml(p)}<b>${p.label}</b></span>
              <span class="free">${p.free}</span>
              <small>${p.note}</small>
            </button>`).join("")}
        </div>
      </div>`;
    paintDlBlocks();
    paintCrashes();

  }

  // Báo lỗi văng ứng dụng Android (máy gửi ở lần mở sau): máy, bản Android, phiên bản app, dòng lỗi
  async function paintCrashes() {
    const box = document.getElementById("app-crashes");
    if (!box) return;
    const rows = await api("/api/app/crashes").catch(() => null);
    const list = box.querySelector("[data-crash-list]");
    box.querySelector("[data-crash-n]").textContent = rows?.length ? `(${rows.length})` : "";
    if (!rows) { list.innerHTML = `<p class="muted small">Không tải được.</p>`; return; }
    if (!rows.length) { list.innerHTML = `<p class="muted small">${F().icon("check")} Chưa có lỗi nào được báo.</p>`; return; }
    list.innerHTML = rows.map((r) => {
      const lines = String(r.text || "").split("\n"), cause = lines.find((l) => /Exception|Error/.test(l)) || lines[3] || "";
      return `<details class="crash-row"><summary><b>${esc(cause.slice(0, 140))}</b><br><small class="muted">${new Date(r.at).toLocaleString("vi-VN")} · ${esc(r.username || "")} · ${esc(r.device || "")}</small></summary>
        <pre class="crash-text">${esc(r.text || "")}</pre></details>`;
    }).join("") + `<div class="btns"><button class="btn btn-gray btn-sm" data-copy="${esc(rows.map((r) => r.text).join("\n\n-----\n\n"))}">${F().icon("link")} Sao chép tất cả</button>
      <button class="btn btn-gray btn-sm" data-crash-clear>Xoá hết</button></div>`;
  }
  // Trang riêng "Báo lỗi ứng dụng" (#/reports): Android, LineageOS, trình duyệt Switch — lọc theo loại, mở sẵn báo lỗi mới
  const crashSeen = () => Number(localStorage.getItem("fimll:crashSeen") || 0);
  const crashKind = (t) => (/Switch/.test(t) ? "switch" : /^\[Lỗi phát phim/.test(t) ? "play" : "crash");
  let crashCache = null, crashAt = 0;
  async function crashRows(fresh = false) {
    if (!fresh && crashCache && Date.now() - crashAt < 60_000) return crashCache;
    crashCache = await api("/api/app/crashes").catch(() => null); crashAt = Date.now();
    return crashCache;
  }
  async function crashUnseen() {
    if (!canEdit()) return 0;
    const rows = await crashRows();
    return rows ? rows.filter((r) => r.id > crashSeen()).length : 0;
  }
  let crashFilter = "all";
  async function renderReports(app) {
    if (await gate(app)) return;
    if (!canEdit()) { messagePage(app, "Báo lỗi ứng dụng", "Chỉ quản trị viên xem được."); return; }
    app.innerHTML = `<div class="page reports"><div class="page-head"><h1>${F().icon("info")} Báo lỗi ứng dụng</h1></div>
      <p class="muted">Ứng dụng Android, bản LineageOS cho Switch và trang Switch (Atmosphère) tự gửi lỗi về đây — văng ứng dụng, phim không phát,
        định dạng Switch không hỗ trợ, kết quả <b>Thử phát video</b>.</p><div id="rp-list">${pageSkeleton("", 4)}</div></div>`;
    const rows = await crashRows(true);
    const seen = crashSeen();
    const box = document.getElementById("rp-list");
    if (!box) return;
    if (!rows) { box.innerHTML = `<p class="muted">Không tải được.</p>`; return; }
    if (rows.length) localStorage.setItem("fimll:crashSeen", String(Math.max(...rows.map((r) => r.id))));
    const n = (k) => rows.filter((r) => k === "all" || crashKind(r.text || "") === k).length;
    const chip = (k, label) => `<button class="rp-chip${crashFilter === k ? " on" : ""}" data-rp-filter="${k}">${label} <b>${n(k)}</b></button>`;
    const list = rows.filter((r) => crashFilter === "all" || crashKind(r.text || "") === crashFilter);
    box.innerHTML = `<div class="rp-chips">${chip("all", "Tất cả")}${chip("switch", "Switch")}${chip("play", "Phát phim")}${chip("crash", "Văng ứng dụng")}</div>
      ${list.length ? list.map((r) => {
        const t = String(r.text || ""), lines = t.split("\n");
        const title = lines[0].startsWith("[") ? lines[0] : lines.find((l) => /Exception|Error/.test(l)) || lines[0];
        const isNew = r.id > seen;
        return `<details class="crash-row${isNew ? " new" : ""}"${isNew ? " open" : ""}><summary>${isNew ? `<span class="rp-new">Mới</span>` : ""}<b>${esc(title.slice(0, 180))}</b><br>
          <small class="muted">${new Date(r.at).toLocaleString("vi-VN")} · ${esc(r.username || "")} · ${esc(r.device || "")}</small></summary>
          <pre class="crash-text">${esc(t)}</pre></details>`;
      }).join("") : `<p class="empty">${F().icon("check")} Chưa có báo lỗi nào.</p>`}
      ${rows.length ? `<div class="btns"><button class="btn btn-gray btn-sm" data-copy="${esc(rows.map((r) => r.text).join("\n\n-----\n\n"))}">${F().icon("link")} Sao chép tất cả</button>
        <button class="btn btn-gray btn-sm" data-crash-clear>Xoá hết</button></div>` : ""}`;
    F().paintBadges?.();
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-rp-filter]");
    if (!b) return;
    crashFilter = b.dataset.rpFilter;
    renderReports(document.getElementById("app"));
  });
  document.addEventListener("click", async (e) => {
    if (!e.target.closest("[data-crash-clear]")) return;
    if (!confirm("Xoá hết báo lỗi ứng dụng?")) return;
    await api("/api/app/crashes", { method: "DELETE" }).catch(() => {});
    crashCache = null;
    paintCrashes();
    if (location.hash.startsWith("#/reports")) renderReports(document.getElementById("app"));
  });

  // Nhật ký chặn tải phim (Cài đặt)
  async function paintDlBlocks() {
    const box = document.getElementById("dl-blocks");
    if (!box) return;
    const rows = await api("/api/dl-blocks").catch(() => null);
    if (!rows) { box.innerHTML = `<p class="muted small">Không tải được nhật ký.</p>`; return; }
    if (!rows.length) { box.innerHTML = `<p class="muted small">${F().icon("check")} Chưa có lần thử tải nào.</p>`; return; }
    const when = (t) => new Date(t).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
    box.innerHTML = `<div class="dl-list">${rows.map((r) => `
      <div class="dl-row"><b class="dl-client">${esc(r.client || "?")}</b>
        <span><b>${esc(r.series ? `${r.series} · Tập ${r.episode ?? "?"}` : r.title || "Phim đã xoá")}</b>
          <small class="muted">${esc(r.reason || "")}${r.username ? ` · ${esc(r.username)}` : ""}${r.n > 1 ? ` · ${r.n} lần` : ""} · ${when(r.at)}</small></span>
        <i class="dl-ok">${F().icon("lock")} Đã chặn</i></div>`).join("")}</div>`;
  }

  // Google Drive: đăng nhập Google là xong — máy chủ tự lấy quyền, tạo thư mục "Net & Chill — phim" và thêm nguồn lưu.
  // Chỉ cần OAuth client tạo 1 lần (lần sau thêm tài khoản Google khác chỉ việc bấm đăng nhập).
  async function gdriveForm() {
    F().openModal(`<div class="form-pad"><p class="empty">Đang tải…</p></div>`, { narrow: true });
    let g;
    try { g = await api("/api/gdrive/client"); } catch (err) { F().closeModal(); F().toast(err.message, { error: true }); return; }
    const copy = (t) => `<button type="button" class="chip gd-copy" data-copy="${esc(t)}">${F().icon("link")} Sao chép</button>`;
    F().openModal(`
      <form class="form-pad" id="gdrive-form">
        <h2>${logoHtml(PRESETS.gdrive)} Google Drive</h2>
        ${g.ready ? `<p class="muted">Bấm nút dưới, chọn tài khoản Google và bấm <b>Cho phép</b>. Net & Chill tự tạo thư mục
            <b>“Net & Chill — phim”</b> trong Drive và thêm nguồn lưu — không cần chép mã nào.</p>
          <p class="muted small">Muốn thêm nhiều tài khoản Google (mỗi tài khoản 15 GB)? Làm lại bước này với tài khoản khác.</p>`
        : `<p class="muted">Cài <b>một lần duy nhất</b> (khoảng 3 phút), sau đó chỉ cần bấm <b>Đăng nhập Google</b>:</p>
          <ol class="steps">
            <li>Mở <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener">Google Cloud Console</a> → tạo project (tên tuỳ ý),
              rồi <a href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noopener">bật Google Drive API</a>.</li>
            <li><a href="https://console.cloud.google.com/auth/branding" target="_blank" rel="noopener">Google Auth Platform</a> → <b>Get started</b>: tên app “Net & Chill”,
              email của bạn, Audience <b>External</b> → Create. Vào <b>Audience</b> → <b>Publish app</b> (để đăng nhập không hết hạn sau 7 ngày).</li>
            <li><a href="https://console.cloud.google.com/auth/clients/create" target="_blank" rel="noopener">Clients → Create client</a> → loại <b>Web application</b>,
              mục <b>Authorized redirect URIs</b> thêm đúng địa chỉ: <code class="gd-uri">${esc(g.redirect)}</code> ${copy(g.redirect)}</li>
            <li>Bấm <b>Create</b> → ở hộp hiện ra bấm <b>Download JSON</b> rồi chọn file đó ở nút dưới (tự điền cả 2 ô).
              Hoặc chép <b>Client ID</b> và <b>Client secret</b> rồi bấm <b>Dán</b>.</li>
          </ol>
          <div class="btns gd-quick">
            <label class="btn btn-white btn-sm">${F().icon("upload")} Chọn file JSON từ Google<input type="file" accept=".json,application/json" data-gd-json hidden /></label>
            <button type="button" class="btn btn-gray btn-sm" data-gd-paste>${F().icon("link")} Dán</button>
          </div>
          <label class="field"><span>Client ID</span><input name="clientId" required autocomplete="off" placeholder="…apps.googleusercontent.com" /></label>
          <label class="field"><span>Client secret</span><input name="clientSecret" type="password" required autocomplete="off" placeholder="GOCSPX-…" /></label>`}
        <p class="form-error" id="gdrive-error"></p>
        <div class="btns"><button class="btn btn-google btn-sm">${GOOGLE_G} Đăng nhập Google &amp; tự cài đặt</button>
          <button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
        ${g.ready && !g.secret ? `<input type="hidden" name="clientId" /><input type="hidden" name="clientSecret" />
          <p class="muted small gd-other">Đã tạo client mới trên Google?
            <label class="gd-link">Chọn file JSON mới<input type="file" accept=".json,application/json" data-gd-json hidden /></label></p>` : ""}
        <details class="key-change"><summary>Cách cũ: dán refresh token thủ công</summary>
          <button type="button" class="btn btn-gray btn-sm" data-cloud="gdrive-manual">Mở biểu mẫu nhập tay</button></details>
      </form>`, { narrow: true });
  }
  // Điền Client ID / Client secret từ file JSON Google cho tải (client_secret_….json) hoặc từ bộ nhớ tạm
  function gdriveFill(form, text) {
    let id = "", secret = "", uris = null;
    try {
      const j = JSON.parse(text), c = j.web || j.installed || j;
      id = c.client_id || ""; secret = c.client_secret || ""; uris = c.redirect_uris || null;
    } catch {
      id = (text.match(/[\w-]+\.apps\.googleusercontent\.com/) || [])[0] || "";
      secret = (text.match(/GOCSPX-[\w-]+/) || [])[0] || "";
    }
    if (id) form.elements.clientId.value = id;
    if (secret) form.elements.clientSecret.value = secret;
    const err = document.getElementById("gdrive-error");
    const redirect = form.querySelector(".gd-uri")?.textContent;
    err.textContent = !id && !secret ? "Không thấy Client ID / Client secret trong nội dung này"
      : uris && redirect && !uris.includes(redirect) ? "File này chưa có đúng Redirect URI ở bước 3 — sửa client trên Google rồi thử lại" : "";
    if (id || secret) F().toast(id && secret ? "Đã điền Client ID và Client secret" : id ? "Đã điền Client ID — còn thiếu Client secret" : "Đã điền Client secret — còn thiếu Client ID");
  }
  document.addEventListener("change", async (e) => {
    if (!e.target.matches("[data-gd-json]") || !e.target.files[0]) return;
    gdriveFill(e.target.closest("form"), await e.target.files[0].text());
    e.target.value = "";
  });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-gd-paste]");
    if (!b) return;
    try { gdriveFill(b.closest("form"), await navigator.clipboard.readText()); }
    catch { F().toast("Trình duyệt chặn đọc bộ nhớ tạm — hãy dán tay vào ô", { error: true }); }
  });
  const GOOGLE_G = `<svg class="g-logo" viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`;

  // Tự cài nguồn lưu: dán 1 khoá, máy chủ tự tạo bucket (+ khoá riêng), kiểm tra rồi thêm. Các hãng này không có
  // "đăng nhập bằng tài khoản" cho web bên ngoài như Google, nên đây là cách ít bước nhất.
  const AUTO = {
    r2: {
      intro: "Dán một API token của Cloudflare — Net & Chill tự tạo bucket R2 và khoá truy cập.",
      warn: "Dùng <b>tài khoản Cloudflare khác</b> với tài khoản đang chạy web thì mới có thêm 10 GB miễn phí (cùng tài khoản thì dùng chung 10 GB với R2 tích hợp).",
      steps: [
        `Đăng nhập <a href="https://dash.cloudflare.com" target="_blank" rel="noopener">dash.cloudflare.com</a> → <b>R2</b> → bật R2 (Cloudflare yêu cầu thêm thẻ, gói miễn phí không trừ tiền).`,
        `Mở <a href="https://dash.cloudflare.com/profile/api-tokens" target="_blank" rel="noopener">API Tokens</a> → <b>Create Token</b> → <b>Create Custom Token</b>: quyền <b>Account · Workers R2 Storage · Edit</b> → Continue → Create.`,
        "Chép token dán vào ô dưới.",
      ],
      fields: [["token", "API token Cloudflare", "password"]],
    },
    b2: {
      intro: "Dán khoá chính của Backblaze — Net & Chill tự tạo bucket riêng tư và một khoá chỉ dùng cho bucket đó (khoá chính không được lưu).",
      steps: [
        `Đăng ký miễn phí tại <a href="https://www.backblaze.com/sign-up/cloud-storage" target="_blank" rel="noopener">backblaze.com</a> (không cần thẻ), chọn vùng <b>US West</b> hoặc <b>EU Central</b>.`,
        `Vào <a href="https://secure.backblaze.com/app_keys.htm" target="_blank" rel="noopener">Application Keys</a> → <b>Generate New Master Application Key</b>.`,
        "Chép <b>keyID</b> và <b>applicationKey</b> vào 2 ô dưới.",
      ],
      fields: [["keyId", "keyID"], ["key", "applicationKey", "password"]],
    },
    tigris: {
      intro: "Dán khoá truy cập của Tigris — Net & Chill tự tạo bucket.",
      steps: [
        `Đăng ký tại <a href="https://console.tigris.dev" target="_blank" rel="noopener">console.tigris.dev</a> (đăng nhập bằng Google / GitHub).`,
        "<b>Access Keys → Create New Access Key</b>, vai trò <b>Admin</b> (để tạo được bucket).",
        "Chép Access Key ID và Secret Access Key vào 2 ô dưới.",
      ],
      fields: [["accessKeyId", "Access Key ID"], ["secretAccessKey", "Secret Access Key", "password"]],
    },
    c2: {
      intro: "Dán khoá truy cập của Synology C2 — Net & Chill tự tạo bucket.",
      steps: [
        `Tạo tài khoản Synology tại <a href="https://c2.synology.com/object-storage" target="_blank" rel="noopener">c2.synology.com</a> → <b>C2 Object Storage</b> → chọn gói miễn phí.`,
        "Chọn <b>vùng</b> (giống vùng chọn ở dưới) → <b>Access keys → Create access key</b>, quyền đọc &amp; ghi mọi bucket.",
        "Chép Access Key và Secret Key vào 2 ô dưới.",
      ],
      fields: [["region", "Vùng", "select", [["us-001", "Bắc Mỹ (us-001)"], ["eu-001", "Châu Âu (eu-001)"], ["eu-002", "Châu Âu (eu-002)"], ["tw-001", "Châu Á — Đài Loan (tw-001)"]]],
        ["accessKeyId", "Access Key"], ["secretAccessKey", "Secret Key", "password"]],
    },
  };
  function autoForm(presetKey) {
    const p = PRESETS[presetKey], a = AUTO[presetKey];
    const field = ([n, label, type, opts]) => type === "select"
      ? `<label class="field"><span>${label}</span><select name="${n}" class="select">${opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select></label>`
      : `<label class="field"><span>${label}</span><input name="${n}" ${type === "password" ? 'type="password"' : ""} autocomplete="off" required /></label>`;
    F().openModal(`
      <form class="form-pad" id="auto-storage-form" data-preset="${presetKey}">
        <h2 class="auto-head">${logoHtml(p)} ${p.label} <small class="free">${p.free}</small></h2>
        <p class="muted">${a.intro}</p>
        <ol class="steps">${a.steps.map((x) => `<li>${x}</li>`).join("")}</ol>
        ${a.warn ? `<p class="muted small">⚠ ${a.warn}</p>` : ""}
        ${a.fields.map(field).join("")}
        <p class="form-error" id="auto-storage-error"></p>
        <div class="btns"><button class="btn btn-red btn-sm">${F().icon("spark")} Tự cài đặt</button>
          <button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
        <p class="muted small" style="margin-top:12px">Đã có bucket và khoá sẵn? <a href="#" data-cloud="storage-manual" data-preset="${presetKey}">Nhập tay</a></p>
      </form>`, { narrow: true });
  }

  function storageForm(presetKey, existing) {
    const p = PRESETS[presetKey];
    const val = (f) => (existing ? existing.config[f] || "" : p.defaults?.[f] || "");
    const field = (f) => {
      const secret = SECRET_FIELDS.includes(f);
      return `
        <label class="field"><span>${p.labels[f] || FIELD_LABELS[f] || f}</span>
          <input name="${f}" ${secret ? 'type="password" autocomplete="off"' : 'autocomplete="off"'}
            value="${secret ? "" : esc(val(f))}"
            placeholder="${esc(secret && existing ? "Để trống để giữ nguyên" : p.placeholders?.[f] || "")}"
            ${f === "limitGb" ? 'type="number" min="1" step="1"' : ""}
            ${!existing && !["folderId", "prefix", "region", "bucket", "limitGb"].includes(f) ? "required" : ""} />
          ${p.hints?.[f] ? `<small>${p.hints[f]}</small>` : ""}
        </label>`;
    };
    F().openModal(`
      <form class="form-pad" id="storage-form" data-preset="${presetKey}" ${existing ? `data-id="${existing.id}"` : ""}>
        <h2>${existing ? "Sửa" : "Thêm"} ${p.label}</h2>
        ${p.steps.length ? `<ol class="steps">${p.steps.map((s) => `<li>${s}</li>`).join("")}</ol>` : ""}
        <label class="field"><span>Tên hiển thị</span>
          <input name="name" value="${esc(existing ? existing.name : p.label)}" maxlength="80" />
        </label>
        ${p.fields.map(field).join("")}
        <p class="form-error" id="storage-error"></p>
        <div class="btns">
          <button class="btn btn-red btn-sm" type="submit">${existing ? "Lưu" : "Kiểm tra & thêm"}</button>
          <button class="btn btn-gray btn-sm" type="button" data-close>Huỷ</button>
        </div>
      </form>`, { narrow: true });
  }

  function normalizeConfig(presetKey, c) {
    const p = PRESETS[presetKey];
    if (p.kind !== "s3") return c;
    let ep = (c.endpoint || "").trim();
    if (ep && !/^https?:\/\//i.test(ep)) ep = "https://" + ep;
    try {
      const u = new URL(ep);
      const path = u.pathname.replace(/^\/+|\/+$/g, "");
      if (path && !c.bucket) c.bucket = path.split("/")[0];
      ep = u.origin;
    } catch {}
    c.endpoint = ep;
    if (presetKey === "r2") c.region = "auto";
    if (presetKey === "b2" && !c.region) c.region = (ep.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i) || [])[1] || "";
    if (presetKey === "c2" && !c.region) c.region = (ep.match(/\/\/([a-z]{2}-\d{3})\.s3\.synologyc2\.net/i) || [])[1] || "";
    if (presetKey === "tigris") { c.endpoint = "https://t3.storage.dev"; c.region = "auto"; c.style = "vhost"; }
    if (!c.region) c.region = "us-east-1";
    c.preset = presetKey;
    return c;
  }

  function linkForm() {
    F().openModal(`
      <form class="form-pad" id="link-form">
        <h2>Thêm phim bằng liên kết</h2>
        <p class="muted">Dán link file video (.mp4, .webm…) để phát bằng trình phát của web, hoặc link trang xem phim / link nhúng (embed)
          của web khác (YouTube, Google Drive, Vimeo, Dailymotion, hay mã &lt;iframe&gt;) — web sẽ chiếu nguyên trình phát của trang đó.</p>
        <label class="field"><span>Đường dẫn video</span><input name="url" required placeholder="https://…/phim.mp4 hoặc link trang phim" /></label>
        <label class="field"><span>Tên phim</span><input name="title" maxlength="200" placeholder="Tự lấy từ tên file nếu để trống" /></label>
        <label class="field"><span>Thuộc bộ phim (không bắt buộc)</span><input name="series" maxlength="200" placeholder="Ví dụ: Thanh tra mẫu mực" /></label>
        <label class="field"><span>Tập số</span><input name="episode" type="number" min="1" max="9999" /></label>
        <p class="form-error" id="link-error"></p>
        <div class="btns">
          <button class="btn btn-red btn-sm" type="submit">Thêm</button>
          <button class="btn btn-gray btn-sm" type="button" data-close>Huỷ</button>
        </div>
      </form>`, { narrow: true });
  }

  // Thu nhỏ ảnh (file hoặc khung hình video) về tối đa 1280px, JPEG ≤ ~1,4 MB.
  // ---------- Phim 18+: thông tin theo mã (FANZA) ----------
  const fanzaCode = (s) => { const m = String(s || "").toUpperCase().match(/(?:^|[^A-Z0-9])(\d{0,3}[A-Z]{2,6})[-_]?(\d{2,5})(?![0-9])/); return m ? `${m[1]}-${m[2]}` : null; };
  const codeOfVideo = (v) => v.meta?.code || fanzaCode(v.source) || fanzaCode(v.title);
  // Phim 18+ có mã (trong thông tin / tên file / tên phim) mà còn thiếu thông tin (mã, diễn viên, hãng, ngày phát hành)
  const fanzaFull = (v) => !!(v.meta?.code && v.meta?.cast?.length && v.meta?.studio && v.meta?.release);
  const fanzaTodo = () => videos.filter((v) => v.adult && !v.hqOf && !fanzaFull(v) && codeOfVideo(v));
  // Ảnh bìa FANZA (pl.jpg) là bìa đĩa trải ngang: nửa phải là mặt trước → cắt làm poster dọc
  async function frontCover(blob) {
    const img = await createImageBitmap(blob);
    const wide = img.width / img.height > 1.2, sx = wide ? Math.round(img.width * 0.527) : 0, sw = wide ? img.width - sx : img.width;
    const c = document.createElement("canvas");
    c.width = sw; c.height = img.height;
    c.getContext("2d").drawImage(img, sx, 0, sw, img.height, 0, 0, sw, img.height);
    const out = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92));
    return out && new File([out], "poster.jpg", { type: "image/jpeg" });
  }
  // Tên phim trong tên file sau khi bỏ mã: "JUFD-832 Nô lệ nô lệ ….mp4" → "Nô lệ nô lệ …"
  const nameAfterCode = (v) => fileTitle(String(v?.source || v?.title || "")).replace(/^.*?\b\d{0,3}[A-Za-z]{2,6}[-_]?\d{2,5}\b/, "").replace(/^[\s\-_.|:·]+/, "").replace(/[_.]+/g, " ").trim();
  async function fanzaApply(id, it, { rename = true, translate = true, cover = true } = {}) {
    let vi = null;
    // Không có khoá FANZA: AI đã tìm & dịch sẵn (it.vi); không tìm được thì tên lấy từ tên file
    if (it.noKey) { translate = false; const n = nameAfterCode(videos.find((x) => x.id === id)); vi = it.vi?.title ? it.vi : n ? { title: n, genres: it.vi?.genres || [] } : it.vi || null; }
    if (translate) {
      const t = await post("/api/ai/translate", { id, lines: [it.title, ...(it.genres || [])], lang: "ja" }).catch(() => null);
      if (t?.lines?.length) vi = { title: t.lines[0], genres: t.lines.slice(1) };
    }
    const r = await post("/api/adult/apply", { id, item: it, vi, rename, cover });
    if (cover && it.image) {
      try {
        const res = await fetch("/api/adult/img?u=" + encodeURIComponent(it.image), { credentials: "same-origin" });
        const vp = res.ok && await frontCover(await res.blob());
        if (vp) { await uploadVPoster(`/api/videos/${id}/vposter`, vp); r.done.push("poster dọc"); }
      } catch {}
    }
    return r;
  }
  function fanzaDialog(id) {
    const v = videos.find((x) => x.id === id);
    if (!v) return;
    const q = codeOfVideo(v) || "";
    F().openModal(`
      <form class="form-pad fz" id="fz-form" data-id="${id}">
        <h2><b class="tag-18">18+</b> Tìm thông tin theo mã</h2>
        <p class="muted small">${esc(v.source || v.title)}</p>
        <div class="fz-search"><input name="q" value="${esc(q)}" placeholder="Mã phim, ví dụ JUFD-832" required autocomplete="off" />
          <button class="btn btn-red btn-sm" type="submit">${F().icon("search")} Tìm</button></div>
        <div class="fz-opts">
          <label class="check"><input type="checkbox" name="rename" checked /> Đổi tên phim thành “Mã + tên”</label>
          <label class="check"><input type="checkbox" name="translate" checked /> Dịch tên & thể loại sang tiếng Việt (AI)</label>
          <label class="check"><input type="checkbox" name="cover" checked /> Lấy ảnh bìa & poster dọc</label>
        </div>
        <p class="form-error" id="fz-err"></p>
        <div class="fz-results" id="fz-results"></div>
      </form>`, { narrow: true });
    const form = document.getElementById("fz-form");
    if (q) fanzaSearch(form);
  }
  async function fanzaSearch(form) {
    const box = form.querySelector("#fz-results"), err = form.querySelector("#fz-err");
    err.textContent = ""; box.innerHTML = `<p class="muted">Đang tìm…</p>`;
    try {
      const r = await api("/api/adult/lookup?q=" + encodeURIComponent(form.elements.q.value.trim()));
      form._items = r.items;
      const note = !r.noKey ? "" : r.via ? `<p class="muted small fz-note">${F().icon("spark")} Tên, diễn viên, thể loại, hãng do <b>${esc(r.via)}</b> tìm trên web — kiểm tra lại trước khi dùng. Ảnh bìa lấy theo mã.</p>`
        : `<p class="muted small fz-note">Chỉ lấy được <b>ảnh bìa & poster</b> theo mã; tên lấy từ tên file.${r.aiError ? ` AI không tra được: ${esc(r.aiError)}.` : " Thêm khoá Gemini (miễn phí) hoặc OpenAI ở Cài đặt → Phụ đề studio để AI tìm thêm diễn viên, thể loại, hãng."}</p>`;
      if (!r.items.length) { box.innerHTML = note + `<p class="muted">Không tìm thấy phim nào${r.code ? ` có mã ${esc(r.code)}` : ""} trên FANZA.</p>`; return; }
      if (r.noKey) { const n = nameAfterCode(videos.find((x) => x.id === form.dataset.id)); r.items.forEach((it) => { it.preview = it.vi?.title || n; }); }
      box.innerHTML = r.items.map((it, i) => `
        <div class="fz-item${it.code ? " exact" : ""}">
          ${it.image ? `<img src="/api/adult/img?u=${encodeURIComponent(it.image)}" alt="" loading="lazy" />` : `<span class="fz-noimg"></span>`}
          <div class="fz-info">
            <b>${it.code ? `<span class="tag-18">${esc(it.code)}</span> ` : ""}${esc(it.preview || it.title || "")}</b>
            <small>${[it.date, it.maker, it.minutes && `${it.minutes} phút`].filter(Boolean).map(esc).join(" · ")}</small>
            ${it.cast.length ? `<small>${F().icon("user")} ${esc(it.cast.slice(0, 6).join(", "))}</small>` : ""}
            ${(it.vi?.genres?.length ? it.vi.genres : it.genres).length ? `<small class="muted">${esc((it.vi?.genres?.length ? it.vi.genres : it.genres).slice(0, 6).join(", "))}</small>` : ""}
            ${it.vi?.summary ? `<small>${esc(it.vi.summary)}</small>` : ""}
            ${it.ai && it.title ? `<small class="muted">${esc(it.title)}</small>` : ""}
            <button type="button" class="btn btn-white btn-sm" data-cloud="fz-apply" data-i="${i}">Dùng thông tin này</button>
          </div>
        </div>`).join("") + note;
    } catch (e) { box.innerHTML = ""; err.textContent = e.message; }
  }
  // Tự dò: mã trong tên file → kết quả đúng mã đầu tiên → điền (sau khi tải lên ở Phim 18+ của tôi / công cụ Dò mã)
  async function fanzaAuto(id) {
    await loadVideos();
    const v = videos.find((x) => x.id === id), code = v && !fanzaFull(v) && codeOfVideo(v);
    if (!code) return false;
    const r = await api("/api/adult/lookup?q=" + encodeURIComponent(code));
    const it = r.items.find((x) => x.code);
    // Không có gì mới (đã có mã + ảnh mà AI không tra thêm được) → không ghi đè
    if (!it || (v.meta?.code && it.noKey && !it.ai)) return false;
    await fanzaApply(id, it, { rename: true, translate: true, cover: true });
    return true;
  }
  async function fanzaBulk(btn) {
    const list = fanzaTodo();
    if (!list.length) { F().toast("Mọi phim 18+ có mã đều đã đủ thông tin"); return; }
    if (aiEng == null) await loadSettings();
    if (!aiEng?.gemini && !aiEng?.openai && !confirm("Chưa có khoá Gemini / OpenAI nên AI không tra được diễn viên, thể loại, hãng, ngày phát hành — chỉ lấy được ảnh bìa. Vẫn dò?")) return;
    if (!confirm(`Dò / bổ sung thông tin cho ${list.length} phim 18+ theo mã?`)) return;
    btn.disabled = true;
    let ok = 0, miss = [];
    for (const [i, v] of list.entries()) {
      F().toast(`Đang dò ${i + 1} / ${list.length}: ${codeOfVideo(v)}…`);
      if (await fanzaAuto(v.id).catch(() => false)) ok++; else miss.push(codeOfVideo(v));
    }
    btn.disabled = false;
    await afterChange(`Đã điền thông tin cho ${ok} / ${list.length} phim${miss.length ? ` — không tìm thấy: ${miss.slice(0, 5).join(", ")}${miss.length > 5 ? "…" : ""}` : ""}`);
  }

  async function toCover(source, maxW = 1280) {
    let img = source;
    if (source instanceof Blob) {
      img = await createImageBitmap(source).catch(() => { throw new Error("Không đọc được ảnh này"); });
    }
    const w0 = img.videoWidth || img.width, h0 = img.videoHeight || img.height;
    if (!w0 || !h0) throw new Error("Không đọc được ảnh này");
    const scale = Math.min(1, maxW / w0);
    const c = document.createElement("canvas");
    c.width = Math.round(w0 * scale);
    c.height = Math.round(h0 * scale);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.85, 0.75, 0.6, 0.45]) {
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", q));
      if (blob && blob.size < 1_400_000) return blob;
    }
    throw new Error("Ảnh quá lớn");
  }
  const uploadCover = async (cloudId, source) =>
    api(`/api/videos/${cloudId}/thumb`, { method: "PUT", body: await toCover(source) });
  const uploadSeriesCover = async (name, source) =>
    api(`/api/series/poster?name=${encodeURIComponent(name)}`, { method: "PUT", body: await toCover(source) });

  const coverField = (current, hint) => `
    <div class="field">
      <span>Ảnh bìa</span>
      <div class="cover-pick">
        <div class="cover-preview${current ? "" : " empty"}" ${current ? `style="background-image:url('${esc(current)}')"` : ""}>
          ${current ? "" : "Chưa có ảnh"}</div>
        <div>
          <label class="btn btn-gray btn-sm">${F().icon("upload")} Chọn ảnh từ máy
            <input type="file" name="cover" accept="image/jpeg,image/png,image/webp,image/*" hidden data-cover-input /></label>
          <small>${hint}</small>
        </div>
      </div>
    </div>`;

  const GENRE_HINTS = ["Hành động", "Hình sự", "Chính kịch", "Hài hước", "Tình cảm", "Kinh dị", "Bí ẩn", "Phiêu lưu",
    "Khoa học viễn tưởng", "Giả tưởng", "Hoạt hình", "Gia đình", "Tâm lý", "Cổ trang", "Tài liệu", "Âm nhạc"];
  function metaFields(meta = {}, { series = false, adult = false } = {}) {
    meta = meta || {};
    const tmdbLinked = meta.ratingSource === "tmdb" || !!meta.tmdbId;
    const legacyImdb = !tmdbLinked && meta.imdbRating == null && meta.rating != null; // bản cũ: ô "Điểm IMDb" lưu vào rating
    return `
      <details class="meta-fields"${Object.values(meta || {}).some((x) => x != null) ? " open" : ""}>
        <summary>Thông tin phim (tên gốc, năm, độ tuổi, thể loại${series ? ", số tập" : ""}…)</summary>
        <button type="button" class="btn btn-white btn-sm lookup-btn" data-lookup="${series ? "series" : "video"}">
          ${F().icon("search")} Tự tìm thông tin, diễn viên, poster</button>
        <label class="field"><span>Tên gốc / tên tiếng Anh</span>
          <input name="m_originalTitle" maxlength="200" value="${esc(meta.originalTitle || "")}" placeholder="Ví dụ: The Good Detective" /></label>
        <div class="field-row">
          <label class="field"><span>Năm</span><input name="m_year" type="number" min="1880" max="2100" value="${meta.year ?? ""}" /></label>
          ${series ? `<label class="field"><span>Phần</span><input name="m_season" type="number" min="1" max="99" value="${meta.season ?? ""}" /></label>` : ""}
          <label class="field"><span>Độ tuổi</span>
            <select name="m_age" class="select" style="width:100%">
              ${["", "P", "K", "T13", "T16", "T18"].map((a) => `<option value="${a}" ${a === (meta.age || "") ? "selected" : ""}>${a || "—"}</option>`).join("")}
            </select></label>
        </div>
        <div class="field-row">
          <label class="field"><span>Điểm IMDb</span><input name="m_imdbRating" type="number" min="0" max="10" step="0.1" value="${meta.imdbRating ?? (legacyImdb ? meta.rating : "")}" placeholder="vd 8.1" /></label>
          <label class="field"><span>${tmdbLinked ? "Điểm TMDB" : "Điểm khác (★)"}</span><input name="m_rating" type="number" min="0" max="10" step="0.1" value="${legacyImdb ? "" : meta.rating ?? ""}" /></label>
        </div>
        ${series ? `
        <div class="field-row">
          <label class="field"><span>Tổng số tập</span><input name="m_totalEpisodes" type="number" min="1" max="9999" value="${meta.totalEpisodes ?? ""}" /></label>
          <label class="field"><span>Trạng thái</span>
            <select name="m_status" class="select" style="width:100%">
              <option value="">—</option>
              <option value="ongoing" ${meta.status === "ongoing" ? "selected" : ""}>Đang cập nhật</option>
              <option value="done" ${meta.status === "done" ? "selected" : ""}>Hoàn tất</option>
            </select></label>
        </div>` : ""}
        ${adult ? `
        <div class="field-row">
          <label class="field"><span>Mã phim</span><input name="m_code" maxlength="20" value="${esc(meta.code || "")}" placeholder="JUFD-832" style="text-transform:uppercase" /></label>
          <label class="field"><span>Hãng</span><input name="m_studio" maxlength="60" value="${esc(meta.studio || "")}" placeholder="Fitch" /></label>
        </div>
        <div class="field-row">
          <label class="field"><span>Ngày phát hành</span><input name="m_release" type="date" value="${esc(meta.release || "")}" /></label>
          <label class="field"><span>Thời lượng (phút)</span><input name="m_minutes" type="number" min="1" max="2000" value="${meta.minutes ?? ""}" /></label>
        </div>` : ""}
        <label class="field"><span>Diễn viên (cách nhau bằng dấu phẩy)</span>
          <input name="m_cast" maxlength="800" value="${esc((meta.cast || []).join(", "))}" placeholder="Tên diễn viên 1, Tên diễn viên 2" /></label>
        <label class="field"><span>Quốc gia (cách nhau bằng dấu phẩy)</span>
          <input name="m_countries" maxlength="160" value="${esc((meta.countries || []).join(", "))}" placeholder="Hàn Quốc, Mỹ" /></label>
        <label class="field"><span>Thể loại (cách nhau bằng dấu phẩy)</span>
          <input name="m_genres" maxlength="250" list="genre-hints" value="${esc((meta.genres || []).join(", "))}" placeholder="Hình sự, Hành động, Bí ẩn" />
          <datalist id="genre-hints">${GENRE_HINTS.map((g) => `<option value="${g}"></option>`).join("")}</datalist></label>
        ${vposterField(series)}
      </details>`;
  }
  const vposterField = () => `
    <div class="field"><span>Poster dọc (2:3) — hiện ở trang chi tiết phim</span>
      <div class="cover-pick">
        <div class="cover-preview vertical empty">Chưa chọn</div>
        <label class="btn btn-gray btn-sm">${F().icon("upload")} Chọn poster
          <input type="file" name="vposter" accept="image/jpeg,image/png,image/webp,image/*" hidden data-cover-input /></label>
      </div>
    </div>`;
  const readMeta = (f) => ({
    originalTitle: f.elements.m_originalTitle.value, year: f.elements.m_year.value, age: f.elements.m_age.value,
    rating: f.elements.m_rating.value, imdbRating: f.elements.m_imdbRating.value, genres: f.elements.m_genres.value, countries: f.elements.m_countries.value, cast: f.elements.m_cast.value,
    season: f.elements.m_season?.value, totalEpisodes: f.elements.m_totalEpisodes?.value, status: f.elements.m_status?.value,
    // Phim 18+: mã, hãng, ngày phát hành, thời lượng (ô chỉ có ở phim 18+ — phim thường không gửi, giữ nguyên giá trị cũ)
    code: f.elements.m_code?.value.trim().toUpperCase(), studio: f.elements.m_studio?.value, release: f.elements.m_release?.value, minutes: f.elements.m_minutes?.value,
  });
  const uploadVPoster = async (path, file) => api(path, { method: "PUT", body: await toCover(file, 900) });

  // ----- Tự tìm thông tin phim (TMDB) -----
  let tmdbOn = null, tmdbSecret = false, omdbOn = false, omdbSecret = false;
  // Model dịch phụ đề studio: { engines: [{ id, label, paid, cost }], studioEngine, claude, claudeSecret }
  let aiEng = null;
  const loadSettings = async () => {
    try { const r = await api("/api/settings"); tmdbOn = r.tmdb; tmdbSecret = r.tmdbSecret; omdbOn = r.omdb; omdbSecret = r.omdbSecret; aiEng = r.engines ? r : null; } catch { tmdbOn = false; }
    return tmdbOn;
  };
  const autoLookupOn = () => { try { return localStorage.getItem("fimll:autoLookup") !== "0"; } catch { return true; } };
  const cleanQuery = (t) => {
    const season = Number((t.match(/(?:mùa|phần|season|ss)\s*(\d+)/i) || [])[1]) || null;
    const q = t.replace(/(?:mùa|phần|season|ss)\s*\d+/ig, "").replace(/[._]+/g, " ")
      .replace(/\b(2160p|1080p|720p|480p|web-?dl|web-?rip|bluray|brrip|hdtv|x26[45]|hevc|aac)\b/ig, "")
      .replace(/[\[(].*?[\])]/g, "").replace(/\s+/g, " ").trim();
    return { q, season };
  };

  // target: { kind: "series", name, season } hoặc { kind: "video", id, title }
  async function lookupDialog(target) {
    if (tmdbOn == null) await loadSettings();
    if (!tmdbOn) {
      F().openModal(`<div class="form-pad"><h2>Tự tìm thông tin phim</h2>
        <p>Cần thêm khoá API miễn phí của TMDB trước. Vào <b>Cài đặt → Tự tìm thông tin phim</b> để làm theo hướng dẫn (khoảng 2 phút).</p>
        <div class="btns"><a class="btn btn-red btn-sm" href="#/settings">Mở Cài đặt</a>
        <button class="btn btn-gray btn-sm" data-close>Đóng</button></div></div>`, { narrow: true });
      return;
    }
    const base = cleanQuery(target.kind === "series" ? target.name : target.title);
    const season = target.season || base.season || 1;
    F().openModal(`
      <form class="form-pad lookup" id="lookup-form">
        <h2>Tự tìm thông tin phim</h2>
        <div class="lookup-bar">
          <input name="q" value="${esc(base.q)}" placeholder="Tên phim (tiếng Việt hoặc tên gốc)" required />
          <select name="type" class="select">
            <option value="tv" ${target.kind === "series" ? "selected" : ""}>Phim bộ</option>
            <option value="movie" ${target.kind === "video" ? "selected" : ""}>Phim lẻ</option>
          </select>
          <input name="year" type="number" min="1900" max="2100" placeholder="Năm" />
          <button class="btn btn-red btn-sm">${F().icon("search")} Tìm</button>
        </div>
        <div id="lookup-results" class="lookup-results"><p class="muted">Đang tìm…</p></div>
        <p class="muted small">Dữ liệu và hình ảnh từ <a href="https://www.themoviedb.org" target="_blank" rel="noopener"><u>TMDB</u></a>.</p>
      </form>`);
    const form = document.getElementById("lookup-form");
    form._target = target;
    form._season = season;
    runSearch(form);
  }

  async function runSearch(form) {
    const box = document.getElementById("lookup-results");
    box.innerHTML = `<p class="muted">Đang tìm…</p>`;
    try {
      const q = new URLSearchParams({ q: form.elements.q.value.trim(), type: form.elements.type.value, year: form.elements.year.value });
      const res = await api("/api/lookup/search?" + q);
      box.innerHTML = res.length ? res.map((r) => `
        <button type="button" class="lookup-item" data-pick='${esc(JSON.stringify({ id: r.id, type: r.type, title: r.title }))}'>
          <span class="lookup-poster" ${r.poster ? `style="background-image:url('${esc(r.poster)}')"` : ""}></span>
          <span class="lookup-text"><b>${esc(r.title)}</b> ${r.year ? `<span class="muted">(${r.year})</span>` : ""}
            ${r.originalTitle && r.originalTitle !== r.title ? `<br /><small class="muted">${esc(r.originalTitle)}</small>` : ""}
            ${r.rating ? `<small class="lookup-score">★ ${r.rating}</small>` : ""}
            <small class="lookup-ov">${esc(r.overview || "")}</small></span>
        </button>`).join("") : `<p class="empty">Không tìm thấy. Thử tên gốc (tiếng Anh/Hàn…) hoặc đổi Phim bộ ↔ Phim lẻ.</p>`;
    } catch (err) { box.innerHTML = `<p class="form-error">${esc(err.message)}</p>`; }
  }

  function applyPanel(form, pick) {
    const t = form._target;
    const box = document.getElementById("lookup-results");
    box.innerHTML = `
      <div class="apply-panel" data-pick='${esc(JSON.stringify(pick))}'>
        <p>Nhập thông tin của <b>${esc(pick.title)}</b> vào ${t.kind === "series" ? `bộ “${esc(t.name)}”` : `phim “${esc(t.title)}”`}:</p>
        ${pick.type === "tv" ? `<label class="field inline"><span>Phần (mùa)</span><input name="season" type="number" min="1" max="99" value="${form._season}" /></label>` : ""}
        ${[["info", "Thông tin, giới thiệu, thể loại, diễn viên, điểm", true], ["poster", "Poster dọc", true], ["backdrop", "Ảnh bìa ngang", true],
           ...(t.kind === "series" ? [["episodes", "Tên & mô tả từng tập (theo số tập)", true], ["stills", "Ảnh từng tập (thay ảnh hiện có)", false]] : []),
           ["rename", t.kind === "series" ? "Đổi tên bộ phim theo TMDB" : "Đổi tên phim theo TMDB", true]]
          .map(([k, label, on]) => `<label class="check"><input type="checkbox" name="o_${k}" ${on ? "checked" : ""} /> ${label}</label>`).join("")}
        <p class="form-error" id="apply-error"></p>
        <div class="btns">
          <button type="button" class="btn btn-red btn-sm" data-apply>Áp dụng</button>
          <button type="button" class="btn btn-gray btn-sm" data-lookup-back>Chọn phim khác</button>
        </div>
      </div>`;
  }

  async function applyLookup(target, pick, options, season) {
    return post("/api/lookup/apply", {
      target: target.kind === "series" ? { kind: "series", name: target.name } : { kind: "video", id: target.id },
      tmdbType: pick.type, tmdbId: pick.id, season, options,
    });
  }

  // Cập nhật lại từ TMDB (thêm tập mới, trạng thái, điểm, diễn viên) cho phim đã liên kết — giữ nguyên ảnh.
  const RESYNC = { info: true, poster: false, backdrop: false, episodes: true, stills: false, rename: false };
  async function resync(m, { quiet = false } = {}) {
    const meta = m.meta || {};
    if (!meta.tmdbId) throw new Error("Phim chưa liên kết với TMDB");
    const target = m.show ? { kind: "series", name: m.title } : { kind: "video", id: m.cloudId };
    const r = await applyLookup(target, { id: meta.tmdbId, type: meta.tmdbType }, RESYNC, meta.season || 1);
    if (!quiet) await afterChange(`Đã cập nhật: ${r.done.join(", ")}`);
    return r;
  }
  async function bulkResync(btn) {
    const lib = library().filter((m) => m.meta?.tmdbId);
    if (!lib.length) return F().toast("Chưa có phim nào liên kết với TMDB");
    btn.disabled = true;
    const log = document.getElementById("bulk-log");
    log.innerHTML = "";
    let ok = 0;
    for (const m of lib) {
      const line = document.createElement("div");
      line.textContent = `${m.title}: đang cập nhật…`;
      log.append(line);
      try { const r = await resync(m, { quiet: true }); line.textContent = `✓ ${m.title}: ${r.done.join(", ")}`; ok++; }
      catch (err) { line.textContent = `✗ ${m.title}: ${err.message}`; }
    }
    btn.disabled = false;
    await afterChange(`Đã cập nhật ${ok}/${lib.length} phim từ TMDB`);
  }

  // Sau khi tải phim lên: tự tìm & nhập thông tin (tắt được trong Cài đặt).
  async function autoLookupFor(videoId) {
    if (!autoLookupOn() || !(tmdbOn ?? (await loadSettings()))) return;
    await loadVideos();
    const v = videos.find((x) => x.id === videoId);
    if (!v) return;
    if (v.series) {
      const sm = seriesMeta[v.series.toLowerCase()]?.meta;
      const { q, season } = cleanQuery(v.series);
      if (sm?.tmdbId) {
        // Bộ đã liên kết: chỉ đặt tên / mô tả cho tập mới
        await applyLookup({ kind: "series", name: v.series }, { id: sm.tmdbId, type: sm.tmdbType },
          { info: false, poster: false, backdrop: false, episodes: true }, sm.season || season || 1);
        return;
      }
      const res = await api("/api/lookup/search?" + new URLSearchParams({ q, type: "tv" }));
      if (!res.length) return;
      const r = await applyLookup({ kind: "series", name: v.series }, res[0],
        { info: true, poster: true, backdrop: true, episodes: true, stills: false, rename: false }, season || 1);
      F().toast(`Đã tự nhập thông tin: ${r.title}`);
    } else if (!v.meta?.tmdbId) {
      const { q } = cleanQuery(v.title);
      if (!/[a-zà-ỹ]{2}/i.test(q)) return; // tên file chỉ toàn số (vd 1000187305) → không đoán
      const res = await api("/api/lookup/search?" + new URLSearchParams({ q, type: "movie" }));
      if (!res.length) return;
      const r = await applyLookup({ kind: "video", id: v.id }, res[0], { info: true, poster: true, backdrop: true, rename: true });
      F().toast(`Đã tự nhập thông tin: ${r.title}`);
    }
  }

  // Tự nhập hàng loạt cho phim chưa có thông tin: lấy kết quả đầu tiên của mỗi phim.
  async function bulkLookup(btn) {
    const lib = library().filter((m) => !(m.show ? m.meta?.tmdbId : m.meta?.tmdbId));
    if (!lib.length) return F().toast("Tất cả phim đều đã có thông tin");
    if (!confirm(`Tự tìm và nhập thông tin cho ${lib.length} phim / bộ phim chưa có thông tin?\nMỗi phim lấy kết quả khớp nhất — có thể sửa lại từng phim sau.`)) return;
    btn.disabled = true;
    const log = document.getElementById("bulk-log");
    log.innerHTML = "";
    let ok = 0;
    for (const [i, m] of lib.entries()) {
      const { q, season } = cleanQuery(m.title);
      const line = document.createElement("div");
      line.textContent = `${i + 1}/${lib.length} ${m.title}: đang tìm…`;
      log.append(line);
      try {
        const type = m.show ? "tv" : "movie";
        let res = await api("/api/lookup/search?" + new URLSearchParams({ q, type }));
        if (!res.length) res = await api("/api/lookup/search?" + new URLSearchParams({ q, type: type === "tv" ? "movie" : "tv" }));
        if (!res.length) { line.textContent = `✗ ${m.title}: không tìm thấy`; continue; }
        const target = m.show ? { kind: "series", name: m.title } : { kind: "video", id: m.cloudId, title: m.title };
        const r = await applyLookup(target, res[0], { info: true, poster: true, backdrop: true, episodes: true, stills: false, rename: false }, m.season || season || 1);
        line.textContent = `✓ ${m.title} → ${r.title}: ${r.done.join(", ")}`;
        ok++;
      } catch (err) { line.textContent = `✗ ${m.title}: ${err.message}`; }
    }
    btn.disabled = false;
    await afterChange(`Đã nhập thông tin cho ${ok}/${lib.length} phim`);
  }

  function editForm(v) {
    if (!v) return;
    const seriesNames = [...new Set(videos.map((x) => x.series).filter(Boolean))];
    F().openModal(`
      <form class="form-pad" id="edit-form" data-id="${v.id}">
        <h2>Sửa thông tin phim</h2>
        <label class="field"><span>Tên phim / tên tập</span>
          <input name="title" required maxlength="200" value="${esc(v.title)}" /></label>
        <label class="field"><span>Thuộc bộ phim</span>
          <input name="series" maxlength="200" list="series-list" value="${esc(v.series || "")}"
            placeholder="Để trống nếu là phim lẻ" />
          <datalist id="series-list">${seriesNames.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
          <small>Các tập cùng tên bộ phim sẽ được gom lại, sắp theo số tập.</small></label>
        <label class="field"><span>Tập số</span>
          <input name="episode" type="number" min="1" max="9999" value="${v.episode ?? ""}" /></label>
        <label class="field"><span>Mô tả</span>
          <textarea name="description" rows="3" maxlength="2000" placeholder="Nội dung, ghi chú… (không bắt buộc)">${esc(v.description || "")}</textarea></label>
        ${coverField(v.thumb, "Ảnh ngang 16:9 đẹp nhất. Có thể chụp khung hình khi đang xem: nút “Chụp làm ảnh bìa”.")}
        ${vipField(v.vip)}
        ${adultField(v.adult, { x: v.excl || null, xprice: v.xprice ?? null })}
        ${v.adult ? `<button type="button" class="btn btn-white btn-sm" data-cloud="fz-lookup" data-id="${v.id}">${F().icon("search")} Tìm thông tin theo mã (FANZA)</button>` : ""}
        <label class="field"><span>Công chiếu lúc <small class="muted">(để trống = chiếu ngay)</small></span>
          <input name="publishAt" type="datetime-local" value="${v.publishAt ? new Date(v.publishAt - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : ""}" />
          <small>Tới giờ phim / tập tự hiện với mọi người, người theo dõi nhận thông báo về máy. Trước giờ đó chỉ hiện ở trang Lịch chiếu.</small></label>
        ${metaFields(v.meta || {}, { adult: !!v.adult })}
        <p class="form-error" id="edit-error"></p>
        <div class="btns">
          <button class="btn btn-red btn-sm" type="submit">Lưu</button>
          <button class="btn btn-gray btn-sm" type="button" data-cloud="share-video" data-id="${v.id}">${F().icon("link")} Link chia sẻ</button>
          <button class="btn btn-gray btn-sm" type="button" data-cloud="delete" data-id="${v.id}">${F().icon("trash")} ${v.series ? "Xoá tập" : "Xoá phim"}</button>
          <button class="btn btn-gray btn-sm" type="button" data-close>Huỷ</button>
        </div>
      </form>`, { narrow: true });
  }

  function manageHtml(m) {
    return `
      <p><span class="label">Lưu trên:</span> ${esc(m.storageName)}</p>
      ${m.size ? `<p><span class="label">Dung lượng:</span> ${fmtSize(m.size)}</p>` : ""}
      <div class="manage">
        <button class="btn btn-gray btn-sm" data-cloud="edit-video" data-id="${m.cloudId}">${F().icon("edit")} Sửa thông tin</button>
        <label class="btn btn-gray btn-sm">${F().icon("cc")} ${m.subtitle ? "Đổi phụ đề" : "Thêm phụ đề"}
          <input type="file" accept=".srt,.vtt" hidden data-cloud-sub="${m.cloudId}" />
        </label>
        ${m.subtitle ? `<button class="btn btn-gray btn-sm" data-cloud="remove-sub" data-id="${m.cloudId}">Bỏ phụ đề</button>` : ""}
        ${m.hq ? `<button class="btn btn-gray btn-sm" data-cloud="hq-unlink" data-id="${m.hq.id}" title="${esc(m.hq.title)} · ${fmtSize(m.hq.size || 0)}">Gỡ bản ${resLabel(m.hq.res) || "4K"}</button>`
          : `<button class="btn btn-gray btn-sm" data-cloud="hq-link" data-id="${m.cloudId}">Gắn bản 4K</button>
            ${canSqueeze() && m.storageName !== "Liên kết" ? `<button class="btn btn-gray btn-sm" data-cloud="squeeze" data-id="${m.cloudId}">${F().icon("film")} Nén phim</button>` : ""}`}
        ${m.storageName !== "Liên kết" ? `<button class="btn btn-gray btn-sm" data-cloud="adscan" data-id="${m.cloudId}">${F().icon("search")} Dò quảng cáo</button>` : ""}
        ${m.storageName !== "Liên kết" ? `<button class="btn btn-gray btn-sm" data-cloud="ai-sub" data-id="${m.cloudId}">${F().icon("spark")} ${m.aiSub ? "Tạo lại phụ đề AI" : "Phụ đề AI"}</button>` : ""}
        ${m.aiSub?.src ? `<button class="btn btn-gray btn-sm" data-cloud="ai-retr" data-id="${m.cloudId}" title="Dịch lại từ lời gốc đã có, không phải nghe lại phim">${F().icon("spark")} Dịch lại bằng phụ đề studio</button>` : ""}
        ${m.subtitle || m.aiSub ? `<button class="btn btn-gray btn-sm" data-cloud="sub-upgrade" data-id="${m.cloudId}" title="AI biên tập lại phụ đề tiếng Việt có sẵn">${F().icon("spark")} Nâng cấp phụ đề</button>` : ""}
        ${m.aiSub ? `<button class="btn btn-gray btn-sm" data-cloud="ai-sub-del" data-id="${m.cloudId}">Bỏ phụ đề AI</button>` : ""}
        <button class="btn btn-gray btn-sm" data-cloud="delete" data-id="${m.cloudId}">${F().icon("trash")} Xoá</button>
      </div>
      ${m.backup ? `<p class="muted small cut-note">${F().icon("check")} Đã cắt ${m.backup.cuts.length} đoạn quảng cáo — bản gốc giữ tới ${new Date(m.backup.until).toLocaleDateString("vi-VN")}.
        <button class="btn btn-gray btn-sm" data-cloud="cuts-review" data-id="${m.cloudId}">Xem lại / khôi phục</button></p>` : ""}
      ${m.hq ? `<p class="muted small">Bản chất lượng cao ${resLabel(m.hq.res) || "4K"} (chỉ ChillX): ${esc(m.hq.title)} · ${fmtSize(m.hq.size || 0)} · ${esc(m.hq.storageName)}
        ${m.res ? ` — mọi người xem bản ${resLabel(m.res)}` : ""}</p>` : ""}`;
  }

  async function afterChange(message) {
    await loadVideos();
    emit();
    if (message) F().toast(message);
  }

  // Sau khi xoá: quên Xem tiếp / Danh sách của các phim đã xoá; đang mở trang của phim (hoặc bộ) vừa mất thì về Phim của tôi.
  async function afterDelete(ids, message) {
    F().forget(ids.map((id) => "u-" + id));
    const open = location.hash.match(/^#\/(?:title|watch)\/(.+)$/);
    await loadVideos();
    let openId = open?.[1];
    try { openId = openId && decodeURIComponent(openId); } catch {}
    if (open && !F().byId(openId)) location.replace("#/mine");
    emit();
    if (message) F().toast(message);
  }

  // ---------- Sự kiện ----------
  document.addEventListener("submit", async (e) => {
    const form = e.target;
    if (form.id === "login-form") {
      e.preventDefault();
      const btn = form.querySelector(".login-submit");
      btn.disabled = true;
      try {
        const r = await post("/api/login", { username: form.elements.username.value.trim(), password: form.elements.password.value });
        localStorage.removeItem("fimll:activeProfile"); // vừa đăng nhập: luôn chọn (hoặc tạo) hồ sơ trước khi vào
        status.authed = true;
        status.user = r.user;
        await loadVideos();
        updateChrome();
        emit();
        const next = form.dataset.next;
        if (next && next.startsWith("#/") && location.hash !== next) location.hash = next;
        else if (location.hash.startsWith("#/login")) location.hash = "#/";
        else F().rerender();
      } catch (err) {
        document.getElementById("login-error").textContent = err.message;
        btn.disabled = false;
      }
    }

    if (form.id === "storage-form") {
      e.preventDefault();
      const presetKey = form.dataset.preset;
      const p = PRESETS[presetKey];
      const config = {};
      for (const f of p.fields) config[f] = form.elements[f].value.trim();
      normalizeConfig(presetKey, config);
      const btn = form.querySelector('[type="submit"]');
      const errBox = document.getElementById("storage-error");
      if (p.kind === "s3" && !config.bucket) {
        errBox.textContent = "Thiếu tên bucket (nhập vào ô Tên bucket hoặc dán endpoint có kèm tên bucket).";
        return;
      }
      btn.disabled = true;
      btn.textContent = "Đang kiểm tra kết nối…";
      errBox.textContent = "";
      try {
        const body = { kind: p.kind, name: form.elements.name.value.trim(), config };
        if (p.kind === "r2b" && !form.dataset.id) throw new Error("Nguồn này được thêm tự động.");
        const res = form.dataset.id
          ? await post(`/api/storages/${form.dataset.id}`, body, "PUT")
          : await post("/api/storages", body);
        F().closeModal();
        F().toast(res.message || "Đã lưu");
        await loadStorages();
        F().rerender();
      } catch (err) {
        errBox.textContent = err.message;
        btn.disabled = false;
        btn.textContent = form.dataset.id ? "Lưu" : "Kiểm tra & thêm";
      }
    }

    if (form.id === "lookup-form") { e.preventDefault(); runSearch(form); return; }
    if (form.id === "upload-to-form") {
      e.preventDefault();
      const to = form.elements.to.value || "auto";
      const files = chosenFiles;
      let series = "";
      if (to === "new") {
        series = form.elements.newName.value.trim().slice(0, 200);
        if (!series) { document.getElementById("upload-to-error").textContent = "Nhập tên bộ phim mới"; return; }
      } else if (to.startsWith("s:")) series = to.slice(2);
      uploadChoice = to === "new" ? "s:" + (matchSeries(series) || series) : to;
      chosenFiles = [];
      F().closeModal();
      const sq = canSqueeze() && form.elements.sq?.value;
      enqueue(files, series, { single: to === "single", squeeze: sq && sq !== "off" ? { mode: sq, preset: Number(form.elements.sqPreset.value) || 720 } : null, adult: onAdultMine() });
      return;
    }
    if (form.id === "subx-form") { e.preventDefault(); runSubExport(form); return; }
    if (form.id === "move-form") {
      e.preventDefault();
      const ids = (form.dataset.ids || "").split(",").filter(Boolean);
      if (!ids.length) return;
      const n = startMove(ids, form.elements.to.value, { withHq: !!form.elements.withHq?.checked });
      F().closeModal();
      F().toast(n ? `Đang chuyển ${n} phim sang kho mới — xem tiến độ ở Phim của tôi` : "Các phim đã chọn đã nằm ở kho này", { error: !n });
      return;
    }
    if (form.id === "premiere-form") {
      e.preventDefault();
      const files = [...form.elements.files.files], at = new Date(form.elements.at.value).getTime(), err = document.getElementById("prem-error");
      if (!files.length) { err.textContent = "Chọn ít nhất một file phim"; return; }
      if (!(at > Date.now() + 60_000)) { err.textContent = "Giờ công chiếu phải sau bây giờ ít nhất 1 phút"; return; }
      const series = form.elements.series.value.trim(), every = files.length > 1 ? Number(form.elements.every.value) || 0 : 0;
      const sorted = series ? files.slice().sort((a, b) => natural(a.name, b.name)) : files;
      const before = queue.length;
      enqueue(sorted, series, { single: !series, publishAt: at, vip: form.elements.vip.checked ? "chillx" : null });
      // Loạt tập: tập sau lên sóng cách tập trước `every`
      queue.slice(before).forEach((j, i) => { j.publishAt = at + i * every; });
      F().toast(`Đang tải ${files.length} phim lên · công chiếu ${premWhen(at)}`);
      form.reset();
      form.querySelector("[data-prem-files]").textContent = "Chọn phim / các tập cần đăng";
      form.elements.at.value = toLocalInput(at);
      paintPremList();
      return;
    }
    if (form.id === "sched-form") {
      e.preventDefault();
      const ids = (form.dataset.ids || "").split(",").filter(Boolean), at = new Date(form.elements.at.value).getTime();
      if (!(at > Date.now() + 60_000)) { document.getElementById("sched-error").textContent = "Giờ công chiếu phải sau bây giờ ít nhất 1 phút"; return; }
      const btn = form.querySelector("button.btn-red"); btn.disabled = true; btn.textContent = "Đang hẹn giờ…";
      try { await premSchedule(ids, at, Number(form.elements.every.value) || 0); F().closeModal(); F().toast(`Đã hẹn giờ ${ids.length} phim · ${premWhen(at)}`); }
      catch (err2) { document.getElementById("sched-error").textContent = err2.message; btn.disabled = false; syncSqueezePick(form); }
      return;
    }
    if (form.id === "user-form") {
      e.preventDefault();
      try {
        await post("/api/users", { username: form.elements.username.value, password: form.elements.password.value, role: form.elements.role.value });
        F().closeModal();
        F().toast(`Đã tạo tài khoản “${form.elements.username.value.trim().toLowerCase()}”`);
        F().rerender();
      } catch (err) { document.getElementById("user-error").textContent = err.message; }
      return;
    }
    if (form.id === "password-form") {
      e.preventDefault();
      const err = document.getElementById("password-error");
      if (form.elements.next.value !== form.elements.again.value) { err.textContent = "Hai mật khẩu mới không khớp"; return; }
      try {
        await post("/api/account/password", { current: form.elements.current.value, next: form.elements.next.value });
        F().closeModal();
        F().toast("Đã đổi mật khẩu");
      } catch (e2) { err.textContent = e2.message; }
      return;
    }
    if (form.id === "auto-storage-form") {
      e.preventDefault();
      const btn = form.querySelector("button.btn-red"), err = document.getElementById("auto-storage-error");
      const body = { preset: form.dataset.preset };
      for (const el of form.elements) if (el.name) body[el.name] = el.value.trim();
      btn.disabled = true; btn.textContent = "Đang tạo bucket & kiểm tra…"; err.textContent = "";
      try {
        const r = await post("/api/storages/auto", body);
        F().closeModal(); F().toast(r.message || "Đã thêm nguồn lưu");
        await loadStorages(); F().rerender();
      } catch (e2) { err.textContent = e2.message; btn.disabled = false; btn.innerHTML = `${F().icon("spark")} Tự cài đặt`; }
      return;
    }
    if (form.id === "gdrive-form") {
      e.preventDefault();
      const pick = (n) => [...form.querySelectorAll(`[name="${n}"]`)].map((i) => i.value.trim()).find(Boolean) || "";
      const btn = form.querySelector(".btn-google"); btn.disabled = true;
      try {
        const r = await post("/api/gdrive/auth", { clientId: pick("clientId"), clientSecret: pick("clientSecret") });
        location.href = r.url; // sang trang đăng nhập Google, xong tự quay về Cài đặt
      } catch (err) { document.getElementById("gdrive-error").textContent = err.message; btn.disabled = false; }
      return;
    }
    if (form.id === "gemini-form") {
      e.preventDefault();
      const btn = form.querySelector("button"); btn.disabled = true;
      try {
        const r = await post("/api/settings", { geminiKey: form.elements.key.value.trim() }, "PUT");
        aiEng = r.engines ? r : aiEng;
        F().toast(r.message || (r.gemini ? "Đã lưu" : "Đã xoá khoá Gemini"));
        F().rerender();
      } catch (err) { document.getElementById("gemini-error").textContent = err.message; btn.disabled = false; }
      return;
    }
    if (form.id === "openai-form") {
      e.preventDefault();
      const btn = form.querySelector("button"); btn.disabled = true;
      try {
        const r = await post("/api/settings", { openaiKey: form.elements.key.value.trim() }, "PUT");
        aiEng = r.engines ? r : aiEng;
        F().toast(r.message || (r.openai ? "Đã lưu" : "Đã xoá khoá OpenAI"));
        F().rerender();
      } catch (err) { document.getElementById("openai-error").textContent = err.message; btn.disabled = false; }
      return;
    }
    if (form.id === "claude-form") {
      e.preventDefault();
      const btn = form.querySelector("button"); btn.disabled = true;
      try {
        const r = await post("/api/settings", { anthropicKey: form.elements.key.value.trim() }, "PUT");
        aiEng = r.engines ? r : aiEng;
        F().toast(r.message || (r.claude ? "Đã lưu" : "Đã xoá khoá Claude"));
        F().rerender();
      } catch (err) { document.getElementById("claude-error").textContent = err.message; btn.disabled = false; }
      return;
    }
    if (form.id === "omdb-form") {
      e.preventDefault();
      try {
        const r = await post("/api/settings", { omdbKey: form.elements.key.value.trim() }, "PUT");
        omdbOn = r.omdb;
        F().toast(r.message || (r.omdb ? "Đã lưu" : "Đã xoá khoá OMDb"));
        F().rerender();
      } catch (err) { document.getElementById("omdb-error").textContent = err.message; }
      return;
    }
    if (form.id === "tmdb-form") {
      e.preventDefault();
      const errBox = document.getElementById("tmdb-error");
      try {
        const r = await post("/api/settings", { tmdbKey: form.elements.key.value.trim() }, "PUT");
        tmdbOn = r.tmdb;
        F().toast(r.message || (r.tmdb ? "Đã lưu" : "Đã xoá khoá TMDB"));
        F().rerender();
      } catch (err) { errBox.textContent = err.message; }
      return;
    }

    if (form.id === "coin-form") {
      e.preventDefault();
      const n = Number(form.elements.coins.value) || 0;
      const sub = e.submitter?.value === "sub";
      try {
        await post(`/api/users/${form.dataset.id}`, { walletAdd: sub ? -n : n }, "PATCH");
        F().closeModal();
        F().toast(sub ? `Đã trừ ${n.toLocaleString("vi-VN")} Coin` : `Đã cộng ${n.toLocaleString("vi-VN")} Coin`);
        F().rerender();
      } catch (err) { document.getElementById("coin-error").textContent = err.message; }
      return;
    }
    if (form.id === "probe-pick-form") {
      e.preventDefault();
      const ids = (form.dataset.ids || "").split(",").filter(Boolean);
      if (ids.length) probeDialog(ids); // mở hộp kết quả thay cho hộp chọn
      return;
    }
    if (form.id === "adclean-form") {
      e.preventDefault();
      const on = new Set((form.dataset.ids || "").split(",").filter(Boolean));
      const boxes = [...form.querySelectorAll('input[name="v"]')].map((b) => b.value);
      const add = boxes.filter((id) => on.has(id) && !videos.find((v) => v.id === id)?.adClean);
      const drop = boxes.filter((id) => !on.has(id) && videos.find((v) => v.id === id)?.adClean);
      try {
        if (add.length) await bulk("adclean", add, { on: true });
        if (drop.length) await bulk("adclean", drop, { on: false });
        const now = Date.now();
        for (const v of videos) { if (add.includes(v.id)) v.adClean = now; if (drop.includes(v.id)) v.adClean = null; }
        F().closeModal();
        F().toast(add.length || drop.length ? `Đã lưu: ${on.size} tập đã xoá quảng cáo${drop.length ? ` · ${drop.length} tập sẽ hiện lại trong Dò quảng cáo` : ""}` : "Không có thay đổi");
        F().rerender();
      } catch (err) { F().toast(err.message, { error: true }); }
      return;
    }
    if (form.id === "adscan-form") {
      e.preventDefault();
      const ids = (form.dataset.ids || "").split(",").filter(Boolean);
      if (!ids.length) { document.getElementById("adscan-error").textContent = "Chọn ít nhất một phim"; return; }
      const mode = form.elements.mode?.value, auto = !!form.elements.auto?.checked, byKw = mode === "keyword" || mode === "visual", visual = mode === "visual";
      const words = String(form.elements.keywords?.value || "").split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean), domains = !!form.elements.domains?.checked;
      const preset = !!form.elements.preset?.checked;
      if (visual && !Number(form.querySelector("[data-tpl-n]")?.textContent)) { document.getElementById("adscan-error").textContent = "Chưa có mẫu quảng cáo nào — dò “Theo từ khoá” hoặc cắt tay một quảng cáo trước để máy học"; return; }
      if (byKw && !visual && !words.length && !domains && !preset) { document.getElementById("adscan-error").textContent = "Nhập ít nhất một từ khoá (vd 9922.com)"; return; }
      try { localStorage.setItem("fimll:squeeze", JSON.stringify({ ...squeezePref(), adAuto: auto, adEngine: form.elements.adEngine?.value || "",
        adMode: visual ? "visual" : byKw ? "keyword" : "deep", adKeywords: words, adDomains: domains, adPreset: preset })); } catch {}
      F().closeModal();
      afterAdStart(startAdScan(ids, { auto, kw: byKw ? { words, domains, preset, visual } : null }));
      return;
    }
    if (form.id === "ad-form") {
      e.preventDefault();
      const job = form._job, err = document.getElementById("ad-error");
      const ranges = [], picked = [];
      for (const box of form.querySelectorAll('input[name="seg"]:checked')) {
        const i = box.value, a = unclock(form.elements["a" + i].value), b = unclock(form.elements["b" + i].value);
        if (!(a >= 0) || !(b > a)) { err.textContent = `Giờ của đoạn ${Number(i) + 1} không hợp lệ (dạng phút:giây, kết thúc sau bắt đầu)`; return; }
        ranges.push([a, b]); picked.push({ ...job.found.segments[i], a, b, i: Number(i) });
      }
      if (!ranges.length) { err.textContent = "Chưa chọn đoạn nào"; return; }
      const total = ranges.reduce((n, [a, b]) => n + b - a, 0);
      // Bỏ qua khi phát: gộp với các đoạn đang bỏ qua, không đụng tới file
      if (e.submitter?.value === "skip") {
        const v = form._video;
        try {
          const r = await post(`/api/videos/${v.id}/skip`, { ranges: [...(v.adSkip || []), ...ranges] });
          v.adSkip = r.ranges.length ? r.ranges : null;
          F().closeModal();
          const i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1);
          paintUploads(); emit();
          F().toast(`Trình phát sẽ tự bỏ qua ${ranges.length} đoạn quảng cáo (${fmtDur(total) || Math.round(total) + " giây"})`);
          learnConfirmed(v, picked);
          nextAdReview();
        } catch (x) { err.textContent = x.message; }
        return;
      }
      if (!confirm(`Cắt ${ranges.length} đoạn (${fmtDur(total) || Math.round(total) + " giây"}) khỏi phim? File cũ sẽ bị thay.`)) return;
      F().closeModal();
      const i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1);
      learnConfirmed(form._video, picked);
      // Ghi lại mép máy đề xuất và mép người duyệt sửa (Lịch sử cắt) — để biết máy lệch bao nhiêu, ở mép nào
      const sgn = (x) => (x > 0 ? "+" : "−") + String(Math.abs(Math.round(x * 10) / 10)).replace(".", ",");
      const notes = picked.map((g) => {
        const o = job.found.segments[g.i];
        if (!o || o.kind === "manual") return "Đoạn tự chọn";
        const da = g.a - o.a, db = g.b - o.b;
        if (Math.abs(da) < 0.3 && Math.abs(db) < 0.3) return "Máy dò, giữ nguyên mép";
        return `Máy ${clockD(o.a)}–${clockD(o.b)}, sửa${Math.abs(da) >= 0.3 ? " đầu " + sgn(da) + "s" : ""}${Math.abs(db) >= 0.3 ? " cuối " + sgn(db) + "s" : ""}`.slice(0, 80);
      });
      startCut(job.adFor, ranges, { hq: !!form.elements.hq?.checked, mode: job.review ? "review" : "manual", notes });
      F().toast("Đang cắt quảng cáo — xem tiến độ ở Phim của tôi");
      nextAdReview();
      return;
    }
    if (form.id === "squeeze-form") {
      e.preventDefault();
      const ids = form.dataset.ids.split(",").filter(Boolean);
      if (!ids.length) { document.getElementById("squeeze-error").textContent = "Chọn ít nhất một phim"; return; }
      const mode = form.elements.sq.value;
      if (mode === "only" && !confirm(`Xoá bản gốc sau khi nén ${ids.length} phim? Không lấy lại được.`)) return;
      F().closeModal();
      startSqueeze(ids, { mode, preset: Number(form.elements.sqPreset.value) || 720, force: form.dataset.force === "1" });
      selected.clear(); selecting = false;
      F().toast(`Đang nén ${ids.length} phim — xem tiến độ ở Phim của tôi. Giữ trang mở trong lúc nén.`);
      if (!location.hash.startsWith("#/mine")) location.hash = "#/mine"; else F().rerender();
      return;
    }
    if (form.id === "hq-form") {
      e.preventDefault();
      try {
        await post(`/api/videos/${form.elements.hq.value}/hq`, { of: form.dataset.id }, "PUT");
        F().closeModal();
        await afterChange("Đã gắn bản 4K");
      } catch (err) { document.getElementById("hq-error").textContent = err.message; }
      return;
    }
    if (form.id === "fanza-form") {
      e.preventDefault();
      try {
        const r = await post("/api/settings", { fanzaApiId: form.elements.apiId.value.trim(), fanzaAffiliateId: form.elements.affiliateId.value.trim() }, "PUT");
        aiEng = { ...(aiEng || {}), ...r };
        F().toast(r.fanza ? r.message || "Đã lưu khoá FANZA" : "Đã xoá khoá FANZA");
        renderSettings(document.getElementById("app"));
      } catch (err) { F().toast(err.message, { error: true }); }
      return;
    }
    if (form.id === "fz-form") { e.preventDefault(); fanzaSearch(form); return; }
    if (form.id === "adult-price-form") {
      e.preventDefault();
      try {
        const r = await post("/api/settings", { adultSubPrice: Number(form.elements.sub.value), adultXPrice: Number(form.elements.excl.value), adultVipPrice: Number(form.elements.vip.value) }, "PUT");
        if (aiEng) aiEng.adultPrices = r.adultPrices;
        const k = (n) => n.toLocaleString("vi-VN");
        F().toast(`Đã lưu giá: độc quyền ${k(r.adultPrices.excl)} · VIP ${k(r.adultPrices.vip)}/tháng · phụ đề ${k(r.adultPrices.sub)} Coin`);
      } catch (err) { F().toast(err.message, { error: true }); }
      return;
    }
    if (form.id === "edit-form") {
      e.preventDefault();
      const id = form.dataset.id;
      try {
        const btn = form.querySelector('[type="submit"]');
        btn.disabled = true;
        await post(`/api/videos/${id}`, {
          title: form.elements.title.value.trim(),
          series: form.elements.series.value.trim(),
          episode: form.elements.episode.value,
          description: form.elements.description.value,
          meta: readMeta(form),
          ...vipBody(form),
          adult: form.elements.adult.checked, adultX: form.elements.adultX.value, adultXPrice: form.elements.adultXPrice.value,
          publishAt: form.elements.publishAt.value ? new Date(form.elements.publishAt.value).getTime() : null,
        }, "PATCH");
        const vp = form.elements.vposter.files[0];
        if (vp) await uploadVPoster(`/api/videos/${id}/vposter`, vp);
        const file = form.elements.cover.files[0];
        if (file) await uploadCover(id, file);
        F().closeModal();
        await afterChange("Đã lưu thông tin phim");
      } catch (err) {
        document.getElementById("edit-error").textContent = err.message;
        form.querySelector('[type="submit"]').disabled = false;
      }
      return;
    }

    if (form.id === "merge-form") {
      e.preventDefault();
      const ordered = orderVideos(selectedVideos(), form.elements.order.value);
      try {
        await bulk("merge", ordered.map((v) => v.cloudId), {
          series: form.elements.series.value.trim(), startEpisode: Number(form.elements.start.value) || 1,
        });
        selecting = false; selected.clear();
        F().closeModal();
        await afterChange(`Đã gộp ${ordered.length} phim thành bộ “${form.elements.series.value.trim()}”`);
      } catch (err) { document.getElementById("merge-error").textContent = err.message; }
      return;
    }
    if (form.id === "series-form") {
      e.preventDefault();
      try {
        const name = form.elements.series.value.trim();
        const from = form.dataset.from;
        if (name !== from) await bulk("rename-series", form.dataset.ids.split(","), { series: name, from });
        await post("/api/series", { name, description: form.elements.description.value, meta: readMeta(form), done: form.elements.done.checked }, "PUT");
        if (form.elements.vip.value !== "keep") await bulk("vip", form.dataset.ids.split(","), vipBody(form));
        await bulk("adult", form.dataset.ids.split(","), { adult: form.elements.adult.checked, adultX: form.elements.adultX.value, adultXPrice: form.elements.adultXPrice.value });
        const vp = form.elements.vposter.files[0];
        if (vp) await uploadVPoster(`/api/series/vposter?name=${encodeURIComponent(name)}`, vp);
        const intro = parseClock(form.elements.introEnd.value);
        if ((intro || null) !== (form.dataset.intro ? Number(form.dataset.intro) : null)) await setIntro(name, intro);
        const file = form.elements.cover.files[0];
        if (file) await uploadSeriesCover(name, file);
        else if (form.elements.resetCover?.checked) {
          await api(`/api/series/poster?name=${encodeURIComponent(name)}`, { method: "DELETE" });
        }
        F().closeModal();
        await afterChange("Đã lưu bộ phim");
      } catch (err) { document.getElementById("series-error").textContent = err.message; }
      return;
    }

    if (form.id === "link-form") {
      e.preventDefault();
      try {
        await post("/api/videos/link", {
          url: form.url.value.trim(), title: form.elements.title.value.trim(),
          series: form.elements.series.value.trim(), episode: form.elements.episode.value, adult: onAdultMine(),
        });
        F().closeModal();
        await afterChange("Đã thêm phim");
      } catch (err) { document.getElementById("link-error").textContent = err.message; }
    }
  });

  document.addEventListener("click", async (e) => {
    // Chế độ chọn nhiều: bấm thẻ phim để chọn / bỏ chọn
    const pickCard = selecting && e.target.closest('[data-page="mine"] .card[data-card]');
    if (pickCard) {
      e.stopImmediatePropagation();
      const id = pickCard.dataset.card;
      selected.has(id) ? selected.delete(id) : selected.add(id);
      F().rerender();
      return;
    }
    const lk = e.target.closest("[data-lookup]");
    if (lk) {
      e.stopImmediatePropagation();
      const f = lk.closest("form");
      if (f.id === "series-form") {
        const name = f.dataset.from;
        lookupDialog({ kind: "series", name, season: Number(f.elements.m_season?.value) || null });
      } else {
        const v = videos.find((x) => x.id === f.dataset.id);
        lookupDialog({ kind: "video", id: v.id, title: v.title });
      }
      return;
    }
    const pk = e.target.closest("[data-pick]:not(.apply-panel)");
    if (pk) { applyPanel(document.getElementById("lookup-form"), JSON.parse(pk.dataset.pick)); return; }
    if (e.target.closest("[data-lookup-back]")) { runSearch(document.getElementById("lookup-form")); return; }
    if (e.target.closest("[data-apply]")) {
      const form = document.getElementById("lookup-form");
      const panel = form.querySelector(".apply-panel");
      const pick = JSON.parse(panel.dataset.pick);
      const options = Object.fromEntries(["info", "poster", "backdrop", "episodes", "stills", "rename"]
        .map((k) => [k, !!form.elements["o_" + k]?.checked]));
      const btn = e.target.closest("[data-apply]");
      btn.disabled = true; btn.textContent = "Đang nhập…";
      try {
        const r = await applyLookup(form._target, pick, options, Number(form.elements.season?.value) || 1);
        F().closeModal();
        await afterChange(`Đã nhập: ${r.done.join(", ") || "xong"}`);
      } catch (err) {
        document.getElementById("apply-error").textContent = err.message;
        btn.disabled = false; btn.textContent = "Áp dụng";
      }
      return;
    }
    if (e.target.closest("[data-bulk-lookup]")) { bulkLookup(e.target.closest("[data-bulk-lookup]")); return; }
    if (e.target.closest("[data-bulk-resync]")) { bulkResync(e.target.closest("[data-bulk-resync]")); return; }
    const btn = e.target.closest("[data-cloud]");
    if (!btn) return;
    e.stopImmediatePropagation(); // không để thẻ phim mở cửa sổ thông tin khi bấm nút bên trong
    const action = btn.dataset.cloud;
    const id = btn.dataset.id;
    try {
      if (action === "check-order") { const show = library().find((m) => m.id === btn.dataset.item); if (show) orderDialog(show); return; }
      if (action === "apply-order") {
        const show = library().find((m) => m.id === btn.dataset.item);
        if (!show) return;
        btn.disabled = true;
        await applyOrder(show, orderProposal(show));
        F().closeModal();
        return;
      }
      if (action === "prem-pick") { premPickDialog(); return; }
      if (action === "move-pick") { moveDialog(); return; }
      if (action === "share-video") { shareDialog(id); return; }
      if (action === "sub-export") { subExportDialog(); return; }
      if (action === "move-from") { moveDialog({ from: id }); return; }
      if (action === "prem-now" || action === "prem-save") {
        const at = action === "prem-now" ? null : new Date(btn.closest(".prem-item").querySelector("[data-prem-at]").value).getTime();
        if (action === "prem-save" && !(at > Date.now() + 60_000)) { F().toast("Giờ công chiếu phải sau bây giờ ít nhất 1 phút", { error: true }); return; }
        if (action === "prem-now" && !confirm("Công chiếu phim này ngay bây giờ? Người theo dõi sẽ nhận thông báo.")) return;
        btn.disabled = true;
        btn.closest(".prem-item").classList.add("busy");
        try { await premSchedule([id], at); } finally { btn.disabled = false; }
        F().toast(at ? `Đã đổi giờ công chiếu: ${premWhen(at)}` : "Đã công chiếu — phim đã lên sóng");
        return;
      }
      if (action === "user-add") userForm();
      else if (action === "change-password") passwordForm();
      else if (action === "logout-all") {
        if (!confirm("Đăng xuất tài khoản này trên tất cả thiết bị (kể cả máy này)?")) return;
        await post("/api/account/logout-all");
        status.authed = false; status.user = null; videos = [];
        updateChrome(); emit(); location.hash = "#/login";
      } else if (action === "user-reset") {
        const pw = prompt(`Mật khẩu mới cho “${btn.dataset.name}” (ít nhất 6 ký tự):`);
        if (!pw) return;
        await post(`/api/users/${id}`, { password: pw }, "PATCH");
        F().toast("Đã đặt lại mật khẩu (tài khoản bị đăng xuất khỏi mọi máy)");
      } else if (action === "user-adult") {
        const on = btn.dataset.on === "1";
        F().toast(on ? "Đã cho xem mục Phim 18+" : "Đã bỏ quyền xem Phim 18+");
        await userOptimistic(id, { adult: on }, () => post(`/api/users/${id}`, { adult: on }, "PATCH"));
      } else if (action === "user-lock") {
        const on = btn.dataset.on === "1";
        F().toast(on ? "Đã khoá tài khoản" : "Đã mở khoá");
        await userOptimistic(id, on ? { disabled: true, sessions: 0 } : { disabled: false }, () => post(`/api/users/${id}`, { disabled: on }, "PATCH"));
      } else if (action === "user-role") {
        const role = btn.dataset.role;
        F().toast(role === "admin" ? "Đã chuyển thành Quản Trị Viên" : "Đã chuyển thành Thành Viên");
        await userOptimistic(id, { role }, () => post(`/api/users/${id}`, { role }, "PATCH"));
      } else if (action === "fz-lookup") {
        fanzaDialog(id);
      } else if (action === "fz-apply") {
        const form = btn.closest("#fz-form"), it = form?._items?.[Number(btn.dataset.i)];
        if (!it) return;
        btn.disabled = true; btn.textContent = "Đang điền…";
        try {
          const r = await fanzaApply(form.dataset.id, it, { rename: form.elements.rename.checked, translate: form.elements.translate.checked, cover: form.elements.cover.checked });
          F().closeModal();
          await afterChange(`Đã điền ${r.done.join(", ")}`);
        } catch (err) { F().toast(err.message, { error: true }); btn.disabled = false; btn.textContent = "Dùng thông tin này"; }
      } else if (action === "fz-bulk") {
        fanzaBulk(btn);
      } else if (action === "user-vip18") {
        const n = Number(btn.dataset.v), u0 = usersCache?.find((u) => u.id === id);
        F().toast(n ? "Đã tặng VIP 18+ thêm 1 tháng" : "Đã tắt VIP 18+");
        await userOptimistic(id, { adult_vip_until: n ? Math.max(Date.now(), u0?.adult_vip_until || 0) + 30 * 86_400_000 : null },
          () => post(`/api/users/${id}`, { adultVipAdd: n }, "PATCH"));
      } else if (action === "user-clear-pin") {
        F().toast("Đã xoá mã PIN Góc 18+ — thành viên đặt mã mới khi vào lại");
        await userOptimistic(id, { adult_pin: false }, () => post(`/api/users/${id}`, { clearAdultPin: true }, "PATCH"));
      } else if (action === "user-kick") {
        F().toast("Đã đăng xuất tài khoản khỏi mọi máy");
        await userOptimistic(id, { sessions: 0 }, () => post(`/api/users/${id}`, { logoutAll: true }, "PATCH"));
      } else if (action === "user-del") {
        if (!confirm(`Xoá tài khoản “${btn.dataset.name}” cùng hồ sơ, danh sách và lịch sử xem của tài khoản đó?`)) return;
        F().toast("Đã xoá tài khoản");
        await userOptimistic(id, null, () => api(`/api/users/${id}`, { method: "DELETE" }));
      }
      else if (action === "add-link") linkForm();
      else if (action === "edit-item") {
        const m = library().find((x) => x.id === btn.dataset.item);
        if (m?.show) seriesForm(m);
        else if (m) editForm(videos.find((v) => v.id === m.cloudId));
      } else if (action === "select-mode") {
        selecting = !selecting;
        selected.clear();
        F().rerender();
      } else if (action === "filter") {
        mineFilter = btn.dataset.value;
        F().rerender();
      } else if (action === "merge") {
        mergeForm();
      } else if (action === "unmerge" || action === "unmerge-show") {
        const ids = action === "unmerge" ? selectedVideos().filter((v) => v.series).map((v) => v.cloudId) : btn.dataset.ids.split(",");
        if (!confirm(`Tách ${ids.length} phim khỏi bộ phim, thành phim lẻ?`)) return;
        await bulk("unmerge", ids);
        selecting = false; selected.clear();
        F().closeModal();
        await afterChange(`Đã tách ${ids.length} phim`);
      } else if (action === "bulk-delete") {
        const ids = selectedVideos().map((v) => v.cloudId);
        if (!confirm(`Xoá ${ids.length} phim khỏi Net & Chill và khỏi nguồn lưu? Không thể hoàn tác.`)) return;
        btn.disabled = true;
        const res = await bulk("delete", ids);
        selecting = false; selected.clear();
        await afterDelete(res.ids || ids, `Đã xoá ${res.count} phim`);
      } else if (action === "fix-numeric") {
        const list = videos.filter((v) => v.series && v.episode && /^\d{6,}$/.test(v.title.trim()));
        btn.disabled = true;
        for (const v of list) {
          await post(`/api/videos/${v.id}`, { title: `Tập ${v.episode}`, series: v.series, episode: v.episode, description: v.description || "" }, "PATCH");
        }
        await afterChange(`Đã đổi tên ${list.length} tập`);
      } else if (action === "merge-into") {
        const series = btn.dataset.series;
        btn.disabled = true;
        const ep = nextEpisode(series);
        await bulk("merge", [id], { series, startEpisode: ep });
        await afterChange(`Đã gộp vào “${series}” thành tập ${ep}`);
      } else if (action === "delete-show") {
        const show = library().find((m) => m.id === btn.dataset.item);
        if (!show) return;
        const ids = show.episodes.map((e) => e.cloudId);
        if (!confirm(`Xoá cả bộ “${show.title}” (${ids.length} tập) khỏi Net & Chill và khỏi nguồn lưu?\n` +
          "Thông tin bộ, ảnh bìa và bình luận cũng bị xoá. Không thể hoàn tác.")) return;
        btn.disabled = true;
        const res = await bulk("delete", ids);
        F().closeModal();
        await afterDelete(res.ids || ids, res.count < ids.length
          ? `Đã xoá ${res.count}/${ids.length} tập của “${show.title}”` : `Đã xoá bộ “${show.title}”`);
      } else if (action === "add-storage") (btn.dataset.preset === "gdrive" ? gdriveForm() : AUTO[btn.dataset.preset] ? autoForm(btn.dataset.preset) : storageForm(btn.dataset.preset));
      else if (action === "storage-manual") { e.preventDefault(); storageForm(btn.dataset.preset); }
      else if (action === "gdrive-manual") storageForm("gdrive");
      else if (action === "edit") {
        const s = storages.find((x) => x.id === id);
        storageForm(presetOf(s), s);
      } else if (action === "test") {
        btn.disabled = true;
        const res = await post(`/api/storages/${id}/test`).finally(() => { btn.disabled = false; });
        F().toast(res.message);
      } else if (action === "default") {
        await post(`/api/storages/${id}/default`);
        await loadStorages();
        F().rerender();
      } else if (action === "remove-storage") {
        if (!confirm("Xoá nguồn lưu này khỏi Net & Chill? (File trên nguồn lưu không bị xoá)")) return;
        await api(`/api/storages/${id}`, { method: "DELETE" });
        await loadStorages();
        F().rerender();
      } else if (action === "retry") {
        const job = queue.find((j) => j.key === btn.dataset.job);
        if (job) retryJob(job);
      } else if (action === "pending-abort-all") {
        const mine = new Set(queue.map((j) => j.start?.uploadId || j.resume?.uploadId).filter(Boolean));
        const list = pending.filter((p) => !mine.has(p.uploadId));
        if (!confirm(`Huỷ ${list.length} phim tải dở? Phần đã tải sẽ bị xoá.`)) return;
        await Promise.all(list.map((p) => post(`/api/upload/${p.uploadId}/abort`).catch(() => {})));
        pending = pending.filter((p) => mine.has(p.uploadId));
        paintPending();
        await loadStorages();
        F().toast(`Đã huỷ ${list.length} phim tải dở`);
        F().rerender();
      } else if (action === "pending-abort") {
        if (!confirm("Huỷ phim đang tải dở? Phần đã tải sẽ bị xoá.")) return;
        await post(`/api/upload/${btn.dataset.upload}/abort`).catch(() => {});
        pending = pending.filter((p) => p.uploadId !== btn.dataset.upload);
        paintPending();
        await loadStorages();
        F().rerender();
      } else if (action === "cancel-waiting") {
        const list = queue.filter((j) => jobWaiting(j) && (!btn.dataset.nx || j.nxOf));
        if (!list.length || !confirm(`Huỷ ${list.length} việc đang chờ? Việc đang chạy vẫn tiếp tục.`)) return;
        for (const j of list) { j.cancelled = true; queue.splice(queue.indexOf(j), 1); }
        paintUploads(); keepAwake();
        F().toast(`Đã huỷ ${list.length} việc đang chờ`);
      } else if (action === "cancel" || action === "dismiss") {
        const job = queue.find((j) => j.key === btn.dataset.job);
        if (!job) return;
        if (action === "dismiss") {
          queue.splice(queue.indexOf(job), 1);
          if (!job.resumable) job.squeezeDone?.cleanup();
          paintUploads();
          if (job.resumable) loadPending(); // vẫn tải tiếp được sau
          return;
        }
        // Huỷ: gỡ khỏi danh sách ngay; phần đang chạy (chuẩn bị / tải / tải dưới nền) tự dừng và dọn trên máy chủ
        job.cancelled = true;
        job.abort?.abort(); // đang nén → dừng nén
        job.squeezeDone?.cleanup();
        for (const x of job.xhrs || []) x.abort();
        queue.splice(queue.indexOf(job), 1);
        paintUploads();
        keepAwake();
        F().toast(job.move ? `Đã huỷ chuyển kho “${job.title}” — phim vẫn ở kho cũ` : `Đã huỷ tải “${fileTitle(job.file.name)}”`);
        if (job.bg) await job.bg.abort().catch(() => {});
        if (job.start?.uploadId && (job.bg || job.error || !job.begun)) {
          await post(`/api/upload/${job.start.uploadId}/abort`).catch(() => {});
          try { localStorage.removeItem("fimll:bg:" + job.start.uploadId); } catch {}
          pending = pending.filter((p) => p.uploadId !== job.start.uploadId);
        }
        loadStorages().catch(() => {});
      } else if (action === "check-run") {
        runCheck();
      } else if (action === "check-stop") {
        check.running = false;
      } else if (action === "check-one") {
        btn.disabled = true;
        await runCheck([id]);
      } else if (action === "hq-link") {
        hqDialog(id);
      } else if (action === "ai-sub" || action === "ai-sub-selected" || action === "ai-sub-missing") {
        const ids = action === "ai-sub" ? [id] : action === "ai-sub-missing" ? noSubIds() : selectedVideos().map((v) => v.cloudId);
        const opts = await aiSubDialog(ids);
        if (!opts) return;
        const n = startAiSub(opts.ids, opts);
        if (action === "ai-sub-selected") { selected.clear(); selecting = false; }
        F().toast(n ? `Đang làm phụ đề studio cho ${n} phim — xem tiến độ ở Phim của tôi (giữ trang mở)` : "Không có phim nào làm được phụ đề", { error: !n });
        if (n && !location.hash.startsWith("#/mine")) location.hash = "#/mine"; else F().rerender();
      } else if (action === "ai-retr" || action === "ai-retr-selected" || action === "sub-upgrade" || action === "sub-upgrade-selected") {
        const kind = action.startsWith("ai-retr") ? "retr" : "upgrade";
        let ids = action === "ai-retr" || action === "sub-upgrade" ? [id] : selectedVideos().map((v) => v.cloudId);
        ids = ids.filter((x) => { const v = videos.find((y) => y.id === x); return kind === "retr" ? v?.aiSub?.src : v?.subtitle || v?.aiSub; });
        if (!ids.length) { F().toast(kind === "retr" ? "Phim chưa có lời gốc — hãy làm phụ đề studio" : "Phim chưa có phụ đề để nâng cấp", { error: true }); return; }
        const opts = await aiSubDialog(ids, kind);
        if (!opts) return;
        const n = startAiSub(opts.ids, opts);
        if (action.endsWith("-selected")) { selected.clear(); selecting = false; }
        F().toast(`Đang ${kind === "retr" ? "dịch lại" : "nâng cấp phụ đề"} ${n} phim — xong sẽ vào Kho sub chờ duyệt`);
        if (n && !location.hash.startsWith("#/mine")) location.hash = "#/mine"; else F().rerender();
      } else if (action === "subs-tab") {
        subsTab = btn.dataset.tab; renderSubs(document.getElementById("app"));
      } else if (action === "report-st") {
        reportSt = btn.dataset.st; renderSubs(document.getElementById("app"));
      } else if (action === "report-apply") {
        const item = btn.closest(".rp-item"), text = item?.querySelector("[data-rp-fix]")?.value.trim();
        if (!text) return;
        await post(`/api/subreports/${btn.dataset.rid}/apply`, { text });
        F().toast("Đã sửa câu trong phụ đề đang đăng"); await loadVideos(); renderSubs(document.getElementById("app"));
      } else if (action === "report-mark") {
        await post(`/api/subreports/${btn.dataset.rid}`, { status: btn.dataset.st }, "PUT");
        renderSubs(document.getElementById("app"));
      } else if (action === "sub-resume") {
        // Chọn model trước khi làm tiếp (mặc định: model bản này đang dùng)
        let current = null;
        if (btn.dataset.sid) try { current = (await api(`/api/subs/${btn.dataset.sid}`)).state?.engine || null; } catch {}
        const o = await aiSubDialog([id], btn.dataset.kind, { pick: false, resume: true, current });
        if (!o) return;
        const n = startAiSub([id], { kind: btn.dataset.kind, engine: o.engine });
        F().toast(n ? "Đang làm tiếp từ chỗ đã lưu — giữ trang mở" : "Phim này đang được làm", { error: !n });
        renderSubs(document.getElementById("app"));
      } else if (action === "sub-reopen") {
        // Hoàn lại bản đã duyệt: giữ phim dùng bản này trong lúc sửa, hoặc gỡ khỏi phim (trả phụ đề trước đó)
        F().openModal(`
          <div class="form-pad">
            <h2>↩ Hoàn lại phụ đề để sửa</h2>
            <p class="muted">Bản này quay về <b>Chờ duyệt</b> để bạn sửa các câu bị báo sai, sửa xong bấm <b>Duyệt & đăng</b> lại.</p>
            <div class="reopen-opts">
              <button class="reopen-opt" data-cloud="sub-reopen-go" data-sid="${btn.dataset.sid}" data-take="0">
                <b>Mở để sửa — phim vẫn dùng bản này</b><small>Người xem vẫn có phụ đề trong lúc bạn sửa. Nên chọn khi chỉ sai vài câu.</small></button>
              <button class="reopen-opt" data-cloud="sub-reopen-go" data-sid="${btn.dataset.sid}" data-take="1">
                <b>Gỡ khỏi phim & mở để sửa</b><small>Phim dùng lại phụ đề trước khi duyệt bản này (không có thì tạm không có phụ đề). Chọn khi bản này sai nhiều.</small></button>
            </div>
            <div class="btns"><button class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
          </div>`, { narrow: true });
      } else if (action === "sub-reopen-go") {
        const sid = btn.dataset.sid, take = btn.dataset.take === "1";
        btn.disabled = true;
        const r = await post(`/api/subs/${sid}/reopen`, { takedown: take });
        F().closeModal();
        subsBadge = null;
        F().toast(!take ? "Đã hoàn lại để sửa — phim vẫn dùng bản này tới khi bạn duyệt lại"
          : r.restored ? "Đã gỡ khỏi phim — phim dùng lại phụ đề trước đó. Sửa xong bấm Duyệt & đăng" : "Đã gỡ khỏi phim (trước đó phim chưa có phụ đề). Sửa xong bấm Duyệt & đăng");
        await loadVideos().catch(() => {});
        if (location.hash === `#/subs/${sid}`) renderSubReview(document.getElementById("app"), sid); else location.hash = `#/subs/${sid}`;
      } else if (action === "sub-fix-video") {
        btn.disabled = true;
        const r = await post("/api/subs/fix", { video: btn.dataset.vid, track: btn.dataset.track });
        subsBadge = null;
        F().toast({ reopened: "Đã hoàn lại bản phụ đề đang dùng để sửa — phim vẫn dùng nó tới khi duyệt lại", imported: "Đã đưa phụ đề đang dùng vào Kho sub để sửa",
          pending: "Phim này đang có bản chờ duyệt — mở bản đó" }[r.how] || "Mở phụ đề để sửa");
        location.hash = `#/subs/${r.id}`;
      } else if (action === "sub-import") {
        subImportDialog();
      } else if (action === "sub-restore") {
        await post(`/api/subs/${btn.dataset.sid}/restore`);
        subsBadge = null; emit();
        F().toast("Đã đưa về Chờ duyệt — xem lại rồi Duyệt & đăng nếu muốn dùng bản này");
        location.hash = "#/subs/" + btn.dataset.sid;
      } else if (action === "sub-del") {
        if (!confirm("Xoá bản phụ đề này khỏi Kho sub? (Phụ đề đã đăng của phim không bị ảnh hưởng)")) return;
        await api(`/api/subs/${btn.dataset.sid}`, { method: "DELETE" });
        subsBadge = null; renderSubs(document.getElementById("app"));
      } else if (action === "sub-sync") {
        const page = document.querySelector(".sub-review"), v = videos.find((x) => x.id === page?.dataset.vid);
        if (!v) { F().toast("Không tìm thấy phim của phụ đề này", { error: true }); return; }
        const S = await import(new URL("js/subsync.js", document.baseURI).href);
        btn.disabled = true;
        const label = btn.innerHTML;
        try {
          const vad = await S.speechMap(new URL(v.video, location.href).href, { onProgress: (p) => { btn.textContent = `Đang nghe tiếng phim… ${Math.round(p)}%`; } });
          const r = S.align(page._cues(), vad);
          keepUndo(btn.dataset.sid, page._cues());
          await post(`/api/subs/${btn.dataset.sid}/lines`, { cues: fitTiming(r.cues) }, "PUT");
          F().toast(`Đã căn khớp tiếng: ${r.offset ? `dời cả bộ ${r.offset > 0 ? "+" : ""}${r.offset.toFixed(1)} giây, ` : ""}chỉnh ${r.moved} / ${r.cues.length} câu. Xem thử rồi Duyệt & đăng`);
          renderSubReview(document.getElementById("app"), btn.dataset.sid);
        } catch (err) { F().toast("Không căn được: " + err.message, { error: true }); btn.disabled = false; btn.innerHTML = label; }
      } else if (action === "sub-sync-ai") {
        const page = document.querySelector(".sub-review"), v = videos.find((x) => x.id === page?.dataset.vid);
        if (!v) { F().toast("Không tìm thấy phim của phụ đề này", { error: true }); return; }
        // Đang chạy → bấm lại để dừng
        if (btn._ac) { btn._ac.abort(); btn.textContent = "Đang dừng…"; return; }
        if (!confirm("Căn chuyên sâu: AI nghe lại cả phim để lấy mốc giờ thật (tốn lượt AI, khoảng vài phút / tập). Giữ trang mở. Tiếp tục?")) return;
        const [S, A] = await Promise.all([import(new URL("js/subsync.js", document.baseURI).href), import(new URL("js/aisub.js", document.baseURI).href)]);
        const ac = (btn._ac = new AbortController());
        const label = btn.innerHTML;
        try {
          const url = new URL(v.video, location.href).href;
          // 1) Dời cả bộ cho khớp (bộ dò tiếng nói, miễn phí) — để AI so đúng chỗ
          lockEdit(page, true);
          const vad = await S.speechMap(url, { onProgress: (p) => { btn.textContent = `Dò tiếng nói… ${Math.round(p)}%`; } });
          const rough = S.align(page._cues(), vad);
          // 2) AI nghe lại cả phim ở chế độ chuyên sâu → mốc giờ thật từng câu nói (có khoá OpenAI: OpenAI nghe, có mốc giờ từng chữ)
          //    Kết quả nghe được nhớ trên máy theo phim → căn lại lần sau không phải nghe lại
          const hk = `fimll:heard:${v.id}:${v.updated || ""}`;
          let heard = null;
          try { heard = JSON.parse(localStorage.getItem(hk) || "null"); } catch {}
          if (heard && !confirm(`Đã có kết quả AI nghe phim này lần trước (${heard.cues.length} câu${heard.words?.length ? ", có mốc giờ từng chữ" : ""}). Dùng lại cho nhanh?\n(Huỷ = nghe lại từ đầu)`)) heard = null;
          if (!heard) {
            const hear = aiEng?.openai ? "openai" : null;
            const who = hear ? "OpenAI" : "AI";
            heard = await A.generate({ url, deep: true, lang: page.dataset.lang || undefined, hear, hint: hearHint(v, (page._src || []).map((c) => c.t)), signal: ac.signal,
              send: (chunk, o) => post("/api/ai/transcribe", { id: v.id, ...chunk, translate: false }, "POST", o),
              // Chưa đoạn nào xong: cho biết đã đọc phim tới đâu và đang chờ AI bao lâu; đã chạy: còn khoảng mấy phút
              onProgress: ({ pct, left, read, wait }) => {
                if (ac.signal.aborted) return;
                btn.textContent = `${who} đang nghe lại… ${Math.round(pct)}%` + (pct < 1 ? ` · đã đọc ${Math.round(read || 0)}%${wait >= 5 ? ` · chờ AI ${wait}s` : ""}`
                  : left ? ` · còn ~${Math.max(1, Math.round(left / 60))} phút` : "") + " · bấm để dừng";
              } });
            try { localStorage.setItem(hk, JSON.stringify({ cues: heard.cues.map((q) => ({ s: q.s, e: q.e, t: q.src || q.t })), words: heard.words || [], lang: heard.lang })); } catch {}
          }
          const srcList = page._src || [];
          const srcOf = (c) => srcList.reduce((best, y) => (Math.abs(y.s - c.s) < Math.abs((best?.s ?? Infinity) - c.s) ? y : best), null)?.t || "";
          const r = S.alignToSegments(rough.cues, heard.cues.map((q) => ({ s: q.s, e: q.e, t: q.src || q.t })), { srcOf, words: heard.words });
          keepUndo(btn.dataset.sid, page._cues());
          // Câu AI nghe được mà phụ đề chưa có (+ nghe lại chỗ có tiếng người còn trống) → dịch, chèn vào
          const fill = await fillMissing({ v, cues: r.cues, vad, heard: heard.cues, lang: page.dataset.lang || heard.lang, srcCues: page._src || [], onProgress: (t) => { btn.textContent = t; } });
          await post(`/api/subs/${btn.dataset.sid}/lines`, { cues: fitTiming(fill.cues) }, "PUT");
          try { sessionStorage.setItem(addedKey(btn.dataset.sid), JSON.stringify(fill.added.map((q) => ({ s: q.s, src: q.src })))); } catch {}
          F().toast(`Đã căn chuyên sâu: khớp ${r.matched} / ${r.cues.length} câu, chỉnh ${r.moved} câu${fill.added.length ? `, thêm ${fill.added.length} câu bị thiếu (viền xanh)` : ""}. Xem thử rồi Duyệt & đăng`);
          btn._ac = null;
          renderSubReview(document.getElementById("app"), btn.dataset.sid);
        } catch (err) {
          btn._ac = null; btn.disabled = false; btn.innerHTML = label; lockEdit(page, false);
          F().toast(err.cancelled ? "Đã dừng căn chuyên sâu" : "Không căn được: " + err.message, { error: !err.cancelled, quota: err.quota });
        }
      } else if (action === "sub-fill") {
        const page = document.querySelector(".sub-review"), v = videos.find((x) => x.id === page?.dataset.vid);
        if (!v) { F().toast("Không tìm thấy phim của phụ đề này", { error: true }); return; }
        const S = await import(new URL("js/subsync.js", document.baseURI).href);
        btn.disabled = true;
        const label = btn.innerHTML;
        try {
          const vad = await S.speechMap(new URL(v.video, location.href).href, { onProgress: (p) => { btn.textContent = `Dò chỗ có tiếng người… ${Math.round(p)}%`; } });
          const before = page._cues();
          lockEdit(page, true);
          const fill = await fillMissing({ v, cues: before, vad, lang: page.dataset.lang || "", srcCues: page._src || [], onProgress: (t) => { btn.textContent = t; } });
          if (!fill.added.length) { lockEdit(page, false); F().toast("Không thấy chỗ nào có tiếng người mà thiếu phụ đề"); btn.disabled = false; btn.innerHTML = label; return; }
          keepUndo(btn.dataset.sid, before);
          await post(`/api/subs/${btn.dataset.sid}/lines`, { cues: fitTiming(fill.cues) }, "PUT");
          try { sessionStorage.setItem(addedKey(btn.dataset.sid), JSON.stringify(fill.added.map((q) => ({ s: q.s, src: q.src })))); } catch {}
          const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
          F().toast(`Đã thêm ${fill.added.length} câu bị thiếu (viền xanh): ${fill.added.slice(0, 4).map((q) => `${fmt(q.s)} “${q.t}”`).join(", ")}${fill.added.length > 4 ? "…" : ""}`);
          renderSubReview(document.getElementById("app"), btn.dataset.sid);
        } catch (err) { lockEdit(page, false); F().toast("Không nghe lại được: " + err.message, { error: true }); btn.disabled = false; btn.innerHTML = label; }
      } else if (action === "sub-shift") {
        const page = document.querySelector(".sub-review"), d = Number(btn.dataset.d);
        if (page.dataset.shifting) return;
        page.dataset.shifting = "1";
        page.querySelectorAll('[data-cloud="sub-shift"]').forEach((b) => { b.disabled = true; });
        keepUndo(btn.dataset.sid, page._cues());
        const cues = page._cues().map((c) => ({ ...c, s: Math.max(0, +(c.s + d).toFixed(3)), e: Math.max(0.3, +(c.e + d).toFixed(3)) }));
        await post(`/api/subs/${btn.dataset.sid}/lines`, { cues }, "PUT");
        F().toast(`Đã dời cả bộ phụ đề ${d > 0 ? "+" : "−"}${Math.abs(d)} giây`);
        const vid = page.querySelector("video"), at = vid?.currentTime || 0, playing = vid && !vid.paused;
        await renderSubReview(document.getElementById("app"), btn.dataset.sid);
        const nv = document.querySelector(".sub-review video");
        if (nv && at) { nv.currentTime = at; if (playing) nv.play().catch(() => {}); }
      } else if (action === "sub-split") {
        const page = document.querySelector(".sub-review");
        const before = page._cues(), after = fitTiming(splitCues(before));
        keepUndo(btn.dataset.sid, before);
        await post(`/api/subs/${btn.dataset.sid}/lines`, { cues: after }, "PUT");
        F().toast(`Đã chia lại: ${before.length} → ${after.length} câu. Xem thử rồi Duyệt & đăng`);
        renderSubReview(document.getElementById("app"), btn.dataset.sid);
      } else if (action === "sub-save" || action === "sub-approve") {
        const page = document.querySelector(".sub-review");
        await post(`/api/subs/${btn.dataset.sid}/lines`, { cues: page._cues(), ...(page.dataset.langSet ? { lang: page.dataset.lang } : {}) }, "PUT");
        if (action === "sub-save") { F().toast("Đã lưu chỉnh sửa"); return; }
        if (!confirm("Duyệt & đăng? Phụ đề này sẽ thành phụ đề chính của phim cho mọi tài khoản.\nBản đang dùng và các bản khác của phim đang chờ duyệt / tạm dừng sẽ chuyển vào Lưu trữ (khôi phục được).")) return;
        await post(`/api/subs/${btn.dataset.sid}/approve`);
        subsBadge = null; await loadVideos(); emit();
        F().toast("Đã duyệt — mọi tài khoản đã xem được phụ đề mới");
        location.hash = "#/subs";
      } else if (action === "sub-reject") {
        const note = prompt("Lý do từ chối (không bắt buộc):", "");
        if (note === null) return;
        await post(`/api/subs/${btn.dataset.sid}/reject`, { note });
        subsBadge = null; F().toast("Đã từ chối"); location.hash = "#/subs";
      } else if (action === "ai-sub-del") {
        if (!confirm("Bỏ phụ đề AI của phim này?")) return;
        await api(`/api/videos/${id}/aisub`, { method: "DELETE" });
        await afterChange("Đã bỏ phụ đề AI");
      } else if (action === "cuts-review") {
        cutsReviewDialog(id ? [id] : null);
      } else if (action === "cut-restore") {
        if (!confirm("Khôi phục bản gốc? Phim sẽ trở lại như trước khi cắt quảng cáo (có lại các đoạn đã cắt).")) return;
        await post(`/api/videos/${id}/restore`);
        await loadVideos(); emit();
        F().toast("Đã khôi phục bản gốc");
        reopenCuts();
      } else if (action === "cut-drop") {
        if (!confirm("Xoá bản gốc? Sau khi xoá sẽ không khôi phục được nữa.")) return;
        await api(`/api/videos/${id}/backup`, { method: "DELETE" });
        await Promise.all([loadVideos(), loadStorages()]); emit();
        F().toast("Đã xoá bản gốc");
        reopenCuts();
      } else if (action === "adclean") {
        adCleanDialog();
      } else if (action === "cut-log") {
        cutLogDialog();
      } else if (action === "cut-log-filter") {
        cutLog.filter = btn.dataset.f; cutLogDialog(true);
      } else if (action === "cut-rescan") {
        // Bỏ đánh dấu "đã xoá quảng cáo" rồi mở Dò quảng cáo cho đúng tập này (phần quảng cáo còn sót sẽ được tìm lại)
        const v = videos.find((x) => x.id === id);
        if (v?.adClean) { await bulk("adclean", [id], { on: false }); v.adClean = null; }
        F().closeModal();
        adScanDialog([id]);
      } else if (action === "cut-log-del") {
        if (!confirm("Xoá dòng này khỏi lịch sử? (Không ảnh hưởng tới phim)")) return;
        await api(`/api/cutlog/${id}`, { method: "DELETE" });
        cutLogDialog();
      } else if (action === "adscan-pick") {
        adScanDialog(null);
      } else if (action === "adscan" || action === "adscan-selected") {
        const ids = action === "adscan" ? [id] : selectedVideos().map((v) => v.cloudId);
        if (action === "adscan-selected") { selected.clear(); selecting = false; }
        adScanDialog(ids);
      } else if (action === "ad-review") {
        const job = queue.find((j) => j.key === btn.dataset.job);
        if (job?.found) adReviewDialog(job);
      } else if (action === "squeeze-pick") {
        squeezeDialog(null);
      } else if (action === "squeeze") {
        squeezeDialog([id]);
      } else if (action === "squeeze-selected") {
        squeezeDialog(selectedVideos().map((v) => v.cloudId));
      } else if (action === "probe-retry") {
        // Kiểm tra lại các tập bị lỗi (mất kết nối / máy chủ bận)
        probeDialog([...document.querySelectorAll('[data-cloud="probe-retry"]')].map((b) => b.dataset.id));
      } else if (action === "probe-pick") {
        probePickDialog();
      } else if (action === "probe-selected") {
        probeDialog(selectedVideos().map((v) => v.cloudId));
      } else if (action === "nx-cut") {
        const ids = videos.filter((v) => v.nxNeed && v.lite).map((v) => v.id);
        if (!ids.length) { F().toast("Không có tập nào chờ — bản Switch đã khớp bản trình duyệt (cắt bản trình duyệt xong, bản Switch tự được cắt theo)"); return; }
        if (!confirm(`Cắt quảng cáo bản Switch của ${ids.length} tập cho khớp bản trình duyệt (ghép lại, không nén — nhanh)? Giữ trang mở.`)) return;
        let n = 0;
        for (const x of ids) if (await cutNx(x).catch(() => false)) n++;
        if (n && !location.hash.startsWith("#/mine")) location.hash = "#/mine";
        if (!n) F().toast("Không có bản Switch nào cần cắt (hoặc đang cắt)");
      } else if (action === "nx-pick") {
        probePickDialog();
      } else if (action === "nx-make") {
        F().closeModal();
        startNx(btn.dataset.ids.split(",").filter(Boolean));
      } else if (action === "nx-drop") {
        await api(`/api/videos/${btn.dataset.id}/nx`, { method: "DELETE" });
        F().toast("Đã gỡ bản Switch");
        btn.closest(".pb-v").innerHTML = "<span>Switch</span><span class=\"muted\">đã gỡ bản Switch — mở lại để kiểm tra</span>";
      } else if (action === "probe-fix") {
        const ids = btn.dataset.ids.split(",").filter(Boolean);
        F().closeModal();
        squeezeDialog(ids, { force: true, note: "Nén lại sang <b>MP4 · H.264 · AAC</b> (mục lục ở đầu file) để trình duyệt Nintendo Switch và máy đời cũ phát được. Phim đã nhẹ cũng nén lại." });
      } else if (action === "hq-unlink") {
        await post(`/api/videos/${id}/hq`, { of: null }, "PUT");
        await afterChange("Đã gỡ bản 4K — file đó trở lại thành phim riêng");
      } else if (action === "user-chillx-dlg") {
        chillxDialog(btn.dataset);
      } else if (action === "user-grant") {
        const v = btn.dataset.v;
        F().closeModal();
        F().toast(v === "off" ? "Đã tắt ChillX" : v === "life" ? "Đã tặng ChillX vĩnh viễn" : `Đã gia hạn ChillX thêm ${v} tháng`);
        const u0 = usersCache?.find((u) => u.id === id), base = Math.max(Date.now(), u0?.chillx_until || 0);
        const change = v === "off" ? { chillx: false, chillx_life: false, chillx_until: null } : v === "life" ? { chillx: true, chillx_life: true, chillx_req: null }
          : { chillx: true, chillx_req: null, chillx_until: u0?.chillx_life ? null : new Date(base).setMonth(new Date(base).getMonth() + Number(v)) };
        await userOptimistic(id, change, () => post(`/api/users/${id}`, v === "off" ? { chillx: false } : v === "life" ? { chillx: "life" } : { chillxAdd: Number(v) }, "PATCH"));
        if (!onUsersPage()) F().rerender();
      } else if (action === "edit-video") {
        editForm(videos.find((x) => x.id === id));
      } else if (action === "remove-sub") {
        await api(`/api/videos/${id}/subtitle`, { method: "DELETE" });
        await afterChange("Đã bỏ phụ đề");
        F().openInfo("u-" + id);
      } else if (action === "delete") {
        if (!confirm("Xoá phim này khỏi Net & Chill và khỏi nguồn lưu? Không thể hoàn tác.")) return;
        btn.disabled = true;
        await api(`/api/videos/${id}`, { method: "DELETE" });
        F().closeModal();
        await afterDelete([id], "Đã xoá phim");
      }
    } catch (err) {
      F().toast(err.message, { error: true });
    }
  });

  // Menu ⋯ của thẻ tài khoản: bấm ra ngoài / chọn một mục là đóng
  document.addEventListener("click", (e) => {
    for (const d of document.querySelectorAll(".ua-more[open]")) if (!d.contains(e.target) || e.target.closest(".ua-menu button")) d.open = false;
  });
  document.addEventListener("change", async (e) => {
    if (e.target.matches("[data-user-role]")) {
      try {
        await post(`/api/users/${e.target.dataset.userRole}`, { role: e.target.value }, "PATCH");
        F().toast(e.target.value === "admin" ? "Đã chuyển thành Quản Trị Viên" : "Đã chuyển thành Thành Viên");
        F().rerender();
      } catch (err) { F().toast(err.message, { error: true }); }
      return;
    }
    if (e.target.matches("[data-studio-engine]")) {
      try {
        const r = await post("/api/settings", { studioEngine: e.target.value }, "PUT");
        aiEng = r.engines ? r : aiEng;
        F().toast("Đã đặt model mặc định cho phụ đề studio");
      } catch (err) { F().toast(err.message, { error: true }); }
      return;
    }
    if (e.target.matches("[data-auto-lookup]")) {
      try { localStorage.setItem("fimll:autoLookup", e.target.checked ? "1" : "0"); } catch {}
      F().toast(e.target.checked ? "Sẽ tự nhập thông tin khi tải phim lên" : "Đã tắt tự nhập khi tải lên");
      return;
    }
    if (e.target.matches("[data-public-catalog]")) {
      try {
        const r = await post("/api/settings", { publicCatalog: e.target.checked }, "PUT");
        status.publicCatalog = r.publicCatalog;
        F().toast(r.publicCatalog ? "Khách sẽ thấy danh sách phim (phải đăng nhập mới xem được)" : "Danh sách phim đã chuyển về riêng tư");
      } catch (err) { F().toast(err.message, { error: true }); e.target.checked = !e.target.checked; }
      return;
    }
    if (e.target.matches("[data-cloud-sort]")) { mineSort = e.target.value; F().rerender(); return; }
    if (e.target.matches("[data-cover-input]")) {
      const file = e.target.files[0];
      const box = e.target.closest(".cover-pick").querySelector(".cover-preview");
      if (file) {
        box.classList.remove("empty");
        box.textContent = "";
        box.style.backgroundImage = `url('${URL.createObjectURL(file)}')`;
      }
      return;
    }
    if (e.target.dataset?.fixGap && e.target.files?.[0]) {
      enqueueFix(e.target.files[0], { series: e.target.dataset.fixGap, episode: Number(e.target.dataset.ep) });
      e.target.value = "";
      return;
    }
    if (e.target.dataset?.fixReplace && e.target.files?.[0]) {
      enqueueFix(e.target.files[0], { replace: e.target.dataset.fixReplace });
      e.target.value = "";
      return;
    }
    if (e.target.matches?.("[data-check-deep]")) { check.deep = e.target.checked; return; }
    if (e.target.matches?.('.adult-row input[name="adult"]')) { const x = e.target.form?.querySelector(".adult-x"); if (x) x.hidden = !e.target.checked; return; }
    if (e.target.matches?.('.adult-x select[name="adultX"]')) { e.target.parentElement.querySelector('[name="adultXPrice"]').hidden = e.target.value !== "coin"; return; }
    if (e.target.matches?.('.vip-field select[name="vip"]')) {
      e.target.parentElement.querySelector('[name="vipUntil"]').hidden = e.target.value !== "early";
      const h = e.target.parentElement.querySelector("[data-vip-help]"); if (h) h.textContent = VIP_HELP[e.target.value] || "";
      return;
    }
    if (e.target.id === "file-input") {
      uploadDialog([...e.target.files]);
      e.target.value = "";
    }
    if (e.target.dataset?.uploadTo) {
      const into = e.target.dataset.uploadTo;
      const files = onlyVideos([...e.target.files]);
      enqueue(files, into);
      e.target.value = "";
      if (e.target.dataset.uploadTo && files.length) {
        F().closeModal();
        F().toast(`Đang tải ${files.length} tập vào “${into}” — xem tiến độ ở Phim của tôi`);
        if (!location.hash.startsWith("#/mine")) location.hash = "#/mine";
      }
    }
    const subId = e.target.dataset?.cloudSub;
    if (subId && e.target.files[0]) {
      try {
        await api(`/api/videos/${subId}/subtitle`, { method: "PUT", body: await e.target.files[0].text() });
        await afterChange("Đã lưu phụ đề");
        F().openInfo("u-" + subId);
      } catch (err) { F().toast(err.message, { error: true }); }
    }
  });

  document.addEventListener("focusin", (e) => {
    if (e.target.name === "newName" && e.target.form?.id === "upload-to-form") e.target.form.querySelector('input[value="new"]').checked = true;
  });

  document.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches?.(".card-edit")) { e.preventDefault(); e.target.click(); }
  });

  // Kéo thả video vào trang Phim của tôi
  let dragDepth = 0, overlay = null;
  const canDrop = () => document.querySelector('[data-page="mine"]') && document.getElementById("upload-btn");
  document.addEventListener("dragenter", (e) => {
    if (!canDrop() || !e.dataTransfer?.types.includes("Files")) return;
    dragDepth++;
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.className = "drop-overlay";
      overlay.textContent = "Thả video để tải lên";
      document.body.append(overlay);
    }
  });
  document.addEventListener("dragover", (e) => { if (overlay) e.preventDefault(); });
  const clearOverlay = () => { dragDepth = 0; overlay?.remove(); overlay = null; };
  document.addEventListener("dragleave", () => { if (overlay && --dragDepth <= 0) clearOverlay(); });
  document.addEventListener("drop", (e) => {
    if (!overlay) return;
    e.preventDefault();
    clearOverlay();
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith("video/") || /\.(mkv|mp4|mov|webm|m4v)$/i.test(f.name));
    if (files.length) uploadDialog(files);
  });

  window.addEventListener("beforeunload", (e) => {
    if (queue.some((j) => !j.error)) { e.preventDefault(); e.returnValue = ""; }
  });

  // ----- Quản lý tài khoản (quản trị) -----
  // ---------- Kho sub (quản trị viên) ----------
  // Danh sách: thành viên đang xin phụ đề, bản chờ duyệt, đang làm / tạm dừng (hết lượt AI → Làm tiếp), đã duyệt, từ chối.
  // Trang duyệt (#/subs/<id>): xem thử với phụ đề mới, sửa từng câu, so với bản cũ (nâng cấp) → Duyệt & đăng cho mọi tài khoản.
  let subsBadge = null, subsBadgeBusy = false, subsTab = "pending";
  function loadSubsBadge() {
    if (subsBadgeBusy || subsBadge !== null || !canEdit()) return;
    subsBadgeBusy = true;
    api("/api/subs").then((r) => {
      subsBadge = r.subs.filter((x) => x.status === "pending" || x.status === "paused").length + r.requests.length;
      if (subsBadge && location.hash.startsWith("#/mine")) F().rerender();
    }).catch(() => { subsBadge = 0; }).finally(() => { subsBadgeBusy = false; });
  }
  const SUB_KIND = { studio: ["Phụ đề studio", "gold"], retr: ["Dịch lại", ""], upgrade: ["Nâng cấp", "red"], import: ["Phụ đề đang dùng", ""], file: ["Nhập từ file", "green"] };
  const SUB_ST = { pending: "Chờ duyệt", working: "Đang làm", paused: "Tạm dừng", approved: "Đã duyệt", replaced: "Lưu trữ · đã thay bằng bản mới", rejected: "Từ chối", archived: "Lưu trữ" };
  // Đọc file phụ đề → [{ s, e, t }]: .srt / .vtt (thẻ <i>, {\an8} bỏ đi) và .ass / .ssa (dòng Dialogue, \N xuống dòng, bỏ thẻ {\...})
  async function readSubFile(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    let text;
    if (buf[0] === 0xff && buf[1] === 0xfe) text = new TextDecoder("utf-16le").decode(buf);
    else if (buf[0] === 0xfe && buf[1] === 0xff) text = new TextDecoder("utf-16be").decode(buf);
    else try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { text = new TextDecoder("windows-1258").decode(buf); } // file cũ của Việt Nam (không phải UTF-8)
    text = text.replace(/^\uFEFF/, "").replace(/\r/g, "");
    const clean = (t) => t.replace(/\{[^}]*\}/g, "").replace(/<[^>]+>/g, "").replace(/\\[Nn]/g, "\n").replace(/\\h/g, " ").split("\n").map((x) => x.trim()).filter(Boolean).join("\n");
    if (/^\s*\[Script Info\]/i.test(text) || /^Dialogue:/m.test(text)) {
      const fmt = (text.match(/^\[Events\][\s\S]*?^Format:\s*(.+)$/im)?.[1] || "Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text").split(",").map((x) => x.trim().toLowerCase());
      const iS = fmt.indexOf("start"), iE = fmt.indexOf("end"), iT = fmt.indexOf("text");
      const sec = (x) => { const [h, m, s2] = x.trim().split(":"); return Number(h) * 3600 + Number(m) * 60 + Number(s2); };
      return text.split("\n").filter((l) => /^Dialogue:/i.test(l)).map((l) => {
        const parts = l.replace(/^Dialogue:\s*/i, "").split(",");
        const t = clean(parts.slice(iT).join(","));
        return { s: sec(parts[iS]), e: sec(parts[iE]), t };
      }).filter((c) => c.t && Number.isFinite(c.s) && Number.isFinite(c.e)).sort((a, b) => a.s - b.s);
    }
    return vttCues(text).map((c) => ({ s: c.s, e: c.e, t: clean(c.t) })).filter((c) => c.t && Number.isFinite(c.s) && Number.isFinite(c.e));
  }
  // 📥 Nhập phụ đề từ file vào Kho sub (chờ duyệt): chọn phim, chọn file, xem trước rồi gửi
  function subImportDialog(videoId = "") {
    const list = videos.map((v) => ({ id: v.id, name: v.series ? `${v.series} · Tập ${v.episode ?? "?"}` : v.title }))
      .sort((a, b) => a.name.localeCompare(b.name, "vi", { numeric: true }));
    F().openModal(`
      <form class="form-pad" id="subimp-form">
        <h2>📥 Nhập phụ đề từ file</h2>
        <p class="muted small">File <b>.srt</b>, <b>.vtt</b>, <b>.ass</b> / <b>.ssa</b> (UTF-8, UTF-16 hoặc mã tiếng Việt cũ). Bản nhập vào <b>Chờ duyệt</b> — duyệt rồi mới thành phụ đề của phim;
          khi duyệt, bản đang dùng và các bản khác của phim đang chờ duyệt sẽ chuyển vào <b>Lưu trữ</b> (khôi phục được).</p>
        <label class="field"><span>Phim</span><input class="input" data-imp-q placeholder="Gõ để tìm phim…" autocomplete="off" />
          <select class="select" name="video" size="6" required>${list.map((v) => `<option value="${v.id}"${v.id === videoId ? " selected" : ""}>${esc(v.name)}</option>`).join("")}</select></label>
        <label class="field"><span>File phụ đề</span><input type="file" name="file" accept=".srt,.vtt,.ass,.ssa,.txt" required /></label>
        <label class="field"><span>Ngôn ngữ của phụ đề</span><select class="select" name="lang">${SRC_LANGS.filter(([k]) => k).map(([k, l]) => `<option value="${k}"${k === "vi" ? " selected" : ""}>${l}</option>`).join("")}</select></label>
        <div class="imp-preview muted small" data-imp-prev></div>
        <div class="btns"><button class="btn btn-red btn-sm" disabled data-imp-go>📥 Nhập vào Kho sub</button><button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
      </form>`);
    const form = document.getElementById("subimp-form"), sel = form.elements.video, prev = form.querySelector("[data-imp-prev]"), go = form.querySelector("[data-imp-go]");
    let cues = null;
    const clockT = (t) => { t = Math.floor(t); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
    const ready = () => { go.disabled = !(cues?.length && sel.value); };
    form.querySelector("[data-imp-q]").addEventListener("input", (e) => {
      const q = e.target.value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      [...sel.options].forEach((o) => { o.hidden = !!q && !o.textContent.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(q); });
      const shown = [...sel.options].filter((o) => !o.hidden);
      if (shown.length === 1) sel.value = shown[0].value; // tìm ra đúng 1 phim → chọn luôn
      ready();
    });
    sel.addEventListener("change", ready);
    form.elements.file.addEventListener("change", async () => {
      const f = form.elements.file.files[0];
      cues = null; ready();
      if (!f) return;
      if (f.size > 8 * 1024 * 1024) { prev.textContent = "File quá lớn (tối đa 8 MB)"; return; }
      try { cues = await readSubFile(f); } catch (err) { prev.textContent = "Không đọc được file: " + err.message; return; }
      if (!cues.length) { prev.textContent = "Không tìm thấy câu phụ đề nào trong file — kiểm tra lại định dạng"; return; }
      // đoán phim theo tên file nếu chưa chọn: so không dấu, bỏ ký tự lạ; tên phim dài nhất nằm trọn trong tên file (hoặc ngược lại) mới nhận
      if (!sel.value) {
        const norm = (x) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]+/g, " ").trim();
        const n = norm(fileTitle(f.name));
        const hit = list.map((v) => ({ v, k: norm(v.name) })).filter(({ k }) => k.length >= 4 && n.length >= 4 && (n.includes(k) || k.includes(n)))
          .sort((a, b) => b.k.length - a.k.length)[0];
        if (hit) sel.value = hit.v.id;
      }
      const end = cues[cues.length - 1].e, vv = videos.find((x) => x.id === sel.value);
      prev.innerHTML = `✓ Đọc được <b>${cues.length}</b> câu, dài tới ${clockT(end)}${vv?.duration && end > vv.duration + 60 ? ` — <b style="color:#ff6b6b">dài hơn phim (${clockT(vv.duration)}), có thể sai file / sai bản phim</b>` : ""}.<br>
        ${cues.slice(0, 3).map((c) => `<code>${clockT(c.s)}</code> ${esc(c.t.replace(/\n/g, " / "))}`).join("<br>")}`;
      ready();
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!cues?.length || !sel.value) return;
      go.disabled = true; go.textContent = "Đang nhập…";
      try {
        const r = await post("/api/subs/import", { video: sel.value, cues, lang: form.elements.lang.value, name: form.elements.file.files[0]?.name || "" });
        F().closeModal(); subsBadge = null; emit();
        F().toast(`Đã nhập ${r.lines} câu vào Kho sub — xem lại rồi Duyệt & đăng`);
        location.hash = "#/subs/" + r.id;
      } catch (err) { F().toast(err.message, { error: true }); go.disabled = false; go.textContent = "📥 Nhập vào Kho sub"; }
    });
  }
  async function renderSubs(app, arg) {
    if (await gate(app)) return;
    if (arg) return renderSubReview(app, arg);
    let data;
    let rep = { reports: [], counts: {}, ratings: [] };
    try { [data, rep] = await Promise.all([api("/api/subs"), api(`/api/subreports?status=${subsTab === "reports" ? reportSt : "open"}`).catch(() => rep)]); }
    catch (err) { return messagePage(app, "Kho sub", esc(err.message)); }
    subsBadge = data.subs.filter((x) => x.status === "pending" || x.status === "paused").length + data.requests.length;
    const busy = new Set(queue.filter((j) => j.ai && !j.error && !j.cancelled).map((j) => j.aiFor));
    const TABS = [["pending", "Chờ duyệt", (x) => x.status === "pending"], ["work", "Đang làm / tạm dừng", (x) => x.status === "working" || x.status === "paused"],
      ["approved", "Đã duyệt", (x) => x.status === "approved"], ["archive", "Lưu trữ", (x) => x.status === "archived" || x.status === "replaced"],
      ["rejected", "Từ chối", (x) => x.status === "rejected"]];
    const tab = subsTab === "reports" ? ["reports"] : TABS.find((t) => t[0] === subsTab) || TABS[0];
    const rows = tab[2] ? data.subs.filter(tab[2]) : [];
    const when = (t) => new Date(t).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
    app.innerHTML = `
      <div class="page subs-page">
        <div class="page-head"><h1>Kho sub</h1><div class="btns"><button class="btn btn-red btn-sm" data-cloud="sub-import">📥 Nhập phụ đề từ file</button>
          <a class="btn btn-gray btn-sm" href="#/mine">${F().icon("film")} Phim của tôi</a></div></div>
        <p class="muted" style="max-width:780px;margin-top:-8px">Phụ đề AI (studio, dịch lại, nâng cấp) làm xong nằm ở đây <b>chờ bạn duyệt</b>; duyệt rồi mới thành phụ đề cho mọi tài khoản.
          Tiến độ được lưu sau từng bước — hết lượt AI giữa chừng thì bấm <b>Làm tiếp</b> (sau 7:00 sáng), không mất phần đã làm.</p>
        ${data.requests.length ? `<section class="subs-req"><h2 class="section">${F().icon("bell")} Thành viên đang xin phụ đề</h2>
          ${data.requests.map((r) => `<div class="sub-row"><div><b>${esc(r.title)}</b><small class="muted">${r.n} người xin · ${when(r.at)}</small></div>
            <div class="btns">${busy.has(r.video) ? `<span class="up-tag gold">Đang làm</span>` : `<button class="btn btn-red btn-sm" data-cloud="ai-sub" data-id="${r.video}">${F().icon("spark")} Làm phụ đề</button>`}</div></div>`).join("")}</section>` : ""}
        <div class="chips subs-tabs">${TABS.map(([k, l, f]) => `<button class="chip${k === tab[0] ? " active" : ""}" data-cloud="subs-tab" data-tab="${k}">${l} <small>${data.subs.filter(f).length}</small></button>`).join("")}
          <button class="chip${tab[0] === "reports" ? " active" : ""}${rep.counts.open ? " has-alert" : ""}" data-cloud="subs-tab" data-tab="reports">⚑ Báo lỗi bản dịch <small>${rep.counts.open || 0}</small></button></div>
        ${tab[0] === "reports" ? subReportsHtml(rep) : rows.length ? rows.map((x) => {
          const [kl, kc] = SUB_KIND[x.kind] || SUB_KIND.studio;
          const running = busy.has(x.video) && (x.status === "working" || x.status === "paused");
          return `<div class="sub-row">
            <div><span class="sub-head"><b>${esc(x.title)}</b><span class="up-tag ${kc}">${kl}</span><span class="up-tag">${running ? "Đang chạy" : SUB_ST[x.status] || x.status}</span>${qaTag(x.qa_score, x.qa_n)}</span>
              <small class="muted">${x.lines ? `${x.lines} câu · ` : ""}${x.status === "working" || x.status === "paused" ? `đã làm ${Math.round(x.pct || 0)}% · ` : ""}${esc(x.username || "")} · ${when(x.updated)}
                ${x.reviewer ? ` · duyệt bởi ${esc(x.reviewer)}` : ""}</small>
              ${x.note ? `<small class="sub-note">${esc(x.note)}</small>` : ""}
              ${x.status === "working" || x.status === "paused" ? `<i class="sub-bar"><i style="width:${Math.round(x.pct || 0)}%"></i></i>` : ""}</div>
            <div class="btns">
              ${x.status === "pending" ? `<a class="btn btn-red btn-sm" href="#/subs/${x.id}">${F().icon("check")} Xem & duyệt</a>` : ""}
              ${(x.status === "paused" || x.status === "working") && !running ? `<button class="btn btn-red btn-sm" data-cloud="sub-resume" data-id="${x.video}" data-sid="${x.id}" data-kind="${x.kind}">${F().icon("play")} Làm tiếp</button>` : ""}
              ${x.status === "approved" || x.status === "replaced" || x.status === "rejected" || x.status === "archived" ? `<a class="btn btn-gray btn-sm" href="#/subs/${x.id}">Xem</a>` : ""}
              ${x.status === "archived" || x.status === "replaced" || x.status === "rejected" ? `<button class="btn btn-gray btn-sm" data-cloud="sub-restore" data-sid="${x.id}" title="Đưa về Chờ duyệt để xem lại / duyệt thay bản đang dùng">↺ Đưa về chờ duyệt</button>` : ""}
              ${x.status === "approved" ? `<button class="btn btn-gray btn-sm" data-cloud="sub-reopen" data-sid="${x.id}">↩ Hoàn lại để sửa</button>` : ""}
              ${running ? "" : `<button class="btn btn-gray btn-sm" data-cloud="sub-del" data-sid="${x.id}" aria-label="Xoá">${F().icon("trash")}</button>`}
            </div></div>`;
        }).join("") : `<p class="empty">${{ pending: "Không có bản nào chờ duyệt.", work: "Không có bản nào đang làm.", approved: "Chưa duyệt bản nào.", rejected: "Không có bản bị từ chối.",
          archive: "Lưu trữ trống — khi duyệt một bản, các bản khác của cùng phim đang chờ duyệt / tạm dừng và bản đang dùng trước đó sẽ vào đây." }[tab[0]]}</p>`}
      </div>`;
  }
  // Báo lỗi bản dịch của thành viên: gom theo phim, mỗi báo lỗi có câu gốc, loại lỗi, câu đề xuất → Áp dụng / Đã sửa / Bỏ qua
  let reportSt = "open";
  const REPORT_KINDS = { meaning: "Sai nghĩa", spelling: "Chính tả / ngữ pháp", name: "Tên, xưng hô", timing: "Lệch giờ", missing: "Thiếu câu", other: "Khác" };
  function subReportsHtml(rep) {
    const clock = (t) => { t = Math.max(0, Math.floor(t)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = String(t % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };
    const when = (t) => new Date(t).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
    const groups = new Map();
    for (const r of rep.reports) { if (!groups.has(r.video)) groups.set(r.video, []); groups.get(r.video).push(r); }
    const rateOf = (video) => rep.ratings.filter((x) => x.video === video).map((x) => `${x.track === "ai" ? "Phụ đề AI" : "Phụ đề"} ${String(x.avg).replace(".", ",")}★ (${x.n})`).join(" · ");
    return `<div class="chips rp-st">${[["open", "Chưa xử lý"], ["fixed", "Đã sửa"], ["dismissed", "Bỏ qua"]].map(([k, l]) =>
        `<button class="chip${reportSt === k ? " active" : ""}" data-cloud="report-st" data-st="${k}">${l} <small>${rep.counts[k] || 0}</small></button>`).join("")}</div>
      <p class="muted small">Thành viên bấm <b>⚑ Báo lỗi câu đang hiện</b> trong nút Phụ đề khi xem phim. <b>Áp dụng</b> sửa ngay câu đó trong phụ đề đang đăng.</p>
      ${groups.size ? [...groups].map(([video, list]) => `<section class="rp-group"><h3>${esc(list[0].title)} <small class="muted">${list.length} báo lỗi${rateOf(video) ? " · " + rateOf(video) : ""}</small>
          <button class="btn btn-gray btn-sm rp-fix" data-cloud="sub-fix-video" data-vid="${esc(video)}" data-track="${esc(list[0].track || "sub")}">✎ Mở phụ đề để sửa</button></h3>
        ${list.map((r) => `<div class="rp-item" data-rid="${r.id}">
          <div class="rp-meta"><a class="sub-time" href="#/watch/u-${esc(r.video)}?t=${Math.floor(r.t)}">${clock(r.t)}</a>
            <span class="up-tag ${r.kind === "meaning" ? "red" : r.kind === "timing" ? "" : "gold"}">${REPORT_KINDS[r.kind] || r.kind}</span>${r.track === "ai" ? `<span class="up-tag">Phụ đề AI</span>` : ""}
            <small class="muted">${esc(r.username || "?")} · ${when(r.created)}${r.handled_by ? ` · xử lý: ${esc(r.handled_by)}` : ""}</small></div>
          <div class="rp-text"><q>${esc(r.text || "")}</q>${r.fix ? `<span class="rp-arrow">→</span><textarea rows="1" data-rp-fix>${esc(r.fix)}</textarea>` : ""}</div>
          ${r.note ? `<p class="rp-note">💬 ${esc(r.note)}</p>` : ""}
          ${r.status === "open" ? `<div class="btns">${r.fix ? `<button class="btn btn-red btn-sm" data-cloud="report-apply" data-rid="${r.id}">${F().icon("check")} Áp dụng sửa</button>` : ""}
            <button class="btn btn-gray btn-sm" data-cloud="report-mark" data-rid="${r.id}" data-st="fixed">Đã sửa</button>
            <button class="btn btn-gray btn-sm" data-cloud="report-mark" data-rid="${r.id}" data-st="dismissed">Bỏ qua</button></div>`
            : `<div class="btns"><button class="btn btn-gray btn-sm" data-cloud="report-mark" data-rid="${r.id}" data-st="open">Mở lại</button></div>`}
        </div>`).join("")}</section>`).join("") : `<p class="empty">${reportSt === "open" ? "Chưa có báo lỗi nào cần xử lý." : "Trống."}</p>`}`;
  }
  // Điểm AI tự chấm: xanh ≥ 8, vàng ≥ 6, đỏ dưới 6
  const qaCls = (sc) => (sc >= 8 ? "green" : sc >= 6 ? "gold" : "red");
  const qaNum = (sc) => (Math.round(sc * 10) / 10).toFixed(1).replace(".", ",");
  const qaTag = (sc, n) => (sc == null ? "" : `<span class="up-tag ${qaCls(sc)}" title="AI tự chấm bản dịch">🧪 ${qaNum(sc)}/10${n ? ` · ${n} câu nghi lỗi` : ""}</span>`);
  const QA_KINDS = { meaning: "Sai nghĩa", missing: "Thiếu / thừa ý", pronoun: "Xưng hô", name: "Tên riêng", grammar: "Chính tả", unnatural: "Câu cứng", untranslated: "Chưa dịch" };
  async function renderSubReview(app, sid) {
    let x;
    try { x = await api(`/api/subs/${sid}`); } catch (err) { return messagePage(app, "Kho sub", esc(err.message)); }
    const v = videos.find((y) => y.id === x.video);
    const cur = vttCues(x.vtt || ""), src = vttCues(x.src || ""), old = vttCues(x.old || "");
    // Bản cũ / lời gốc lưu cùng thứ tự câu → so theo vị trí; lệch số câu thì lấy câu gần giờ nhất
    const near = (list, c, i) => (list.length === cur.length ? list[i]?.t
      : list.reduce((best, y) => (Math.abs(y.s - c.s) < Math.abs((best?.s ?? Infinity) - c.s) ? y : best), null)?.t) || "";
    const same = (a, b) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();
    const [kl, kc] = SUB_KIND[x.kind] || SUB_KIND.studio;
    const editable = x.status === "pending";
    const changed = cur.filter((c, i) => old.length && !same(near(old, c, i), c.t)).length;
    app.innerHTML = `
      <div class="page sub-review" data-sid="${sid}" data-vid="${esc(v?.id || "")}" data-lang="${esc(x.lang && x.lang !== "vi" ? x.lang : "")}">
        <div class="page-head"><h1>${esc(x.title)}</h1><div class="btns">${x.status === "approved" ? `<button class="btn btn-white btn-sm" data-cloud="sub-reopen" data-sid="${sid}">↩ Hoàn lại để sửa</button>` : ""}
          ${["archived", "replaced", "rejected"].includes(x.status) ? `<button class="btn btn-white btn-sm" data-cloud="sub-restore" data-sid="${sid}">↺ Đưa về chờ duyệt</button>` : ""}
          <a class="btn btn-gray btn-sm" href="#/subs">← Kho sub</a></div></div>
        ${x.note && x.status === "pending" && /^Hoàn lại|^Phụ đề đang dùng/.test(x.note) ? `<div class="callout"><span>↩ ${esc(x.note)}. Sửa xong bấm <b>Duyệt & đăng</b>.</span></div>` : ""}
        <p><span class="up-tag ${kc}">${kl}</span> <span class="up-tag">${SUB_ST[x.status] || x.status}</span>
          <span class="muted small">${cur.length} câu${x.lang && x.lang !== "vi" ? ` · dịch từ ${esc(x.lang)}` : ""}${old.length ? ` · AI đã sửa ${changed} / ${old.length} câu` : ""}
          ${x.has_sub && editable ? " · duyệt sẽ <b>thay</b> phụ đề hiện tại của phim" : ""}</span></p>
        ${editable && cur.filter(subTooLong).length ? `<div class="callout"><span><b>${cur.filter(subTooLong).length} câu quá dài</b> (nhiều lượt thoại gộp một câu, hơn 2 dòng hoặc hiện quá lâu) — khó đọc khi xem.</span>
          <button class="btn btn-white btn-sm" data-cloud="sub-split" data-sid="${sid}">Tự chia câu dài</button></div>` : ""}
        ${x.state && !x.vtt ? `<p class="muted">Bản này chưa xong (${Math.round(x.pct || 0)}%). ${esc(x.note || "")}</p>` : `
        <div class="sub-review-grid">
          <div class="sub-preview">${v ? `<div class="sub-vid"><video controlslist="nodownload" controls playsinline preload="metadata" src="${esc(v.video)}"></video></div>
            ${F().subLookHtml?.() || ""}` : `<p class="muted">Phim đã bị xoá.</p>`}
            ${editable ? `<div class="btns"><button class="btn btn-red btn-sm" data-cloud="sub-approve" data-sid="${sid}">${F().icon("check")} Duyệt & đăng</button>
              <button class="btn btn-gray btn-sm" data-cloud="sub-save" data-sid="${sid}">Lưu chỉnh sửa</button>
              <button class="btn btn-gray btn-sm" data-cloud="sub-reject" data-sid="${sid}">Từ chối</button></div>
              <p class="muted small">Bấm giờ của câu để xem thử đúng đoạn đó với phụ đề mới. Sửa chữ trực tiếp trong ô; <b>Duyệt & đăng</b> sẽ lưu luôn chỉnh sửa.</p>
              <div class="sub-sync">
                <button class="btn btn-white btn-sm" data-cloud="sub-sync" data-sid="${sid}">${F().icon("spark")} Tự căn khớp tiếng</button>
                <button class="btn btn-white btn-sm" data-cloud="sub-sync-ai" data-sid="${sid}">🎧 Căn chuyên sâu bằng AI</button>
                <button class="btn btn-white btn-sm" data-cloud="sub-fill" data-sid="${sid}">🔎 Nghe lại chỗ thiếu phụ đề</button>
                <span class="sub-add"><button type="button" class="btn btn-gray btn-sm" data-add-line>${F().icon("plus")} Thêm câu tại chỗ đang xem</button>
                  <button type="button" class="btn btn-gray btn-sm" data-add-fx>✨ Thêm câu biến hình</button></span>
                ${cur.some((c) => !c.fx && isTransform(c.t)) || src.some((c) => isTransform(c.t)) ? `<button class="btn btn-gray btn-sm" data-cloud="sub-fx-auto">✨ Tự thêm hiệu ứng biến hình</button>` : ""}
                <span class="sub-shift"><span class="muted small">Lệch cả bộ:</span>${[-0.5, -0.1, 0.1, 0.5].map((d) =>
                  `<button class="chip" data-cloud="sub-shift" data-sid="${sid}" data-d="${d}">${d > 0 ? "+" : "−"}${Math.abs(d).toString().replace(".", ",")}s</button>`).join("")}</span>
                <p class="muted small">Tự căn: nghe tiếng phim ngay trên máy (không tốn lượt AI), dời cả bộ cho khớp rồi kéo đầu / cuối từng câu về đúng lúc nhân vật nói.
                  <b>Căn chuyên sâu</b>: AI nghe lại cả phim (làm rõ giọng, lọc nhạc / tiếng ồn) để lấy mốc giờ thật của từng câu nói, đối chiếu cả lời gốc, <b>thêm cả câu bị thiếu</b> — chính xác nhất, tốn lượt AI.
                  <b>Nghe lại chỗ thiếu</b>: chỉ dò những đoạn có tiếng người mà chưa có phụ đề (vd tiếng hô biến hình), nghe lại riêng từng đoạn, dịch rồi chèn vào — nhanh, ít tốn lượt.
                  Chữ hiện <b>sớm</b> hơn tiếng → bấm <b>+</b>; hiện <b>muộn</b> → bấm <b>−</b>.</p>
              </div>` : ""}
            <div class="btns sub-dl"><span class="muted small">Tải phụ đề về máy:</span>
              <button type="button" class="btn btn-white btn-sm" data-sub-dl="srt">${F().icon("download")} .srt</button>
              <button type="button" class="btn btn-gray btn-sm" data-sub-dl="vtt">${F().icon("download")} .vtt</button>
              ${src.length ? `<button type="button" class="btn btn-gray btn-sm" data-sub-dl="src">${F().icon("download")} Lời gốc .srt</button>` : ""}</div>
            ${old.length ? `<label class="toggle-row slim"><input type="checkbox" data-sub-only /><span>Chỉ hiện câu AI đã sửa</span></label>` : ""}</div>
          <div class="sub-col">${editable ? `<div class="sub-tools">
            <div class="sub-find"><input data-find placeholder="Tìm chữ trong phụ đề…" /><input data-repl placeholder="Thay bằng…" />
              <button type="button" class="btn btn-gray btn-sm" data-find-next>Tìm</button><button type="button" class="btn btn-gray btn-sm" data-repl-all>Thay tất cả</button>
              ${undoOf(sid) ? `<button type="button" class="btn btn-gray btn-sm" data-sub-undo>↶ Hoàn tác lần chỉnh tự động</button>` : ""}
              <button type="button" class="btn btn-gray btn-sm" data-del-added hidden>✕ Bỏ hết câu vừa thêm</button></div>
            <div class="sub-qa" data-qa></div><div class="qa-job" data-qa-job hidden></div></div>` : ""}
          <div class="sub-aiqa" data-aiqa></div>
          <div class="sub-lines">${cur.map((c, i) => {
            const o = old.length ? near(old, c, i) : "", s0 = src.length ? near(src, c, i) : "";
            return `<div class="sub-line${o && !same(o, c.t) ? " changed" : ""}" data-i="${i}" data-s="${c.s}" data-e="${c.e}">
              <div class="sub-tcol"><button type="button" class="sub-time" data-sub-seek="${c.s}">${clock(c.s)}</button>
                ${editable ? `<span class="sub-nudge"><button type="button" data-nudge="-0.3" title="Sớm hơn 0,3 giây">−</button><button type="button" data-nudge="0.3" title="Muộn hơn 0,3 giây">+</button>
                  <button type="button" data-set-now title="Đặt đầu câu = chỗ video đang dừng">⏱</button>
                  <button type="button" data-loop title="Nghe lặp câu này (chậm lại) để chép / dịch tay">🔁</button>
                  <button type="button" data-del-line title="Xoá câu này">✕</button></span>` : ""}</div>
              <div>${s0 ? `<small class="sub-src">${esc(s0)}</small>` : ""}${o && !same(o, c.t) ? `<small class="sub-old">Cũ: ${esc(o)}</small>` : ""}
                ${editable ? `<textarea rows="${c.t.includes("\n") ? 2 : 1}" data-sub-text>${esc(c.t)}</textarea>
                  <span class="sub-fx${c.fx ? " on" : ""}"><select class="select" data-sub-fx aria-label="Hiệu ứng">${Object.entries(FX_NAMES).map(([k, l]) => `<option value="${k}"${(c.fx || "") === k ? " selected" : ""}>${l}</option>`).join("")}</select>
                  <select class="select" data-sub-fxpos aria-label="Vị trí hiệu ứng"${c.fx ? "" : " hidden"}>${Object.entries(FX_POS).map(([k, l]) => `<option value="${k}"${(c.fxPos || "bot") === k ? " selected" : ""}>${l}</option>`).join("")}</select></span>`
                  : `<p>${c.fx ? `<span class="up-tag gold">${FX_NAMES[c.fx] || "✨"}</span> ` : ""}${esc(c.t).replace(/\n/g, "<br>")}</p>`}</div></div>`;
          }).join("")}</div></div>
        </div>`}
      </div>`;
    const page = app.querySelector(".sub-review"), vid = page.querySelector("video");
    // Dòng có chữ (câu thêm tay còn trống thì bỏ) — kiểm tra lỗi / nhảy tới câu / sửa giờ đều theo đúng danh sách này
    const keptEls = () => [...page.querySelectorAll(".sub-line")].filter((el) => el.querySelector("textarea")?.value.trim() || cur[el.dataset.i]);
    const editedCues = () => keptEls().map((el) => {
      const base = cur[el.dataset.i] || { t: "" };
      const fx = el.querySelector("[data-sub-fx]")?.value ?? base.fx ?? "", pos = el.querySelector("[data-sub-fxpos]")?.value || base.fxPos || "bot";
      // dòng trống giữa chữ sẽ cắt câu làm đôi trong file VTT → gộp
      const t = (el.querySelector("textarea")?.value.trim() || base.t).replace(/\n\s*\n+/g, "\n");
      // Lời gốc đi kèm (để lời gốc nghe lại không bị mất khi lưu); câu thêm tay không có
      const src = el.dataset.src || (!el.classList.contains("added") && el.querySelector(".sub-src")?.textContent) || undefined;
      return { s: Number(el.dataset.s), e: Number(el.dataset.e), t: withFx({ t, fx, fxPos: pos }), ...(src ? { src } : {}) };
    });
    let trackUrl = null;
    // Gắn phụ đề đang sửa vào trình xem thử (tạo lại mỗi lần xem để thấy ngay chữ vừa sửa)
    const attach = () => {
      if (!vid) return;
      const fmt = (t) => new Date(Math.max(0, t) * 1000).toISOString().slice(11, 23);
      const text = "WEBVTT\n\n" + editedCues().map((c) => `${fmt(c.s)} --> ${fmt(c.e)}\n${c.t}`).join("\n\n");
      if (trackUrl) URL.revokeObjectURL(trackUrl);
      trackUrl = URL.createObjectURL(new Blob([text], { type: "text/vtt" }));
      vid.querySelectorAll("track").forEach((t) => t.remove());
      const tr = document.createElement("track");
      tr.kind = "subtitles"; tr.srclang = "vi"; tr.label = "Bản đang duyệt"; tr.src = trackUrl; tr.default = true;
      vid.appendChild(tr);
      tr.track.mode = "showing";
    };
    attach();
    F().attachCueLayer?.(vid); // phụ đề tự vẽ theo cỡ chữ / phông / kiểu đã chọn (giống trình phát chính)
    page.addEventListener("click", (e) => {
      const b = e.target.closest("[data-sub-seek]");
      if (b && vid) { loopStop?.(); attach(); vid.currentTime = Math.max(0, Number(b.dataset.subSeek) - 0.3); vid.play().catch(() => {}); vid.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    });
    page.addEventListener("change", (e) => {
      if (e.target.matches("[data-sub-only]")) page.classList.toggle("only-changed", e.target.checked);
      if (e.target.matches("[data-sub-fx], [data-sub-fxpos]")) {
        const box = e.target.closest(".sub-fx");
        box.classList.toggle("on", !!box.querySelector("[data-sub-fx]").value);
        box.querySelector("[data-sub-fxpos]").hidden = !box.querySelector("[data-sub-fx]").value;
        const line = e.target.closest(".sub-line");
        attach(); if (vid) { vid.currentTime = Math.max(0, Number(line.dataset.s) - 0.5); vid.play().catch(() => {}); } // xem thử ngay
      }
    });
    // Thêm câu mới đúng chỗ video đang dừng (AI nghe sót, vd Ben hô tên khi biến hình): mặc định 1,8 giây, có ô hiệu ứng
    const newLine = (t, text = "", fx = "") => `<div class="sub-line added" data-i="new" data-s="${t.toFixed(3)}" data-e="${(t + 1.8).toFixed(3)}">
      <div class="sub-tcol"><button type="button" class="sub-time moved" data-sub-seek="${t.toFixed(3)}">${clock(t)}</button>
        <span class="sub-nudge"><button type="button" data-nudge="-0.3">−</button><button type="button" data-nudge="0.3">+</button><button type="button" data-set-now>⏱</button>
        <button type="button" data-loop title="Nghe lặp câu này">🔁</button><button type="button" data-del-line title="Xoá câu này">✕</button></span></div>
      <div><small class="sub-src">Câu thêm tay</small><textarea rows="1" data-sub-text placeholder="Gõ câu phụ đề…">${esc(text)}</textarea>
        <span class="sub-fx${fx ? " on" : ""}"><select class="select" data-sub-fx>${Object.entries(FX_NAMES).map(([k, l]) => `<option value="${k}"${k === fx ? " selected" : ""}>${l}</option>`).join("")}</select>
        <select class="select" data-sub-fxpos${fx ? "" : " hidden"}>${Object.entries(FX_POS).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></span></div></div>`;
    page.addEventListener("click", (e) => {
      const add = e.target.closest("[data-add-line], [data-add-fx]"), del = e.target.closest("[data-del-line]"), dall = e.target.closest("[data-del-added]");
      if (del) { del.closest(".sub-line").remove(); attach(); F().toast("Đã xoá câu — nhớ bấm Lưu chỉnh sửa"); return; }
      if (dall) {
        const list = [...page.querySelectorAll(".sub-line.added")];
        if (!list.length || !confirm(`Bỏ ${list.length} câu vừa thêm tự động?`)) return;
        list.forEach((el) => el.remove()); dall.hidden = true; attach();
        try { sessionStorage.removeItem(addedKey(sid)); } catch {}
        F().toast(`Đã bỏ ${list.length} câu — nhớ bấm Lưu chỉnh sửa`); return;
      }
      if (!add || !vid) return;
      vid.pause();
      let text = "", fx = "";
      if (add.matches("[data-add-fx]")) {
        text = prompt("Tên dạng biến hình (vd: Spidermonkey!, Ultimate Humungousaur!)", "Spidermonkey!");
        if (!text) return;
        fx = /ultimate|tối thượng/i.test(text) ? "ultimate" : "omni";
      }
      const t = vid.currentTime, lines = [...page.querySelectorAll(".sub-line")];
      const after = lines.filter((el) => Number(el.dataset.s) <= t).pop();
      const box = page.querySelector(".sub-lines");
      if (after) after.insertAdjacentHTML("afterend", newLine(t, text, fx)); else box.insertAdjacentHTML("afterbegin", newLine(t, text, fx));
      const el = after ? after.nextElementSibling : box.firstElementChild;
      const next = el.nextElementSibling;
      if (next && Number(el.dataset.e) > Number(next.dataset.s) - 0.05) el.dataset.e = Math.max(t + 0.6, Number(next.dataset.s) - 0.05).toFixed(3);
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      if (!text) el.querySelector("textarea").focus();
      attach();
      F().toast(`Đã thêm câu ở ${clock(t)} — ${fx ? "xem thử hiệu ứng, " : "gõ chữ, "}rồi bấm Lưu chỉnh sửa`);
    });
    // Chỉnh giờ từng câu: −/+ 0,3 giây, hoặc ⏱ đặt đầu câu đúng chỗ video đang dừng (giữ độ dài câu, không đè câu sau)
    const clockMs = (t) => { t = Math.round(Math.max(0, t) * 10) / 10; const m = Math.floor(t / 60), x = (t % 60).toFixed(1).padStart(4, "0"); return `${m}:${x}`; };
    const moveLine = (el, s) => {
      const lines = [...page.querySelectorAll(".sub-line")], k = lines.indexOf(el);
      const prev = lines[k - 1], next = lines[k + 1], len = Number(el.dataset.e) - Number(el.dataset.s);
      s = Math.max(prev ? Number(prev.dataset.s) + 0.1 : 0, s);
      if (next) s = Math.min(s, Math.max(prev ? Number(prev.dataset.s) + 0.1 : 0, Number(next.dataset.s) - 0.1)); // không vượt qua câu sau (giữ đúng thứ tự)
      let e = s + len;
      if (next && e > Number(next.dataset.s) - 0.05) e = Math.max(s + 0.6, Number(next.dataset.s) - 0.05);
      el.dataset.s = s.toFixed(3); el.dataset.e = e.toFixed(3);
      const b = el.querySelector(".sub-time"); b.dataset.subSeek = el.dataset.s; b.textContent = clockMs(s); b.classList.add("moved");
      attach();
      if (vid) { vid.currentTime = Math.max(0, s - 0.6); vid.play().catch(() => {}); }
    };
    // 🔁 Nghe lặp đúng đoạn của câu (lùi 0,4 giây, tới quá 0,4 giây, tốc độ 0,85×) 3 lần — giúp điền câu "[không nghe rõ]"
    let loopStop = null;
    page.addEventListener("click", (e) => {
      const lp = e.target.closest("[data-loop]");
      if (!lp || !vid) return;
      loopStop?.();
      const el = lp.closest(".sub-line"), a = Math.max(0, Number(el.dataset.s) - 0.4), z = Number(el.dataset.e) + 0.4;
      let n = 0;
      const tick = () => { if (vid.currentTime >= z) { if (++n >= 3) { loopStop(); vid.pause(); return; } vid.currentTime = a; } };
      loopStop = () => { vid.removeEventListener("timeupdate", tick); vid.playbackRate = 1; el.classList.remove("looping"); loopStop = null; };
      vid.playbackRate = 0.85; vid.currentTime = a; vid.addEventListener("timeupdate", tick); el.classList.add("looping");
      attach(); vid.play().catch(() => {});
      el.querySelector("textarea")?.focus();
    });
    page.addEventListener("click", (e) => {
      const nb = e.target.closest("[data-nudge]"), now = e.target.closest("[data-set-now]");
      if (!nb && !now) return;
      loopStop?.();
      const el = e.target.closest(".sub-line");
      if (now) { if (!vid) return; vid.pause(); moveLine(el, vid.currentTime); F().toast("Đã đặt đầu câu theo video — nhớ bấm Lưu chỉnh sửa"); }
      else moveLine(el, Number(el.dataset.s) + Number(nb.dataset.nudge));
    });
    // Tự gắn hiệu ứng Omnitrix cho câu Ben hô biến hình (theo tên người ngoài hành tinh trong bản dịch hoặc lời gốc)
    page.addEventListener("click", (e) => {
      if (!e.target.closest('[data-cloud="sub-fx-auto"]')) return;
      e.stopPropagation();
      let n = 0;
      page.querySelectorAll(".sub-line").forEach((el) => {
        const c = cur[el.dataset.i];
        if (!c) return; // câu thêm tay: đã chọn hiệu ứng lúc thêm
        const s0 = src.length ? near(src, c, Number(el.dataset.i)) : "";
        const sel = el.querySelector("[data-sub-fx]");
        if (!sel || sel.value || !(isTransform(el.querySelector("textarea")?.value || c.t) || isTransform(s0))) return;
        // "Ultimate …" / "… tối thượng" → hiệu ứng Ultimatrix, còn lại Omnitrix
        sel.value = /ultimate|tối thượng/i.test((el.querySelector("textarea")?.value || c.t) + " " + s0) ? "ultimate" : "omni";
        el.querySelector("[data-sub-fxpos]").hidden = false; el.querySelector(".sub-fx").classList.add("on"); n++;
      });
      attach();
      F().toast(n ? `Đã gắn hiệu ứng biến hình cho ${n} câu — xem thử rồi bấm Lưu chỉnh sửa / Duyệt & đăng` : "Không thấy câu biến hình nào", { error: !n });
    }, true);
    page._cues = editedCues;
    // Ô chữ tự giãn cho đủ dòng (trình duyệt chưa hỗ trợ field-sizing: tự tính chiều cao)
    if (!CSS.supports?.("field-sizing", "content")) {
      const grow = (ta) => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight + 2, 150) + "px"; };
      page.querySelectorAll("[data-sub-text]").forEach(grow);
      page.addEventListener("input", (e) => { if (e.target.matches("[data-sub-text]")) grow(e.target); });
    }
    // Câu vừa thêm tự động (nghe lại chỗ thiếu / căn chuyên sâu) → viền xanh
    try {
      const added = JSON.parse(sessionStorage.getItem(addedKey(sid)) || "[]");
      // Câu vừa thêm: hiện đúng lời AI nghe được (không phải lời gốc của câu bên cạnh)
      if (added.length) page.querySelectorAll(".sub-line").forEach((el) => {
        const a = added.find((x) => Math.abs(Number(el.dataset.s) - (x?.s ?? x)) < 0.08);
        if (!a) return;
        el.classList.add("added");
        const sm = el.querySelector(".sub-src") || el.querySelector("textarea, p")?.insertAdjacentElement("beforebegin", document.createElement("small"));
        if (sm) { sm.className = "sub-src"; sm.textContent = a.src ? `AI nghe được: ${a.src}` : "AI thêm — nghe lại (🔁) rồi sửa / xoá"; }
      });
      const da = page.querySelector("[data-del-added]");
      if (da && page.querySelector(".sub-line.added")) da.hidden = false;
    } catch {}
    // Kiểm tra chất lượng (tính lại khi sửa chữ / giờ), bấm lỗi để nhảy tới câu đó
    const qaBox = page.querySelector("[data-qa]");
    const lineEls = keptEls;
    const goLine = (i) => { const el = lineEls()[i]; if (!el) return; el.scrollIntoView({ block: "center", behavior: "smooth" }); el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 1200); if (vid) { attach(); vid.currentTime = Math.max(0, Number(el.dataset.s) - 0.4); } };
    // Câu có lời gốc lệch ngôn ngữ phim (câu thêm tay / câu AI vừa nghe lại không xét)
    const srcEls = () => lineEls().filter((el) => !el.classList.contains("added") && el.querySelector(".sub-src"));
    // Ngôn ngữ phim người duyệt chọn (nhớ theo bản sub) — chắc chắn hơn tự đoán khi AI nghe nhầm quá nhiều
    const flKey = "fimll:filmLang:" + sid;
    let filmLang = ""; try { filmLang = localStorage.getItem(flKey) || ""; } catch {}
    const setFilmLang = (l) => { filmLang = l || ""; try { l ? localStorage.setItem(flKey, l) : localStorage.removeItem(flKey); } catch {} if (l) { page.dataset.lang = l; page.dataset.langSet = "1"; } };
    const offLangEls = () => { const els = srcEls(); return offLang(els.map((el) => el.querySelector(".sub-src").textContent), page.dataset.lang, filmLang).idx.map((i) => els[i]); };
    const SCRIPT_NAMES = { cjk: "chữ Nhật / Trung", hangul: "tiếng Hàn", cyr: "chữ Nga", thai: "tiếng Thái", arab: "chữ Ả Rập", deva: "chữ Hindi" };
    const langSel = () => {
      if (!srcEls().length) return "";
      const g = offLang(srcEls().map((el) => el.querySelector(".sub-src").textContent), page.dataset.lang);
      const auto = g.want === "latin" ? SRC_LANGS.find(([k]) => k === g.film)?.[1] || "chữ Latin" : SCRIPT_NAMES[g.want] || "?";
      return `<select class="select qa-sel" data-qa-lang aria-label="Ngôn ngữ gốc của phim" title="Ngôn ngữ gốc của phim — chọn đúng để đánh dấu đúng câu lời gốc bị AI nghe nhầm">
        <option value="">🗣 Phim: tự đoán (${auto})</option>${SRC_LANGS.filter(([k]) => k).map(([k, l]) => `<option value="${k}"${k === filmLang ? " selected" : ""}>🗣 Phim: ${l}</option>`).join("")}</select>`;
    };
    // Chỗ tạm dừng của lượt nghe lại (hết credit / bấm Dừng): ngôn ngữ, số câu đã sửa, câu đã nghe mà không ra lời (làm tiếp thì bỏ qua)
    const relKey = "fimll:relisten:" + sid;
    const relState = () => { try { return JSON.parse(localStorage.getItem(relKey) || "null"); } catch { return null; } };
    const relSave = (x) => { try { x ? localStorage.setItem(relKey, JSON.stringify(x)) : localStorage.removeItem(relKey); } catch {} };
    const logKey = "fimll:relLog:" + sid;
    const readLog = () => { try { return JSON.parse(localStorage.getItem(logKey) || "[]"); } catch { return []; } };
    const QA_INFO = {
      blank: ["Cần điền tay", "Có người nói nhưng AI không nghe ra — nghe lặp 🔁 rồi gõ tay"],
      sfx: ["Chú thích âm thanh", "AI nghe nhạc / tiếng động thành chữ (“Nhạc”, “[Music]”…) — không phải lời thoại", "sfx", "Xoá hết"],
      dup: ["Lặp câu", "Câu giống hệt câu ngay sau — thường do AI nghe lặp", "dup", "Gộp câu lặp"],
      lang: ["Lời gốc lệch ngôn ngữ", "AI nghe nhầm sang tiếng khác"],
      overlap: ["Chồng giờ", "Câu chưa tắt thì câu sau đã hiện", "time", "Sửa giờ"],
      short: ["Quá ngắn", "Hiện chưa tới 0,7 giây — không kịp đọc", "time", "Sửa giờ"],
      cps: ["Đọc không kịp", "Hơn 21 ký tự / giây", "time,shorten", "Sửa hết (giờ + AI rút gọn)"],
      long: ["Quá dài", "Hơn 2 dòng (84 ký tự)", "shortlong", "AI rút gọn hết"],
      en: ["Chưa dịch?", "Còn nhiều từ tiếng Anh"],
    };
    let qaOpen = false, qaFilter = ""; // khung lỗi gọn mặc định (khung công cụ dính trên đầu danh sách câu)
    const paintQa = () => {
      if (!qaBox) return;
      const els = lineEls(), cues = editedCues(), { issues, names } = subQa(cues);
      for (const el of offLangEls()) issues.push({ i: els.indexOf(el), kind: "lang" });
      els.forEach((el) => { el.classList.remove("qa-bad"); el.dataset.qak = ""; });
      for (const x of issues) { const el = els[x.i]; if (el) { el.classList.add("qa-bad"); el.dataset.qak += " " + x.kind; } }
      const by = {};
      for (const x of issues) (by[x.kind] ||= []).push(x);
      // Bộ lọc: chỉ hiện câu có lỗi (hoặc đúng loại lỗi)
      page.classList.toggle("qa-filter", !!qaFilter && !!by[qaFilter === "bad" ? Object.keys(by)[0] : qaFilter]);
      els.forEach((el) => el.classList.toggle("qa-match", qaFilter === "bad" ? !!el.dataset.qak : el.dataset.qak.includes(" " + qaFilter)));
      const bad = new Set(issues.map((x) => x.i)).size, ok = cues.length ? Math.round((1 - bad / cues.length) * 100) : 100;
      if (!issues.length && !names.length) { qaBox.innerHTML = `<div class="qa-head"><span class="qa-ok">✓ Không thấy lỗi nào (tốc độ đọc, độ dài, giờ, câu lặp, chú thích âm thanh, câu chưa dịch, ngôn ngữ lời gốc, tên riêng)</span>${langSel()}</div>`; return; }
      const auto = new Set(Object.keys(by).map((k) => QA_INFO[k]?.[2]).filter(Boolean));
      const kinds = Object.keys(QA_INFO).filter((k) => by[k]);
      qaBox.innerHTML = `<div class="qa-head"><b>Kiểm tra chất lượng</b>
          <span class="qa-pct ${ok >= 95 ? "green" : ok >= 85 ? "gold" : "red"}">${ok}% câu đạt</span>${by.lang && relState() && !relState().done ? `<span class="qa-pause">⏸ Nghe lại đang tạm dừng</span>` : ""}<span class="muted small">${bad} / ${cues.length} câu có lỗi</span>
          ${auto.size ? `<button type="button" class="btn btn-red btn-sm" data-qa-fixall="${[...new Set([...auto].join(",").split(","))].filter((k) => v || !k.startsWith("short")).join(",")}"
            title="Bỏ chú thích âm thanh, gộp câu lặp, sửa giờ, AI rút gọn câu đọc không kịp / quá dài — hoàn tác được">✨ Sửa tự động tất cả</button>` : ""}
          <select class="select qa-sel" data-qa-filter aria-label="Lọc câu"><option value="">Hiện mọi câu</option><option value="bad"${qaFilter === "bad" ? " selected" : ""}>Chỉ câu có lỗi</option>
            ${kinds.map((k) => `<option value="${k}"${qaFilter === k ? " selected" : ""}>Chỉ: ${QA_INFO[k][0]}</option>`).join("")}</select>
          ${langSel()}<button type="button" class="btn btn-gray btn-sm" data-qa-toggle>${qaOpen ? "Thu gọn ▴" : "Chi tiết ▾"}</button></div>
        <div class="qa-rows"${qaOpen ? "" : " hidden"}>${kinds.map((k) => {
          const [label, desc, fix, fixLabel] = QA_INFO[k], n = by[k].length;
          const rs = k === "lang" && relState();
          return `<div class="qa-row"><span class="qa-name">${label} <b>${n}</b></span><small class="muted">${desc}${rs ? `<br><span class="qa-pause">${rs.done
            ? `✓ Đã nghe lại xong · sửa ${rs.fixed} câu · ${rs.skip.length} câu nghe lại không có lời (thường là nhạc / tiếng ồn)`
            : `⏸ Tạm dừng (${esc(rs.reason)}) · đã sửa ${rs.fixed} câu${rs.skip?.length ? ` · ${rs.skip.length} câu không nghe ra lời sẽ bỏ qua` : ""}`}</span>` : ""}</small>
            <span class="qa-acts"><button type="button" class="btn btn-gray btn-sm" data-qa-go data-qa-kind="${k}" data-dir="-1" title="Lỗi trước">‹</button>
              <button type="button" class="btn btn-gray btn-sm" data-qa-go data-qa-kind="${k}" data-dir="1" title="Lỗi sau">›</button>
              ${fix && (v || !fix.includes("short")) ? `<button type="button" class="btn btn-white btn-sm" data-qa-fixall="${fix}">${fixLabel}</button>` : ""}
              ${k === "lang" && readLog().length ? `<button type="button" class="btn btn-gray btn-sm" data-qa-log>📋 AI nghe được gì</button>` : ""}
              ${k === "lang" && relState()?.skip?.length && v ? `<button type="button" class="btn btn-white btn-sm" data-qa-check title="Dò tiếng người (miễn phí) rồi AI nghe kỹ: lời thoại hay chỉ là rên / nhạc / tiếng động">🔍 Kiểm tra ${relState().skip.length} câu không nghe ra lời</button>` : ""}
              ${k === "lang" && relState()?.skip?.length ? `<button type="button" class="btn btn-white btn-sm" data-qa-del-unheard>🗑 Xoá ${relState().skip.length} câu không nghe ra lời</button>` : ""}
              ${k === "lang" && v ? (relState() && !relState().done ? `<button type="button" class="btn btn-red btn-sm" data-qa-relisten>▶ Làm tiếp nghe lại</button>
                <button type="button" class="btn btn-gray btn-sm" data-qa-relisten-reset title="Bỏ chỗ tạm dừng, lần sau nghe lại mọi câu còn lệch">Nghe lại từ đầu</button>`
                : `<button type="button" class="btn btn-red btn-sm" data-qa-relisten>🎧 Nghe lại hết</button>`) : ""}
              ${k === "lang" && relState()?.done ? `<button type="button" class="btn btn-gray btn-sm" data-qa-relisten-reset title="Quên danh sách câu không nghe ra lời — lần sau nghe lại cả những câu đó (tốn thêm lượt)">Nghe lại từ đầu</button>` : ""}
              ${k === "long" ? `<button type="button" class="btn btn-gray btn-sm" data-cloud="sub-split" data-sid="${sid}">Tự chia câu dài</button>` : ""}</span></div>`;
        }).join("")}
        ${names.map((nm) => `<div class="qa-row"><span class="qa-name">Tên viết lệch</span><small class="muted">${esc(nm.rare)} (${nm.n}) / ${esc(nm.common)}</small>
          <span class="qa-acts"><button type="button" class="btn btn-white btn-sm" data-qa-name="${esc(nm.rare)}" data-to="${esc(nm.common)}">Thống nhất → ${esc(nm.common)}</button></span></div>`).join("")}</div>`;
    };
    let qaT = 0;
    const qaSoon = () => { clearTimeout(qaT); qaT = setTimeout(paintQa, 400); };
    page.addEventListener("input", (e) => { if (e.target.matches("[data-sub-text]")) qaSoon(); });
    page.addEventListener("click", (e) => { if (!e.target.closest("select, [data-qa-toggle]")) qaSoon(); }); // không vẽ lại khi đang mở ô chọn
    page.addEventListener("change", (e) => {
      if (!e.target.matches("[data-qa-lang]")) return;
      setFilmLang(e.target.value); paintQa();
      if (e.target.value) post(`/api/subs/${sid}/lines`, { cues: editedCues(), lang: e.target.value }, "PUT").catch(() => {}); // lưu ngôn ngữ gốc đúng vào bản sub
      F().toast(e.target.value ? "Đã đặt ngôn ngữ phim — đánh dấu lại câu lời gốc lệch theo ngôn ngữ này" : "Tự đoán ngôn ngữ phim");
    });
    page.addEventListener("change", (e) => { if (e.target.matches("[data-qa-filter]")) { qaFilter = e.target.value; paintQa(); qaBox.scrollIntoView({ block: "nearest" }); } });
    paintQa();
    const qaIdx = {};
    page.addEventListener("click", async (e) => {
      const go = e.target.closest("[data-qa-go]"), nm = e.target.closest("[data-qa-name]"), ft = e.target.closest("[data-qa-fixtime]"), rl = e.target.closest("[data-qa-relisten]");
      if (rl) return relistenOff(rl);
      if (e.target.closest("[data-qa-relisten-reset]")) { relSave(null); paintQa(); return; }
      if (e.target.closest("[data-qa-log]")) return showLog();
      if (e.target.closest("[data-qa-check]")) return checkUnheard();
      const du = e.target.closest("[data-qa-del-unheard]");
      if (du) {
        // Câu lời gốc lệch mà AI nghe lại không ra lời → thường là nhạc / tiếng ồn bị nghe thành chữ → xoá hàng loạt (hoàn tác được)
        const sk = (relState()?.skip || []).map((k) => (typeof k === "string" ? { s: Number(k), t: null } : k)), off = new Set(offLangEls());
        const list = lineEls().filter((el) => off.has(el) && sk.some((k) => Math.abs(Number(el.dataset.s) - k.s) < (k.t == null ? 0.05 : 1) && (k.t == null || srcText(el) === k.t)));
        if (!list.length) { relSave(null); paintQa(); return F().toast("Các câu đó đã được sửa / xoá"); }
        if (!confirm(`Xoá ${list.length} câu mà AI nghe lại không ra lời (thường là nhạc / tiếng ồn)? Hoàn tác được.`)) return;
        keepUndo(sid, editedCues());
        list.forEach((el) => el.remove());
        try { await post(`/api/subs/${sid}/lines`, { cues: editedCues() }, "PUT"); relSave(null); F().toast(`Đã xoá ${list.length} câu — đã lưu, bấm ↶ Hoàn tác nếu muốn trả lại`); renderSubReview(document.getElementById("app"), sid); }
        catch (err) { F().toast(err.message, { error: true }); }
        return;
      }
      const tg = e.target.closest("[data-qa-toggle]"), fa = e.target.closest("[data-qa-fixall]");
      if (tg) { qaOpen = !qaOpen; paintQa(); return; }
      if (fa) return runFix(fa, fa.dataset.qaFixall.split(","));
      if (e.target.closest("[data-qa-cancel]")) { page._qaAbort?.abort(); return; }

      const fn = e.target.closest("[data-find-next]"), ra = e.target.closest("[data-repl-all]"), un = e.target.closest("[data-sub-undo]");
      if (go) {
        // Bấm nhiều lần: lần lượt tới từng lỗi cùng loại
        const kind = go.dataset.qaKind, list = kind === "lang" ? offLangEls().map((el) => ({ i: lineEls().indexOf(el) })) : subQa(editedCues()).issues.filter((x) => x.kind === kind);
        const dir = Number(go.dataset.dir || 1), len = Math.max(1, list.length);
        qaIdx[kind] = ((qaIdx[kind] ?? (dir > 0 ? -1 : 0)) + dir + len) % len;
        if (list[qaIdx[kind]]) goLine(list[qaIdx[kind]].i);
      } else if (nm) {
        const re = new RegExp(`\\b${nm.dataset.qaName}\\b`, "g");
        let n = 0;
        page.querySelectorAll("[data-sub-text]").forEach((ta) => { const v = ta.value.replace(re, () => { n++; return nm.dataset.to; }); if (v !== ta.value) ta.value = v; });
        attach(); paintQa(); F().toast(`Đã thay ${n} chỗ “${nm.dataset.qaName}” → “${nm.dataset.to}” — nhớ bấm Lưu chỉnh sửa`);
      } else if (ft) {
        // Chồng giờ → rút cuối câu trước; quá ngắn → kéo dài theo số chữ (không đè câu sau)
        const fixed = editedCues().map((c) => ({ ...c }));
        fixed.forEach((c, i) => {
          const next = fixed[i + 1], len = String(c.t).replace(/<[^>]+>/g, "").length, need = Math.min(6, Math.max(1, 0.6 + len * 0.06));
          if (c.e - c.s < need) c.e = c.s + need;
          if (next && c.e > next.s - 0.05) c.e = Math.max(c.s + 0.5, next.s - 0.05);
          c.s = +c.s.toFixed(3); c.e = +c.e.toFixed(3);
        });
        lineEls().forEach((el, i) => { if (fixed[i]) { el.dataset.s = fixed[i].s; el.dataset.e = fixed[i].e; } });
        attach(); paintQa(); F().toast("Đã sửa giờ chồng / quá ngắn — nhớ bấm Lưu chỉnh sửa");
      } else if (fn || ra) {
        const q = page.querySelector("[data-find]").value.trim();
        if (!q) return;
        const tas = [...page.querySelectorAll("[data-sub-text]")], low = q.toLowerCase();
        if (fn) {
          const start = (page._findAt ?? -1) + 1;
          const k = [...tas.slice(start), ...tas.slice(0, start)].find((ta) => ta.value.toLowerCase().includes(low));
          if (!k) { F().toast("Không thấy “" + q + "”", { error: true }); return; }
          page._findAt = tas.indexOf(k);
          goLine(page._findAt); k.focus(); const at = k.value.toLowerCase().indexOf(low); k.setSelectionRange(at, at + q.length);
        } else {
          const to = page.querySelector("[data-repl]").value;
          const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
          let n = 0;
          tas.forEach((ta) => { const v = ta.value.replace(re, () => { n++; return to; }); if (v !== ta.value) ta.value = v; });
          attach(); paintQa(); F().toast(n ? `Đã thay ${n} chỗ — nhớ bấm Lưu chỉnh sửa` : "Không thấy chỗ nào để thay", { error: !n });
        }
      } else if (un) {
        const prev = undoOf(sid);
        if (!prev) return;
        try { await post(`/api/subs/${sid}/lines`, { cues: prev }, "PUT"); } catch (err) { F().toast("Không hoàn tác được: " + err.message, { error: true }); return; }
        try { sessionStorage.removeItem(undoKey(sid)); sessionStorage.removeItem(addedKey(sid)); } catch {}
        F().toast("Đã hoàn tác lần chỉnh tự động");
        renderSubReview(document.getElementById("app"), sid);
      }
    });
    // Thanh tiến độ cho việc dài (nghe lại, AI rút gọn) — nằm ngoài khung lỗi nên không bị vẽ lại mất; có nút Dừng
    const jobBox = page.querySelector("[data-qa-job]");
    const jobUi = (label, pct, sub = "") => {
      if (!jobBox) return;
      jobBox.hidden = false;
      jobBox.innerHTML = `<div class="qa-job-top"><b>${label}</b><span class="muted small">${sub}</span>
        <button type="button" class="btn btn-gray btn-sm" data-qa-cancel>Dừng</button></div><i class="sub-bar"><i style="width:${Math.min(100, pct).toFixed(1)}%"></i></i>`;
    };
    const jobDone = () => { if (jobBox) { jobBox.hidden = true; jobBox.innerHTML = ""; } page._qaAbort = null; };
    const eta = (t0, frac) => (frac > 0.03 ? ` · còn ~${fmtDur(((Date.now() - t0) / 1000 / frac) * (1 - frac)) || "vài giây"}` : "");
    // Sửa hàng loạt một loại lỗi (hoặc tất cả) trong một lần bấm: sửa trên bản đang xem, AI rút gọn các câu còn đọc không kịp / quá dài,
    // lưu lên máy chủ (giữ bản trước để ↶ Hoàn tác) rồi vẽ lại trang
    const runFix = async (btn, kinds) => {
      if (page._qaAbort) return F().toast("Đang chạy một việc khác — đợi xong hoặc bấm Dừng", { error: true });
      const before = editedCues(), r = autoFix(before, new Set(kinds));
      let short = 0, stopped = false;
      const wantS = kinds.includes("shorten"), wantL = kinds.includes("shortlong");
      if ((wantS || wantL) && v) {
        const iss = subQa(r.cues).issues.filter((x) => (wantS && x.kind === "cps") || (wantL && x.kind === "long"));
        const idx = [...new Set(iss.map((x) => x.i))].filter((i) => !/<c\./.test(r.cues[i].t));
        // Hỏi trước khi gọi AI (model dịch mặc định có thể trả phí); không đồng ý → chỉ sửa phần không cần AI
        if (idx.length && !confirm(`AI rút gọn ${idx.length} câu đọc không kịp / quá dài: ~${Math.ceil(idx.length / 30)} lượt gọi ${engName(aiEng?.studioEngine) || "model dịch mặc định"}. Đồng ý?\n(Huỷ = chỉ sửa giờ / câu lặp / chú thích, không gọi AI)`)) idx.length = 0;
        const ac = (page._qaAbort = new AbortController()), t0 = Date.now();
        lockEdit(page, true);
        try {
          for (let k = 0; k < idx.length; k += 30) {
            jobUi("✂ AI rút gọn câu đọc không kịp / quá dài", (k / idx.length) * 100, `${k}/${idx.length} câu${eta(t0, k / idx.length)}`);
            const part = idx.slice(k, k + 30);
            const res = await postRetry("/api/ai/studio", { id: v.id, step: "shorten", lines: part.map((i) => r.cues[i].t),
              max: part.map((i) => Math.max(10, Math.min(84, Math.floor((r.cues[i].e - r.cues[i].s) * 17)))) }, "POST", { timeout: 180_000, signal: ac.signal });
            part.forEach((i, j) => { const t = res.lines?.[j]; if (t && t.length < r.cues[i].t.length) { r.cues[i].t = t; short++; } });
          }
        } catch (err) { if (!err.cancelled) F().toast("AI rút gọn bị lỗi: " + err.message, { error: true }); stopped = true; }
        finally { lockEdit(page, false); jobDone(); }
      }
      const did = [r.removed && `bỏ ${r.removed} chú thích âm thanh`, r.merged && `gộp ${r.merged} câu lặp`, r.timed && `chỉnh giờ ${r.timed} câu`,
        r.joined && `ghép ${r.joined} cặp câu quá sát`, short && `AI rút gọn ${short} câu`].filter(Boolean);
      if (!did.length) { F().toast(stopped ? "Đã dừng — chưa sửa gì" : "Không có gì để sửa tự động"); return; }
      btn.disabled = true;
      try {
        keepUndo(sid, before);
        await post(`/api/subs/${sid}/lines`, { cues: r.cues }, "PUT");
        F().toast(`Đã sửa: ${did.join(", ")}${stopped ? " (dừng giữa chừng)" : ""} — đã lưu, bấm ↶ Hoàn tác nếu muốn trả lại`);
        renderSubReview(document.getElementById("app"), sid);
      } catch (err) { btn.disabled = false; F().toast(err.message, { error: true }); }
    };
    // Nghe lại tất cả câu lời gốc lệch ngôn ngữ: AI nghe đúng đoạn đó, ép đúng ngôn ngữ phim → dịch lại, thay chữ.
    // Câu lệch liền nhau gom thành cụm (≤ 25 giây) cho ít lượt nghe; mỗi đợt xong là lưu luôn (đóng trang giữa chừng không mất phần đã sửa)
    const srcText = (el) => el.querySelector(".sub-src")?.textContent || "";
    const keyOf = (el) => ({ s: Number(el.dataset.s), t: srcText(el) });
    // Tìm lại dòng theo khoá đã lưu (giờ có thể đã được Sửa giờ dời chút ít; lời gốc phải trùng)
    const findEl = (k) => lineEls().find((el) => Math.abs(Number(el.dataset.s) - k.s) < (k.t == null ? 0.05 : 1) && (k.t == null || srcText(el) === k.t));
    const groupsOf = (list) => {
      const groups = [];
      for (const el of list) {
        const s0 = Number(el.dataset.s), e0 = Number(el.dataset.e), g = groups[groups.length - 1];
        if (g && s0 - g.e < 1.5 && e0 - g.s <= 25) { g.e = Math.max(g.e, e0); g.els.push(el); } else groups.push({ s: s0, e: e0, els: [el] });
      }
      return groups;
    };
    const RES = { ok: ["✓ Đã dùng", "green"], empty: ["Không có lời", ""], lang: ["Loại: sai ngôn ngữ", "red"], dup: ["Loại: trùng câu đúng bên cạnh", "gold"], err: ["AI lỗi", "red"] };
    // Bảng "AI nghe được gì": từng cụm — lời gốc cũ, lời AI vừa nghe, kết quả; bấm giờ để nghe thử đúng chỗ đó
    const showLog = (head = "") => {
      const log = readLog();
      F().openModal(`<div class="form-pad rel-log"><h2>📋 AI nghe lại được gì</h2>${head ? `<p class="muted small">${head}</p>` : ""}
        ${log.length ? `<div class="rel-log-list">${log.slice(0, 200).map((x) => `<div class="rel-log-row"><button type="button" class="sub-time" data-log-seek="${x.s}">${clock(x.s)}</button>
          <span><small class="muted">Cũ: ${esc(x.old)}</small><br>${x.heard ? `AI nghe: <b>${esc(x.heard)}</b>${x.res === "lang" ? `<small class="muted">${tagLang(x.heard)}</small>` : ""}` : `<i class="muted">AI không nghe ra lời nào</i>`}</span>
          <span class="up-tag ${RES[x.res]?.[1] || ""}">${RES[x.res]?.[0] || x.res}</span></div>`).join("")}</div>` : `<p class="muted">Chưa có.</p>`}
        <div class="btns"><button type="button" class="btn btn-gray btn-sm" data-close>Đóng</button></div></div>`);
      document.querySelector(".rel-log")?.addEventListener("click", (e) => {
        const b = e.target.closest("[data-log-seek]");
        if (!b || !vid) return;
        F().closeModal(); loopStop?.(); attach();
        vid.currentTime = Math.max(0, Number(b.dataset.logSeek) - 0.5); vid.play().catch(() => {}); vid.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
    };
    // Nghe lại câu lời gốc lệch ngôn ngữ — tiết kiệm lượt gọi AI trả phí:
    // · câu đã nghe mà không ra lời / đã nghe nhưng chưa dịch được được nhớ lại → không bao giờ nghe lại (chỉ dịch nốt)
    // · gom đủ 25 câu mới gọi dịch một lần; hết credit / bấm Dừng / lỗi → giữ mọi phần đã nghe, lưu chỗ dừng để Làm tiếp
    const relisten = async () => {
      if (page._qaAbort || !v) return;
      const prev0 = relState(), prev = prev0?.done ? null : prev0;
      // câu đã nghe mà không ra lời: luôn bỏ qua (kể cả lượt mới sau khi đã xong) — muốn nghe lại thì bấm "Nghe lại từ đầu"
      const skip = (prev0?.skip || []).map((k) => (typeof k === "string" ? { s: Number(k), t: null } : k));
      const skipHas = (el) => skip.some((k) => Math.abs(Number(el.dataset.s) - k.s) < (k.t == null ? 0.05 : 1) && (k.t == null || srcText(el) === k.t));
      let pending = (prev?.pend || []).map((p) => ({ els: p.keys.map(findEl), segs: p.segs })).filter((p) => p.els.every(Boolean));
      const todoEls = () => { const pe = new Set(pending.flatMap((p) => p.els)); return offLangEls().filter((el) => !skipHas(el) && !pe.has(el)); };
      let els = todoEls();
      const pendSegs = pending.reduce((n, p) => n + p.segs.filter((x) => !x.vi).length, 0);
      if (!els.length && !pending.length) { relSave(null); paintQa(); return F().toast(prev ? "Đã nghe lại hết các câu còn lại" : "Không còn câu nào lệch ngôn ngữ"); }
      const { want, film } = offLang(srcEls().map(srcText), page.dataset.lang, filmLang);
      const all = srcEls().map(srcText).join("");
      const saved = page.dataset.lang && (LANG_SCRIPT[page.dataset.lang.slice(0, 2)] || "latin") === want ? page.dataset.lang : "";
      const guess = filmLang || prev?.lang || film || saved || { cjk: /[\u3040-\u30ff]/.test(all) ? "ja" : "zh", hangul: "ko", cyr: "ru", thai: "th", arab: "ar", deva: "hi" }[want] || "";
      // Ước tính trước khi chạy: số lượt nghe (mỗi cụm 1 lượt), số phút âm thanh, tiền nếu nghe bằng GPT / OpenAI (~0,006 USD / phút)
      const est = groupsOf(els), sec = est.reduce((n, g) => n + (g.e - g.s + 0.5), 0), tCalls = Math.ceil((els.length + pendSegs) / 25);
      const note = `${est.length ? `${est.length} lượt nghe (gom ${els.length} câu thành ${est.length} cụm) · ${fmtDur(sec) || Math.round(sec) + " giây"} âm thanh — nếu nghe bằng GPT / OpenAI Whisper ≈ ${(Math.max(0.01, (sec / 60) * 0.006)).toFixed(2).replace(".", ",")} USD. ` : ""}`
        + `Dịch: ~${tCalls} lượt gọi model dịch (25 câu / lượt).${pendSegs ? ` ${pendSegs} câu đã nghe từ lần trước chỉ cần dịch, không nghe lại.` : ""}${skip.length ? ` Bỏ qua ${skip.length} câu đã nghe mà không ra lời.` : ""}`;
      const pick = await aiPickDialog({ title: prev ? `▶ Làm tiếp nghe lại ${els.length} câu còn lại` : `🎧 Nghe lại ${els.length} câu lời gốc lệch ngôn ngữ`,
        desc: prev ? `Lần trước tạm dừng: ${esc(prev.reason || "")} — đã sửa ${prev.fixed || 0} câu. Hết credit model cũ thì chọn model khác.` : "AI nghe lại đúng đoạn của từng câu, ép đúng ngôn ngữ phim, rồi dịch lại.",
        hear: true, lang: guess || "en", engineLabel: "Model dịch lại", n: els.length + pendSegs, note, trial: !prev && els.length > 10 });
      if (!pick?.lang) return;
      const lang = pick.lang;
      if (lang !== filmLang) { setFilmLang(lang); paintQa(); els = todoEls(); } // ngôn ngữ vừa chọn = ngôn ngữ phim (đánh dấu lại theo đó)
      if (!els.length && !pending.length) return F().toast("Theo ngôn ngữ vừa chọn, không còn câu nào lệch");
      const groups = groupsOf(els).slice(0, pick.trial ? 5 : Infinity);
      // Dừng "mềm": để AI trả lời xong đoạn đang nghe / lô đang dịch (đã trả tiền) rồi mới dừng — không huỷ ngang, không mất kết quả
      let stopReq = false;
      const t0 = Date.now(), wantScript = LANG_SCRIPT[lang.slice(0, 2)] || "latin";
      page._qaAbort = { abort: () => { stopReq = true; const b = jobBox?.querySelector("[data-qa-cancel]"); if (b) { b.disabled = true; b.textContent = "Đang dừng sau đoạn đang chạy…"; } } };
      const stopNow = () => { if (stopReq) throw Object.assign(new Error("Đã dừng"), { cancelled: true }); };
      let doneN = 0, fixed = 0, trQuota = false, sinceFlush = 0;
      // Thống kê hiện ngay trên thanh tiến độ: biết AI có nghe ra lời không, câu nào bị loại, bao nhiêu câu chờ dịch
      const st = { heard: 0, empty: 0, rej: 0, failed: 0, last: "" };
      // Nhật ký: mỗi cụm AI nghe được gì (kể cả lời bị loại) — để biết vì sao "không nghe ra lời"
      const relLog = [];
      const show = (part) => {
        if (stopReq) return;
        const f = els.length ? (doneN + part) / els.length : 1, wait = pending.reduce((n, p) => n + p.segs.filter((x) => !x.vi).length, 0);
        jobUi(`🎧 Nghe lại lời gốc lệch ngôn ngữ · ${HEAR_WAYS.find((w) => w[0] === pick.hear)?.[1] || "Tự động"} + ${engName(pick.engine)}`, f * 100,
          `${Math.round(doneN + part)}/${els.length} câu · nghe ra lời ${st.heard} · không có lời ${st.empty}${st.rej ? ` · loại ${st.rej} lời sai ngôn ngữ` : ""}${st.failed ? ` · lỗi ${st.failed}` : ""}`
          + ` · chờ dịch ${wait} · <b>đã sửa ${fixed}</b>${eta(t0, f)}${st.last ? `<br>vừa nghe: “${esc(st.last.slice(0, 80))}”` : ""}`);
      };
      const ov = (a, x) => Math.min(a.e, x.e) - Math.max(a.s, x.s);
      const okText = (t) => t && scriptOf(t) === wantScript && !(wantScript === "latin" && latinLang(t) && latinLang(t) !== lang.slice(0, 2));
      // Lời AI vừa nghe trong mỗi cụm → các câu mới (giờ theo AI, tràng nói phủ nhiều dòng giữ trọn), bỏ lời trùng câu đúng xen giữa → chờ dịch
      const collect = (got, gs, failed) => {
        gs.forEach((g, gi) => {
          if (failed?.has(gi)) { st.failed += g.els.length; relLog.push({ s: g.s, e: g.e, old: g.els.map(srcText).join(" / "), heard: "", res: "err" }); return; } // AI lỗi ở cụm này → làm tiếp sẽ nghe lại
          const flagged = new Set(g.els);
          const good = lineEls().filter((el) => !flagged.has(el) && Number(el.dataset.s) < g.e + 0.3 && Number(el.dataset.e) > g.s - 0.3)
            .map((el) => ({ s: Number(el.dataset.s), e: Number(el.dataset.e) }));
          const mine = got.map((c) => ({ s: +Math.max(g.s - 0.25, c.s).toFixed(3), e: +Math.min(g.e + 0.25, c.e).toFixed(3), t: String(c.src || c.t || "").trim() }))
            .filter((c) => c.e > c.s && c.t && (c.s + c.e) / 2 >= g.s - 0.3 && (c.s + c.e) / 2 <= g.e + 0.3);
          // Đoạn nghe được nới rộng có thể dính lời của câu đúng ngay cạnh → bỏ phần trùng lời gốc của câu đúng (trong ±3 giây) để không lặp câu
          const near = lineEls().filter((el) => !flagged.has(el) && Number(el.dataset.s) < g.e + 3 && Number(el.dataset.e) > g.s - 3)
            .map(srcText).map((t) => t.replace(/[\s、。,.!?！？…「」]/g, "")).filter((t) => t.length >= 4);
          for (const c of mine) {
            let t = c.t;
            for (const n of near) {
              const flat = t.replace(/[\s、。,.!?！？…「」]/g, "");
              if (!flat.includes(n)) continue;
              // cắt đúng đoạn trùng trên chuỗi gốc (bỏ qua dấu câu / khoảng trắng)
              const re = new RegExp(n.split("").map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s、。,.!?！？…「」]*"));
              t = t.replace(re, "").replace(/([。.!?！？])\s*[、,]\s*/g, "$1").replace(/^[\s、。,.!?！？…]+/, "").trim();
            }
            c.t = t;
          }
          const right = mine.filter((c) => c.t && okText(c.t));
          st.rej += mine.length - right.length;
          const segs = right.filter((c) => !good.some((x) => ov(x, c) > 0.5 * (c.e - c.s)));
          if (segs.length) { pending.push({ els: g.els, segs }); st.heard += g.els.length; st.last = segs[segs.length - 1].t; }
          else { skip.push(...g.els.map(keyOf)); st.empty += g.els.length; } // nghe rồi mà không ra lời (thường là nhạc / tiếng ồn)
          relLog.push({ s: g.s, e: g.e, old: g.els.map(srcText).join(" / "), heard: mine.map((c) => c.t).join(" "), res: segs.length ? "ok" : mine.length ? (right.length ? "dup" : "lang") : "empty" });
        });
      };
      // Dịch các câu đang chờ (đủ 25 câu mới gọi, trừ lúc kết thúc) rồi thay vào trang; câu dịch lỗi giữ lại (không nghe lại), lần sau dịch nốt
      const flush = async (force) => {
        const wait = pending.flatMap((p) => p.segs).filter((x) => !x.vi && !x.failed);
        if (!wait.length && !pending.some((p) => p.segs.every((x) => x.vi))) return;
        if (!force && wait.length < 25 && sinceFlush < 3) return;
        sinceFlush = 0;
        for (let i = 0; i < wait.length; i += 25) {
          const part = wait.slice(i, i + 25);
          const before = lineEls().filter((el) => Number(el.dataset.s) < part[0].s).slice(-5).map((el) => el.querySelector("textarea")?.value || "");
          const tr = (path, body) => postRetry(path, body, "POST", { timeout: 180_000 }).catch((e) => { if (e.quota) trQuota = true; if (e.quota) throw e; return null; });
          let r = /^vi/.test(lang) ? { lines: part.map((x) => x.t) } : await tr("/api/ai/studio", { id: v.id, lang, engine: pick.engine, lines: part.map((x) => x.t), before });
          if (!r || r.fallback) r = await tr("/api/ai/translate", { id: v.id, lines: part.map((x) => x.t), context: before, lang }); // dự phòng miễn phí (Workers AI)
          part.forEach((x, k) => { const t = String(r?.lines?.[k] || "").trim(); if (t) x.vi = t; else x.failed = true; });
        }
        const done = pending.filter((p) => p.segs.every((x) => x.vi));
        pending = pending.filter((p) => !done.includes(p));
        const box = page.querySelector(".sub-lines");
        for (const { els: old0, segs } of done) {
          const old = new Set(old0);
          for (const x of segs) {
            // chèn đúng chỗ theo giờ (câu đúng xen giữa cụm vẫn đứng đúng thứ tự)
            const at = [...box.querySelectorAll(".sub-line")].find((el) => !old.has(el) && Number(el.dataset.s) > x.s);
            if (at) at.insertAdjacentHTML("beforebegin", newLine(x.s, x.vi)); else box.insertAdjacentHTML("beforeend", newLine(x.s, x.vi));
            const el = at ? at.previousElementSibling : box.lastElementChild;
            el.classList.remove("added"); el.classList.add("relistened");
            el.dataset.e = Math.max(x.e, x.s + 0.6).toFixed(3);
            el.dataset.src = x.t;
            el.querySelector(".sub-src").textContent = x.t;
            el.querySelector(".sub-time").classList.remove("moved");
          }
          old0.forEach((el) => el.remove());
          fixed += old0.length;
        }
        if (done.length) await saveNow();
      };
      const saveNow = () => { page.dataset.lang = lang; page.dataset.langSet = "1"; return post(`/api/subs/${sid}/lines`, { cues: editedCues(), lang }, "PUT"); };
      const state = (extra) => ({ lang, fixed: (prev?.fixed || 0) + fixed, skip, pend: pending.map((p) => ({ keys: p.els.map(keyOf), segs: p.segs.map(({ s, e, t, vi }) => ({ s, e, t, ...(vi ? { vi } : {}) })) })), at: Date.now(), ...extra });
      if (!prev) keepUndo(sid, editedCues());
      lockEdit(page, true); show(0);
      try {
        const A = await import(new URL("js/aisub.js", document.baseURI).href);
        for (let gi = 0; gi < groups.length; gi += 8) {
          const batch = groups.slice(gi, gi + 8), bEls = batch.flatMap((g) => g.els);
          const ranges = batch.map((g) => ({ s: Math.max(0, g.s - 0.25), e: g.e + 0.25 }));
          let got;
          try {
            got = await A.transcribeRanges({ url: new URL(v.video, location.href).href, ranges, lang, shouldStop: () => stopReq, strict: true, order: hearOrderOf(pick.hear), sendBin: hearBin(v.id), hint: hearHint(v, all.slice(0, 2000).split(/\s+/)),
              send: (chunk, o) => post("/api/ai/transcribe", { id: v.id, ...chunk, translate: false }, "POST", o), onProgress: (p) => show((bEls.length * p) / 100) });
          } catch (err) {
            // Hết credit / bấm Dừng giữa đợt: giữ phần đã nghe của các khoảng đã xong (đã trả tiền nghe → không bỏ)
            if (err.doneRanges) collect(err.partial || [], batch.slice(0, err.doneRanges), err.failed);
            throw err;
          }
          collect(got, batch, got.failed);
          doneN += bEls.length; sinceFlush++;
          await flush(false);
          stopNow();
          show(0);
        }
        await flush(true);
        const failed = pending.length;
        if (pick.trial) relSave(state({ reason: "chạy thử 5 cụm" }));
        else relSave(skip.length || failed || st.failed ? state({ done: !failed && !st.failed,
          reason: failed ? "một số câu đã nghe nhưng dịch lỗi — bấm Làm tiếp để dịch nốt (không nghe lại)" : st.failed ? `${st.failed} câu AI nghe bị lỗi — bấm Làm tiếp để nghe lại riêng các câu đó` : "" }) : null);
        F().toast(`Đã nghe lại ${(prev?.fixed || 0) + fixed} câu đúng ngôn ngữ (đã lưu)${st.rej ? ` · loại ${st.rej} lời AI nghe ra sai ngôn ngữ` : ""}${st.failed ? ` · ${st.failed} câu AI lỗi, bấm Làm tiếp để nghe lại` : ""}${skip.length ? `. ${skip.length} câu không nghe ra lời (thường là nhạc / tiếng ồn) — bấm “Xoá câu không nghe ra lời” hoặc nghe thử 🔁 từng câu` : ""}${failed ? `. ${failed} cụm dịch lỗi — bấm Làm tiếp để dịch nốt` : ""}`, { error: !fixed });
      } catch (err) {
        // Hết credit / bấm Dừng / lỗi: dịch nốt phần đã nghe (nếu không phải hết credit model dịch), lưu, nhớ chỗ dừng để Làm tiếp (đổi model được)
        if (!trQuota && !err.cancelled) await flush(true).catch(() => {}); // bấm Dừng: không gọi thêm AI, phần đã nghe nằm chờ trong chỗ dừng
        await saveNow().catch(() => {});
        const reason = err.cancelled ? "bạn bấm Dừng" : err.quota ? err.message : err.hearFail ? `${HEAR_WAYS.find((w) => w[0] === pick.hear)?.[1] || "AI"} lỗi liên tiếp: ${err.message}` : "lỗi: " + err.message;
        relSave(state({ reason: String(reason).slice(0, 160) }));
        F().toast(err.quota ? `⏸ Tạm dừng — ${err.message}. Đã lưu ${fixed} câu vừa sửa và ${pending.reduce((n, p) => n + p.segs.length, 0)} câu đã nghe chờ dịch; bấm “Làm tiếp” (có thể chọn model khác)`
          : err.cancelled ? `Đã dừng — ${fixed} câu đã sửa đã được lưu, phần đã nghe được giữ lại; bấm “Làm tiếp” để tiếp tục`
          : `⏸ Dừng vì ${reason} — đã lưu phần đã sửa; kiểm tra khoá / chọn model nghe khác rồi bấm “Làm tiếp”`, { error: !err.cancelled });
      } finally {
        lockEdit(page, false); jobDone(); attach();
        try { localStorage.setItem(logKey, JSON.stringify([...relLog, ...readLog()].slice(0, 400))); } catch {}
        paintQa();
        if (pick.trial) showLog(`Chạy thử ${groups.length} cụm — AI nghe được: ${st.heard} câu ra lời, ${st.empty} câu không có lời${st.rej ? `, ${st.rej} lời sai ngôn ngữ` : ""}. Ổn thì bấm ▶ Làm tiếp nghe lại để chạy hết.`);
      }
    };
    const relistenOff = relisten;
    // 🔍 Kiểm tra câu "không nghe ra lời": bước 1 dò tiếng người ngay trên máy (miễn phí) → câu không có tiếng người chắc chắn là nhạc / tiếng động;
    // bước 2 AI nghe kỹ từng câu còn lại: lời thoại (chép lời) / tiếng người không thành lời (rên, thở, cười) / nhạc / tiếng động
    const KIND = { speech: ["Có lời thoại", "green"], vocal: ["Rên / thở / cười — không thành lời", "gold"], music: ["Nhạc", ""], noise: ["Tiếng động", ""],
      silence: ["Im lặng", ""], novoice: ["Không có tiếng người (dò trên máy)", ""], err: ["AI lỗi — chưa kiểm tra", "red"],
      garble: ["Không có lời thật — AI đoán bừa", ""] };
    // Tên ngôn ngữ theo hệ chữ / theo từ (để nói rõ "AI nghe ra tiếng gì")
    const LANG_NAME = { ja: "Nhật", zh: "Trung", ko: "Hàn", ru: "Nga", th: "Thái", ar: "Ả Rập", hi: "Hindi", en: "Anh", fr: "Pháp", es: "Tây Ban Nha", pt: "Bồ Đào Nha",
      de: "Đức", it: "Ý", pl: "Ba Lan", id: "Indonesia", nl: "Hà Lan", tl: "Philippines" };
    const langOf = (t) => { const g = scriptOf(t); return g === "cjk" ? (/[\u3040-\u30ff]/.test(t) ? "ja" : "zh") : g === "hangul" ? "ko" : g === "cyr" ? "ru" : g === "thai" ? "th" : g === "arab" ? "ar" : g === "deva" ? "hi" : latinLang(t) || ""; };
    const tagLang = (t) => { const l = langOf(t); return l ? ` (tiếng ${LANG_NAME[l] || l})` : ""; };
    const checkUnheard = async () => {
      if (page._qaAbort || !v) return;
      const sk = (relState()?.skip || []).map((k) => (typeof k === "string" ? { s: Number(k), t: null } : k));
      const els = lineEls().filter((el) => sk.some((k) => Math.abs(Number(el.dataset.s) - k.s) < (k.t == null ? 0.05 : 1) && (k.t == null || srcText(el) === k.t)));
      if (!els.length) return F().toast("Không còn câu nào trong danh sách không nghe ra lời");
      const lang0 = filmLang || relState()?.lang || page.dataset.lang || "ja";
      const pick = await aiPickDialog({ title: `🔍 Kiểm tra ${els.length} câu không nghe ra lời`, hear: true, lang: lang0, engineLabel: "Model dịch lời thoại tìm được",
        desc: "Bước 1 (miễn phí): dò tiếng người ngay trên máy — câu không có tiếng người là nhạc / tiếng động. Bước 2: AI nghe kỹ từng câu còn lại để biết là lời thoại hay chỉ là rên, thở, nhạc. Nên chọn <b>Gemini</b> (miễn phí, phân biệt được loại âm thanh); GPT / Whisper thì nghe lại với đoạn rộng hơn, không ép ngôn ngữ.",
        note: `Tối đa ${els.length} lượt nghe (chỉ câu có tiếng người). Nếu nghe bằng GPT / OpenAI ≈ ${Math.max(0.01, (els.reduce((n, el) => n + Number(el.dataset.e) - Number(el.dataset.s) + 2.4, 0) / 60) * 0.006).toFixed(2).replace(".", ",")} USD; Gemini miễn phí.` });
      if (!pick) return;
      const lang = pick.lang || lang0, wantScript = LANG_SCRIPT[lang.slice(0, 2)] || "latin";
      let stopReq = false;
      page._qaAbort = { abort: () => { stopReq = true; } };
      lockEdit(page, true);
      const res = new Map(); // el → { kind, text }
      try {
        // Bước 1: bản đồ tiếng người của cả phim (giải mã trên máy, không tốn lượt AI)
        const S = await import(new URL("js/subsync.js", document.baseURI).href);
        const vad = page._vad || (page._vad = await S.speechMap(new URL(v.video, location.href).href, { onProgress: (p) => jobUi("🔍 Bước 1/2: dò tiếng người trên máy (miễn phí)", p, `${Math.round(p)}%`) }));
        const voicedEls = [];
        for (const el of els) { if (voiced(vad, Number(el.dataset.s) - 0.2, Number(el.dataset.e) + 0.2)) voicedEls.push(el); else res.set(el, { kind: "novoice" }); }
        // Bước 2: AI nghe từng câu có tiếng người
        const A = await import(new URL("js/aisub.js", document.baseURI).href), t0 = Date.now(), cls = pick.hear === "gemini";
        for (let i = 0; i < voicedEls.length && !stopReq; i++) {
          const el = voicedEls[i], f = i / voicedEls.length;
          jobUi(`🔍 Bước 2/2: AI nghe kỹ · ${HEAR_WAYS.find((w) => w[0] === pick.hear)?.[1] || "Tự động"}`, f * 100, `${i}/${voicedEls.length} câu có tiếng người${eta(t0, f)}`);
          let got = null;
          const r0 = { s: Number(el.dataset.s), e: Number(el.dataset.e) };
          try {
            const heard = await A.transcribeRanges({ url: new URL(v.video, location.href).href, ranges: [r0], lang: cls ? lang : undefined, strict: true, pad: 1.2, order: hearOrderOf(pick.hear), sendBin: cls ? null : hearBin(v.id),
              send: async (chunk, o) => {
                const r = await post("/api/ai/transcribe", { id: v.id, ...chunk, translate: false, ...(cls ? { classify: true, lang } : {}) }, "POST", o);
                if (cls) { got = r; return { cues: [] }; }
                return r;
              } });
            if (!cls) {
              const text = heard.map((c) => String(c.src || c.t || "").trim()).filter(Boolean).join(" ");
              // nghe ra chữ nhưng không phải tiếng của phim → AI đoán bừa trên tiếng thở / tiếng động (mỗi lần nghe một thứ tiếng khác)
              got = text && scriptOf(text) === wantScript ? { kind: "speech", text } : { kind: text ? "garble" : "silence", text: "" };
              if (text && scriptOf(text) !== wantScript) got.note = text;
            }
            if (heard.failed?.size && !got) got = { kind: "err" };
          } catch (err) { if (err.quota) { F().toast(err.message, { error: true }); break; } got = { kind: "err" }; }
          res.set(el, got || { kind: "err" });
        }
      } catch (err) { if (!err.cancelled) F().toast("Không kiểm tra được: " + err.message, { error: true }); }
      finally { lockEdit(page, false); jobDone(); }
      if (res.size) showCheck(res, { lang, engine: pick.engine });
    };
    // Bảng kết quả kiểm tra: nghe thử từng câu, chọn rồi Dùng lời thoại tìm được (dịch → thay vào) / Xoá câu không có lời
    const prevHeard = (el) => readLog().find((x) => x.heard && Math.abs(x.s - Number(el.dataset.s)) < 1.5)?.heard || "";
    const showCheck = (res, { lang, engine }) => {
      const rows = [...res].sort((a, b) => Number(a[0].dataset.s) - Number(b[0].dataset.s));
      const speech = rows.filter(([, r]) => r.kind === "speech"), none = rows.filter(([, r]) => !["speech", "err"].includes(r.kind));
      F().openModal(`<div class="form-pad rel-log chk-log"><h2>🔍 Kết quả kiểm tra</h2>
        <p class="muted small">${speech.length} câu có lời thoại · ${none.length} câu không có lời${rows.length - speech.length - none.length ? ` · ${rows.length - speech.length - none.length} câu AI lỗi (chưa kiểm tra)` : ""}. Bấm giờ để tự nghe thử; bỏ chọn câu nào không muốn xử lý.</p>
        <div class="rel-log-list">${rows.map(([el, r], i) => `<div class="rel-log-row"><button type="button" class="sub-time" data-log-seek="${el.dataset.s}">${clock(Number(el.dataset.s))}</button>
          <span><small class="muted">Cũ: ${esc(srcText(el))}${tagLang(srcText(el))}${prevHeard(el) ? ` · Lần nghe lại trước: ${esc(prevHeard(el))}${tagLang(prevHeard(el))}` : ""}</small><br>
            ${r.kind === "speech" ? `Lời thoại: <b>${esc(r.text)}</b>` : `<i class="muted">${r.note ? `Lần này AI nghe: ${esc(r.note)}${tagLang(r.note)} — mỗi lần nghe ra một thứ tiếng khác ⇒ chỗ này không có lời thật` : "Không có lời"}</i>`}</span>
          <label class="chk-pick"><span class="up-tag ${KIND[r.kind]?.[1] || ""}">${KIND[r.kind]?.[0] || r.kind}</span>${r.kind !== "err" ? `<input type="checkbox" data-chk="${i}" checked />` : ""}</label></div>`).join("")}</div>
        <div class="btns">${speech.length ? `<button type="button" class="btn btn-red btn-sm" data-chk-use>✓ Dùng lời thoại tìm được (${speech.length})</button>` : ""}
          ${none.length ? `<button type="button" class="btn btn-white btn-sm" data-chk-del>🗑 Xoá câu không có lời (${none.length})</button>` : ""}
          <button type="button" class="btn btn-gray btn-sm" data-close>Đóng</button></div></div>`);
      const box = document.querySelector(".chk-log");
      const chosen = (list) => list.filter(([el]) => box.querySelector(`[data-chk="${rows.findIndex((x) => x[0] === el)}"]`)?.checked).map(([el, r]) => [el, r]);
      // bỏ câu đã xử lý khỏi danh sách "không nghe ra lời"
      const unskip = (els) => { const st = relState(); if (!st) return; st.skip = (st.skip || []).filter((k) => !els.some((el) => Math.abs(Number(el.dataset.s) - k.s) < 1 && (k.t == null || k.t === srcText(el)))); relSave(st.skip.length || !st.done ? st : null); };
      box.addEventListener("click", async (e) => {
        const seek = e.target.closest("[data-log-seek]");
        if (seek && vid) { vid.currentTime = Math.max(0, Number(seek.dataset.logSeek) - 0.5); vid.play().catch(() => {}); return; } // nghe thử (bảng vẫn mở)
        const use = e.target.closest("[data-chk-use]"), del = e.target.closest("[data-chk-del]");
        if (!use && !del) return;
        e.target.closest("button").disabled = true;
        keepUndo(sid, editedCues());
        try {
          if (use) {
            const list = chosen(speech);
            for (let i = 0; i < list.length; i += 25) {
              const part = list.slice(i, i + 25), texts = part.map(([, r]) => r.text);
              const before = lineEls().filter((el) => Number(el.dataset.s) < Number(part[0][0].dataset.s)).slice(-5).map((el) => el.querySelector("textarea")?.value || "");
              let r = /^vi/.test(lang) ? { lines: texts } : await postRetry("/api/ai/studio", { id: v.id, lang, engine, lines: texts, before }, "POST", { timeout: 180_000 }).catch((err) => { if (err.quota) throw err; return null; });
              if (!r || r.fallback) r = await postRetry("/api/ai/translate", { id: v.id, lines: texts, context: before, lang }).catch(() => null);
              part.forEach(([el, x], k) => {
                const t = String(r?.lines?.[k] || "").trim(), ta = el.querySelector("textarea");
                if (!t || !ta) return;
                ta.value = t; el.dataset.src = x.text; el.querySelector(".sub-src").textContent = x.text; el.classList.add("relistened");
              });
            }
            unskip(list.map(([el]) => el));
            await post(`/api/subs/${sid}/lines`, { cues: editedCues(), lang }, "PUT");
            F().toast(`Đã thay ${list.length} câu bằng lời thoại tìm được — đã lưu`);
          } else {
            const list = chosen(none).map(([el]) => el);
            unskip(list);
            list.forEach((el) => el.remove());
            await post(`/api/subs/${sid}/lines`, { cues: editedCues() }, "PUT");
            F().toast(`Đã xoá ${list.length} câu không có lời — đã lưu, bấm ↶ Hoàn tác nếu cần`);
          }
          F().closeModal(); attach(); paintQa();
        } catch (err) { F().toast(err.message, { error: true }); e.target.closest("button").disabled = false; }
      });
    };
    // ---- AI tự chấm: điểm /10 + câu nghi lỗi → đánh dấu dòng, tới câu, dùng câu sửa đề xuất, chấm lại ----
    let aiQa = null;
    try { aiQa = x.qa ? JSON.parse(x.qa) : null; } catch {}
    const aiBox = page.querySelector("[data-aiqa]");
    const norm = (t) => String(t || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().toLowerCase();
    const textOf = (el) => el.querySelector("textarea")?.value ?? el.querySelector(":scope > div > p")?.textContent ?? "";
    // Câu nghi lỗi → dòng: cùng chữ (câu dài có thể đã bị chia đôi) gần giờ nhất — giờ có thể đã được căn lại; không còn chữ đó → dòng bắt đầu gần nhất trong 3 giây
    const issueEl = (it) => {
      const els = lineEls(), d = (el) => Math.abs(Number(el.dataset.s) - it.s), t = norm(it.t);
      const closest = (list, max) => list.filter((el) => d(el) <= max).sort((a, b) => d(a) - d(b))[0];
      return closest(els.filter((el) => { const y = norm(textOf(el)); return y && t && (y === t || (y.length > 3 && t.includes(y)) || (t.length > 3 && y.includes(t))); }), 30) || closest(els, 3);
    };
    const saveAiQa = () => post(`/api/subs/${sid}/qa`, { qa: aiQa }, "PUT").catch(() => {});
    const aiGo = {};
    const paintAiQa = () => {
      if (!aiBox) return;
      page.querySelectorAll(".sub-line.ai-flag").forEach((el) => el.classList.remove("ai-flag"));
      page.querySelectorAll(".ai-note").forEach((el) => el.remove());
      const runBtn = (l) => (editable && v ? `<button type="button" class="btn btn-gray btn-sm" data-aiqa-run>🧪 ${l}</button>` : "");
      if (!aiQa) { aiBox.innerHTML = editable && v ? `<span class="muted small">Bản này chưa được AI chấm điểm.</span> ${runBtn("AI chấm điểm bản dịch")}` : ""; return; }
      const open = aiQa.issues.map((it, k) => ({ it, k })).filter(({ it }) => !it.done);
      const by = {};
      for (const o of open) {
        const el = issueEl(o.it);
        if (!el) continue;
        (by[o.it.kind] ||= []).push(o.k);
        el.classList.add("ai-flag");
        el.lastElementChild.insertAdjacentHTML("beforeend", `<div class="ai-note" data-k="${o.k}"><span class="up-tag ${o.it.kind === "meaning" || o.it.kind === "missing" ? "red" : "gold"}">🧪 ${QA_KINDS[o.it.kind] || "Nghi lỗi"}</span>
          <span>${esc(o.it.note || "")}</span>${o.it.fix ? `<span class="ai-fix">→ <q>${esc(o.it.fix)}</q></span>` : ""}
          ${editable ? `<span class="ai-btns">${o.it.fix ? `<button type="button" class="btn btn-red btn-sm" data-aiqa-use="${o.k}">Dùng câu này</button>` : ""}
            <button type="button" class="btn btn-gray btn-sm" data-aiqa-skip="${o.k}">Bỏ qua</button></span>` : ""}</div>`);
      }
      const fixed = aiQa.issues.filter((it) => it.done === "fixed").length;
      aiBox.innerHTML = `<b>🧪 AI tự chấm:</b> <span class="qa-score ${qaCls(aiQa.score)}">${qaNum(aiQa.score)}<small>/10</small></span>
        <span class="muted small">${open.length ? `${open.length} câu nghi lỗi` : "không còn câu nghi lỗi"}${fixed ? ` · đã sửa ${fixed}` : ""}${aiQa.skip ? ` · ${aiQa.skip} đoạn AI không chấm được` : ""}${aiQa.engine ? ` · chấm bằng ${esc(engName(aiQa.engine))}` : ""}</span>
        ${Object.entries(by).map(([k, list]) => `<button type="button" class="chip qa-chip" data-aiqa-go="${k}" title="Bấm để tới câu tiếp theo">${QA_KINDS[k] || k} ${list.length}</button>`).join("")}
        ${runBtn("Chấm lại")}`;
      aiBox._by = by;
    };
    paintAiQa();
    page.addEventListener("click", async (e) => {
      const go = e.target.closest("[data-aiqa-go]"), use = e.target.closest("[data-aiqa-use]"), skip = e.target.closest("[data-aiqa-skip]"), run = e.target.closest("[data-aiqa-run]");
      if (go) {
        const list = aiBox._by?.[go.dataset.aiqaGo] || [];
        aiGo[go.dataset.aiqaGo] = ((aiGo[go.dataset.aiqaGo] ?? -1) + 1) % Math.max(1, list.length);
        const el = page.querySelector(`.ai-note[data-k="${list[aiGo[go.dataset.aiqaGo]]}"]`)?.closest(".sub-line");
        if (el) goLine(lineEls().indexOf(el));
      } else if (use || skip) {
        const k = Number((use || skip).dataset[use ? "aiqaUse" : "aiqaSkip"]), it = aiQa?.issues[k];
        if (!it) return;
        if (use) {
          const ta = (use.closest(".sub-line") || issueEl(it))?.querySelector("textarea");
          if (!ta) return;
          ta.value = it.fix; ta.dispatchEvent(new Event("input", { bubbles: true }));
          attach(); paintQa();
        }
        it.done = use ? "fixed" : "skip";
        paintAiQa(); saveAiQa();
        if (use) F().toast("Đã thay câu — nhớ bấm Lưu chỉnh sửa / Duyệt & đăng");
      } else if (run) {
        if (page.dataset.grading || !v) return;
        const nCalls = Math.ceil(lineEls().length / 40);
        const pick = await aiPickDialog({ title: "🧪 AI chấm điểm bản dịch", desc: "AI đọc lại như giám khảo: cho điểm /10 và đánh dấu câu nghi lỗi kèm câu sửa đề xuất.", engineLabel: "Model chấm điểm",
          note: `${lineEls().length} câu → ${nCalls} lượt gọi model (40 câu / lượt).${aiQa ? " Bản này đã được chấm — chấm lại sẽ tốn thêm ngần ấy lượt." : ""}` });
        if (!pick) return;
        // Chấm bản đang sửa trên trang (gồm cả chữ vừa sửa tay), từng đoạn 40 câu, kèm lời gốc nếu có
        const els = lineEls(), cues = editedCues().map((c) => ({ ...c, t: c.t.replace(/<[^>]+>/g, "") }));
        const srcOf = els.map((el) => { const c = cur[el.dataset.i]; return el.dataset.src || (c && src.length ? near(src, c, Number(el.dataset.i)) : ""); });
        const G = 40, q = { sum: 0, n: 0, skip: 0, issues: [] };
        page.dataset.grading = "1"; run.disabled = true;
        try {
          for (let i = 0; i < cues.length; i += G) {
            run.textContent = `🧪 Đang chấm bằng ${engName(pick.engine)} ${Math.min(i + G, cues.length)}/${cues.length}…`;
            const vi = cues.slice(i, i + G).map((c) => c.t);
            try {
              const r = await postRetry("/api/ai/studio", { id: v.id, lang: page.dataset.lang || "", step: "grade", engine: pick.engine, vi, lines: srcOf.slice(i, i + G),
                before: cues.slice(Math.max(0, i - 4), i).map((c) => c.t) }, "POST", { timeout: 180_000 });
              q.sum += r.score * vi.length; q.n += vi.length;
              for (const y of r.issues || []) { const c = cues[i + y.i]; if (c) q.issues.push({ s: c.s, t: c.t, kind: y.kind, note: y.note, fix: y.fix }); }
            } catch (err) {
              if (err.quota) { q.skip += Math.ceil((cues.length - i) / G); F().toast(err.message, { error: true }); break; }
              q.skip++;
            }
          }
          if (!q.n) throw new Error("AI không chấm được — thử lại sau hoặc đổi model trong Cài đặt");
          aiQa = { score: Math.round((q.sum / q.n) * 10) / 10, n: q.n, skip: q.skip, issues: q.issues, engine: pick.engine };
          await post(`/api/subs/${sid}/qa`, { qa: aiQa }, "PUT").catch(() => {});
          paintAiQa();
          F().toast(`AI chấm ${qaNum(aiQa.score)}/10 · ${q.issues.length ? `${q.issues.length} câu nghi lỗi (viền tím)` : "không thấy câu nào lỗi"}`);
        } catch (err) { F().toast(err.message, { error: true }); paintAiQa(); }
        finally { delete page.dataset.grading; }
      }
    });
    // Câu đang phát: tô sáng + tự cuộn theo (không cuộn khi đang gõ sửa)
    // Màn hình hẹp (video nằm trên danh sách câu): không tự cuộn — cuộn theo câu sẽ kéo trang xuống, video trôi khỏi màn hình.
    // Đang tự vuốt / cuộn trang: tạm dừng tự cuộn 4 giây
    if (vid) {
      let cur0 = -1, userAt = 0;
      const touched = () => { userAt = Date.now(); };
      ["wheel", "touchstart", "touchmove"].forEach((ev) => page.addEventListener(ev, touched, { passive: true }));
      const besideVideo = () => getComputedStyle(vid.closest(".sub-preview") || vid).position === "sticky";
      vid.addEventListener("timeupdate", () => {
        const t = vid.currentTime, els = lineEls();
        const k = els.findIndex((el) => t >= Number(el.dataset.s) && t < Number(el.dataset.e));
        if (k === cur0) return;
        els[cur0]?.classList.remove("now"); cur0 = k;
        if (k < 0) return;
        els[k].classList.add("now");
        if (!vid.paused && besideVideo() && Date.now() - userAt > 4000 && !page.contains(document.activeElement?.matches?.("textarea, input") ? document.activeElement : null)) els[k].scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
    }
    page._src = src; // lời gốc (mốc giờ cũ) — căn chuyên sâu đối chiếu chữ
    // Tải phụ đề (gồm cả chữ vừa sửa trong ô) dạng .srt (máy tính / TV / VLC) hoặc .vtt (web)
    page.addEventListener("click", (e) => {
      const b = e.target.closest("[data-sub-dl]");
      if (!b) return;
      const isSrc = b.dataset.subDl === "src", kind = isSrc ? "srt" : b.dataset.subDl, cues = isSrc ? src : editedCues();
      const t = (sec, sep) => { const ms = Math.max(0, Math.round(sec * 1000)); const p = (n, l = 2) => String(n).padStart(l, "0");
        return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`; };
      const text = kind === "srt"
        ? cues.map((c, i) => `${i + 1}\r\n${t(c.s, ",")} --> ${t(c.e, ",")}\r\n${String(c.t).replace(/<\/?c[^>]*>/g, "").replace(/\n/g, "\r\n")}\r\n`).join("\r\n")
        : "WEBVTT\n\n" + cues.map((c) => `${t(c.s, ".")} --> ${t(c.e, ".")}\n${c.t}`).join("\n\n") + "\n";
      const name = (x.title || "phu-de").replace(/[\\/:*?"<>|]+/g, " ").trim() + (isSrc ? `.${x.lang || "goc"}` : x.lang && x.lang !== "vi" ? ".vi" : "") + "." + kind;
      saveBlob(new Blob(["\ufeff" + text], { type: kind === "srt" ? "application/x-subrip;charset=utf-8" : "text/vtt;charset=utf-8" }), name);
      F().toast(`Đã tải ${name}`);
    });
  }
  // ----- Xuất phụ đề (nhiều tập → 1 file .zip) -----
  // Tiếng Việt (phụ đề đang dùng), Lời gốc (thoại tiếng nước ngoài AI đã nghe được), Song ngữ (gốc + Việt cùng câu)
  const hasSubs = (v) => !!(v.subtitle || v.aiSub?.url || v.aiSub?.src);
  function subExportDialog(ids = null) {
    const list = videos.filter((v) => hasSubs(v) && (!ids || ids.includes(v.id)));
    if (!list.length) return F().toast("Chưa có phim nào có phụ đề để xuất", { error: true });
    F().openModal(`
      <form class="form-pad" id="subx-form">
        <h2>${F().icon("download")} Xuất phụ đề</h2>
        <p class="muted">Chọn tập / cả bộ và loại phụ đề — tải về một file <b>.zip</b>. <b>Lời gốc</b> là thoại tiếng nước ngoài AI đã nghe được
          (có ở phim đã làm phụ đề studio): gửi kèm bản Việt khi nhờ người sửa để đối chiếu nghĩa từng câu.</p>
        <fieldset class="sq-box"><legend>Chọn phim / tập</legend>${squeezePickHtml(list, { all: true })}</fieldset>
        <fieldset class="sq-box"><legend>Loại phụ đề</legend>
          <label class="toggle-row slim"><input type="checkbox" name="vi" checked /><span>Tiếng Việt</span></label>
          <label class="toggle-row slim"><input type="checkbox" name="src" checked /><span>Lời gốc (tiếng nước ngoài)</span></label>
          <label class="toggle-row slim"><input type="checkbox" name="bi" /><span>Song ngữ (gốc ở trên, Việt ở dưới, cùng một câu)</span></label></fieldset>
        <label class="field"><span>Định dạng</span><select name="fmt" class="select"><option value="srt">.srt (máy tính, TV, VLC, Aegisub…)</option><option value="vtt">.vtt (web)</option></select></label>
        <p class="muted small" data-subx-note></p>
        <p class="form-error" id="subx-error"></p>
        <div class="btns"><button class="btn btn-red btn-sm">${F().icon("download")} Tải</button><button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
      </form>`);
    const form = document.getElementById("subx-form");
    if (!ids) form.querySelectorAll('.sq-pick input[type="checkbox"]').forEach((b) => { b.checked = false; });
    syncSqueezePick(form);
  }
  const subTime = (sec, sep) => { const ms = Math.max(0, Math.round(sec * 1000)); const p = (n, l = 2) => String(n).padStart(l, "0");
    return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`; };
  const cuesText = (cues, fmt) => fmt === "srt"
    ? cues.map((c, i) => `${i + 1}\r\n${subTime(c.s, ",")} --> ${subTime(c.e, ",")}\r\n${c.t}\r\n`).join("\r\n")
    : "WEBVTT\n\n" + cues.map((c) => `${subTime(c.s, ".")} --> ${subTime(c.e, ".")}\n${c.t}`).join("\n\n") + "\n";
  // Ghép song ngữ: mỗi câu Việt lấy câu gốc trùng thời gian nhiều nhất
  const bilingual = (vi, src) => vi.map((c) => {
    let best = null, ov = 0;
    for (const x of src) { const o = Math.min(c.e, x.e) - Math.max(c.s, x.s); if (o > ov) { ov = o; best = x; } }
    return { ...c, t: best ? `${best.t}\n${c.t}` : c.t };
  });
  // ZIP tối giản (không nén, đủ cho file chữ) — không cần thư viện ngoài
  function makeZip(files) {
    const enc = new TextEncoder(), crcT = makeZip.t ||= Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
    const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const parts = [], central = []; let off = 0;
    for (const f of files) {
      const name = enc.encode(f.name), data = enc.encode(f.text), c = crc(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); // UTF-8 tên file
      h.setUint32(14, c, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const ce = new DataView(new ArrayBuffer(46));
      ce.setUint32(0, 0x02014b50, true); ce.setUint16(4, 20, true); ce.setUint16(6, 20, true); ce.setUint16(8, 0x0800, true);
      ce.setUint32(16, c, true); ce.setUint32(20, data.length, true); ce.setUint32(24, data.length, true); ce.setUint16(28, name.length, true); ce.setUint32(42, off, true);
      central.push(new Uint8Array(ce.buffer), name);
      off += 30 + name.length + data.length;
    }
    const size = central.reduce((n, x) => n + x.length, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
  }
  // Tên file tải về bỏ dấu (vài trình duyệt / máy bỏ qua tên có dấu và đặt thành "download")
  const asciiName = (n) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^\w .()&+-]/g, "_");
  const saveBlob = (blob, name) => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = asciiName(name);
    document.body.append(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 5000);
  };
  async function runSubExport(form) {
    const ids = (form.dataset.ids || "").split(",").filter(Boolean), fmt = form.elements.fmt.value;
    const want = { vi: form.elements.vi.checked, src: form.elements.src.checked, bi: form.elements.bi.checked };
    const err = document.getElementById("subx-error"), btn = form.querySelector("button.btn-red");
    if (!want.vi && !want.src && !want.bi) { err.textContent = "Chọn ít nhất một loại phụ đề"; return; }
    btn.disabled = true; err.textContent = "";
    const files = [], missing = [];
    const safe = (x) => String(x).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
    try {
      for (const [i, id] of ids.entries()) {
        const v = videos.find((x) => x.id === id);
        if (!v) continue;
        btn.textContent = `Đang lấy ${i + 1}/${ids.length}…`;
        const base = safe(v.series ? `${v.series} - Tập ${String(v.episode ?? "").padStart(2, "0")}` : v.title);
        const get = async (u) => (u ? vttCues(await getText(u).catch(() => "")) : []);
        const vi = await get(v.subtitle || v.aiSub?.url), src = await get(v.aiSub?.src);
        const lang = v.aiSub?.lang || "goc";
        if (want.vi && vi.length) files.push({ name: `${base}.vi.${fmt}`, text: "\ufeff" + cuesText(vi, fmt) });
        if (want.src && src.length) files.push({ name: `${base}.${lang}.${fmt}`, text: "\ufeff" + cuesText(src, fmt) });
        if (want.bi && vi.length && src.length) files.push({ name: `${base}.song-ngu.${fmt}`, text: "\ufeff" + cuesText(bilingual(vi, src), fmt) });
        if ((want.src || want.bi) && !src.length) missing.push(base);
      }
      if (!files.length) throw new Error("Các tập đã chọn không có loại phụ đề này (lời gốc chỉ có ở phim đã làm phụ đề studio)");
      // Trùng tên (nhiều phim cùng tên) → thêm (2), (3)…
      const seen = new Map();
      for (const f of files) {
        const n = (seen.get(f.name) || 0) + 1; seen.set(f.name, n);
        if (n > 1) f.name = f.name.replace(/(\.[^.]+\.[^.]+)$/, ` (${n})$1`);
      }
      const groups = [...new Set(ids.map((id) => videos.find((x) => x.id === id)?.series || "Phim lẻ"))];
      const zipName = safe(groups.length === 1 ? groups[0] : "Phu de Net & Chill") + ` (${files.length} file).zip`;
      saveBlob(makeZip(files), zipName);
      F().closeModal();
      F().toast(`Đã tải ${files.length} file phụ đề` + (missing.length ? ` · ${missing.length} tập chưa có lời gốc` : ""));
    } catch (e2) { err.textContent = e2.message; btn.disabled = false; syncSqueezePick(form); }
  }

  // ----- Link chia sẻ xem riêng -----
  // Gửi cho bạn bè xem đúng một phim / tập mà không cần tài khoản; link tự hết hạn, thu hồi được bất cứ lúc nào.
  async function shareDialog(id) {
    const v = videos.find((x) => x.id === id);
    if (!v) return;
    const name = v.series ? `${v.series} · Tập ${v.episode ?? "?"}` : v.title;
    const paint = (links) => `
      <div class="form-pad" id="share-box" data-id="${id}">
        <h2>${F().icon("link")} Link chia sẻ</h2>
        <p class="muted">“${esc(name)}” — người nhận mở link là xem được ngay, <b>không cần tài khoản</b>, chỉ xem được đúng phim này.
          Link tự khoá khi hết hạn; bấm Thu hồi để khoá ngay.</p>
        <div class="field"><span>Tạo link mới, hiệu lực</span>
          <div class="chips">${[[3, "3 giờ"], [24, "1 ngày"], [72, "3 ngày"], [168, "7 ngày"], [720, "30 ngày"]].map(([h, l]) =>
            `<button type="button" class="chip" data-share-new="${h}">${l}</button>`).join("")}</div></div>
        <div class="share-list">${links.length ? links.map((l) => `
          <div class="share-row">
            <code class="share-url">${esc(l.url)}</code>
            <small class="muted">Hết hạn ${new Date(l.expires).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })} · ${l.views} lượt mở</small>
            <div class="btns">
              <button type="button" class="btn btn-white btn-sm" data-copy="${esc(l.url)}">${F().icon("link")} Sao chép</button>
              ${navigator.share ? `<button type="button" class="btn btn-gray btn-sm" data-share-send="${esc(l.url)}">Gửi…</button>` : ""}
              <button type="button" class="btn btn-gray btn-sm" data-share-revoke="${esc(l.token)}">Thu hồi</button>
            </div></div>`).join("") : `<p class="muted small">Chưa có link nào đang hoạt động.</p>`}</div>
        <div class="btns"><button type="button" class="btn btn-gray btn-sm" data-close>Đóng</button></div>
      </div>`;
    F().openModal(`<div class="form-pad"><p class="empty">Đang tải…</p></div>`, { narrow: true });
    const load = async () => { const links = await api(`/api/videos/${id}/share`).catch(() => []); F().openModal(paint(links), { narrow: true }); };
    await load();
    shareDialog.reload = load;
  }
  document.addEventListener("click", async (e) => {
    const box = e.target.closest("#share-box");
    if (!box) return;
    const id = box.dataset.id;
    const nw = e.target.closest("[data-share-new]"), rv = e.target.closest("[data-share-revoke]"), sd = e.target.closest("[data-share-send]");
    try {
      if (nw) {
        nw.disabled = true;
        const r = await post(`/api/videos/${id}/share`, { hours: Number(nw.dataset.shareNew) });
        try { await navigator.clipboard.writeText(r.url); F().toast("Đã tạo link và sao chép — dán gửi cho bạn bè"); } catch { F().toast("Đã tạo link chia sẻ"); }
        await shareDialog.reload();
      } else if (rv) {
        if (!confirm("Thu hồi link này? Người đang giữ link sẽ không xem được nữa.")) return;
        await api(`/api/videos/${id}/share?t=${rv.dataset.shareRevoke}`, { method: "DELETE" });
        F().toast("Đã thu hồi link"); await shareDialog.reload();
      } else if (sd) {
        await navigator.share({ title: "Xem phim trên Net & Chill", url: sd.dataset.shareSend }).catch(() => {});
      }
    } catch (err) { F().toast(err.message, { error: true }); }
  });

  // ----- Công chiếu hẹn giờ -----
  // Đăng phim mới (hoặc chọn phim đã có) rồi hẹn giờ: trước giờ đó phim ẩn với người xem; tới giờ tự lên sóng
  // (danh sách tự hiện phim, trang đang mở tự tải lại) và người theo dõi nhận thông báo.
  const toLocalInput = (t) => new Date(t - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  const premPresets = () => {
    const at = (d, h) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, 0, 0, 0); return x.getTime(); };
    const tonight = at(0, 20) > Date.now() + 5 * 60_000 ? at(0, 20) : null;
    const sat = (() => { const x = new Date(); const d = (6 - x.getDay() + 7) % 7 || 7; return at(d, 20); })();
    return [
      ...(tonight ? [["Tối nay 20:00", tonight]] : []),
      ["Ngày mai 20:00", at(1, 20)],
      ["Sau 1 giờ", Math.ceil((Date.now() + 3_600_000) / 300_000) * 300_000],
      ["Thứ Bảy 20:00", sat],
    ];
  };
  const premName = (v) => (v.series ? `${v.series} · Tập ${v.episode ?? "?"}` : v.title);
  const premLeft = (t) => {
    const s = Math.max(0, Math.floor((t - Date.now()) / 1000)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    return s <= 0 ? "Đang lên sóng…" : d ? `còn ${d} ngày ${h} giờ` : h ? `còn ${h} giờ ${m} phút` : `còn ${m} phút ${s % 60} giây`;
  };
  const premWhen = (t) => `${new Date(t).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} · ${new Date(t).toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" })}`;
  function premListHtml() {
    const now = Date.now();
    const list = videos.filter((v) => v.publishAt > now && !v.hqOf).sort((a, b) => a.publishAt - b.publishAt);
    const up = queue.filter((j) => j.publishAt && !j.error && !j.cancelled);
    if (!list.length && !up.length) return `<div class="nt-empty">${F().icon("clock")}<b>Chưa có phim nào đang chờ công chiếu</b><small>Đăng phim mới ở trên, hoặc hẹn giờ cho phim đã tải lên.</small></div>`;
    return up.map((j) => `
      <div class="prem-item uploading">
        <div class="prem-thumb noimg">${F().icon("upload")}</div>
        <div class="prem-info"><b>${esc(j.series ? `${j.series} · Tập ${j.episode ?? "?"}` : j.title || fileTitle(j.file.name))}</b>
          <small>${F().icon("clock")} ${premWhen(j.publishAt)} · <span class="muted">đang tải lên ${Math.round(j.pct || 0)}%</span></small></div>
      </div>`).join("") + list.map((v) => `
      <div class="prem-item" data-prem="${v.id}">
        <div class="prem-thumb${v.thumb ? "" : " noimg"}"${v.thumb ? ` style="background-image:url('${esc(v.thumb)}')"` : ""}>${v.thumb ? "" : F().icon("film")}</div>
        <div class="prem-info"><b>${esc(premName(v))}</b>
          <small>${F().icon("clock")} ${premWhen(v.publishAt)}${v.vip ? ` · <b class="gold">ChillX</b>` : ""}</small>
          <small class="prem-cd" data-prem-cd="${v.publishAt}">${premLeft(v.publishAt)}</small></div>
        <div class="prem-acts">
          <input type="datetime-local" class="prem-at" data-prem-at value="${toLocalInput(v.publishAt)}" aria-label="Giờ công chiếu" />
          <button class="btn btn-gray btn-sm" data-cloud="prem-save" data-id="${v.id}">Đổi giờ</button>
          <button class="btn btn-red btn-sm" data-cloud="prem-now" data-id="${v.id}">${F().icon("play")} Chiếu ngay</button>
          <button class="btn btn-gray btn-sm" data-cloud="edit-video" data-id="${v.id}" aria-label="Sửa thông tin">${F().icon("edit")}</button>
        </div>
      </div>`).join("");
  }
  let premTick = null;
  function paintPremList() {
    const box = document.getElementById("prem-list");
    if (!box) { clearInterval(premTick); premTick = null; return; }
    const n = videos.filter((v) => v.publishAt > Date.now()).length;
    const head = document.getElementById("prem-count");
    if (head) head.textContent = n ? `${n} phim` : "";
    if (!box.contains(document.activeElement)) box.innerHTML = premListHtml();
    clearInterval(premTick);
    premTick = setInterval(() => {
      if (!document.getElementById("prem-list")) { clearInterval(premTick); premTick = null; return; }
      let due = false;
      for (const el of document.querySelectorAll("[data-prem-cd]")) { const t = Number(el.dataset.premCd); el.textContent = premLeft(t); if (t <= Date.now()) due = true; }
      if (due) { clearInterval(premTick); premTick = null; setTimeout(() => loadVideos().then(() => { emit(); paintPremList(); }).catch(() => {}), 3000); }
    }, 1000);
  }
  document.addEventListener("cloud:change", () => paintPremList());
  async function renderPremiere(app) {
    if (await gate(app)) return;
    if (!canEdit()) { location.replace("#/schedule"); return; }
    const seriesNames = [...new Set(videos.map((x) => x.series).filter(Boolean))].sort(natural);
    const presets = premPresets(), def = presets.find(([l]) => /20:00/.test(l))?.[1] || presets[0][1];
    const released = videos.filter((v) => !(v.publishAt > Date.now()) && !v.hqOf).length;
    app.innerHTML = `
      <div class="page prem-page">
        <div class="page-head"><h1>Công chiếu</h1><a class="btn btn-gray btn-sm" href="#/schedule">${F().icon("clock")} Lịch chiếu (người xem thấy)</a></div>
        <p class="muted prem-sub">Đăng phim và hẹn giờ: trước giờ chiếu phim ẩn với người xem (họ thấy trong <b>Lịch chiếu</b> và bấm <b>Nhắc tôi</b>);
          đúng giờ phim tự lên sóng và người theo dõi nhận thông báo về máy.</p>
        <section class="cx-card prem-card">
          <h2>${F().icon("upload")} Đăng phim mới &amp; hẹn giờ</h2>
          <form id="premiere-form" class="prem-form">
            <label class="prem-drop"><input type="file" name="files" accept="video/*,.mkv,.ts,.m2ts,.avi,.mov" multiple required />
              ${F().icon("upload")}<b data-prem-files>Chọn phim / các tập cần đăng</b><small class="muted">Chọn nhiều file để đăng cả loạt tập</small></label>
            <label class="field"><span>Thuộc bộ phim (để trống nếu là phim lẻ)</span>
              <input name="series" maxlength="200" list="prem-series" placeholder="vd: Hạ Cánh Nơi Anh" autocomplete="off" />
              <datalist id="prem-series">${seriesNames.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist></label>
            <div class="field"><span>Giờ công chiếu</span>
              <div class="chips prem-presets">${presets.map(([l, t]) => `<button type="button" class="chip${t === def ? " active" : ""}" data-prem-preset="${t}">${l}</button>`).join("")}</div>
              <input name="at" type="datetime-local" required value="${toLocalInput(def)}" min="${toLocalInput(Date.now())}" /></div>
            <label class="field" data-prem-every hidden><span>Nhiều tập: mỗi tập lên sóng</span>
              <select name="every" class="select"><option value="0">Cùng lúc</option><option value="86400000">Cách nhau 1 ngày</option>
                <option value="604800000">Cách nhau 1 tuần</option><option value="3600000">Cách nhau 1 giờ</option></select></label>
            <label class="toggle-row"><span>Độc quyền ChillX (chỉ tài khoản ChillX xem được)</span><input type="checkbox" name="vip" /></label>
            <p class="form-error" id="prem-error"></p>
            <div class="btns"><button class="btn btn-red">${F().icon("upload")} Tải lên &amp; hẹn giờ</button></div>
          </form>
        </section>
        ${released ? `<section class="cx-card prem-card">
          <h2>${F().icon("film")} Hẹn giờ cho phim đã tải lên</h2>
          <p class="muted small">Phim đang hiện sẽ được ẩn đi và lên sóng lại đúng giờ hẹn (người theo dõi được báo khi chiếu).</p>
          <div class="btns"><button class="btn btn-gray btn-sm" data-cloud="prem-pick">${F().icon("list")} Chọn phim / tập để hẹn giờ</button></div>
        </section>` : ""}
        <div class="uploads" id="uploads">${uploadsHtml()}</div>
        <h2 class="section prem-h">Đang chờ công chiếu <small class="muted" id="prem-count"></small></h2>
        <div class="prem-list" id="prem-list"></div>
      </div>`;
    paintPremList();
    const form = app.querySelector("#premiere-form");
    form.addEventListener("change", (e) => {
      if (e.target.name !== "files") return;
      const n = e.target.files.length;
      form.querySelector("[data-prem-files]").textContent = n > 1 ? `${n} file đã chọn` : n ? e.target.files[0].name : "Chọn phim / các tập cần đăng";
      form.querySelector("[data-prem-every]").hidden = n < 2;
      if (n && !form.elements.series.value) { const p = parseName(e.target.files[0].name); if (p.series) form.elements.series.value = matchSeries(p.series) || p.series; }
    });
    form.addEventListener("input", (e) => { if (e.target.name === "at") form.querySelectorAll("[data-prem-preset]").forEach((c) => c.classList.remove("active")); });
    form.addEventListener("click", (e) => {
      const c = e.target.closest("[data-prem-preset]");
      if (!c) return;
      form.elements.at.value = toLocalInput(Number(c.dataset.premPreset));
      form.querySelectorAll("[data-prem-preset]").forEach((x) => x.classList.toggle("active", x === c));
    });
  }
  function premPickDialog() {
    const list = videos.filter((v) => !(v.publishAt > Date.now()) && !v.hqOf);
    const def = premPresets().find(([l]) => /20:00/.test(l))?.[1];
    F().openModal(`
      <form class="form-pad" id="sched-form">
        <h2>Hẹn giờ công chiếu</h2>
        <p class="muted">Tick phim / tập cần hẹn giờ. Phim sẽ ẩn với người xem tới đúng giờ.</p>
        ${squeezePickHtml(list, { all: true })}
        <label class="field"><span>Giờ công chiếu</span><input name="at" type="datetime-local" required value="${toLocalInput(def)}" min="${toLocalInput(Date.now())}" /></label>
        <label class="field"><span>Nhiều tập: mỗi tập lên sóng</span>
          <select name="every" class="select"><option value="0">Cùng lúc</option><option value="86400000">Cách nhau 1 ngày</option>
            <option value="604800000">Cách nhau 1 tuần</option><option value="3600000">Cách nhau 1 giờ</option></select></label>
        <p class="form-error" id="sched-error"></p>
        <div class="btns"><button class="btn btn-red btn-sm" disabled>Hẹn giờ</button><button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
      </form>`);
    const form = document.getElementById("sched-form");
    form.querySelectorAll('.sq-pick input[type="checkbox"]').forEach((b) => { b.checked = false; });
    syncSqueezePick(form);
  }
  // Hẹn giờ (hoặc chiếu ngay khi at = null) cho các phim; các tập cách nhau `every` ms theo thứ tự tập
  async function premSchedule(ids, at, every = 0) {
    const vs = ids.map((id) => videos.find((v) => v.id === id)).filter(Boolean)
      .sort((a, b) => natural(a.series || "", b.series || "") || (a.episode ?? 1e9) - (b.episode ?? 1e9) || natural(a.title, b.title));
    for (let i = 0; i < vs.length; i++) await post(`/api/videos/${vs[i].id}/publish`, { at: at ? at + i * every : null }, "PUT");
    await afterChange();
    paintPremList();
  }

  // ----- Quản lý tài khoản -----
  // Danh sách nhớ trong máy: bấm vào trang là hiện ngay, tải bản mới ngầm; thao tác (khoá, đổi quyền…) đổi giao diện trước rồi mới gửi máy chủ
  let usersCache = null, usersLoading = null, usersQ = "", usersFilter = "all";
  let accReqs = [], accOpenDone = false; // yêu cầu cấp tài khoản (đang chờ + đã xử lý 7 ngày qua); vừa duyệt → mở sẵn mục Đã Xử Lý để báo khách
  const loadUsers = () => (usersLoading ||= Promise.all([api("/api/users"), api("/api/acc-requests").catch(() => accReqs)])
    .then(([u, r]) => { accReqs = r; return (usersCache = u); }).finally(() => { usersLoading = null; }));
  // Báo kết quả cho khách bằng mail / tin nhắn của quản trị viên (mở ứng dụng mail / SMS, nội dung điền sẵn — không tốn phí)
  function accReqNotify(r) {
    const c = String(r.contact || "").trim(), mail = c.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)?.[0], phone = !mail && c.replace(/[^\d+]/g, "");
    const ok = r.status === "approved";
    const subject = ok ? "Tài khoản Net & Chill của bạn đã được duyệt" : "Yêu cầu tài khoản Net & Chill";
    const text = ok
      ? `Chào ${r.name},\n\nTài khoản Net & Chill của bạn đã được duyệt.\nTên đăng nhập: ${r.username}\nMật khẩu: mật khẩu bạn đã chọn khi gửi yêu cầu.\n\nĐăng nhập tại: ${location.origin}/#/login\n\nChúc bạn xem phim vui vẻ!`
      : `Chào ${r.name},\n\nRất tiếc yêu cầu cấp tài khoản “${r.username}” trên Net & Chill chưa được duyệt.\nCần hỏi thêm, bạn trả lời mail này nhé.`;
    if (mail) return `mailto:${mail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
    if (phone && phone.length >= 8) return `sms:${phone}?body=${encodeURIComponent(text)}`;
    return "";
  }
  function accReqHtml() {
    const pend = accReqs.filter((r) => r.status === "pending"), done = accReqs.filter((r) => r.status !== "pending");
    if (!pend.length && !done.length) return "";
    const I = F().icon, when = (t) => new Date(t).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
    const notifyBtn = (r) => { const href = accReqNotify(r); return href ? `<a class="btn btn-gray btn-sm" href="${esc(href)}">${I("send")} ${/^mailto/.test(href) ? "Báo Mail Cho Khách" : "Nhắn Tin Cho Khách"}</a>` : `<small class="muted">Liên hệ khách qua: ${esc(r.contact)}</small>`; };
    return `<section class="acr">
      ${pend.length ? `<div class="acr-head"><b>${I("user")} Yêu Cầu Cấp Tài Khoản <em>${pend.length}</em></b>
        ${pend.length > 1 ? `<button class="btn btn-red btn-sm" data-acr-all>${I("check")} Duyệt Tất Cả</button>` : ""}</div>
      ${pend.map((r) => `<article class="acr-card" data-acr="${r.id}">
        <div class="acr-id"><b>${esc(r.name)}</b><span class="role-pill">${esc(r.username)}</span><small>${when(r.created)}</small></div>
        <div class="acr-info"><span>${I("send")} ${esc(r.contact)}</span>${r.note ? `<q>${esc(r.note)}</q>` : ""}</div>
        <div class="acr-btns"><button class="btn btn-white btn-sm" data-acr-ok="${r.id}">${I("check")} Duyệt</button>
          <button class="btn btn-gray btn-sm" data-acr-no="${r.id}">${I("close")} Từ Chối</button></div>
      </article>`).join("")}` : ""}
      ${done.length ? `<details class="acr-done"${pend.length && !accOpenDone ? "" : " open"}><summary>Đã Xử Lý 7 Ngày Qua (${done.length})</summary>
        ${done.map((r) => `<article class="acr-card ${r.status}">
          <div class="acr-id"><b>${esc(r.name)}</b><span class="role-pill">${esc(r.username)}</span>
            <span class="cr-pill ${r.status === "approved" ? "ok" : "bad"}">${r.status === "approved" ? "Đã Duyệt" : "Từ Chối"}</span><small>${when(r.decided || r.created)}</small></div>
          <div class="acr-btns">${notifyBtn(r)}</div>
        </article>`).join("")}</details>` : ""}
    </section>`;
  }
  document.addEventListener("click", async (e) => {
    const ok = e.target.closest?.("[data-acr-ok]"), no = e.target.closest?.("[data-acr-no]"), all = e.target.closest?.("[data-acr-all]");
    if (!ok && !no && !all) return;
    const btn = ok || no || all;
    if (no && !confirm("Từ chối yêu cầu này?")) return;
    if (all && !confirm(`Duyệt tất cả ${accReqs.filter((r) => r.status === "pending").length} yêu cầu và tạo tài khoản?`)) return;
    btn.disabled = true;
    accOpenDone = true;
    try {
      if (all) {
        const r = await post("/api/acc-requests/approve-all", {});
        F().toast(`Đã tạo ${r.ok} tài khoản${r.failed.length ? ` · ${r.failed.length} lỗi: ${r.failed[0]}` : ""}`, { error: !!r.failed.length });
      } else {
        const r = await post(`/api/acc-requests/${(ok || no).dataset[ok ? "acrOk" : "acrNo"]}`, { approve: !!ok });
        F().toast((ok ? `Đã tạo tài khoản “${r.username}”` : "Đã từ chối yêu cầu") + " — bấm “Báo Mail Cho Khách” bên dưới để báo kết quả", { duration: 6000 });
      }
    } catch (err) { F().toast(err.message, { error: true }); }
    await loadUsers().catch(() => {});
    if (onUsersPage()) paintUsers(document.getElementById("app"));
  });
  const onUsersPage = () => location.hash.replace(/^#\/?/, "").split("/")[0] === "users";
  const USER_FILTERS = [
    ["all", "Tất cả", () => true],
    ["req", "Chờ duyệt ChillX", (u) => u.role !== "admin" && !u.chillx && u.chillx_req],
    ["chillx", "ChillX", (u) => u.role === "admin" || u.chillx],
    ["admin", "Quản trị", (u) => u.role === "admin"],
    ["adult", "Xem 18+", (u) => u.role !== "admin" && u.adult],
    ["online", "Đang đăng nhập", (u) => u.sessions > 0],
    ["locked", "Đã khoá", (u) => u.disabled],
  ];
  const loginAgo = (t) => {
    if (!t) return "chưa đăng nhập";
    const m = Math.round((Date.now() - t) / 60_000);
    return m < 2 ? "vừa xong" : m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.round(m / 60)} giờ trước` : m < 43_200 ? `${Math.round(m / 1440)} ngày trước` : new Date(t).toLocaleDateString("vi-VN");
  };
  const userHue = (name) => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  async function renderUsers(app, arg = "") {
    if (await gate(app)) return;
    // Mở từ link trong mail khách gửi (#/users/<mã yêu cầu>) → yêu cầu hiện trong mục duyệt
    if (/^[a-z0-9]{24}$/.test(arg)) {
      await post(`/api/acc-requests/${arg}/seen`, {}).catch(() => {});
      usersCache = null;
      setTimeout(() => document.querySelector(`[data-acr="${arg}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 600);
    }
    const shown = usersCache ? JSON.stringify(usersCache) : null;
    if (usersCache) paintUsers(app); else app.innerHTML = pageSkeleton("Quản lý tài khoản", 6);
    try { await loadUsers(); } catch (err) { if (!shown && onUsersPage()) messagePage(app, "Quản lý tài khoản", esc(err.message)); return; }
    if (onUsersPage() && JSON.stringify(usersCache) !== shown) paintUsers(app);
  }
  function userCard(u) {
    const cx = u.role === "admin" || u.chillx, req = u.role !== "admin" && !u.chillx && u.chillx_req;
    return `
      <article class="ua-card${u.disabled ? " off" : ""}${req ? " req" : ""}" data-uid="${u.id}">
        <div class="ua-top">
          <span class="user-avatar" style="--hue:${userHue(u.username)}">${esc(u.username[0].toUpperCase())}${u.sessions ? `<i class="ua-dot" title="Đang đăng nhập"></i>` : ""}</span>
          <div class="ua-id"><b>${esc(u.username)}</b>
            <div class="ua-tags"><span class="role-pill ${u.role}">${u.role === "admin" ? "Quản Trị Viên" : "Thành Viên"}</span>
              ${cx ? `<span class="role-pill chillx">ChillX${u.role === "admin" || u.chillx_life ? "" : ` · ${new Date(u.chillx_until).toLocaleDateString("vi-VN")}`}</span>` : ""}
              ${req ? `<span class="role-pill req">Muốn nâng cấp</span>` : ""}
              ${F().ADULT_ZONE && u.role !== "admin" && u.adult ? `<span class="role-pill adult">18+${u.adult_vip_until > Date.now() ? ` · VIP đến ${new Date(u.adult_vip_until).toLocaleDateString("vi-VN")}` : ""}</span>` : ""}
              ${u.disabled ? `<span class="role-pill locked">${F().icon("lock")} Đã khoá</span>` : ""}</div></div>
          <details class="ua-more"><summary aria-label="Thêm thao tác">${F().icon("more")}</summary>
            <div class="ua-menu">
              <button data-cloud="user-role" data-id="${u.id}" data-role="${u.role === "admin" ? "viewer" : "admin"}">${F().icon("user")} ${u.role === "admin" ? "Chuyển thành Thành Viên" : "Chuyển thành Quản Trị Viên"}</button>
              <button data-cloud="user-reset" data-id="${u.id}" data-name="${esc(u.username)}">${F().icon("lock")} Đặt lại mật khẩu</button>
              ${u.sessions ? `<button data-cloud="user-kick" data-id="${u.id}">${F().icon("close")} Đăng xuất mọi máy</button>` : ""}
              ${F().ADULT_ZONE && u.role !== "admin" && u.adult ? `<button data-cloud="user-vip18" data-id="${u.id}" data-v="1">${F().icon("spark")} Tặng VIP 18+ 1 tháng</button>` : ""}
              ${F().ADULT_ZONE && u.role !== "admin" && u.adult_vip_until > Date.now() ? `<button data-cloud="user-vip18" data-id="${u.id}" data-v="0">${F().icon("close")} Tắt VIP 18+</button>` : ""}
              ${F().ADULT_ZONE && u.adult_pin ? `<button data-cloud="user-clear-pin" data-id="${u.id}">${F().icon("lock")} Xoá mã PIN Góc 18+</button>` : ""}
              <button class="danger" data-cloud="user-del" data-id="${u.id}" data-name="${esc(u.username)}">${F().icon("trash")} Xoá tài khoản</button>
            </div></details>
        </div>
        <div class="ua-meta">
          <span>${F().icon("clock")} ${loginAgo(u.last_login)}</span>
          <span>${F().icon("play")} ${u.sessions ? `${u.sessions} thiết bị` : "không thiết bị nào"}</span>
          ${u.balance ? `<span class="gold">${F().icon("wallet")} ${Number(u.balance).toLocaleString("vi-VN")} Coin</span>` : ""}
        </div>
        <div class="ua-quick">
          ${u.role === "admin" ? `<span class="muted small">Quản trị viên luôn có ChillX</span>` : `<button class="btn ${req ? "btn-gold" : "btn-gray"} btn-sm" data-cloud="user-chillx-dlg" data-id="${u.id}"
            data-name="${esc(u.username)}" data-life="${u.chillx_life ? 1 : 0}" data-until="${u.chillx_until || ""}" data-balance="${u.balance || 0}">${F().icon("spark")} ${req ? "Duyệt ChillX" : "ChillX & Coin"}</button>`}
          ${u.role === "admin" || !F().ADULT_ZONE ? "" : `<button class="btn btn-gray btn-sm${u.adult ? " on-18" : ""}" data-cloud="user-adult" data-id="${u.id}" data-on="${u.adult ? 0 : 1}"
            title="Cho / không cho tài khoản này vào mục Phim 18+"><b class="tag-18">18+</b> ${u.adult ? "Bỏ quyền 18+" : "Cho xem 18+"}</button>`}
          <button class="btn btn-gray btn-sm" data-cloud="user-lock" data-id="${u.id}" data-on="${u.disabled ? 0 : 1}">${F().icon("lock")} ${u.disabled ? "Mở khoá" : "Khoá"}</button>
        </div>
      </article>`;
  }
  function userListHtml() {
    const users = usersCache || [], test = USER_FILTERS.find(([k]) => k === usersFilter)?.[2] || (() => true);
    const q = usersQ.trim().toLowerCase();
    const list = users.filter((u) => test(u) && (!q || u.username.includes(q)))
      .sort((a, b) => (!!b.chillx_req && !b.chillx) - (!!a.chillx_req && !a.chillx) || (b.last_login || 0) - (a.last_login || 0));
    if (!users.length) return `<div class="nt-empty big">${F().icon("user")}<b>Chưa có tài khoản nào khác</b><small>Bấm “Thêm tài khoản” để tạo tài khoản cho người nhà, bạn bè.</small></div>`;
    return list.length ? list.map(userCard).join("") : `<p class="empty">Không có tài khoản nào khớp.</p>`;
  }
  function paintUsers(app) {
    const users = usersCache || [];
    const focus = document.activeElement?.matches?.("[data-user-q]");
    app.innerHTML = `
      <div class="page users ua-page">
        <div class="page-head"><h1>Quản lý tài khoản</h1>
          <button class="btn btn-red btn-sm" data-cloud="user-add">${F().icon("plus")} Thêm tài khoản</button></div>
        ${accReqHtml()}
        <div class="ua-links">
          <a class="ua-link gold" href="#/chillx-admin">${F().icon("spark")}<span>ChillX &amp; thanh toán</span>${F().icon("right")}</a>
          <a class="ua-link" href="#/giftcode-admin">${F().icon("gift")}<span>Giftcode</span>${F().icon("right")}</a>
        </div>
        <div class="ua-stats">${USER_FILTERS.filter(([k]) => k !== "adult" || F().ADULT_ZONE).map(([k, label, test]) => {
          const n = k === "all" ? users.length + 1 : users.filter(test).length + (k === "chillx" || k === "admin" ? 1 : 0);
          return k === "online" ? "" : `<button class="ua-stat ${k}${usersFilter === k ? " on" : ""}" data-user-filter="${k}"><b>${n}</b><small>${label}</small></button>`;
        }).join("")}</div>
        <div class="ua-tools">
          <label class="ua-search">${F().icon("search")}<input data-user-q type="search" placeholder="Tìm tên đăng nhập…" value="${esc(usersQ)}" autocomplete="off" autocapitalize="none" /></label>
          <button class="chip${usersFilter === "online" ? " active" : ""}" data-user-filter="online">${F().icon("play")} Đang đăng nhập (${users.filter((u) => u.sessions > 0).length})</button>
        </div>
        <article class="ua-card owner">
          <div class="ua-top"><span class="user-avatar" style="background:var(--accent)">A</span>
            <div class="ua-id"><b>admin</b><div class="ua-tags"><span class="role-pill admin">Chủ trang</span><span class="role-pill chillx">ChillX</span></div></div></div>
          <div class="ua-meta"><span>${F().icon("lock")} Mật khẩu đặt trong Cloudflare (Secret FIMLL_PASSWORD)</span></div>
        </article>
        <div class="ua-list" data-user-list>${userListHtml()}</div>
        <details class="ua-help"><summary>${F().icon("info")} Các quyền khác nhau thế nào?</summary>
          <p><b>Thành Viên</b>: xem phim, có hồ sơ / danh sách / lịch sử riêng, không tải lên hay sửa được gì.
          <b>Quản Trị Viên</b>: toàn quyền như chủ trang (luôn có ChillX). <b>ChillX</b>: bật cho thành viên để mở thêm tính năng nâng cấp.</p></details>
      </div>`;
    const page = app.querySelector(".ua-page");
    page.addEventListener("input", (e) => {
      if (!e.target.matches("[data-user-q]")) return;
      usersQ = e.target.value;
      page.querySelector("[data-user-list]").innerHTML = userListHtml();
    });
    page.addEventListener("click", (e) => {
      const f = e.target.closest("[data-user-filter]");
      if (!f) return;
      usersFilter = usersFilter === f.dataset.userFilter && f.dataset.userFilter !== "all" ? "all" : f.dataset.userFilter;
      paintUsers(app);
    });
    if (focus) { const i = page.querySelector("[data-user-q]"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  }
  // Đổi ngay trên giao diện, gửi máy chủ sau; lỗi thì trả lại như cũ
  async function userOptimistic(id, change, send) {
    const before = usersCache && JSON.parse(JSON.stringify(usersCache));
    if (usersCache) usersCache = change === null ? usersCache.filter((u) => u.id !== id) : usersCache.map((u) => (u.id === id ? { ...u, ...change } : u));
    if (onUsersPage()) paintUsers(document.getElementById("app"));
    try { await send(); } catch (err) { usersCache = before; if (onUsersPage()) paintUsers(document.getElementById("app")); throw err; }
    loadUsers().then(() => { if (onUsersPage() && !document.querySelector(".ua-more[open]")) paintUsers(document.getElementById("app")); }).catch(() => {});
  }
  // Thu nhỏ ảnh cho thẻ phim (chạy ngầm trên máy quản trị viên, mỗi lần mở trang tối đa 240 ảnh): ảnh ngang 540px, poster dọc 400px
  let shrinking = false;
  async function shrinkImages() {
    if (shrinking || !canEdit() || navigator.connection?.saveData) return;
    shrinking = true;
    try {
      for (let round = 0; round < 4; round++) {
        const { items = [] } = await api("/api/img-small/missing");
        if (!items.length) break;
        let next = 0, done = 0;
        await Promise.all([0, 1].map(async () => {
          while (next < items.length) {
            const it = items[next++];
            try {
              const res = await fetch(it.url, { credentials: "same-origin" });
              if (!res.ok) continue;
              const bmp = await createImageBitmap(await res.blob());
              const maxW = it.tall ? 400 : 540, k = Math.min(1, maxW / bmp.width);
              const c = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
              c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
              bmp.close?.();
              const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.8));
              if (blob) { await api(`/api/img-small?key=${encodeURIComponent(it.key)}`, { method: "PUT", body: blob }); done++; }
            } catch {}
            await new Promise((r) => setTimeout(r, 150)); // nhẹ nhàng, không làm chậm máy
          }
        }));
        if (!done) break;
      }
    } catch {} finally { shrinking = false; }
  }
  const prefetchUsers = () => { if (canEdit() && status?.authed) loadUsers().catch(() => {}); };

  // Tặng / gia hạn / tắt ChillX cho một thành viên
  function chillxDialog({ id, name, life, until, balance }) {
    const now = life === "1" ? "ChillX vĩnh viễn" : until ? `ChillX còn hạn đến ${new Date(Number(until)).toLocaleDateString("vi-VN")}` : "Chưa có ChillX";
    const b = (v, label, cls = "btn-gray") => `<button class="btn ${cls} btn-sm" type="button" data-cloud="user-grant" data-id="${id}" data-v="${v}">${label}</button>`;
    F().openModal(`
      <div class="form-pad">
        <h2>ChillX · ${esc(name)}</h2>
        <p class="muted">${now}. Gia hạn được cộng nối tiếp vào hạn hiện tại.</p>
        <div class="btns">${b(1, "+1 tháng", "btn-gold")}${b(3, "+3 tháng", "btn-gold")}${b(6, "+6 tháng", "btn-gold")}${b(12, "+12 tháng", "btn-gold")}</div>
        <div class="btns" style="margin-top:10px">${b("life", "Tặng vĩnh viễn")}${life === "1" || until ? b("off", "Tắt ChillX") : ""}</div>
        <h3 style="margin:20px 0 6px">Ví Coin · số dư ${Number(balance || 0).toLocaleString("vi-VN")}</h3>
        <form class="btns" id="coin-form" data-id="${id}">
          <input name="coins" type="number" step="1000" min="1000" required placeholder="Số Coin" class="cx-coin-input" />
          <button class="btn btn-gold btn-sm" name="op" value="add">Cộng Coin</button>
          <button class="btn btn-gray btn-sm" name="op" value="sub">Trừ</button>
        </form>
        <p class="form-error" id="coin-error"></p>
        <div class="btns" style="margin-top:10px"><button class="btn btn-gray btn-sm" type="button" data-close>Đóng</button></div>
      </div>`, { narrow: true });
  }

  // Chọn một phim đã tải lên làm bản 4K của phim gốc
  function hqDialog(parentId) {
    const parent = videos.find((x) => x.id === parentId);
    const list = videos.filter((x) => x.id !== parentId && !x.hq).sort((a, b) => b.created - a.created);
    F().openModal(`
      <form class="form-pad" id="hq-form" data-id="${parentId}">
        <h2>Gắn bản 4K</h2>
        <p class="muted">Tải bản chất lượng cao (4K) lên như một phim bình thường, rồi chọn nó ở đây. Bản 4K sẽ ẩn khỏi danh sách và
          gắn vào “${esc(parent?.title || "")}” — chỉ tài khoản ChillX chuyển sang xem được.</p>
        ${list.length ? `<label class="field"><span>Bản 4K</span><select name="hq" class="select" style="width:100%">
          ${list.map((x) => `<option value="${x.id}">${esc(x.series ? `${x.series} · Tập ${x.episode ?? "?"} — ${x.title}` : x.title)} (${fmtSize(x.size || 0)})</option>`).join("")}
          </select></label>` : `<p class="empty">Chưa có phim nào khác để chọn. Hãy tải bản 4K lên trước.</p>`}
        <p class="form-error" id="hq-error"></p>
        <div class="btns">${list.length ? `<button class="btn btn-red btn-sm">Gắn</button>` : ""}
          <button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
      </form>`, { narrow: true });
  }

  // Nén phim đã tải lên: đọc thẳng từ nguồn lưu, nén trên máy này, tải bản nén lên rồi đổi file
  // (phim giữ nguyên mã, tập, tiến độ xem, bình luận…; bản gốc thành bản chất lượng cao cho ChillX hoặc xoá đi)
  // ids bỏ trống → mở từ nút "Nén phim" ở Phim của tôi: hiện danh sách phim (gom theo bộ) để tick chọn
  const squeezable = (v) => v.storage !== "link" && !v.hq && !queue.some((j) => j.parent === v.id);
  const mbps = (v) => (v.size && v.duration ? (v.size * 8) / v.duration / 1e6 : null);
  function squeezePickHtml(list, { all = false, checked = null } = {}) {
    const groups = new Map();
    for (const v of list) {
      const k = v.series || "";
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(v);
    }
    const row = (v) => {
      const r = mbps(v);
      const on = checked ? checked(v) : all || r == null || r >= 1;
      return `<label class="sq-pick-row"><input type="checkbox" name="v" value="${v.id}" ${on ? "checked" : ""} />
        <span class="sq-pick-txt"><span class="sq-pick-name">${esc(v.series ? `Tập ${v.episode ?? "?"}${v.title && v.title !== `Tập ${v.episode}` ? ` · ${v.title}` : ""}` : v.title)}</span>
        <small class="muted">${fmtSize(v.size || 0)}${v.res ? ` · ${resLabel(v.res)}` : ""}${r != null ? ` · ${r.toFixed(1)} Mbps` : ""}</small></span></label>`;
    };
    const keys = [...groups.keys()].sort((a, b) => (!a) - (!b) || natural(a, b));
    return `<div class="sq-pick">
      <label class="sq-pick-all"><input type="checkbox" data-sq-all checked /> <b>Chọn tất cả</b> <small class="muted">(${list.length} phim)</small></label>
      ${keys.map((k) => {
        const vs = groups.get(k).sort((a, b) => (a.episode ?? 1e9) - (b.episode ?? 1e9) || natural(a.title, b.title));
        return `<div class="sq-pick-group">
          <label class="sq-pick-head"><input type="checkbox" data-sq-group checked /> <b>${esc(k || "Phim lẻ")}</b>
            <small class="muted">${vs.length} ${k ? "tập" : "phim"} · ${fmtSize(vs.reduce((a, v) => a + (v.size || 0), 0))}</small></label>
          ${vs.map(row).join("")}</div>`;
      }).join("")}
      ${all || checked ? "" : `<p class="muted small">Dưới 1 Mbps là phim đã rất nhẹ nên không tick sẵn.</p>`}</div>`;
  }
  function syncSqueezePick(form) {
    for (const g of form.querySelectorAll(".sq-pick-group")) {
      const boxes = [...g.querySelectorAll('input[name="v"]')], on = boxes.filter((b) => b.checked).length;
      const head = g.querySelector("[data-sq-group]");
      head.checked = on === boxes.length; head.indeterminate = on > 0 && on < boxes.length;
    }
    const all = [...form.querySelectorAll('input[name="v"]')], on = all.filter((b) => b.checked);
    const top = form.querySelector("[data-sq-all]");
    if (top) { top.checked = on.length === all.length; top.indeterminate = on.length > 0 && on.length < all.length; }
    form.dataset.ids = on.map((b) => b.value).join(",");
    form._sqItems = on.map((b) => videos.find((v) => v.id === b.value)).filter(Boolean).map((v) => ({ size: v.size || 0, seconds: v.duration || null }));
    const btn = form.querySelector("button.btn-red");
    if (btn) { btn.disabled = !on.length && form.id !== "adclean-form"; btn.innerHTML = form.id === "probe-pick-form" ? `${F().icon("search")} Kiểm tra ${on.length} phim` : form.id === "adclean-form" ? `${F().icon("check")} Lưu · ${on.length} tập đã xoá quảng cáo` : form.id === "subx-form" ? `${F().icon("download")} Tải phụ đề ${on.length} phim` : form.id === "move-form" ? `${F().icon("upload")} Chuyển ${on.length} phim` : form.id === "sched-form" ? `${F().icon("clock")} Hẹn giờ ${on.length} phim` : form.id === "adscan-form" ? `${F().icon("search")} Dò ${on.length} phim` : form.id === "aisub-form" ? `${F().icon("spark")} Làm phụ đề ${on.length} phim` : `${F().icon("film")} Nén ${on.length} phim`; }
    if (form.id === "aisub-form") { const m = form.querySelector("[data-sub-mins]"); if (m) m.textContent = Math.round(on.reduce((n, b) => n + (videos.find((v) => v.id === b.value)?.duration || 0), 0) / 60) || "?"; }
    if (form.id === "move-form") {
      const sum = form.querySelector("[data-move-sum]"), to = storages?.find((x) => x.id === form.elements.to.value);
      const total = on.reduce((n, b) => { const v = videos.find((x) => x.id === b.value); return n + (v?.size || 0) + (form.elements.withHq?.checked ? v?.hq?.size || 0 : 0); }, 0);
      const room = to?.usage?.limit ? Math.max(0, to.usage.limit - to.usage.used) : Infinity;
      sum.innerHTML = on.length ? `Tổng <b>${fmtSize(total) || "0 MB"}</b>${room !== Infinity ? ` · kho đích còn trống ${fmtSize(room) || "0 GB"}` : ""}` +
        (total > room ? ` — <b style="color:#ff8a80">không đủ chỗ, bỏ bớt phim hoặc chọn kho khác</b>` : "") : "";
      return;
    }
    if (form.id === "adscan-form" || form.id === "sched-form" || form.id === "subx-form" || form.id === "adclean-form" || form.id === "probe-pick-form") return;
    if (form.elements.sq) paintSqueezeEstimate(form, form._sqItems).catch(() => {});
  }
  // Kiểm tra định dạng từng phim (máy chủ đọc đầu / cuối file): trình duyệt Switch, Android / LineageOS có phát được không
  async function probeDialog(ids) {
    const vids = ids.map((id) => videos.find((v) => v.id === id)).filter(Boolean);
    const name = (v) => (v.series ? `${v.series} · Tập ${v.episode ?? "?"}` : v.title);
    const mark = (r) => (r.ok ? `<span class="pb-ok">✓</span>${r.note ? ` <span class="pb-warn">${esc(r.note)}</span>` : ""}`
      : `<span class="pb-bad" title="${esc(r.why.join("; "))}">✗ ${esc(r.why.join("; "))}</span>`);
    F().openModal(`<div class="form-pad"><h2>Kiểm tra định dạng phim</h2>
      <p class="muted">Máy chủ đọc phần đầu / cuối file để biết định dạng — không tải cả phim. <b>Switch</b> = trình duyệt gốc của Nintendo Switch
        (Atmosphère), chỉ phát MP4 · H.264 · AAC. <b>LineageOS</b> = ứng dụng Android trên Switch.</p>
      <div class="pb-list" id="pb-list">${vids.map((v) => `<div class="pb-row" data-pb="${v.id}"><b>${esc(name(v))}</b><small class="muted">Đang đọc…</small></div>`).join("")}</div>
      <div class="btns" id="pb-btns"><button type="button" class="btn btn-gray btn-sm" data-close>Đóng</button></div></div>`);
    const bad = [];
    for (const v of vids) {
      const row = document.querySelector(`[data-pb="${v.id}"]`);
      if (!row) return;                                  // đã đóng hộp
      try {
        // Mạng chập chờn / máy chủ bận: thử lại tối đa 2 lần (sau 2 giây, 5 giây) rồi mới báo lỗi
        let r, tries = 0;
        for (;;) {
          try { r = await api(`/api/videos/${v.id}/probe`); break; } catch (e) {
            const net = e instanceof TypeError || [502, 503, 504].includes(e.status);
            if (!net || ++tries > 2 || !document.body.contains(row)) throw net && e instanceof TypeError ? new Error("mất kết nối tới máy chủ (mạng yếu hoặc máy chủ bận)") : e;
            row.querySelector("small").textContent = `Đang thử lại (${tries}/2)…`;
            await new Promise((ok) => setTimeout(ok, tries === 1 ? 2000 : 5000));
          }
        }
        if (!r) { row.querySelector("small").textContent = "Liên kết ngoài — không đọc được"; continue; }
        if (!r.switchWeb.ok && !r.nx && v.storage !== "link") bad.push(v.id);
        const nxMark = r.nx ? `<span class="pb-ok">✓</span> <span class="pb-warn">phát bản Switch ${esc(resLabel(r.nx.res) || "720p")} (${fmtSize(r.nx.size)})</span>
          <button type="button" class="btn btn-gray btn-sm" data-cloud="nx-drop" data-id="${v.id}">Gỡ</button>` : "";
        row.innerHTML = `<b>${esc(name(v))}</b><small class="muted">${esc(r.desc || "không rõ định dạng")}</small>
          <div class="pb-v"><span>Switch</span>${nxMark || mark(r.switchWeb)}</div>
          <div class="pb-v"><span>LineageOS</span>${mark(r.lineage)}${r.lineage.warn ? ` <span class="pb-warn">${esc(r.lineage.warn)}</span>` : ""}</div>`;
      } catch (e) {
        row.querySelector("small").innerHTML = `Lỗi: ${esc(e.message)} <button type="button" class="btn btn-gray btn-sm" data-cloud="probe-retry" data-id="${v.id}">Thử lại</button>`;
      }
    }
    const btns = document.getElementById("pb-btns");
    if (btns && bad.length && canSqueeze()) btns.insertAdjacentHTML("afterbegin",
      `<button type="button" class="btn btn-red btn-sm" data-cloud="nx-make" data-ids="${bad.join(",")}">${F().icon("film")} Tạo bản Switch 720p cho ${bad.length} phim</button>
       <button type="button" class="btn btn-gray btn-sm" data-cloud="probe-fix" data-ids="${bad.join(",")}">Thay hẳn file gốc</button>
       <p class="muted small" style="flex-basis:100%">Bản Switch là bản phụ 720p chỉ trình duyệt Switch dùng — điện thoại, TV, máy tính vẫn xem bản gốc nét nhất.
         “Thay hẳn file gốc” nén lại chính phim gốc (mọi máy đều xem bản mới).</p>`);
    else if (btns && !bad.length) btns.insertAdjacentHTML("afterbegin", `<span class="muted">Tất cả phim đã hợp với Switch.</span>`);
  }

  // force: nén cả phim đã nhẹ (đổi định dạng cho máy không phát được: Switch…); note: dòng giải thích thêm
  function squeezeDialog(ids, { force = false, note = "" } = {}) {
    const pick = !ids;
    const vids = pick ? videos.slice() : ids.map((id) => videos.find((v) => v.id === id)).filter(Boolean);
    const ok = vids.filter(squeezable);
    const skip = vids.length - ok.length;
    const pref = squeezePref();
    F().openModal(`
      <form class="form-pad" id="squeeze-form" data-ids="${ok.map((v) => v.id).join(",")}"${force ? ' data-force="1"' : ""}>
        <h2>${pick ? "Nén phim" : `Nén ${ok.length > 1 ? `${ok.length} phim` : `“${esc(ok[0]?.title || "")}”`}`}</h2>
        <p class="muted">Phim được đọc từ nguồn lưu, nén ngay trên máy bạn rồi tải bản nén lên thay thế. Tên, số tập, tiến độ xem,
          bình luận… giữ nguyên.</p>
        ${note ? `<p class="muted small">${note}</p>` : ""}
        ${skip ? `<p class="muted small">Bỏ qua ${skip} phim (liên kết ngoài, đã có bản chất lượng cao hoặc đang nén).</p>` : ""}
        ${pick && ok.length ? squeezePickHtml(ok) : ""}
        ${ok.length ? squeezeHtml({ mode: pref.mode === "only" ? "only" : "keep", preset: pref.preset }, { modes: SQ_MODES.slice(1) })
          : `<p class="empty">Không có phim nào nén được.</p>`}
        <p class="form-error" id="squeeze-error"></p>
        <div class="btns">${ok.length && canSqueeze() ? `<button class="btn btn-red btn-sm">${F().icon("film")} Bắt đầu nén</button>` : ""}
          <button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
      </form>`, { narrow: true });
    const form = document.getElementById("squeeze-form");
    if (form && pick && ok.length) syncSqueezePick(form);
    else if (form?.elements.sq) {
      form._sqItems = ok.map((v) => ({ size: v.size || 0, seconds: v.duration || null }));
      paintSqueezeEstimate(form, form._sqItems).catch(() => {});
    }
  }
  // Chọn phim để dò quảng cáo (ids bỏ trống → danh sách tất cả phim, gom theo bộ)
  // Model dò quảng cáo (nhớ lần trước): "" = Workers AI (miễn phí); Claude / ChatGPT / Gemini cần khoá — model không còn dùng được thì về Workers AI
  const adEng = () => { const id = squeezePref().adEngine, e = aiEng?.engines?.find((x) => x.id === id); return e && e.needs && aiEng[e.needs] ? id : null; };
  async function adScanDialog(ids) {
    if (!aiEng) await loadSettings().catch(() => {});
    const all = (ids ? ids.map((id) => videos.find((v) => v.id === id)) : videos.slice()).filter((v) => v && v.storage !== "link");
    // Tập đã xoá quảng cáo không hiện ở đây (bỏ đánh dấu trong Công cụ → Đã xoá quảng cáo nếu muốn dò lại)
    const vids = all.filter((v) => !v.adClean);
    if (ids && all.length && !vids.length) { F().toast(`${all.length > 1 ? "Các tập này" : "Tập này"} đã xoá quảng cáo — muốn dò lại thì bỏ đánh dấu ở Công cụ → Đã xoá quảng cáo`); return; }
    const cur = adEng() || "";
    const vis = (aiEng?.engines || []).filter((e) => e.needs); // Workers AI chỉ có model nhìn ảnh riêng → gộp chung một lựa chọn
    const pref = squeezePref(), words = Array.isArray(pref.adKeywords) ? pref.adKeywords : [];
    const GAMB = (await import(new URL("js/adcut.js", document.baseURI).href)).GAMBLING;
    F().openModal(`
      <form class="form-pad" id="adscan-form">
        <h2>Dò quảng cáo trong phim</h2>
        <p class="muted">Xem khung hình khắp phim (kỹ hơn ở đầu và cuối phim) để tìm đoạn quảng cáo bị chèn vào — web cờ bạc, nhà cái, casino,
          game bài… Dò xong bạn xem lại từng đoạn rồi mới cắt.</p>
        ${vids.length ? squeezePickHtml(vids, { all: true }) : `<p class="empty">Chưa có phim nào dò được.</p>`}
        <div class="seg ad-modes">
          <label><input type="radio" name="mode" value="keyword"${pref.adMode === "deep" || pref.adMode === "visual" ? "" : " checked"} /><b>${F().icon("search")} Theo từ khoá</b></label>
          <label><input type="radio" name="mode" value="visual"${pref.adMode === "visual" ? " checked" : ""} /><b>${F().icon("image")} Bằng hình</b></label>
          <label><input type="radio" name="mode" value="deep"${pref.adMode === "deep" ? " checked" : ""} /><b>${F().icon("spark")} AI xem khung</b></label>
        </div>
        <p class="muted small ad-vis"${pref.adMode === "visual" ? "" : " hidden"}>Chỉ so hình với các mẫu quảng cáo đã học (bên dưới) — không đọc chữ nên
          <b>nhanh gấp nhiều lần</b>, hợp để dò cả bộ phim khi quảng cáo lặp lại giống nhau. Quảng cáo mới (chưa có mẫu) sẽ không bắt được.</p>
        <div class="ad-kw"${pref.adMode === "deep" ? " hidden" : ""}>
          <div class="ad-kw-only"${pref.adMode === "visual" ? " hidden" : ""}>
          <label class="field"><span>Từ khoá riêng của bạn</span>
            <textarea name="keywords" rows="3" placeholder="9922.com&#10;nạp tiền">${esc(words.join("\n"))}</textarea>
            <small class="muted">Mỗi dòng một từ khoá — thường là tên miền / tên nhà cái hiện trên quảng cáo. Máy đọc chữ trên khung hình
              ngay trong trình duyệt (miễn phí, không tốn lượt AI), đọc nhầm 1–2 ký tự vẫn nhận ra. Lần đầu tải bộ đọc chữ ~7 MB.</small></label>
          <label class="switch-row ad-auto"><span><b>Dùng danh sách cờ bạc có sẵn</b><small class="muted">${GAMB.brands.length} tên nhà cái hay chèn vào phim
            (New88, Jun88, Hi88, F8bet, 789bet, Kubet, 8xbet…) + ${GAMB.words.length} cụm từ chung (nạp đầu, nổ hũ, tài xỉu… — chỉ báo để duyệt).
            <a href="#" data-ad-preset>Xem danh sách</a></small></span>
            <input type="checkbox" name="preset" ${pref.adPreset === false ? "" : "checked"} /><span class="switch"></span></label>
          <p class="muted small ad-preset-list" hidden><b>Tên nhà cái:</b> ${GAMB.brands.map(esc).join(", ")}<br><b>Cụm từ chung:</b> ${GAMB.words.map(esc).join(", ")}</p>
          <label class="switch-row ad-auto"><span><b>Bắt cả tên miền lạ</b><small class="muted">Chữ dạng tên miền (abc88.com, xyz.vip…) không có trong danh sách
            cũng được báo — để bạn duyệt, không tự cắt.</small></span>
            <input type="checkbox" name="domains" ${pref.adDomains ? "checked" : ""} /><span class="switch"></span></label>
          </div>
          <details class="ad-tpls"${pref.adMode === "visual" ? " open" : ""}><summary>${F().icon("image")} Mẫu quảng cáo đã học (<span data-tpl-n>…</span>)</summary>
            <p class="muted small">Máy nhớ hình ảnh của quảng cáo khi dò thấy (≥ 15 giây có từ khoá) và mỗi khi bạn bấm <b>Cắt</b> / <b>Bỏ qua khi phát</b>
              một đoạn (kể cả đoạn tự chọn, quảng cáo không có chữ). Tập sau có quảng cáo giống hệt sẽ được nhận ra <b>bằng hình</b> và cắt đúng độ dài.
              Mẫu dùng chung mọi máy của quản trị viên.</p>
            <div data-tpl-list></div></details>
        </div>
        <div class="ad-deep"${pref.adMode === "deep" ? "" : " hidden"}>
          <p class="muted small">AI xem khung hình khắp phim, bắt được quảng cáo chưa biết tên — nhưng tốn nhiều lượt AI (gói miễn phí ~10.000 neuron/ngày).</p>
          <label class="field ad-eng"><span>${F().icon("spark")} Model AI xem khung hình</span>
            <select name="adEngine" class="select">
              <option value=""${cur ? "" : " selected"}>Workers AI · miễn phí (Llama Vision)</option>
              ${vis.map((e) => { const off = !aiEng[e.needs]; return `<option value="${e.id}"${e.id === cur ? " selected" : ""}${off ? " disabled" : ""}>${esc(e.label.split(" · ")[0])}${off ? " — cần khoá" : e.paid ? " · trả phí" : " · miễn phí có giới hạn"}</option>`; }).join("")}
            </select>
            <small class="muted">Claude / ChatGPT / Gemini đọc chữ quảng cáo trên hình chính xác hơn, ít nhận nhầm; Workers AI miễn phí nhưng giới hạn lượt / ngày.</small></label>
        </div>
        <label class="switch-row ad-auto"><span><b>Tự cắt liên tục</b><small class="muted">Dò xong tập nào tự cắt luôn đoạn chắc chắn rồi sang tập sau.
          Đoạn có thể nhầm vẫn chờ bạn duyệt. Bản gốc được giữ ${7} ngày để xem lại đoạn đã cắt và khôi phục nếu cắt nhầm.</small></span>
          <input type="checkbox" name="auto" ${squeezePref().adAuto === false ? "" : "checked"} /><span class="switch"></span></label>
        <p class="muted small">Mất khoảng 1–3 phút mỗi tập 1 giờ (tuỳ mạng). Giữ trang mở trong lúc dò.</p>
        <p class="form-error" id="adscan-error"></p>
        <div class="btns">${vids.length ? `<button class="btn btn-red btn-sm">${F().icon("search")} Dò</button>` : ""}
          <button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
      </form>`, { narrow: true });
    const form = document.getElementById("adscan-form");
    if (form && vids.length) syncSqueezePick(form);
    paintAdTpls(form);
    form?.querySelector("[data-ad-preset]")?.addEventListener("click", (e) => { e.preventDefault(); const l = form.querySelector(".ad-preset-list"); l.hidden = !l.hidden; });
    form?.addEventListener("change", (e) => {
      if (e.target.name === "preset") form.querySelector(".ad-preset-list").hidden ||= !e.target.checked;
      if (e.target.name !== "mode") return;
      const m = e.target.value;
      form.querySelector(".ad-kw").hidden = m === "deep";
      form.querySelector(".ad-kw-only").hidden = m === "visual";
      form.querySelector(".ad-vis").hidden = m !== "visual";
      form.querySelector(".ad-deep").hidden = m !== "deep";
      if (m === "visual") form.querySelector(".ad-tpls").open = true;
    });
  }
  // Kiểm tra định dạng (mở từ Quản trị): chọn phim / tập rồi mới đọc định dạng
  function probePickDialog() {
    const vids = videos.filter((v) => v.storage !== "link" && !v.hqOf && !v.adult);
    F().openModal(`
      <form class="form-pad" id="probe-pick-form">
        <h2>${F().icon("search")} Kiểm tra định dạng phim</h2>
        <p class="muted small">Chọn phim / tập để xem định dạng và máy nào phát được (trình duyệt Switch, ứng dụng Android / LineageOS).</p>
        ${vids.length ? squeezePickHtml(vids, { checked: () => false }) : `<p class="empty">Chưa có phim nào.</p>`}
        <div class="btns">${vids.length ? `<button class="btn btn-red btn-sm">${F().icon("search")} Kiểm tra</button>` : ""}
          <button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
      </form>`, { narrow: true });
    const form = document.getElementById("probe-pick-form");
    if (form && vids.length) syncSqueezePick(form);
  }
  // Mục "Đã xoá quảng cáo": tick = tập đã sạch quảng cáo (tự tick khi cắt quảng cáo, bỏ khi khôi phục bản gốc) → không hiện trong Dò quảng cáo
  function adCleanDialog() {
    const vids = videos.filter((v) => v.storage !== "link" && !v.hqOf && !v.adult);
    F().openModal(`
      <form class="form-pad" id="adclean-form">
        <h2>${F().icon("check")} Đã xoá quảng cáo</h2>
        <p class="muted small">Tập được tick là đã sạch quảng cáo — <b>không hiện trong Dò quảng cáo</b> nữa. Cắt quảng cáo xong tập tự được tick;
          khôi phục bản gốc thì tự bỏ tick. Tick thêm tập không có quảng cáo để khỏi dò lại, bỏ tick để dò lại.</p>
        ${vids.length ? squeezePickHtml(vids, { checked: (v) => !!v.adClean }) : `<p class="empty">Chưa có phim nào.</p>`}
        <div class="btns">${vids.length ? `<button class="btn btn-red btn-sm">${F().icon("check")} Lưu</button>` : ""}
          <button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
      </form>`, { narrow: true });
    const form = document.getElementById("adclean-form");
    if (form && vids.length) syncSqueezePick(form);
  }
  function afterAdStart(n) {
    F().toast(n ? `Đang dò quảng cáo ${n} phim — xem tiến độ ở Phim của tôi (giữ trang mở)` : "Không có phim nào dò được (phim liên kết ngoài hoặc đang dò)", { error: !n });
    if (n && !location.hash.startsWith("#/mine")) location.hash = "#/mine"; else F().rerender();
  }
  function startSqueeze(ids, squeeze) {
    for (const id of ids) {
      const v = videos.find((x) => x.id === id);
      if (!v || queue.some((j) => j.parent === id)) continue;
      queue.push({
        key: Math.random().toString(36).slice(2), file: { name: v.title + ".mp4", size: v.size || 0 }, pct: 0, state: "Chờ nén…",
        single: true, squeeze, parent: id, title: v.title, src: { url: new URL(v.video, location.href).href, size: v.size || 0 },
        probe: { thumb: null, duration: v.duration || null, height: v.res || null },
      });
    }
    paintUploads();
    pump();
  }

  // Bản riêng cho trình duyệt Switch: nén 720p (MP4 · H.264 · AAC, mục lục ở đầu) rồi gắn kèm phim — phim gốc giữ nguyên cho máy khác
  function startNx(ids) {
    let n = 0;
    for (const id of ids) {
      const v = videos.find((x) => x.id === id);
      if (!v || v.storage === "link" || queue.some((j) => j.nxOf === id)) continue;
      n++;
      queue.push({
        key: Math.random().toString(36).slice(2), file: { name: v.title + ".mp4", size: v.size || 0 }, pct: 0, state: "Chờ nén bản Switch…",
        single: true, squeeze: { preset: "lite", force: true, mode: "nx" }, nxOf: id, title: v.series ? `${v.series} · Tập ${v.episode ?? "?"}` : v.title,
        src: { url: new URL(v.video, location.href).href, size: v.size || 0 },
        probe: { thumb: null, duration: v.duration || null, height: v.res || null },
      });
    }
    F().toast(n ? `Đang tạo bản Switch 720p cho ${n} phim — xem tiến độ ở Phim của tôi (giữ trang mở)` : "Không có phim nào tạo được bản Switch", { error: !n });
    paintUploads();
    pump();
    if (n && !location.hash.startsWith("#/mine")) location.hash = "#/mine";
  }

  function userForm() {
    F().openModal(`
      <form class="form-pad" id="user-form">
        <h2>Thêm tài khoản</h2>
        <label class="field"><span>Tên đăng nhập</span>
          <input name="username" required minlength="2" maxlength="32" pattern="[a-zA-Z0-9._\\-]+" autocapitalize="none" placeholder="vd: me, bo, be-na" />
          <small>Chữ không dấu, số, dấu . _ - (2–32 ký tự)</small></label>
        <label class="field"><span>Mật khẩu</span><input name="password" type="text" required minlength="6" autocomplete="new-password" /></label>
        <label class="field"><span>Quyền</span>
          <select name="role" class="select" style="width:100%">
            <option value="viewer">Thành Viên — xem phim, không sửa được gì</option>
            <option value="admin">Quản Trị Viên — toàn quyền</option>
          </select></label>
        <p class="form-error" id="user-error"></p>
        <div class="btns"><button class="btn btn-red btn-sm">Tạo tài khoản</button>
          <button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
      </form>`, { narrow: true });
  }

  function passwordForm() {
    F().openModal(`
      <form class="form-pad" id="password-form">
        <h2>Đổi mật khẩu</h2>
        <label class="field"><span>Mật khẩu hiện tại</span><input name="current" type="password" required autocomplete="current-password" /></label>
        <label class="field"><span>Mật khẩu mới</span><input name="next" type="password" required minlength="6" autocomplete="new-password" /></label>
        <label class="field"><span>Nhập lại mật khẩu mới</span><input name="again" type="password" required minlength="6" autocomplete="new-password" /></label>
        <p class="form-error" id="password-error"></p>
        <div class="btns"><button class="btn btn-red btn-sm">Đổi mật khẩu</button>
          <button type="button" class="btn btn-gray btn-sm" data-close>Huỷ</button></div>
      </form>`, { narrow: true });
  }

  async function logout() {
    await post("/api/logout").catch(() => {});
    if (status) { status.authed = false; status.user = null; }
    videos = []; storages = null; bootProfiles = null;
    if (guestMode()) await loadVideos();
    updateChrome();
    emit();
    location.hash = "#/";
  }

  init();
  // Nhận lại lượt tải dưới nền TRƯỚC khi đọc "phim tải dở" — không thì phim đang tải bị đếm nhầm là tải dở
  readyPromise.then(async () => { if (status?.authed && canEdit()) { await restoreBackground(); await loadPending(); emit(); } });
  return {
    movies: () => (canSee() ? library() : []),
    episodes: () => (canSee() ? library().flatMap((m) => (m.show ? m.episodes : [])) : []),
    guest: guestMode,
    async renderLoginPage(app, next) {
      if (!ready) await readyPromise;
      if (status?.authed) { location.replace(next && next.startsWith("#/") ? next : "#/"); return; }
      if (!status) return messagePage(app, "Đăng nhập", "Tính năng này cần chạy Net & Chill trên Cloudflare Workers.");
      let m = null;
      try { m = next && F().byId(decodeURIComponent((next.match(/^#\/(?:watch|title)\/(.+)$/) || [])[1] || "")); } catch {}
      renderLogin(app, next, m ? `Đăng nhập để xem “${m.label || m.title}”.` : "");
    },
    parseName,
    isReady: () => ready,
    authed: () => !!status?.authed,
    online: () => !!status,
    unreachable: () => !status && unreachable,
    retry: () => { ready = false; return init().then(() => F().rerender()); },
    canEdit,
    user: () => status?.user || null,
    // Hồ sơ gửi kèm lúc mở trang (dùng một lần)
    takeProfiles: () => { const p = bootProfiles; bootProfiles = null; return p; },
    chillx: () => !!status?.authed && !!status?.user?.chillx,
    call: api, send: post, renderSubs,
    // Tải lại danh sách phim (vd tập vừa tới giờ công chiếu)
    async refresh() { await loadVideos(); emit(); },
    // Đọc lại thông tin tài khoản (sau khi thanh toán / nhập mã ChillX)
    async refreshMe() {
      const me = await api("/api/me");
      if (status) status.user = me;
      emit();
      return me;
    },
    // Thành viên gửi (on = true) hoặc huỷ yêu cầu nâng cấp ChillX
    async chillxRequest(on) {
      const r = await api("/api/account/chillx", { method: on ? "POST" : "DELETE" });
      if (status?.user) status.user.chillxReq = r.chillxReq;
    },
    renderUsers, prefetchUsers, renderPremiere,
    accReqCount: async () => (await api("/api/acc-requests")).filter((r) => r.status === "pending").length, // số đỏ ở thẻ Tài khoản (Quản trị)
    async setIntro(name, t) { await setIntro(name, t); await afterChange(t ? `Đã đặt mốc mở đầu ${fmtClock(t)}` : "Đã bỏ mốc mở đầu"); },
    whenReady: () => readyPromise,
    renderMine, renderSettings, renderReports, crashUnseen, renderNew, manageHtml, addEpisodesBtn, logout, renderCheck,
    // Số liệu cho trang Quản trị → Quảng cáo & bản Switch
    adTools: () => ({ adClean: videos.filter((v) => v.adClean).length, nxNeed: videos.filter((v) => v.nxNeed && v.lite).length,
      nx: videos.filter((v) => v.lite).length, backups: videos.filter((v) => v.backup).length, canSqueeze: canSqueeze(),
      cutsNote: cutsNote(videos.filter((v) => v.backup).length, videos.filter((v) => v.backup && !v.backup.ok).length) }),
    busy: () => queue.some((j) => !j.error && !j.bg),
    // Việc cần làm của quản trị viên (cho chuông thông báo): phim tải dở, tập thiếu / lỗi đã biết
    alerts: () => (canEdit() ? {
      // Bỏ qua phim vừa bắt đầu tải (< 20 phút): có thể đang tải ở thiết bị khác
      pending: pending.filter((p) => !queue.some((j) => (j.resume?.uploadId || j.start?.uploadId) === p.uploadId) && Date.now() - p.created > 20 * 60_000).length,
      bad: checkIssues().reduce((n, g) => n + g.items.filter((i) => i.sev === "bad").length, 0),
    } : { pending: 0, bad: 0 }),
    // Đổi ảnh một tập bằng ảnh chọn từ máy
    async setEpisodeThumb(cloudId, file) {
      await uploadCover(cloudId, file);
      await afterChange("Đã đổi ảnh tập phim");
    },
    // Tự lấy một khung hình trong phim làm ảnh (mặc định ở 20% thời lượng).
    async autoThumb(movie, { at = 0.2, quiet = false } = {}) {
      const v = document.createElement("video");
      v.muted = true; v.preload = "auto"; v.playsInline = true; v.src = movie.video;
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Tải phim quá lâu, thử lại sau")), 30000);
        v.onloadedmetadata = () => { v.currentTime = Math.min(Math.max(1, (v.duration || 10) * at), (v.duration || 10) - 0.5); };
        v.onseeked = () => { clearTimeout(timer); resolve(); };
        v.onerror = () => { clearTimeout(timer); reject(new Error("Trình duyệt không đọc được phim này")); };
      });
      try { await uploadCover(movie.cloudId, v); }
      catch (err) { throw err.name === "SecurityError" ? new Error("Phim thêm bằng liên kết ngoài không lấy ảnh được") : err; }
      finally { v.removeAttribute("src"); v.load(); }
      if (!quiet) await afterChange("Đã lấy ảnh từ phim");
    },
    reload: () => afterChange(),
    resync,
    lookup: lookupDialog,
    // Chụp khung hình đang xem làm ảnh bìa của phim / tập (và của cả bộ nếu muốn).
    async captureCover(movie, videoEl, { forSeries = false } = {}) {
      if (forSeries && movie.series) await uploadSeriesCover(movie.series, videoEl);
      else await uploadCover(movie.cloudId, videoEl);
      await afterChange(forSeries ? "Đã đặt ảnh bìa cho cả bộ phim" : "Đã đặt ảnh bìa");
    },
  };
})();
