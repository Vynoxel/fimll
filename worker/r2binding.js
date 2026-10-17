// Nguồn lưu "Cloudflare R2 (tích hợp)": dùng bucket R2 gắn thẳng vào Worker (binding MEDIA),
// không cần tạo khoá API. Cùng cách đặt tên file với bản đầu tiên (videos/<id>/video.<đuôi>)
// nên phim tải lên từ bản cũ vẫn dùng được.

export const R2B_ID = "r2builtin001";

export function r2binding(env) {
  const bucket = () => {
    if (!env.MEDIA) throw new Error("Worker chưa gắn bucket R2 (binding MEDIA). Xem wrangler.jsonc.");
    return env.MEDIA;
  };
  return {
    kind: "r2b",
    fields: ["limitGb"],
    secrets: [],

    validate() {},

    async test() {
      await bucket().list({ limit: 1 });
      return "R2 tích hợp hoạt động bình thường";
    },

    keyFor(c, id, ext) { return `videos/${id}/video.${ext}`; },

    async start(c, { key, type }) {
      const up = await bucket().createMultipartUpload(key, { httpMetadata: { contentType: type } });
      return { key, uploadId: up.uploadId, parts: [] };
    },

    async part(c, state, { n, body }) {
      const p = await bucket().resumeMultipartUpload(state.key, state.uploadId).uploadPart(n, body);
      return { ...state, parts: [...state.parts.filter((x) => x.n !== n), { n, etag: p.etag }] };
    },

    async complete(c, state) {
      const parts = [...state.parts].sort((a, b) => a.n - b.n).map((p) => ({ partNumber: p.n, etag: p.etag }));
      await bucket().resumeMultipartUpload(state.key, state.uploadId).complete(parts);
      return state.key;
    },

    async abort(c, state) {
      await bucket().resumeMultipartUpload(state.key, state.uploadId).abort().catch(() => {});
    },

    async serve(c, ref, request) {
      const range = request.headers.get("range");
      let obj;
      try { obj = await bucket().get(ref, range ? { range: request.headers } : {}); } catch (e) {
        // Đoạn yêu cầu nằm ngoài file (tua tới cuối…): trả 416 để trình phát tự xin lại đoạn hợp lệ
        if (!range) throw e;
        const head = await bucket().head(ref);
        return new Response(null, { status: 416, headers: { "content-range": `bytes */${head?.size ?? "*"}` } });
      }
      if (!obj) return new Response(null, { status: 404 });
      const headers = new Headers();
      obj.writeHttpMetadata(headers);
      headers.set("etag", obj.httpEtag);
      if (range && obj.range) {
        const start = obj.range.offset ?? obj.size - obj.range.suffix;
        const length = obj.range.length ?? obj.size - start;
        headers.set("content-range", `bytes ${start}-${start + length - 1}/${obj.size}`);
        headers.set("content-length", String(length));
        return new Response(obj.body, { status: 206, headers });
      }
      headers.set("content-length", String(obj.size));
      return new Response(obj.body, { headers });
    },

    async remove(c, ref) {
      // Xoá cả ảnh bìa / phụ đề cũ nằm cùng thư mục videos/<id>/
      const prefix = ref.replace(/[^/]+$/, "");
      const list = await bucket().list({ prefix, limit: 100 });
      const keys = list.objects.map((o) => o.key);
      if (!keys.includes(ref)) keys.push(ref);
      await bucket().delete(keys);
    },
  };
}

// Nhập các phim do bản đầu tiên tải lên (nằm trong bucket nhưng chưa có trong D1).
export async function importLegacy(env, d) {
  const groups = new Map();
  let cursor;
  do {
    const page = await env.MEDIA.list({ prefix: "videos/", cursor, include: ["customMetadata", "httpMetadata"] });
    for (const obj of page.objects) {
      const [, id, file] = obj.key.split("/");
      if (!/^[a-z0-9]{12}$/.test(id || "")) continue;
      if (!groups.has(id)) groups.set(id, { id });
      const g = groups.get(id);
      if (file.startsWith("video.")) g.video = obj;
      else if (file === "thumb.jpg") g.thumb = obj;
      else if (file === "sub.vtt") g.sub = obj;
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);

  let imported = 0;
  for (const g of groups.values()) {
    if (!g.video) continue;
    const exists = await d.prepare("SELECT 1 FROM videos WHERE id = ? OR ref = ?").bind(g.id, g.video.key).first();
    if (exists) continue;
    const meta = g.video.customMetadata || {};
    let title = meta.title || "Phim";
    try { title = decodeURIComponent(title); } catch {}
    const thumb = g.thumb && g.thumb.size < 500_000 ? await (await env.MEDIA.get(g.thumb.key))?.arrayBuffer() : null;
    const subtitle = g.sub ? await (await env.MEDIA.get(g.sub.key))?.text() : null;
    const created = new Date(g.video.uploaded).getTime() || Date.now();
    await d.prepare(`INSERT OR IGNORE INTO videos (id, title, duration, size, type, storage, ref, status, thumb, subtitle, created, updated)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?, ?, ?)`)
      .bind(g.id, title.slice(0, 200), Number(meta.duration) || null, g.video.size,
        g.video.httpMetadata?.contentType || "video/mp4", R2B_ID, g.video.key, thumb ?? null, subtitle ?? null, created, created)
      .run();
    imported++;
  }
  return imported;
}
