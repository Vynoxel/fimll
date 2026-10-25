// Tài khoản & phiên đăng nhập của Net & Chill.
// - Chủ trang: tên "admin" + mật khẩu FIMLL_PASSWORD (Secret của Worker), luôn có quyền quản trị.
// - Tài khoản khác do chủ trang tạo: quyền "admin" (quản trị) hoặc "viewer" (chỉ xem).
// - Mật khẩu băm PBKDF2-SHA256 (100.000 vòng, muối ngẫu nhiên); phiên là token ngẫu nhiên, chỉ lưu bản băm trong D1.

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));
const sha256 = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
export const SESSION_COOKIE = "ncs";
const LEGACY_COOKIE = "fimll_auth";
const SESSION_DAYS = 30;
const ITER = 100_000;
import { chillxState, grant as grantChillx } from "./chillx.js";
export const chillxOf = (u) => chillxState(u, u.role === "admin" ? "admin" : "viewer").chillx;

export const OWNER = { id: "owner", username: "admin", role: "admin", owner: true, chillx: true, adult: true };

// Mã PIN Góc 18+: băm kèm id tài khoản (không lưu mã thật)
export const pinHash = (userId, pin) => sha256(`adult-pin:${userId}:${pin}`);
export function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function hashPassword(pw, saltHex) {
  const salt = saltHex ? unhex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITER }, key, 256);
  return `pbkdf2$${ITER}$${hex(salt)}$${hex(bits)}`;
}
async function verifyPassword(pw, stored) {
  const [, , salt] = String(stored || "").split("$");
  if (!salt) return false;
  return timingSafeEqual(await hashPassword(pw, salt), stored);
}

function getCookie(request, name) {
  for (const part of (request.headers.get("cookie") || "").split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1);
  }
  return null;
}
const cookie = (url, name, value, maxAge) =>
  `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${url.protocol === "https:" ? "; Secure" : ""}`;

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, role TEXT NOT NULL,
    disabled INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, last_login INTEGER)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, agent TEXT)`,
  `CREATE TABLE IF NOT EXISTS login_fail (key TEXT PRIMARY KEY, count INTEGER NOT NULL, first INTEGER NOT NULL)`,
  // Chuyển phiên: ứng dụng Switch (đã đăng nhập) mở trình duyệt của máy mà không bắt gõ lại mật khẩu
  `CREATE TABLE IF NOT EXISTS handoffs (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL)`,
  // Xin cấp tài khoản (khách tự điền ở trang đăng nhập, quản trị viên duyệt): mật khẩu lưu dạng băm như tài khoản thật
  `CREATE TABLE IF NOT EXISTS acc_requests (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, username TEXT NOT NULL, pass TEXT NOT NULL, contact TEXT NOT NULL, note TEXT,
    ip TEXT, created INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', decided INTEGER, user_id TEXT)`,
];

// Người dùng của request (lưu tạm theo request để không truy vấn lại).
const cache = new WeakMap();
// Nhớ phiên đăng nhập vài giây trong máy chủ: các yêu cầu liền nhau (mở trang, lướt phim) không phải đọc lại cơ sở dữ liệu.
// fresh = true: luôn đọc mới (thông tin tài khoản, ví, ChillX — vừa nạp / mua xong phải thấy ngay).
const sessionMemo = new Map();
const SESSION_MEMO_MS = 8000;
export const clearSessionMemo = () => sessionMemo.clear();
export async function currentUser(request, env, d, { fresh = false } = {}) {
  if (cache.has(request)) return cache.get(request);
  let user = null;
  // Cookie kiểu cũ (fimll_auth) không còn được chấp nhận: không hết hạn, không thu hồi được → đăng nhập lại để có phiên mới
  const token = getCookie(request, SESSION_COOKIE);
  if (token && d && /^[a-f0-9]{64}$/.test(token)) {
    const hit = !fresh && sessionMemo.get(token);
    if (hit && hit.exp > Date.now()) user = hit.user;
    else {
      // Một câu lệnh (phiên + tài khoản) thay vì hai lượt đọc nối tiếp
      const s = await d.prepare(`SELECT s.user_id, s.expires, u.id, u.username, u.role, u.disabled, u.chillx, u.chillx_until, u.chillx_req, u.balance, u.adult, u.adult_vip_until
        FROM sessions s LEFT JOIN users u ON u.id = s.user_id WHERE s.id = ?`).bind(await sha256(token)).first();
      if (s && s.expires > Date.now()) {
        if (s.user_id === OWNER.id) user = env.FIMLL_PASSWORD ? OWNER : null;
        else if (s.id && !s.disabled) {
          const role = s.role === "admin" ? "admin" : "viewer";
          user = { id: s.id, username: s.username, role, ...chillxState(s, role), chillxReq: s.chillx_req || null, balance: s.balance || 0,
            adult: role === "admin" || !!s.adult, adultVipUntil: s.adult_vip_until || null }; // quyền xem mục 18+, gói VIP 18+
        }
      }
      if (sessionMemo.size > 500) sessionMemo.clear();
      sessionMemo.set(token, { user, exp: Date.now() + SESSION_MEMO_MS });
    }
  }
  cache.set(request, user);
  return user;
}

