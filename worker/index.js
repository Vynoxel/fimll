// Fimll — Cloudflare Worker: đăng nhập, tải phim lên R2 và phát phim (hỗ trợ tua/Range).
// Trang tĩnh (index.html, css, js, images) do Workers Static Assets phục vụ;
// Worker chỉ chạy cho /api/* và /media/* (xem wrangler.jsonc).

const COOKIE = "fimll_auth";
const ID_RE = /^[a-z0-9]{12}$/;
const EXT_RE = /^[a-z0-9]{1,5}$/;
const VIDEO_KEY_RE = /^videos\/[a-z0-9]{12}\/video\.[a-z0-9]{1,5}$/;
const MAX_TITLE = 200;

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
const err = (status, message) => json({ error: message }, status);

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const tokenFor = (env) => sha256("fimll-v1:" + env.FIMLL_PASSWORD);

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function getCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1);
  }
  return null;
}

async function isAuthed(request, env) {
  const token = getCookie(request, COOKIE);
  return !!token && timingSafeEqual(token, await tokenFor(env));
}

const newId = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return [...bytes].map((b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
};

// Chuyển phụ đề .srt sang .vtt (trình duyệt chỉ đọc WebVTT).
function toVtt(text) {
  text = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n").trim();
  if (text.startsWith("WEBVTT")) return text + "\n";
  return "WEBVTT\n\n" + text.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2") + "\n";
}

const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

async function listVideos(env) {
  const groups = new Map();
  let cursor;
  do {
    const page = await env.MEDIA.list({ prefix: "videos/", cursor, include: ["customMetadata", "httpMetadata"] });
    for (const obj of page.objects) {
      const [, id, file] = obj.key.split("/");
      if (!groups.has(id)) groups.set(id, { id });
      const g = groups.get(id);
      if (file.startsWith("video.")) {
        const meta = obj.customMetadata || {};
        Object.assign(g, {
          title: meta.title ? safeDecode(meta.title) : file,
          duration: Number(meta.duration) || null,
          size: obj.size,
          uploaded: obj.uploaded,
          video: `/media/${id}/${file}`,
          type: obj.httpMetadata?.contentType || "",
        });
      } else if (file === "thumb.jpg") g.thumb = `/media/${id}/thumb.jpg?v=${obj.etag}`;
      else if (file === "sub.vtt") g.subtitle = `/media/${id}/sub.vtt?v=${obj.etag}`;
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return [...groups.values()]
    .filter((g) => g.video)
    .sort((a, b) => new Date(b.uploaded) - new Date(a.uploaded));
}

async function serveMedia(request, env, key) {
  const range = request.headers.get("range");
  const obj = await env.MEDIA.get(key, range ? { range: request.headers } : {});
  if (!obj) return err(404, "Không tìm thấy");
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", "private, max-age=3600");
  if (key.endsWith(".vtt")) headers.set("content-type", "text/vtt; charset=utf-8");
  if (range && obj.range) {
    const start = obj.range.offset ?? obj.size - obj.range.suffix;
    const length = obj.range.length ?? obj.size - start;
    headers.set("content-range", `bytes ${start}-${start + length - 1}/${obj.size}`);
    headers.set("content-length", String(length));
    return new Response(request.method === "HEAD" ? null : obj.body, { status: 206, headers });
  }
  headers.set("content-length", String(obj.size));
  return new Response(request.method === "HEAD" ? null : obj.body, { headers });
}

async function handleApi(request, env, url) {
  const path = url.pathname;
  const method = request.method;

  if (path === "/api/status") {
    return json({ enabled: true, configured: !!env.FIMLL_PASSWORD, authed: env.FIMLL_PASSWORD ? await isAuthed(request, env) : false });
  }
  if (!env.FIMLL_PASSWORD) return err(503, "Chưa đặt mật khẩu FIMLL_PASSWORD cho Worker.");

  if (path === "/api/login" && method === "POST") {
    const { password } = await request.json().catch(() => ({}));
    if (typeof password !== "string" || !timingSafeEqual(await sha256("fimll-v1:" + password), await tokenFor(env))) {
      return err(401, "Sai mật khẩu");
    }
    const secure = url.protocol === "https:" ? "; Secure" : "";
    return json({ ok: true }, 200, {
      "set-cookie": `${COOKIE}=${await tokenFor(env)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure}`,
    });
  }
  if (path === "/api/logout" && method === "POST") {
    return json({ ok: true }, 200, { "set-cookie": `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` });
  }

  if (!(await isAuthed(request, env))) return err(401, "Cần đăng nhập");

  if (path === "/api/videos" && method === "GET") return json(await listVideos(env));

  // Tải lên nhiều phần (multipart) để vượt giới hạn 100 MB mỗi request của Workers.
  if (path === "/api/upload/start" && method === "POST") {
    const body = await request.json().catch(() => ({}));
    const title = String(body.title || "").trim().slice(0, MAX_TITLE) || "Không tên";
    const ext = String(body.ext || "").toLowerCase();
    if (!EXT_RE.test(ext)) return err(400, "Đuôi file không hợp lệ");
    const id = newId();
    const key = `videos/${id}/video.${ext}`;
    const upload = await env.MEDIA.createMultipartUpload(key, {
      httpMetadata: { contentType: String(body.type || "application/octet-stream").slice(0, 100) },
      customMetadata: {
        title: encodeURIComponent(title),
        duration: String(Number(body.duration) || ""),
      },
    });
    return json({ id, key, uploadId: upload.uploadId });
  }
  if (path === "/api/upload/part" && method === "PUT") {
    const key = url.searchParams.get("key") || "";
    const uploadId = url.searchParams.get("uploadId") || "";
    const part = Number(url.searchParams.get("part"));
    if (!VIDEO_KEY_RE.test(key) || !uploadId || !(part >= 1 && part <= 10000)) return err(400, "Tham số không hợp lệ");
    const upload = env.MEDIA.resumeMultipartUpload(key, uploadId);
    const uploaded = await upload.uploadPart(part, request.body);
    return json(uploaded);
  }
  if (path === "/api/upload/complete" && method === "POST") {
    const { key, uploadId, parts } = await request.json().catch(() => ({}));
    if (!VIDEO_KEY_RE.test(key || "") || !uploadId || !Array.isArray(parts)) return err(400, "Tham số không hợp lệ");
    await env.MEDIA.resumeMultipartUpload(key, uploadId).complete(parts);
    return json({ ok: true });
  }
  if (path === "/api/upload/abort" && method === "POST") {
    const { key, uploadId } = await request.json().catch(() => ({}));
    if (VIDEO_KEY_RE.test(key || "") && uploadId) {
      await env.MEDIA.resumeMultipartUpload(key, uploadId).abort().catch(() => {});
    }
    return json({ ok: true });
  }

  const m = path.match(/^\/api\/videos\/([a-z0-9]{12})(?:\/(thumb|subtitle|title))?$/);
  if (m && ID_RE.test(m[1])) {
    const [, id, sub] = m;
    const prefix = `videos/${id}/`;
    const exists = await env.MEDIA.list({ prefix, limit: 10 });
    const videoObj = exists.objects.find((o) => o.key.startsWith(prefix + "video."));
    if (!videoObj) return err(404, "Không tìm thấy phim");

    if (!sub && method === "DELETE") {
      await env.MEDIA.delete(exists.objects.map((o) => o.key));
      return json({ ok: true });
    }
    if (sub === "thumb" && method === "PUT") {
      const buf = await request.arrayBuffer();
      if (buf.byteLength > 2_000_000) return err(413, "Ảnh quá lớn");
      await env.MEDIA.put(prefix + "thumb.jpg", buf, { httpMetadata: { contentType: "image/jpeg" } });
      return json({ ok: true });
    }
    if (sub === "subtitle" && method === "PUT") {
      const text = await request.text();
      if (text.length > 5_000_000) return err(413, "Phụ đề quá lớn");
      await env.MEDIA.put(prefix + "sub.vtt", toVtt(text), { httpMetadata: { contentType: "text/vtt; charset=utf-8" } });
      return json({ ok: true });
    }
    if (sub === "subtitle" && method === "DELETE") {
      await env.MEDIA.delete(prefix + "sub.vtt");
      return json({ ok: true });
    }
  }
  return err(404, "Không tìm thấy");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith("/api/")) return await handleApi(request, env, url);
      if (url.pathname.startsWith("/media/")) {
        if (!env.FIMLL_PASSWORD || !(await isAuthed(request, env))) return err(401, "Cần đăng nhập");
        const mm = url.pathname.match(/^\/media\/([a-z0-9]{12})\/(video\.[a-z0-9]{1,5}|thumb\.jpg|sub\.vtt)$/);
        if (!mm) return err(404, "Không tìm thấy");
        return await serveMedia(request, env, `videos/${mm[1]}/${mm[2]}`);
      }
      return env.ASSETS.fetch(request);
    } catch (e) {
      return err(500, "Lỗi máy chủ: " + (e && e.message ? e.message : e));
    }
  },
};
