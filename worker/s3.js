// Nguồn lưu tương thích S3: Cloudflare R2, Backblaze B2, iDrive e2, Synology C2, Tigris, MinIO, Wasabi…
// Tự ký request AWS Signature V4 bằng Web Crypto, không cần thư viện ngoài.

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256Hex = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", typeof key === "string" ? enc.encode(key) : key,
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, enc.encode(data));
}
export const rfc3986 = (s) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());

export async function signS3({ method, url, accessKeyId, secretAccessKey, region }) {
  const u = new URL(url);
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = amzDate.slice(0, 8);
  const h = { host: u.host, "x-amz-content-sha256": "UNSIGNED-PAYLOAD", "x-amz-date": amzDate };
  const names = Object.keys(h).sort();
  const canonicalHeaders = names.map((n) => `${n}:${h[n]}\n`).join("");
  const canonicalUri = u.pathname.split("/").map((seg) => rfc3986(decodeURIComponent(seg))).join("/");
  const canonicalQuery = [...u.searchParams]
    .map(([k, v]) => [rfc3986(k), rfc3986(v)])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`).join("&");
  const creq = [method, canonicalUri, canonicalQuery, canonicalHeaders, names.join(";"), "UNSIGNED-PAYLOAD"].join("\n");
  const scope = `${date}/${region}/s3/aws4_request`;
  const sts = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256Hex(creq)].join("\n");
  let key = await hmac("AWS4" + secretAccessKey, date);
  key = await hmac(key, region);
  key = await hmac(key, "s3");
  key = await hmac(key, "aws4_request");
  const sig = hex(await hmac(key, sts));
  return {
    "x-amz-content-sha256": h["x-amz-content-sha256"],
    "x-amz-date": amzDate,
    authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${sig}`,
  };
}

const xmlEsc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const xmlTag = (text, tag) => text.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1];

function objectUrl(c, key, query) {
  // style "vhost": bucket nằm trong tên miền (Tigris…); mặc định kiểu đường dẫn (R2, B2, iDrive e2, C2…)
  const ep = c.endpoint.replace(/\/+$/, "");
  const base = c.style === "vhost" ? ep.replace("://", `://${c.bucket}.`) : `${ep}/${rfc3986(c.bucket)}`;
  const path = key ? "/" + key.split("/").map(rfc3986).join("/") : "";
  return base + path + (query ? "?" + new URLSearchParams(query).toString() : "");
}

async function s3fetch(c, method, key, { query, headers = {}, body } = {}) {
  const url = objectUrl(c, key, query);
  const signed = await signS3({
    method, url, accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, region: c.region || "auto",
  });
  return fetch(url, { method, headers: { ...signed, ...headers }, body });
}

async function ensureOk(res, what) {
  if (res.ok) return res;
  const text = await res.text().catch(() => "");
  const code = xmlTag(text, "Code") || "";
  const msg = xmlTag(text, "Message") || "";
  throw new Error(`${what} thất bại (${res.status} ${code}) ${msg}`.trim());
}

// Tạo bucket mới (tự cài nguồn lưu): 200 = tạo xong, 409 BucketAlreadyOwnedByYou = đã có sẵn của mình → coi như xong
export async function createBucket(c) {
  const region = c.region || "auto";
  const body = ["auto", "us-east-1"].includes(region) ? undefined
    : `<CreateBucketConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><LocationConstraint>${xmlEsc(region)}</LocationConstraint></CreateBucketConfiguration>`;
  const res = await s3fetch(c, "PUT", "", { body, headers: body ? { "content-type": "application/xml" } : {} })
    .catch(() => { throw new Error(`Không kết nối được tới ${new URL(c.endpoint).host}`); });
  if (res.ok) return;
  const text = await res.text().catch(() => "");
  const code = xmlTag(text, "Code") || "";
  if (code === "BucketAlreadyOwnedByYou") return;
  if (/InvalidAccessKeyId|SignatureDoesNotMatch|InvalidToken/i.test(code)) throw new Error("Sai Access Key hoặc Secret Key — chép lại cả hai rồi thử lại");
  if (code === "BucketAlreadyExists") throw new Error("Tên bucket đã có người dùng — thử lại để tạo tên khác");
  if (res.status === 403) throw new Error("Khoá không có quyền tạo bucket — tạo khoá quyền quản trị (Admin / toàn quyền) rồi thử lại");
  throw new Error(`Tạo bucket thất bại (${res.status} ${xmlTag(text, "Code") || ""}) ${xmlTag(text, "Message") || ""}`.trim());
}

