// HHPANDA public catalog/play API proxy.
const BASE = "https://hhpanda.st/wp-json/yan/tv/v1";
const headers = {
  "accept": "application/json",
  "user-agent": "Mozilla/5.0 (compatible; NetChill/1.0)",
  "referer": "https://hhpanda.st/",
};
async function upstream(path, init = {}) {
  const res = await fetch(BASE + path, { ...init, headers: { ...headers, ...(init.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    const e = new Error(data.message || data.error || "HHPANDA trả về lỗi " + res.status);
    e.status = res.status >= 400 && res.status < 500 ? res.status : 502;
    throw e;
  }
  return data;
}
export async function handleHhpanda(request, path, url) {
  try {
    if (request.method === "GET" && path === "/api/hhpanda/catalog") {
      const page = Math.min(100, Math.max(1, Number(url.searchParams.get("page")) || 1));
      return requestJson(await upstream("/catalog?page=" + page));
    }
    if (request.method === "GET" && path === "/api/hhpanda/search") {
      const q = String(url.searchParams.get("q") || "").trim().slice(0, 100);
      if (q.length < 2) return requestJson({ ok: true, items: [] });
      return requestJson(await upstream("/search?q=" + encodeURIComponent(q)));
    }
    if (request.method === "GET" && path === "/api/hhpanda/schedule") return requestJson(await upstream("/schedule"));
    const movie = path.match(/^\/api\/hhpanda\/movie\/([0-9]{1,10})$/);
    if (request.method === "GET" && movie) return requestJson(await upstream("/movie/" + movie[1]));
    if (request.method === "POST" && path === "/api/hhpanda/play") {
      let body = {};
      try { body = await request.json(); } catch {}
      const postId = Number(body.postId), epSlug = String(body.epSlug || "").slice(0, 100);
      const server = Number(body.server) || 1;
      if (!Number.isSafeInteger(postId) || postId <= 0 || !/^[a-zA-Z0-9_-]+$/.test(epSlug) || !Number.isInteger(server) || server < 1 || server > 20) {
        return requestJson({ ok: false, message: "Thông tin tập phim hoặc server không hợp lệ" }, 400);
      }
      return requestJson(await upstream("/play", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ postId, epSlug, server }) }));
    }
    return requestJson({ error: "Không tìm thấy API HHPANDA" }, 404);
  } catch (e) {
    return requestJson({ error: e?.message || "Không kết nối được HHPANDA" }, e?.status || 502);
  }
}
function requestJson(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}