async function createSession(d, request, url, userId) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const now = Date.now();
  await d.prepare("INSERT INTO sessions (id, user_id, created, expires, agent) VALUES (?, ?, ?, ?, ?)")
    .bind(await sha256(token), userId, now, now + SESSION_DAYS * 86_400_000, (request.headers.get("user-agent") || "").slice(0, 200)).run();
  // Dọn phiên hết hạn
  await d.prepare("DELETE FROM sessions WHERE expires < ?").bind(now).run();
  return [cookie(url, SESSION_COOKIE, token, SESSION_DAYS * 86400), cookie(url, LEGACY_COOKIE, "", 0)];
}

const USERNAME_RE = /^[a-z0-9._-]{2,32}$/;
const cleanUsername = (u) => String(u || "").trim().toLowerCase();
function checkNewPassword(pw) {
  if (typeof pw !== "string" || pw.length < 6) throw Object.assign(new Error("Mật khẩu cần ít nhất 6 ký tự"), { status: 400 });
  if (pw.length > 200) throw Object.assign(new Error("Mật khẩu quá dài"), { status: 400 });
}

// Đăng nhập: chặn tạm 15 phút sau 8 lần sai liên tiếp (theo tên đăng nhập + IP).
export async function login(request, env, d, url, body) {
  const username = cleanUsername(body.username) || "admin";
  const password = typeof body.password === "string" ? body.password : "";
  const ip = request.headers.get("cf-connecting-ip") || "local";
  const key = `${username}|${ip}`;
  const now = Date.now();
  // Tính lượt thử TRƯỚC khi kiểm tra mật khẩu (một câu lệnh, không thể lách bằng gửi song song); đăng nhập đúng thì xoá
  const tries = await d.prepare(`INSERT INTO login_fail (key, count, first) VALUES (?, 1, ?)
      ON CONFLICT(key) DO UPDATE SET
        count = CASE WHEN login_fail.first < ? THEN 1 ELSE login_fail.count + 1 END,
        first = CASE WHEN login_fail.first < ? THEN excluded.first ELSE login_fail.first END
      RETURNING count`).bind(key, now, now - 15 * 60_000, now - 15 * 60_000).first();
  if ((tries?.count || 0) > 8) {
    throw Object.assign(new Error("Đăng nhập sai quá nhiều lần. Thử lại sau 15 phút."), { status: 429 });
  }
  let user = null;
  if (username === "admin" && env.FIMLL_PASSWORD && timingSafeEqual(await sha256(password), await sha256(env.FIMLL_PASSWORD))) {
    user = OWNER;
  } else {
    const u = await d.prepare("SELECT id, username, pass, role, disabled, chillx, chillx_until, chillx_req, balance, adult, adult_vip_until FROM users WHERE username = ?").bind(username).first();
    if (u && (await verifyPassword(password, u.pass))) {
      if (u.disabled) throw Object.assign(new Error("Tài khoản đang bị khoá. Hãy liên hệ chủ trang."), { status: 403 });
      user = { id: u.id, username: u.username, role: u.role, ...chillxState(u, u.role), chillxReq: u.chillx_req || null, balance: u.balance || 0, adult: u.role === "admin" || !!u.adult, adultVipUntil: u.adult_vip_until || null };
      await d.prepare("UPDATE users SET last_login = ? WHERE id = ?").bind(now, u.id).run();
    }
  }
  if (!user) {
    await new Promise((r) => setTimeout(r, 400));
    throw Object.assign(new Error("Sai tên đăng nhập hoặc mật khẩu"), { status: 401 });
  }
  await d.prepare("DELETE FROM login_fail WHERE key = ?").bind(key).run();
  const cookies = await createSession(d, request, url, user.id);
  return { user: { username: user.username, role: user.role, owner: !!user.owner, chillx: !!user.chillx, chillxLife: !!user.chillxLife, chillxUntil: user.chillxUntil || null, chillxReq: user.chillxReq || null, balance: user.balance || 0, adult: user.role === "admin" || !!user.adult, adultVipUntil: user.adultVipUntil || null }, cookies };
}

