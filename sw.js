// Service worker của Net & Chill: cho phép cài như ứng dụng và mở giao diện tức thì.
// Khung giao diện (SHELL) lấy ngay từ bản lưu trên máy — mỗi lần triển khai đổi CACHE nên trình duyệt cài bản mới,
// trang tự tải lại để dùng bản mới. File khác: lấy từ mạng trước, mất mạng thì dùng bản lưu.
// Không bao giờ lưu /api/* và /media/* (dữ liệu riêng tư, phim, đăng nhập).
const CACHE = "netchill-v254";
const SHELL = ["./", "index.html", "css/style.css", "js/config.js", "js/storage-logos.js", "js/cloud.js", "js/profiles.js", "js/explore.js", "js/hhpanda.js", "js/app.js",
  "manifest.webmanifest", "icons/icon-192.png", "icons/logo-header.png"];

const SHELL_PATHS = new Set(SHELL.map((u) => new URL(u, self.registration.scope).pathname));

self.addEventListener("install", (e) => {
  // cache: "reload" — luôn lấy bản mới nhất từ máy chủ, không lấy bản cũ trong bộ nhớ đệm HTTP của trình duyệt
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// ---------- Giải mã phim khi phát ----------
// Thẻ <video> xin /media/<id>/video → service worker lấy /media/<id>/enc (máy chủ mã hoá AES-CTR theo phiên + phim),
// giải mã rồi trả lại như file thường (206 + Content-Range) → tua, đổi chất lượng… như cũ. Bộ tải bắt đường truyền chỉ thấy dữ liệu mã hoá.
const ENC_PIECE = 2 * 1024 * 1024;
const keys = new Map(); // id → Promise<{ key, nonce, tag }>
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function keyFor(id, fresh = false) {
  if (fresh) keys.delete(id);
  if (!keys.has(id)) {
    keys.set(id, fetch(`/api/account/play-key?id=${id}`, { credentials: "same-origin", cache: "no-store" })
      .then((r) => { if (!r.ok) throw new Error("key " + r.status); return r.json(); })
      .then(async (j) => ({ key: await crypto.subtle.importKey("raw", unb64(j.k), "AES-CTR", false, ["decrypt"]), nonce: unb64(j.n), tag: j.t }))
      .catch((err) => { keys.delete(id); throw err; }));
  }
  return keys.get(id);
}
// Tiết kiệm dữ liệu: trang báo chỗ đang xem (postMessage) → chỉ cho tải trước ~90 giây phim; đoạn xa hơn chờ tới khi xem gần tới
// (Chrome tự tải trước rất nhiều — xem 5 phút rồi thoát vẫn mất cả trăm MB). Đầu / cuối file (mục lục) và lúc chưa phát thì không chặn.
const AHEAD = 90, TAIL = 16 * 1024 * 1024;
const watchPos = new Map(); // id → { t, d, saver, at }
const totals = new Map();   // id → tổng dung lượng file
self.addEventListener("message", (e) => {
  const m = e.data;
  if (m?.type === "pos" && /^[a-z0-9]{12}$/.test(m.id)) watchPos.set(m.id, { t: +m.t || 0, d: +m.d || 0, saver: !!m.saver, at: Date.now() });
});
// Đoạn đang xa chỗ xem (chế độ tiết kiệm dữ liệu) → chưa tải
function heldBack(id, start) {
  const p = watchPos.get(id), total = totals.get(id);
  if (!p?.saver || !total || !p.d || p.t <= 0 || Date.now() - p.at > 20_000 || start >= total - TAIL) return false;
  return start > total * Math.min(1, (p.t + AHEAD) / p.d);
}
async function holdAhead(id, start) {
  for (let waited = 0; waited < 180 && heldBack(id, start); waited++) await new Promise((r) => setTimeout(r, 1000));
}
// Giải mã AES-CTR theo luồng (khối ~64 KB, bội số 16 byte): video nhận byte đầu ngay, không chờ đủ cả đoạn; bỏ skip byte đầu (căn 16 byte)
function ctrDecrypt(key, nonce, offset, skip) {
  let buf = new Uint8Array(0), pos = offset;
  const run = async (data, ctl) => {
    const counter = new Uint8Array(16);
    counter.set(nonce, 0);
    new DataView(counter.buffer).setBigUint64(8, BigInt(Math.floor(pos / 16)));
    let out = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CTR", counter, length: 64 }, key, data));
    pos += data.length;
    if (skip) { const k = Math.min(skip, out.length); out = out.subarray(k); skip -= k; }
    if (out.length) ctl.enqueue(out);
  };
  return new TransformStream({
    async transform(chunk, ctl) {
      const next = new Uint8Array(buf.length + chunk.length);
      next.set(buf); next.set(chunk, buf.length); buf = next;
      if (buf.length < 65536) return;
      const n = buf.length - (buf.length % 16);
      await run(buf.subarray(0, n), ctl);
      buf = buf.slice(n);
    },
    async flush(ctl) { if (buf.length) await run(buf, ctl); },
  });
}
// Mở một đoạn (tối đa 2 MB) từ start: trả { start, end, total, type, body: luồng đã giải mã } hoặc Response lỗi
async function openPiece(id, search, start, endReq) {
  const end = Math.min(endReq ?? Infinity, start + ENC_PIECE - 1);
  const from = start - (start % 16);
  const get = () => fetch(`/media/${id}/enc${search}`, { credentials: "same-origin", cache: "no-store", headers: { range: `bytes=${from}-${end}`, "x-fimll-sw": "1" } });
  let res = await get();
  if (res.status === 416) return new Response(null, { status: 416, headers: { "content-range": res.headers.get("content-range") || "bytes */*" } });
  if (!res.ok) return new Response(null, { status: res.status === 403 ? 403 : 502 });
  let k = await keyFor(id);
  if (res.headers.get("x-key-tag") && res.headers.get("x-key-tag") !== k.tag) { // vừa đăng nhập lại → khoá mới
    k = await keyFor(id, true);
    if (res.headers.get("x-key-tag") !== k.tag) { res = await get(); if (!res.ok) return new Response(null, { status: 502 }); }
  }
  const cr = /bytes (\d+)-(\d+)\/(\d+|\*)/.exec(res.headers.get("content-range") || "");
  if (!cr) { // nguồn lưu không trả theo đoạn → giải mã cả file một lần như trước
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CTR", counter: (() => { const c = new Uint8Array(16); c.set(k.nonce, 0); return c; })(), length: 64 }, k.key, await res.arrayBuffer()));
    return { start: 0, end: plain.length - 1, total: String(plain.length), type: res.headers.get("x-media-type"), body: plain };
  }
  const got = Number(cr[1]);
  if (cr[3] !== "*") totals.set(id, Number(cr[3]));
  return { start, end: Number(cr[2]), total: cr[3], type: res.headers.get("x-media-type"), body: res.body.pipeThrough(ctrDecrypt(k.key, k.nonce, got, start - got)) };
}
// Tải trước 2 đoạn kế tiếp trong lúc video đang xem đoạn hiện tại → không phải chờ một lượt đi về máy chủ ở mỗi đoạn
const ahead = new Map(); // `${id}${search}|${start}` → { at, p: Promise<piece với body là Uint8Array> }
function prefetch(id, search, start) {
  const total = totals.get(id);
  if (!total || start >= total || heldBack(id, start)) return;
  const key = `${id}${search}|${start}`;
  if (ahead.has(key)) return;
  for (const [k, v] of ahead) if (Date.now() - v.at > 60_000) ahead.delete(k);
  while (ahead.size >= 4) ahead.delete(ahead.keys().next().value);
  const p = openPiece(id, search, start).then(async (x) => (x instanceof Response ? null : { ...x, body: x.body instanceof Uint8Array ? x.body : new Uint8Array(await new Response(x.body).arrayBuffer()) }))
    .catch(() => null);
  ahead.set(key, { at: Date.now(), p });
}
async function encMedia(request, id, search) {
  const m = /bytes=(\d+)-(\d*)/.exec(request.headers.get("range") || "bytes=0-");
  const start = Number(m[1]), endReq = m[2] ? Number(m[2]) : null;
  await holdAhead(id, start);
  let piece = null;
  const key = `${id}${search}|${start}`;
  if (endReq == null && ahead.has(key)) { piece = await ahead.get(key).p; ahead.delete(key); }
  if (!piece) piece = await openPiece(id, search, start, endReq);
  if (piece instanceof Response) return piece;
  if (endReq == null) { prefetch(id, search, piece.end + 1); prefetch(id, search, piece.end + 1 + ENC_PIECE); }
  return new Response(piece.body, { status: 206, headers: {
    "content-type": piece.type || "video/mp4", "accept-ranges": "bytes",
    "content-range": `bytes ${piece.start}-${piece.end}/${piece.total}`, "content-length": String(piece.end - piece.start + 1), "cache-control": "no-store",
  } });
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // Trang hỏi: service worker này có giải mã phim không?
  if (url.pathname === "/__sw/enc") { e.respondWith(new Response("ok", { headers: { "x-sw-enc": "1", "cache-control": "no-store" } })); return; }
  const mv = /^\/media\/([a-z0-9]{12})\/video$/.exec(url.pathname);
  if (mv && (e.request.destination === "video" || e.request.destination === "audio") && !url.searchParams.has("plain")) {
    e.respondWith(encMedia(e.request, mv[1], url.search).catch(() => new Response(null, { status: 502 })));
    return;
  }
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/media/")) return;
  if (e.request.headers.has("range")) return;
  if (url.pathname.includes("/vendor/tesseract")) return; // bộ đọc chữ (~8 MB) tự lưu riêng — khỏi chép thêm vào bộ nhớ đệm
  const shell = SHELL_PATHS.has(url.pathname) && !url.search;
  if (shell) {
    e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(e.request, { ignoreSearch: true }))
      || fetch(e.request).then((res) => { if (res.ok && res.type === "basic") c.put(e.request, res.clone()); return res; })));
    return;
  }
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match("index.html"))),
  );
});

