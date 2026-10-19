// Thông báo đẩy (Web Push, chuẩn VAPID) — không cần dịch vụ ngoài. Khoá VAPID tự tạo lần đầu và lưu trong bảng settings.
// Gửi thông báo RỖNG (không mã hoá nội dung): service worker nhận được thì tự hỏi máy chủ "có gì mới" rồi hiện thông báo.
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const enc = (o) => b64u(new TextEncoder().encode(JSON.stringify(o)));

let cached = null;
export async function vapid(d, getSetting, setSetting) {
  if (cached) return cached;
  let v = await getSetting(d, "vapid");
  if (!v) {
    const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const pub = b64u(await crypto.subtle.exportKey("raw", kp.publicKey));
    const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
    await setSetting(d, "vapid", JSON.stringify({ pub, jwk }));
    v = await getSetting(d, "vapid"); // hai yêu cầu tạo cùng lúc → dùng bản đã lưu
  }
  const { pub, jwk } = JSON.parse(v);
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  return (cached = { pub, key });
}

async function authHeader(endpoint, keys, subject) {
  const head = enc({ typ: "JWT", alg: "ES256" });
  const body = enc({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject });
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.key, new TextEncoder().encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${keys.pub}`;
}

// subs: [{ endpoint }] → gửi song song; trả về các endpoint đã hết hạn (404 / 410) để xoá
export async function sendAll(keys, subs, subject) {
  const dead = [];
  await Promise.all(subs.map(async (s) => {
    try {
      const res = await fetch(s.endpoint, {
        method: "POST",
        headers: { TTL: "86400", Urgency: "normal", "Content-Length": "0", Authorization: await authHeader(s.endpoint, keys, subject) },
      });
      if (res.status === 404 || res.status === 410) dead.push(s.endpoint);
      else if (!res.ok) console.warn("push", res.status, await res.text().catch(() => ""));
    } catch (e) { console.warn("push", e?.message); }
  }));
  return dead;
}