// Mã chuyển phiên dùng một lần, sống 2 phút: ứng dụng xin mã bằng phiên của nó → trình duyệt mở /api/handoff?t=… nhận phiên mới
export async function createHandoff(d, user) {
  const token = hex(crypto.getRandomValues(new Uint8Array(24)));
  const now = Date.now();
  await d.batch([
    d.prepare("DELETE FROM handoffs WHERE expires < ?").bind(now),
    d.prepare("INSERT INTO handoffs (id, user_id, expires) VALUES (?, ?, ?)").bind(await sha256(token), user.id, now + 120_000),
  ]);
  return token;
}
export async function useHandoff(request, env, d, url, token) {
  if (!/^[a-f0-9]{48}$/.test(String(token || ""))) return null;
  const row = await d.prepare("DELETE FROM handoffs WHERE id = ? RETURNING user_id, expires").bind(await sha256(token)).first();
  if (!row || row.expires < Date.now()) return null;
  if (row.user_id === OWNER.id ? !env.FIMLL_PASSWORD
    : !(await d.prepare("SELECT 1 FROM users WHERE id = ? AND disabled = 0").bind(row.user_id).first())) return null;
  return createSession(d, request, url, row.user_id);
}

export async function logout(request, d, url, { all = false, user = null } = {}) {
  const token = getCookie(request, SESSION_COOKIE);
  if (all && user) await d.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id).run();
  else if (token && /^[a-f0-9]{64}$/.test(token)) await d.prepare("DELETE FROM sessions WHERE id = ?").bind(await sha256(token)).run();
  return [cookie(url, SESSION_COOKIE, "", 0), cookie(url, LEGACY_COOKIE, "", 0)];
}

export async function changeOwnPassword(d, user, body) {
  if (user.owner) {
    throw Object.assign(new Error("Mật khẩu chủ trang là Secret FIMLL_PASSWORD — đổi trong Cloudflare (Worker → Settings → Variables and Secrets)."), { status: 400 });
  }
  const u = await d.prepare("SELECT pass FROM users WHERE id = ?").bind(user.id).first();
  if (!u || !(await verifyPassword(String(body.current || ""), u.pass))) throw Object.assign(new Error("Mật khẩu hiện tại không đúng"), { status: 400 });
  checkNewPassword(body.next);
  await d.prepare("UPDATE users SET pass = ? WHERE id = ?").bind(await hashPassword(body.next), user.id).run();
}

// ----- Quản lý tài khoản (chỉ quản trị) -----
export async function listUsers(d) {
  const rows = (await d.prepare(`SELECT u.id, u.username, u.role, u.disabled, u.created, u.last_login, u.chillx, u.chillx_until, u.chillx_req, u.balance, u.adult, u.adult_vip_until, u.adult_pin IS NOT NULL AS adult_pin,
      (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires > ?) AS sessions
      FROM users u ORDER BY u.created`).bind(Date.now()).all()).results;
  return rows.map((r) => {
    const s = chillxState(r, r.role);
    return { ...r, disabled: !!r.disabled, chillx: s.chillx, chillx_life: s.chillxLife, chillx_until: s.chillxUntil, chillx_req: r.chillx_req || null, adult: !!r.adult, adult_pin: !!r.adult_pin };
  });
}

