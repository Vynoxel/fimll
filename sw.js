// Service worker của Net & Chill: cho phép cài như ứng dụng và mở được giao diện khi mạng yếu.
// Luôn lấy bản mới từ mạng trước (để cập nhật ngay sau mỗi lần triển khai), chỉ dùng bản lưu khi mất mạng.
// Không bao giờ lưu /api/* và /media/* (dữ liệu riêng tư, phim, đăng nhập).
const CACHE = "netchill-v25";
const SHELL = ["./", "index.html", "css/style.css", "js/config.js", "js/cloud.js", "js/profiles.js", "js/explore.js", "js/app.js",
  "manifest.webmanifest", "icons/icon-192.png", "icons/logo-header.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/media/")) return;
  if (e.request.headers.has("range")) return;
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