// Link tải có chữ ký (query string, SigV4) — ứng dụng Android phát thẳng từ kho lưu trữ, không đi qua Worker
// method PUT + query { partNumber, uploadId }: trình duyệt tải thẳng một phần phim lên kho (không qua Worker)
export async function presignS3({ url, accessKeyId, secretAccessKey, region, expires = 21600, method = "GET" }) {
  const u = new URL(url);
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = amzDate.slice(0, 8), scope = `${date}/${region}/s3/aws4_request`;
  u.searchParams.set("X-Amz-Algorithm", "AWS4-HMAC-SHA256");
  u.searchParams.set("X-Amz-Credential", `${accessKeyId}/${scope}`);
  u.searchParams.set("X-Amz-Date", amzDate);
  u.searchParams.set("X-Amz-Expires", String(Math.min(604800, Math.max(60, Math.round(expires)))));
  u.searchParams.set("X-Amz-SignedHeaders", "host");
  const canonicalUri = u.pathname.split("/").map((seg) => rfc3986(decodeURIComponent(seg))).join("/");
  const canonicalQuery = [...u.searchParams].map(([k, v]) => [rfc3986(k), rfc3986(v)])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("&");
  const creq = [method, canonicalUri, canonicalQuery, `host:${u.host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const sts = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256Hex(creq)].join("\n");
  let key = await hmac("AWS4" + secretAccessKey, date);
  key = await hmac(key, region);
  key = await hmac(key, "s3");
  key = await hmac(key, "aws4_request");
  return `${u.origin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${hex(await hmac(key, sts))}`;
}

export const s3 = {
  kind: "s3",
  // Trường cấu hình; secret: không bao giờ gửi lại trình duyệt.
  fields: ["endpoint", "region", "bucket", "accessKeyId", "secretAccessKey", "prefix", "preset", "limitGb", "style"],
  secrets: ["secretAccessKey"],

  validate(c) {
    for (const f of ["endpoint", "bucket", "accessKeyId", "secretAccessKey"]) {
      if (!c[f]) throw new Error(`Thiếu ${f}`);
    }
    // http chỉ được phép với localhost (MinIO chạy thử trên máy).
    if (!/^https:\/\/[^/\s]+\/?$/.test(c.endpoint) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(c.endpoint)) {
      throw new Error("Endpoint phải có dạng https://tên-miền (không kèm tên bucket)");
    }
  },

  async test(c) {
    const res = await s3fetch(c, "GET", "", { query: { "list-type": "2", "max-keys": "1" } })
      .catch(() => { throw new Error(`Không kết nối được tới ${new URL(c.endpoint).host} — kiểm tra lại Endpoint`); });
    await ensureOk(res, "Kết nối bucket");
    return "Kết nối thành công tới bucket " + c.bucket;
  },

  keyFor(c, id, ext) {
    return `${(c.prefix || "fimll/").replace(/^\/+/, "")}${id}.${ext}`;
  },

  async start(c, { key, type }) {
    const res = await ensureOk(await s3fetch(c, "POST", key, { query: { uploads: "" }, headers: { "content-type": type } }), "Bắt đầu tải lên");
    const uploadId = xmlTag(await res.text(), "UploadId");
    if (!uploadId) throw new Error("Không nhận được UploadId");
    return { key, uploadId, parts: [] };
  },

  async part(c, state, { n, body, length }) {
    const res = await ensureOk(await s3fetch(c, "PUT", state.key, {
      query: { partNumber: String(n), uploadId: state.uploadId },
      headers: { "content-length": String(length) }, body,
    }), `Tải phần ${n}`);
    const parts = state.parts.filter((p) => p.n !== n);
    parts.push({ n, etag: res.headers.get("etag") });
    return { ...state, parts };
  },

  async complete(c, state) {
    const xml = "<CompleteMultipartUpload>" + [...state.parts].sort((a, b) => a.n - b.n)
      .map((p) => `<Part><PartNumber>${p.n}</PartNumber><ETag>${xmlEsc(p.etag)}</ETag></Part>`).join("") +
      "</CompleteMultipartUpload>";
    const res = await ensureOk(await s3fetch(c, "POST", state.key, {
      query: { uploadId: state.uploadId }, headers: { "content-type": "application/xml" }, body: xml,
    }), "Hoàn tất tải lên");
    const text = await res.text();
    if (text.includes("<Error>")) throw new Error("Hoàn tất tải lên thất bại: " + (xmlTag(text, "Message") || text.slice(0, 200)));
    return state.key;
  },

  async abort(c, state) {
    await s3fetch(c, "DELETE", state.key, { query: { uploadId: state.uploadId } }).catch(() => {});
  },

  presign(c, ref, expires) {
    return presignS3({ url: objectUrl(c, ref), accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, region: c.region || "auto", expires });
  },

  // ----- Tải thẳng từ trình duyệt lên kho -----
  // Link PUT có chữ ký cho phần n của phiên multipart
  presignPart(c, state, n, expires = 21600) {
    return presignS3({ url: objectUrl(c, state.key, { partNumber: String(n), uploadId: state.uploadId }), method: "PUT",
      accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, region: c.region || "auto", expires });
  },
  // Các phần kho đã nhận (ETag do kho trả) — trình duyệt không đọc được ETag nên máy chủ hỏi lại kho khi hoàn tất
  async listParts(c, state) {
    const out = [];
    for (let marker = "", i = 0; i < 20; i++) {
      const res = await ensureOk(await s3fetch(c, "GET", state.key, {
        query: { uploadId: state.uploadId, "max-parts": "1000", ...(marker ? { "part-number-marker": marker } : {}) } }), "Đọc danh sách phần");
      const text = await res.text();
      for (const m of text.matchAll(/<Part>([\s\S]*?)<\/Part>/g)) {
        out.push({ n: Number(xmlTag(m[1], "PartNumber")), etag: xmlTag(m[1], "ETag")?.replace(/&quot;/g, '"'), size: Number(xmlTag(m[1], "Size")) });
      }
      if (xmlTag(text, "IsTruncated") !== "true") break;
      marker = xmlTag(text, "NextPartNumberMarker") || "";
      if (!marker) break;
    }
    return out;
  },
  // Bucket phải cho trình duyệt PUT (CORS). Chưa có cấu hình CORS → tự thêm; đã có cấu hình khác thì không đụng (dùng đường qua máy chủ).
  async ensureCors(c) {
    const res = await s3fetch(c, "GET", "", { query: { cors: "" } }).catch(() => null);
    if (!res) return false;
    const text = await res.text().catch(() => "");
    if (res.ok) return /<AllowedOrigin>\*<\/AllowedOrigin>/.test(text) && /<AllowedMethod>PUT<\/AllowedMethod>/.test(text);
    if (!/NoSuchCORSConfiguration/.test(text) && res.status !== 404) return false;
    const xml = "<CORSConfiguration><CORSRule><AllowedOrigin>*</AllowedOrigin><AllowedMethod>PUT</AllowedMethod><AllowedMethod>GET</AllowedMethod>" +
      "<AllowedMethod>HEAD</AllowedMethod><AllowedHeader>*</AllowedHeader><ExposeHeader>ETag</ExposeHeader><MaxAgeSeconds>86400</MaxAgeSeconds></CORSRule></CORSConfiguration>";
    let md5 = "";
    try { md5 = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("MD5", enc.encode(xml))))); } catch {}
    const put = await s3fetch(c, "PUT", "", { query: { cors: "" }, headers: { "content-type": "application/xml", ...(md5 ? { "content-md5": md5 } : {}) }, body: xml }).catch(() => null);
    return !!put?.ok;
  },

  async serve(c, ref, request) {
    const headers = {};
    const range = request.headers.get("range");
    if (range) headers.range = range;
    return s3fetch(c, request.method === "HEAD" ? "HEAD" : "GET", ref, { headers });
  },

  async remove(c, ref) {
    const res = await s3fetch(c, "DELETE", ref);
    if (!res.ok && res.status !== 404) await ensureOk(res, "Xoá file");
  },
};