export async function createUser(d, body, newId) {
  const username = cleanUsername(body.username);
  if (!USERNAME_RE.test(username)) throw Object.assign(new Error("Tên đăng nhập 2–32 ký tự: chữ thường không dấu, số, dấu . _ -"), { status: 400 });
  if (username === "admin") throw Object.assign(new Error("Tên “admin” dành cho chủ trang"), { status: 400 });
  checkNewPassword(body.password);
  const exists = await d.prepare("SELECT 1 FROM users WHERE username = ?").bind(username).first();
  if (exists) throw Object.assign(new Error("Tên đăng nhập đã có người dùng"), { status: 409 });
  const id = newId();
  const role = body.role === "admin" ? "admin" : "viewer";
  await d.prepare("INSERT INTO users (id, username, pass, role, disabled, created) VALUES (?, ?, ?, ?, 0, ?)")
    .bind(id, username, await hashPassword(body.password), role, Date.now()).run();
  return { id, username, role };
}

export async function updateUser(d, id, body) {
  const u = await d.prepare("SELECT id FROM users WHERE id = ?").bind(id).first();
  if (!u) throw Object.assign(new Error("Không tìm thấy tài khoản"), { status: 404 });
  // ChillX: quản trị viên bật / tắt cho thành viên (bật hoặc tắt đều xoá yêu cầu đang chờ)
  if ("chillx" in body || "chillxAdd" in body || "walletAdd" in body) await grantChillx(d, id, body);
  if ("adult" in body) await d.prepare("UPDATE users SET adult = ? WHERE id = ?").bind(body.adult ? 1 : 0, id).run(); // quyền xem 18+
  // Tặng / gia hạn VIP 18+ (tháng), 0 = tắt
  if ("adultVipAdd" in body) {
    const n = Math.round(Number(body.adultVipAdd));
    if (!n) await d.prepare("UPDATE users SET adult_vip_until = NULL WHERE id = ?").bind(id).run();
    else await d.prepare("UPDATE users SET adult_vip_until = MAX(COALESCE(adult_vip_until, 0), ?) + ? WHERE id = ?").bind(Date.now(), n * 30 * 86_400_000, id).run();
  }
  if (body.clearAdultPin) await d.prepare("UPDATE users SET adult_pin = NULL WHERE id = ?").bind(id).run(); // thành viên quên mã PIN Góc 18+
  if ("role" in body) await d.prepare("UPDATE users SET role = ? WHERE id = ?").bind(body.role === "admin" ? "admin" : "viewer", id).run();
  if ("disabled" in body) {
    await d.prepare("UPDATE users SET disabled = ? WHERE id = ?").bind(body.disabled ? 1 : 0, id).run();
    if (body.disabled) await d.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id).run();
  }
  if (body.password) {
    checkNewPassword(body.password);
    await d.batch([
      d.prepare("UPDATE users SET pass = ? WHERE id = ?").bind(await hashPassword(body.password), id),
      d.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id),
    ]);
  }
  if (body.logoutAll) await d.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id).run();
}

export async function deleteUser(d, id) {
  await d.batch([
    d.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id),
    d.prepare("DELETE FROM profile_state WHERE profile IN (SELECT id FROM profiles WHERE owner = ?)").bind(id),
    d.prepare("DELETE FROM profile_avatars WHERE profile IN (SELECT id FROM profiles WHERE owner = ?)").bind(id),
    d.prepare("DELETE FROM profiles WHERE owner = ?").bind(id),
    d.prepare("DELETE FROM users WHERE id = ?").bind(id),
  ]);
}

