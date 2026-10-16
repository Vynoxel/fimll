// Service worker của Net & Chill: cho phép cài như ứng dụng và mở được giao diện khi mạng yếu.
// Luôn lấy bản mới từ mạng trước (để cập nhật ngay sau mỗi lần triển khai), chỉ dùng bản lưu khi mất mạng.
// Không bao giờ lưu /api/* và /media/* (dữ liệu riêng tư, phim, đăng nhập).
const CACHE = "netchill-v2";
const SHELL = ["./", "index.html", "css/style.css", "js/config.js", "js/data.js", "js/classics.js", "js/cloud.js", "js/profiles.js", "js/app.js",
  "manifest.webmanifest", "icons/icon-192.png"];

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
