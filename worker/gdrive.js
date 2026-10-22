// Nguồn lưu Google Drive qua API chính thức (OAuth refresh token, quyền drive.file).
// Tải lên theo phiên "resumable", phát phim qua files.get?alt=media có hỗ trợ Range.

const tokens = new Map(); // clientId+refreshToken -> { token, exp }
const quotas = new Map(); // clientId+refreshToken -> { value, exp }

function urls(env) {
  return {
    token: env.GDRIVE_TOKEN_URL || "https://oauth2.googleapis.com/token",
    api: env.GDRIVE_API_BASE || "https://www.googleapis.com",
  };
}

async function accessToken(c, env) {
  const cacheKey = c.clientId + "|" + c.refreshToken;
  const hit = tokens.get(cacheKey);
  if (hit && hit.exp > Date.now() + 60_000) return hit.token;
  const res = await fetch(urls(env).token, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: c.clientId, client_secret: c.clientSecret,
      refresh_token: c.refreshToken, grant_type: "refresh_token",
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error("Không lấy được quyền truy cập Google: " + (data.error_description || data.error || res.status));
  }
  tokens.set(cacheKey, { token: data.access_token, exp: Date.now() + (data.expires_in || 3600) * 1000 });
  return data.access_token;
}

async function ensureOk(res, what) {
  if (res.ok) return res;
  const data = await res.json().catch(() => ({}));
  throw new Error(`${what} thất bại (${res.status}) ${data.error?.message || ""}`.trim());
}

export function gdrive(env) {
  const { api } = urls(env);
  return {
    kind: "gdrive",
    fields: ["clientId", "clientSecret", "refreshToken", "folderId", "email"],
    secrets: ["clientSecret", "refreshToken"],

    validate(c) {
      for (const f of ["clientId", "clientSecret", "refreshToken"]) if (!c[f]) throw new Error(`Thiếu ${f}`);
    },

    async about(c) {
      const t = await accessToken(c, env);
      const res = await ensureOk(await fetch(`${api}/drive/v3/about?fields=user(emailAddress),storageQuota`, {
        headers: { authorization: "Bearer " + t },
      }), "Kết nối Google Drive");
      return res.json();
    },

    async test(c) {
      const d = await this.about(c);
      const q = d.storageQuota || {};
      const gb = (b) => (Number(b) / 1e9).toFixed(1);
      return `Đã kết nối ${d.user?.emailAddress || "Google Drive"}` +
        (q.limit ? ` — đã dùng ${gb(q.usage)}/${gb(q.limit)} GB` : "");
    },

    // Dung lượng thật của tài khoản Drive (dùng chung với Gmail, Google Photos). Lưu tạm 30 giây.
    async quota(c) {
      const cacheKey = c.clientId + "|" + c.refreshToken;
      const hit = quotas.get(cacheKey);
      if (hit && hit.exp > Date.now()) return hit.value;
      const q = (await this.about(c)).storageQuota || {};
      const value = q.limit ? { limit: Number(q.limit), usage: Number(q.usage) } : null;
      quotas.set(cacheKey, { value, exp: Date.now() + 30_000 });
      return value;
    },

    keyFor(c, id, ext) { return `fimll-${id}.${ext}`; },

    // origin: trang web sẽ tải thẳng lên (Google cho trình duyệt ở đúng origin này PUT vào phiên — CORS)
    async start(c, { key, type, size, origin }) {
      const t = await accessToken(c, env);
      const meta = { name: key, ...(c.folderId ? { parents: [c.folderId] } : {}) };
      const res = await ensureOk(await fetch(`${api}/upload/drive/v3/files?uploadType=resumable&fields=id`, {
        method: "POST",
        headers: {
          authorization: "Bearer " + t,
          "content-type": "application/json; charset=UTF-8",
          "x-upload-content-type": type,
          "x-upload-content-length": String(size),
          ...(origin ? { origin } : {}),
        },
        body: JSON.stringify(meta),
      }), "Bắt đầu tải lên Google Drive");
      const session = res.headers.get("location");
      if (!session) throw new Error("Google Drive không trả về phiên tải lên");
      return { session, size, ...(origin ? { origin } : {}) };
    },

    // Hỏi phiên đã nhận bao nhiêu byte (trình duyệt tải thẳng): { received, fileId? }
    async status(c, state) {
      const res = await fetch(state.session, { method: "PUT", headers: { "content-length": "0", "content-range": `bytes */${state.size}` } });
      if (res.status === 308) {
        const m = (res.headers.get("range") || "").match(/bytes=0-(\d+)/);
        return { received: m ? Number(m[1]) + 1 : 0 };
      }
      if (res.ok) { const data = await res.json().catch(() => ({})); return { received: state.size, fileId: data.id || null }; }
      await ensureOk(res, "Hỏi trạng thái tải lên Google Drive");
    },

    async part(c, state, { offset, body, length }) {
      const res = await fetch(state.session, {
        method: "PUT",
        headers: {
          "content-length": String(length),
          "content-range": `bytes ${offset}-${offset + length - 1}/${state.size}`,
        },
        body,
      });
      if (res.status === 308) return state; // còn phần tiếp theo
      await ensureOk(res, "Tải phần lên Google Drive");
      const data = await res.json();
      return { ...state, fileId: data.id };
    },

    async complete(c, state) {
      if (!state.fileId) throw new Error("Google Drive chưa nhận đủ dữ liệu");
      return state.fileId;
    },

    async abort(c, state) {
      await fetch(state.session, { method: "DELETE" }).catch(() => {});
    },

    async serve(c, ref, request) {
      const t = await accessToken(c, env);
      const headers = { authorization: "Bearer " + t };
      const range = request.headers.get("range");
      if (range) headers.range = range;
      return fetch(`${api}/drive/v3/files/${encodeURIComponent(ref)}?alt=media`, {
        method: request.method === "HEAD" ? "HEAD" : "GET", headers,
      });
    },

    async remove(c, ref) {
      const t = await accessToken(c, env);
      const res = await fetch(`${api}/drive/v3/files/${encodeURIComponent(ref)}`, {
        method: "DELETE", headers: { authorization: "Bearer " + t },
      });
      if (!res.ok && res.status !== 404) await ensureOk(res, "Xoá file trên Google Drive");
    },
  };
}