// ---------- Xin cấp tài khoản ----------
const reqText = (v, max) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
// Khách gửi yêu cầu: { name, username, password, contact, note } → { id } (mỗi IP tối đa 3 yêu cầu đang chờ)
export async function newAccountRequest(d, body, ip, newId) {
  const name = reqText(body.name, 60), contact = reqText(body.contact, 120), note = reqText(body.note, 500);
  const username = cleanUsername(body.username);
  if (name.length < 2) throw Object.assign(new Error("Nhập họ tên"), { status: 400 });
  if (contact.length < 5) throw Object.assign(new Error("Nhập email / số điện thoại / Zalo để quản trị viên liên hệ"), { status: 400 });
  if (!USERNAME_RE.test(username)) throw Object.assign(new Error("Tên đăng nhập 2–32 ký tự: chữ thường không dấu, số, dấu . _ -"), { status: 400 });
  if (username === "admin") throw Object.assign(new Error("Tên “admin” dành cho chủ trang"), { status: 400 });
  checkNewPassword(body.password);
  const [taken, pending, mine] = await Promise.all([
    d.prepare("SELECT 1 FROM users WHERE username = ?").bind(username).first(),
    d.prepare("SELECT 1 FROM acc_requests WHERE username = ? AND (status = 'pending' OR (status = 'mail' AND created > ?))").bind(username, Date.now() - 2 * 86_400_000).first(),
    d.prepare("SELECT COUNT(*) AS n FROM acc_requests WHERE ip = ? AND status IN ('pending', 'mail') AND created > ?").bind(ip, Date.now() - 86_400_000).first(),
  ]);
  if (taken || pending) throw Object.assign(new Error("Tên đăng nhập này đã có người dùng — chọn tên khác"), { status: 409 });
  if ((mine?.n || 0) >= 3) throw Object.assign(new Error("Bạn đã gửi nhiều yêu cầu — chờ quản trị viên duyệt nhé"), { status: 429 });
  const id = newId() + newId();
  // Trạng thái "mail": chưa tới quản trị viên — khách phải gửi mail (có link duyệt); quản trị viên mở link trong mail → "pending"
  await d.prepare("INSERT INTO acc_requests (id, name, username, pass, contact, note, ip, created, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'mail')")
    .bind(id, name, username, await hashPassword(body.password), contact, note || null, ip, Date.now()).run();
  return { id, name, username, contact, note };
}
export async function accountRequestStatus(d, id) {
  const r = await d.prepare("SELECT username, status FROM acc_requests WHERE id = ?").bind(String(id || "").slice(0, 64)).first();
  return r ? { username: r.username, status: r.status } : { status: "gone" };
}
export async function listAccountRequests(d) {
  return (await d.prepare("SELECT id, name, username, contact, note, created, status, decided FROM acc_requests WHERE status = 'pending' OR (status != 'mail' AND decided > ?) ORDER BY created DESC LIMIT 200")
    .bind(Date.now() - 7 * 86_400_000).all()).results;
}
// Quản trị viên mở link trong mail khách gửi → yêu cầu hiện trong trang duyệt
export async function seenAccountRequest(d, id) {
  await d.prepare("UPDATE acc_requests SET status = 'pending' WHERE id = ? AND status = 'mail'").bind(id).run();
  return await d.prepare("SELECT id, status FROM acc_requests WHERE id = ?").bind(id).first();
}
// Duyệt → tạo tài khoản Thành Viên với đúng tên + mật khẩu khách đã chọn; từ chối → chỉ ghi lại
export async function decideAccountRequest(d, id, approve, newId) {
  const r = await d.prepare("SELECT * FROM acc_requests WHERE id = ? AND status = 'pending'").bind(id).first();
  if (!r) throw Object.assign(new Error("Yêu cầu đã được xử lý"), { status: 404 });
  const now = Date.now();
  if (!approve) {
    await d.prepare("UPDATE acc_requests SET status = 'rejected', decided = ? WHERE id = ?").bind(now, id).run();
    return { status: "rejected" };
  }
  if (await d.prepare("SELECT 1 FROM users WHERE username = ?").bind(r.username).first())
    throw Object.assign(new Error(`Tên “${r.username}” vừa có người dùng — từ chối rồi nhờ khách gửi lại tên khác`), { status: 409 });
  const uid = newId();
  await d.batch([
    d.prepare("INSERT INTO users (id, username, pass, role, disabled, created) VALUES (?, ?, ?, 'viewer', 0, ?)").bind(uid, r.username, r.pass, now),
    d.prepare("UPDATE acc_requests SET status = 'approved', decided = ?, user_id = ? WHERE id = ?").bind(now, uid, id),
  ]);
  return { status: "approved", username: r.username };
}