// ---------- Thông báo đẩy (tập mới / phim tới giờ công chiếu) ----------
// Máy chủ gửi thông báo rỗng → hỏi tin mới nhất dành cho tài khoản này rồi hiện.
self.addEventListener("push", (e) => {
  e.waitUntil((async () => {
    let n = { title: "Net & Chill", body: "Có phim mới — mở để xem", url: "#/" };
    try {
      const r = await fetch("/api/account/push/latest", { credentials: "same-origin", cache: "no-store" });
      if (r.ok) n = await r.json();
    } catch {}
    await self.registration.showNotification(n.title, {
      body: n.body, icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: n.tag || "netchill", renotify: true, data: { url: n.url || "#/" },
    });
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "#/", self.registration.scope).href;
  e.waitUntil((async () => {
    for (const c of await self.clients.matchAll({ type: "window", includeUncontrolled: true })) {
      if (new URL(c.url).origin === location.origin && "focus" in c) { await c.focus(); c.navigate?.(url); return; }
    }
    await self.clients.openWindow(url);
  })());
});

// ---------- Tải phim lên dưới nền (Background Fetch) ----------
// Trình duyệt tự gửi các phần của phim kể cả khi trang đã đóng; xong hết thì service worker báo máy chủ hoàn tất.
async function finishUpload(e, ok) {
  const uploadId = e.registration.id.split("-")[1];
  let done = false, id = null, error = "";
  if (ok) {
    try {
      const res = await fetch(`/api/upload/${uploadId}/complete`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: "{}",
      });
      const data = await res.json().catch(() => ({}));
      done = res.ok; id = data.id || null; error = data.error || "";
    } catch (err) { error = err.message; }
  } else {
    // Ghi lại lỗi cụ thể của các phần hỏng (mã HTTP) để trang hiện và tự tải tiếp
    error = e.registration.failureReason || "mất kết nối";
    try {
      const bad = [];
      for (const rec of await e.registration.matchAll()) {
        const res = await rec.responseReady.catch(() => null);
        if (!res || !res.ok) {
          const n = new URL(rec.request.url).searchParams.get("n");
          const msg = res ? (await res.json().catch(() => ({}))).error || "" : "";
          bad.push(`phần ${n}: ${res ? res.status : "mất kết nối"}${msg ? " " + msg : ""}`);
        }
      }
      if (bad.length) error = bad.slice(0, 3).join("; ") + (bad.length > 3 ? ` (+${bad.length - 3})` : "");
    } catch {}
  }
  await e.updateUI?.({ title: done ? "Đã tải lên xong — phim đã có trên Net & Chill" : "Tải lên chưa xong — mở Net & Chill để tải tiếp" }).catch(() => {});
  for (const c of await self.clients.matchAll({ type: "window" })) c.postMessage({ type: "bg-upload", uploadId, ok: done, id, error });
}
self.addEventListener("backgroundfetchsuccess", (e) => {
  if (e.registration.id.startsWith("up-")) e.waitUntil(finishUpload(e, true));
});
self.addEventListener("backgroundfetchfail", (e) => {
  if (e.registration.id.startsWith("up-")) e.waitUntil(finishUpload(e, false));
});
self.addEventListener("backgroundfetchclick", (e) => {
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow("./#/mine"))));
});
