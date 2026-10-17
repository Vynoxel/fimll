// ChillX: gói nâng cấp có thời hạn, mua bằng Coin trong ví.
// - Ví Coin: 1 Coin = 1đ. Nạp Coin bằng chuyển khoản (VietQR), rồi dùng Coin mua / gia hạn gói ChillX.
// - Quản Trị Viên luôn có ChillX; thành viên có ChillX khi còn hạn (chillx_until) hoặc được tặng vĩnh viễn (chillx = 1).
// - Gia hạn: mua qua chuyển khoản ngân hàng (mã VietQR, tự xác nhận khi có webhook SePay hoặc quản trị viên
//   xác nhận tay), nhập mã kích hoạt do quản trị viên tạo, hoặc quản trị viên tặng trực tiếp.
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS chillx_orders (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, months INTEGER NOT NULL, amount INTEGER NOT NULL, code TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL, created INTEGER NOT NULL, paid INTEGER, ref TEXT, via TEXT)`,
  "CREATE INDEX IF NOT EXISTS chillx_orders_user ON chillx_orders (user_id, created)",
  // Lịch sử ví: + nạp / tặng, − mua gói; balance = số dư sau giao dịch
  `CREATE TABLE IF NOT EXISTS wallet_tx (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, amount INTEGER NOT NULL, balance INTEGER NOT NULL, kind TEXT NOT NULL,
    note TEXT, created INTEGER NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS wallet_tx_user ON wallet_tx (user_id, created)",
  // Mã giao dịch ngân hàng đã xử lý (SePay gửi lại cùng giao dịch → bỏ qua, không cộng hai lần)
  "CREATE TABLE IF NOT EXISTS pay_refs (ref TEXT PRIMARY KEY, created INTEGER NOT NULL)",
  // Giftcode: một mã dùng được nhiều lượt (mỗi tài khoản một lần), có hạn dùng, đối tượng, thưởng tháng ChillX và / hoặc Coin.
  // key = mã viết hoa chỉ gồm chữ + số (nhập có / không có dấu gạch đều được)
  `CREATE TABLE IF NOT EXISTS gift_codes (
    key TEXT PRIMARY KEY, code TEXT NOT NULL, months INTEGER NOT NULL DEFAULT 0, coins INTEGER NOT NULL DEFAULT 0,
    uses_max INTEGER NOT NULL DEFAULT 1, uses INTEGER NOT NULL DEFAULT 0, expires INTEGER, target TEXT NOT NULL DEFAULT 'all',
    for_user TEXT, note TEXT, active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL)`,
  "CREATE TABLE IF NOT EXISTS gift_redeems (key TEXT NOT NULL, user_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (key, user_id))",
  "CREATE INDEX IF NOT EXISTS gift_redeems_user ON gift_redeems (user_id, at)",
  `CREATE TABLE IF NOT EXISTS chillx_codes (
    code TEXT PRIMARY KEY, months INTEGER NOT NULL, note TEXT, created INTEGER NOT NULL, used_by TEXT, used_at INTEGER)`,
];

const DAY = 86_400_000;
const MONTH = 30 * DAY;
export const PLAN_MONTHS = [1, 3, 6, 12];
const DEFAULT_PRICES = { 1: 29000, 3: 79000, 6: 149000, 12: 279000 };
const DEFAULT_PACKS = [20000, 50000, 100000, 200000, 500000];
// Ngân hàng hỗ trợ VietQR (mã BIN theo NAPAS)
export const BANKS = [
  ["970436", "Vietcombank"], ["970422", "MB Bank"], ["970407", "Techcombank"], ["970416", "ACB"], ["970415", "VietinBank"],
  ["970418", "BIDV"], ["970405", "Agribank"], ["970423", "TPBank"], ["970432", "VPBank"], ["970403", "Sacombank"],
  ["970441", "VIB"], ["970426", "MSB"], ["970437", "HDBank"], ["970448", "OCB"], ["970443", "SHB"], ["970440", "SeABank"],
  ["970454", "Bản Việt (Timo)"], ["546034", "CAKE by VPBank"], ["970431", "Eximbank"], ["970429", "SCB"],
];
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // bỏ chữ dễ nhầm (I, O, 0, 1)
export const giftKey = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 24);
const randomCode = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => ALPHA[b % ALPHA.length]).join("");

const err = (status, message) => Object.assign(new Error(message), { status });

// Trạng thái ChillX của một tài khoản (hàng trong bảng users)
export function chillxState(row, role) {
  const now = Date.now();
  const life = role === "admin" || !!row?.chillx;
  const until = row?.chillx_until || null;
  return { chillx: life || (until || 0) > now, chillxLife: life, chillxUntil: until && until > now ? until : null };
}

// Phiếu trải nghiệm: tài khoản chưa từng có ChillX được dùng thử miễn phí N ngày (một lần)
const TRIAL_DAYS = [1, 3, 7, 14];
async function trialConfig(d) {
  let c = {};
  try { c = JSON.parse((await d.prepare("SELECT value FROM settings WHERE key = 'chillx_trial'").first())?.value || "{}") || {}; } catch {}
  return { enabled: c.enabled !== false, days: TRIAL_DAYS.includes(c.days) ? c.days : 3 }; // mặc định: bật, 3 ngày
}

// Cấu hình thanh toán (lưu trong bảng settings, khoá chillx_pay)
// Khoá webhook SePay cố định: Secret SEPAY_KEY trên Cloudflare (ưu tiên hơn khoá nhập trong trang cài đặt)
let envKey = "";
export function useEnv(env) { envKey = String(env?.SEPAY_KEY || "").trim(); }

export async function payConfig(d) {
  const row = await d.prepare("SELECT value FROM settings WHERE key = 'chillx_pay'").first();
  let c = {};
  try { c = JSON.parse(row?.value || "{}") || {}; } catch {}
  const prices = {};
  for (const m of PLAN_MONTHS) {
    const p = Number(c.prices?.[m] ?? DEFAULT_PRICES[m]);
    if (p > 0) prices[m] = Math.round(p);
  }
  const packs = (Array.isArray(c.packs) && c.packs.length ? c.packs : DEFAULT_PACKS).map(Number).filter((x) => x >= 1000).sort((a, b) => a - b);
  return { bank: c.bank || "", account: c.account || "", name: c.name || "", prices, packs,
    sepayKey: envKey || c.sepayKey || "", dbKey: c.sepayKey || "", sepaySecret: !!envKey };
}
const payEnabled = (c) => !!(c.bank && c.account && c.name && c.packs.length);
// Gói ChillX bán bằng Coin; "giá gốc" = mua lẻ từng tháng (để hiện mức tiết kiệm của gói dài)
const plansOf = (c) => Object.entries(c.prices).map(([m, price]) => {
  m = Number(m);
  const base = c.prices[1] ? c.prices[1] * m : 0;
  return { months: m, price, original: base > price ? base : null, off: base > price ? Math.round((1 - price / base) * 100) : 0 };
});
const bankName = (bin) => BANKS.find(([b]) => b === bin)?.[1] || bin;
const qrUrl = (c, amount, content) =>
  `https://img.vietqr.io/image/${c.bank}-${encodeURIComponent(c.account)}-compact2.png?amount=${amount}` +
  `&addInfo=${encodeURIComponent(content)}&accountName=${encodeURIComponent(c.name)}`;
const transferText = (code) => `CHILLX ${code}`;

function orderOut(o, c) {
  const out = { id: o.id, kind: o.kind || "chillx", months: o.months, amount: o.amount, code: o.code, status: o.status, created: o.created,
    paid: o.paid || null, via: o.via || null, credited: o.credited || null };
  if (o.status === "pending" && c && payEnabled(c)) {
    Object.assign(out, { content: transferText(o.code), qr: qrUrl(c, o.amount, transferText(o.code)),
      bank: bankName(c.bank), account: c.account, name: c.name, auto: !!c.sepayKey });
  }
  return out;
}

async function trialFor(d, user) {
  const t = await trialConfig(d);
  if (!t.enabled || user.owner || user.role === "admin") return null;
  const u = await d.prepare("SELECT trial_at, chillx, chillx_until FROM users WHERE id = ?").bind(user.id).first();
  return { days: t.days, used: !!u?.trial_at, eligible: !u?.trial_at && !u?.chillx && !u?.chillx_until };
}

// Cộng thêm thời hạn (tính từ hạn hiện tại nếu còn, không thì từ bây giờ)
// Một câu lệnh: hai lần gia hạn cùng lúc đều được cộng đủ (không ghi đè nhau)
export async function extend(d, userId, months, days = 0) {
  const r = await d.prepare(`UPDATE users SET chillx_until = MAX(?, COALESCE(chillx_until, 0)) + ?, chillx_req = NULL
      WHERE id = ? RETURNING chillx_until`).bind(Date.now(), months * MONTH + days * DAY, userId).first();
  if (!r) throw err(404, "Không tìm thấy tài khoản");
  return r.chillx_until;
}

// Ví: cộng / trừ Coin trong một câu lệnh (không âm, không mất tiền khi hai yêu cầu chạy cùng lúc)
export async function credit(d, userId, amount, kind, note) {
  const r = await d.prepare("UPDATE users SET balance = balance + ? WHERE id = ? RETURNING balance").bind(amount, userId).first();
  if (!r) throw err(404, "Không tìm thấy tài khoản");
  await logTx(d, userId, amount, r.balance, kind, note);
  return r.balance;
}
async function debit(d, userId, amount, kind, note) {
  const r = await d.prepare("UPDATE users SET balance = balance - ? WHERE id = ? AND balance >= ? RETURNING balance")
    .bind(amount, userId, amount).first();
  if (!r) return null;
  await logTx(d, userId, -amount, r.balance, kind, note);
  return r.balance;
}
const logTx = (d, userId, amount, balance, kind, note) =>
  d.prepare("INSERT INTO wallet_tx (id, user_id, amount, balance, kind, note, created) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(randomCode(12).toLowerCase(), userId, amount, balance, kind, note || null, Date.now()).run();

// amount: số tiền thực nhận (nạp ví cộng đúng số tiền đã chuyển)
async function markPaid(d, order, via, ref, amount = order.amount) {
  // Chỉ một lần: đơn đang chờ (hoặc đã huỷ / hết hạn nhưng tiền vẫn về) → đã thanh toán
  const r = await d.prepare("UPDATE chillx_orders SET status = 'paid', paid = ?, via = ?, ref = ?, credited = ? WHERE id = ? AND status != 'paid'")
    .bind(Date.now(), via, ref || null, amount, order.id).run();
  if (!r.meta?.changes) return false;
  if (order.kind === "topup") await credit(d, order.user_id, amount, "topup", `Nạp ${amount.toLocaleString("vi-VN")} Coin · ${via === "sepay" ? "chuyển khoản" : "quản trị viên xác nhận"} · ${order.code}`);
  else await extend(d, order.user_id, order.months); // đơn mua gói trực tiếp kiểu cũ
  return true;
}

// ----- Thành viên -----
export async function handleAccount(request, d, path, method, user, readJson) {
  if (path === "/api/account/chillx" && method === "GET") {
    const c = await payConfig(d);
    const u = await d.prepare("SELECT balance FROM users WHERE id = ?").bind(user.id).first();
    return {
      chillx: !!user.chillx, chillxLife: !!user.chillxLife, chillxUntil: user.chillxUntil || null, chillxReq: user.chillxReq || null,
      balance: u?.balance || 0, wallet: !user.owner, plans: plansOf(c), trial: await trialFor(d, user),
    };
  }
  // Nhận phiếu trải nghiệm (một lần, chỉ tài khoản chưa từng có ChillX) — một câu lệnh, nhận hai lần cùng lúc cũng chỉ được một
  if (path === "/api/account/chillx/trial" && method === "POST") {
    const t = await trialConfig(d);
    if (!t.enabled) throw err(400, "Phiếu trải nghiệm đang tạm tắt");
    if (user.owner || user.role === "admin") throw err(400, "Quản Trị Viên luôn có ChillX");
    const r = await d.prepare(`UPDATE users SET trial_at = ? WHERE id = ? AND trial_at IS NULL AND chillx_until IS NULL AND chillx = 0 RETURNING id`)
      .bind(Date.now(), user.id).first();
    if (!r) throw err(400, "Phiếu trải nghiệm chỉ dành cho tài khoản chưa từng dùng ChillX (mỗi tài khoản một lần)");
    return { days: t.days, chillxUntil: await extend(d, user.id, 0, t.days) };
  }
  // Mua / gia hạn gói bằng Coin
  if (path === "/api/account/chillx/buy" && method === "POST") {
    if (user.owner || user.role === "admin") throw err(400, "Quản Trị Viên luôn có ChillX");
    if (user.chillxLife) throw err(400, "Bạn đang có ChillX vĩnh viễn");
    const c = await payConfig(d);
    const months = Number((await readJson(request)).months);
    const price = c.prices[months];
    if (!price) throw err(400, "Gói không hợp lệ");
    const balance = await debit(d, user.id, price, "buy", `ChillX ${months} tháng`);
    if (balance == null) throw err(402, "Coin không đủ");
    const until = await extend(d, user.id, months);
    return { balance, chillxUntil: until, months };
  }
  // Ví Coin: số dư, gói nạp, lịch sử, đơn nạp đang chờ
  if (path === "/api/account/wallet" && method === "GET") {
    if (user.owner) throw err(400, "Chủ trang không dùng ví");
    const c = await payConfig(d);
    const u = await d.prepare("SELECT balance FROM users WHERE id = ?").bind(user.id).first();
    const tx = (await d.prepare("SELECT amount, balance, kind, note, created FROM wallet_tx WHERE user_id = ? ORDER BY created DESC LIMIT 50").bind(user.id).all()).results;
    const orders = (await d.prepare("SELECT * FROM chillx_orders WHERE user_id = ? ORDER BY created DESC LIMIT 20").bind(user.id).all()).results;
    return {
      balance: u?.balance || 0, packs: payEnabled(c) ? c.packs : [], pay: payEnabled(c) ? { bank: bankName(c.bank), auto: !!c.sepayKey } : null,
      tx, orders: orders.map((o) => orderOut(o, c)),
    };
  }
  if (path === "/api/account/wallet/topup" && method === "POST") {
    if (user.owner) throw err(400, "Chủ trang không dùng ví");
    const c = await payConfig(d);
    if (!payEnabled(c)) throw err(400, "Quản Trị Viên chưa bật nạp Coin");
    const amount = Number((await readJson(request)).amount);
    if (!c.packs.includes(amount)) throw err(400, "Gói nạp không hợp lệ");
    // Mỗi tài khoản chỉ giữ một đơn đang chờ
    await d.prepare("UPDATE chillx_orders SET status = 'cancelled' WHERE user_id = ? AND status = 'pending'").bind(user.id).run();
    const o = { id: randomCode(12).toLowerCase(), kind: "topup", user_id: user.id, months: 0, amount, code: randomCode(6), status: "pending", created: Date.now() };
    await d.prepare("INSERT INTO chillx_orders (id, kind, user_id, months, amount, code, status, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(o.id, o.kind, o.user_id, o.months, o.amount, o.code, o.status, o.created).run();
    return orderOut(o, c);
  }
  const om = path.match(/^\/api\/account\/chillx\/order\/([a-z0-9]{12})$/);
  if (om) {
    const o = await d.prepare("SELECT * FROM chillx_orders WHERE id = ? AND user_id = ?").bind(om[1], user.id).first();
    if (!o) throw err(404, "Không tìm thấy đơn");
    if (method === "GET") return orderOut(o, await payConfig(d));
    if (method === "DELETE") {
      await d.prepare("UPDATE chillx_orders SET status = 'cancelled' WHERE id = ? AND status = 'pending'").bind(o.id).run();
      return { ok: true };
    }
  }
  // Đổi giftcode: kiểm tra (còn bật, còn hạn, còn lượt, đúng đối tượng, chưa dùng) rồi cộng tháng ChillX và / hoặc Coin
  if (path === "/api/account/chillx/redeem" && method === "POST") {
    if (user.owner) throw err(400, "Chủ trang luôn có ChillX");
    let k = giftKey((await readJson(request)).code);
    // Chặn dò mã: tính lượt TRƯỚC khi kiểm tra (một câu lệnh — gửi song song cũng không lách được); quá 10 lần / 15 phút → khoá
    const now = Date.now(), lk = `redeem|${user.id}`;
    const tries = await d.prepare(`INSERT INTO login_fail (key, count, first) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET
        count = CASE WHEN login_fail.first < ? THEN 1 ELSE login_fail.count + 1 END,
        first = CASE WHEN login_fail.first < ? THEN excluded.first ELSE login_fail.first END
      RETURNING count`).bind(lk, now, now - 15 * 60_000, now - 15 * 60_000).first();
    if ((tries?.count || 0) > 10) throw err(429, "Nhập sai quá nhiều lần. Thử lại sau 15 phút.");
    let g = k && await d.prepare("SELECT * FROM gift_codes WHERE key = ?").bind(k).first();
    if (!g && k && k.length === 8) { k = "CHX" + k; g = await d.prepare("SELECT * FROM gift_codes WHERE key = ?").bind(k).first(); } // nhập thiếu "CHX-"
    const wrong = async (msg) => { await new Promise((res) => setTimeout(res, 400)); throw err(400, msg); };
    if (!g) return wrong("Giftcode không đúng");
    // Mã có thật: không tính là dò mã
    await d.prepare("DELETE FROM login_fail WHERE key = ?").bind(lk).run();
    if (!g.active) throw err(400, "Giftcode này đã bị tắt");
    if (g.expires && g.expires < now) throw err(400, `Giftcode đã hết hạn từ ${new Date(g.expires).toLocaleDateString("vi-VN")}`);
    if (g.target === "user" && g.for_user !== user.id) throw err(400, "Giftcode này dành riêng cho tài khoản khác");
    if (g.target === "new") {
      const u = await d.prepare("SELECT chillx, chillx_until FROM users WHERE id = ?").bind(user.id).first();
      if (user.role === "admin" || u?.chillx || u?.chillx_until) throw err(400, "Giftcode này chỉ dành cho tài khoản chưa từng dùng ChillX");
    }
    if ((g.months || g.days) && !g.coins && (user.chillxLife || user.role === "admin")) throw err(400, "Bạn đã có ChillX vĩnh viễn — giftcode này để dành tặng người khác nhé");
    // Mỗi tài khoản một lần (khoá chính), rồi giữ một lượt (chỉ khi còn lượt) — hai người nhập lượt cuối cùng lúc chỉ một người được
    const mine = await d.prepare("INSERT OR IGNORE INTO gift_redeems (key, user_id, at) VALUES (?, ?, ?)").bind(k, user.id, now).run();
    if (!mine.meta?.changes) throw err(400, "Bạn đã dùng giftcode này rồi");
    const slot = await d.prepare("UPDATE gift_codes SET uses = uses + 1 WHERE key = ? AND uses < uses_max RETURNING uses").bind(k).first();
    if (!slot) {
      await d.prepare("DELETE FROM gift_redeems WHERE key = ? AND user_id = ?").bind(k, user.id).run();
      throw err(400, "Giftcode đã hết lượt sử dụng");
    }
    const out = { code: g.code, months: g.months || 0, days: g.days || 0, coins: g.coins || 0 };
    if (g.months || g.days) out.chillxUntil = await extend(d, user.id, g.months || 0, g.days || 0);
    if (g.coins) out.balance = await credit(d, user.id, g.coins, "code", `Giftcode ${g.code}`);
    return out;
  }
  // Giftcode đã dùng
  if (path === "/api/account/giftcodes" && method === "GET") {
    return (await d.prepare(`SELECT g.code, g.months, g.days, g.coins, r.at FROM gift_redeems r JOIN gift_codes g ON g.key = r.key
      WHERE r.user_id = ? ORDER BY r.at DESC LIMIT 50`).bind(user.id).all()).results;
  }
  return null;
}

// ----- Quản trị viên -----
export async function handleAdmin(request, d, url, path, method, readJson) {
  if (path === "/api/chillx" && method === "GET") {
    const c = await payConfig(d);
    const orders = (await d.prepare(`SELECT o.*, COALESCE(u.username, CASE WHEN o.user_id = 'owner' THEN 'admin' ELSE '(đã xoá)' END) AS username
      FROM chillx_orders o LEFT JOIN users u ON u.id = o.user_id ORDER BY o.created DESC LIMIT 60`).all()).results;
    const codes = (await d.prepare(`SELECT g.*, u.username AS for_name FROM gift_codes g LEFT JOIN users u ON u.id = g.for_user
      ORDER BY g.created DESC LIMIT 300`).all()).results;
    const who = {};
    for (const r of (await d.prepare(`SELECT r.key, r.at, COALESCE(u.username, CASE WHEN r.user_id = 'owner' THEN 'admin' ELSE '(đã xoá)' END) AS name
        FROM gift_redeems r LEFT JOIN users u ON u.id = r.user_id ORDER BY r.at DESC LIMIT 3000`).all()).results) (who[r.key] ||= []).push({ name: r.name, at: r.at });
    return {
      pay: { bank: c.bank, account: c.account, name: c.name, prices: c.prices, packs: c.packs, sepay: !!c.sepayKey, sepaySecret: c.sepaySecret, enabled: payEnabled(c) },
      banks: BANKS, plans: PLAN_MONTHS,
      webhook: `${url.origin}/api/pay/sepay`,
      orders: orders.map((o) => ({ ...orderOut(o, null), username: o.username, ref: o.ref })),
      trial: { ...(await trialConfig(d)), used: (await d.prepare("SELECT COUNT(*) AS n FROM users WHERE trial_at IS NOT NULL").first()).n },
      codes: codes.map((x) => ({ key: x.key, code: x.code, months: x.months, days: x.days || 0, coins: x.coins, max: x.uses_max, uses: x.uses, expires: x.expires,
        target: x.target, forUser: x.for_name || null, note: x.note, active: !!x.active, created: x.created, by: who[x.key] || [] })),
    };
  }
  if (path === "/api/chillx/pay" && method === "PUT") {
    const b = await readJson(request);
    const old = await payConfig(d);
    const bank = BANKS.some(([x]) => x === b.bank) ? b.bank : "";
    const account = String(b.account || "").replace(/\s+/g, "").slice(0, 30);
    if (account && !/^[0-9A-Za-z]{4,30}$/.test(account)) throw err(400, "Số tài khoản chỉ gồm chữ và số");
    // Tên chủ tài khoản: in hoa không dấu như trên ứng dụng ngân hàng
    const name = String(b.name || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "D")
      .toUpperCase().replace(/[^A-Z0-9 ]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
    const prices = {};
    for (const m of PLAN_MONTHS) {
      const p = Math.round(Number(b.prices?.[m]) || 0);
      if (p < 0 || p > 50_000_000) throw err(400, "Giá không hợp lệ");
      if (p) {
        if (p < 1000) throw err(400, "Giá tối thiểu 1.000đ");
        prices[m] = p;
      }
    }
    const packs = [...new Set((Array.isArray(b.packs) ? b.packs : []).map((x) => Math.round(Number(x)) || 0))]
      .filter((x) => x >= 1000 && x <= 50_000_000).sort((x, y) => x - y).slice(0, 8);
    if (!packs.length) throw err(400, "Cần ít nhất một gói nạp (tối thiểu 1.000đ)");
    // Khoá SePay: để trống = giữ nguyên; "-" = xoá
    let sepayKey = old.dbKey; // không chép Secret SEPAY_KEY vào cơ sở dữ liệu
    if (typeof b.sepayKey === "string" && b.sepayKey.trim()) sepayKey = b.sepayKey.trim() === "-" ? "" : b.sepayKey.trim().slice(0, 200);
    const value = JSON.stringify({ bank, account, name, prices, packs, sepayKey });
    await d.prepare("INSERT INTO settings (key, value) VALUES ('chillx_pay', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(value).run();
    return { ok: true };
  }
  const om = path.match(/^\/api\/chillx\/orders\/([a-z0-9]{12})\/(confirm|cancel)$/);
  if (om && method === "POST") {
    const o = await d.prepare("SELECT * FROM chillx_orders WHERE id = ?").bind(om[1]).first();
    if (!o) throw err(404, "Không tìm thấy đơn");
    if (om[2] === "confirm") {
      if (!(await markPaid(d, o, "admin", null))) throw err(400, "Đơn đã được xác nhận trước đó");
    } else await d.prepare("UPDATE chillx_orders SET status = 'cancelled' WHERE id = ? AND status = 'pending'").bind(o.id).run();
    return { ok: true };
  }
  // Tạo giftcode: mã tự đặt (1 mã) hoặc ngẫu nhiên (1–50 mã); thưởng tháng ChillX và / hoặc Coin
  if (path === "/api/chillx/codes" && method === "POST") {
    const b = await readJson(request);
    const months = Math.round(Number(b.months) || 0), coins = Math.round(Number(b.coins) || 0), days = Math.round(Number(b.days) || 0);
    if (months < 0 || months > 24) throw err(400, "Số tháng ChillX từ 0 đến 24");
    if (days < 0 || days > 90) throw err(400, "Số ngày ChillX từ 0 đến 90");
    if (coins < 0 || coins > 10_000_000 || (coins && coins < 1000)) throw err(400, "Số Coin từ 1.000 đến 10.000.000");
    if (!months && !days && !coins) throw err(400, "Chọn phần thưởng: ChillX (ngày / tháng) và / hoặc Coin");
    const max = Math.round(Number(b.max) || 1);
    if (max < 1 || max > 100_000) throw err(400, "Số lượt dùng từ 1 đến 100.000");
    const expires = b.expires ? Number(new Date(b.expires)) || Number(b.expires) : null;
    if (expires && (!Number.isFinite(expires) || expires < Date.now())) throw err(400, "Ngày hết hạn phải ở tương lai");
    const target = ["all", "new", "user"].includes(b.target) ? b.target : "all";
    let forUser = null;
    if (target === "user") {
      const u = await d.prepare("SELECT id FROM users WHERE username = ?").bind(String(b.username || "").trim().toLowerCase()).first();
      if (!u) throw err(404, "Không tìm thấy tài khoản để tặng riêng");
      forUser = u.id;
    }
    const note = String(b.note || "").trim().slice(0, 80) || null;
    let codes;
    if (String(b.code || "").trim()) {
      const code = String(b.code).trim().toUpperCase().replace(/\s+/g, "");
      if (!/^[A-Z0-9-]{4,24}$/.test(code) || giftKey(code).length < 4) throw err(400, "Mã tự đặt: 4–24 ký tự, chỉ chữ không dấu, số và dấu -");
      if (await d.prepare("SELECT 1 FROM gift_codes WHERE key = ?").bind(giftKey(code)).first()) throw err(409, "Mã này đã có, hãy đặt mã khác");
      codes = [code];
    } else codes = Array.from({ length: Math.min(50, Math.max(1, Number(b.count) || 1)) }, () => `CHX-${randomCode(4)}-${randomCode(4)}`);
    const now = Date.now();
    await d.batch(codes.map((c) => d.prepare(`INSERT OR IGNORE INTO gift_codes (key, code, months, days, coins, uses_max, expires, target, for_user, note, created)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(giftKey(c), c, months, days, coins, max, expires, target, forUser, note, now)));
    return { codes };
  }
  // Bật / tắt phiếu trải nghiệm và số ngày dùng thử
  if (path === "/api/chillx/trial" && method === "PUT") {
    const b = await readJson(request);
    const days = TRIAL_DAYS.includes(Number(b.days)) ? Number(b.days) : 3;
    await d.prepare("INSERT INTO settings (key, value) VALUES ('chillx_trial', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind(JSON.stringify({ enabled: !!b.enabled, days })).run();
    return { ok: true };
  }
  const cm = path.match(/^\/api\/chillx\/codes\/([A-Z0-9]{4,24})$/);
  if (cm && method === "PATCH") {
    const b = await readJson(request);
    await d.prepare("UPDATE gift_codes SET active = ? WHERE key = ?").bind(b.active ? 1 : 0, cm[1]).run();
    return { ok: true };
  }
  if (cm && method === "DELETE") {
    await d.batch([d.prepare("DELETE FROM gift_codes WHERE key = ?").bind(cm[1]), d.prepare("DELETE FROM gift_redeems WHERE key = ?").bind(cm[1])]);
    return { ok: true };
  }
  return null;
}

// Tặng / tắt ChillX cho một tài khoản (từ Quản lý tài khoản)
export async function grant(d, id, body) {
  if (body.chillx === "life") await d.prepare("UPDATE users SET chillx = 1, chillx_req = NULL WHERE id = ?").bind(id).run();
  else if (body.chillx === false) await d.prepare("UPDATE users SET chillx = 0, chillx_until = NULL, chillx_req = NULL WHERE id = ?").bind(id).run();
  else if (PLAN_MONTHS.includes(Number(body.chillxAdd))) await extend(d, id, Number(body.chillxAdd));
  const coins = Math.round(Number(body.walletAdd) || 0);
  if (coins) {
    if (Math.abs(coins) > 50_000_000) throw err(400, "Số Coin không hợp lệ");
    if (coins > 0) await credit(d, id, coins, "gift", "Quản Trị Viên tặng");
    else if ((await debit(d, id, -coins, "adjust", "Quản Trị Viên trừ")) == null) throw err(400, "Số dư không đủ để trừ");
  }
}

// ----- Webhook SePay: tiền vào tài khoản → tự kích hoạt -----
// SePay gửi POST JSON { id, transferType: "in", transferAmount, content, ... } kèm header "Authorization: Apikey <khoá>".
export async function sepayWebhook(request, d, timingSafeEqual) {
  const c = await payConfig(d);
  const auth = request.headers.get("authorization") || "";
  const given = auth.replace(/^Apikey\s+/i, "").trim();
  if (!c.sepayKey || !given || !timingSafeEqual(given, c.sepayKey)) throw err(401, "Sai khoá webhook");
  let b;
  try { b = await request.json(); } catch { throw err(400, "Dữ liệu không hợp lệ"); }
  if (b?.transferType && b.transferType !== "in") return { success: true, note: "bỏ qua tiền ra" };
  const text = `${b?.content || ""} ${b?.description || ""} ${b?.code || ""}`.toUpperCase();
  const m = text.match(/CHILLX\s*([A-Z0-9]{6})/);
  if (!m) return { success: true, note: "không có mã đơn" };
  const o = await d.prepare("SELECT * FROM chillx_orders WHERE code = ?").bind(m[1]).first();
  if (!o) return { success: true, note: "không tìm thấy đơn" };
  const got = Math.floor(Number(b.transferAmount) || 0);
  const ref = b.id != null ? "sepay:" + String(b.id).slice(0, 60) : null;
  if (!ref) throw err(400, "Thiếu mã giao dịch");
  if (!(await d.prepare("INSERT OR IGNORE INTO pay_refs (ref, created) VALUES (?, ?)").bind(ref, Date.now()).run()).meta?.changes) {
    return { success: true, note: "giao dịch đã xử lý" };
  }
  // Chuyển thêm lần nữa cho đơn nạp đã xong (cùng nội dung) → vẫn cộng Coin, không để mất tiền
  if (o.kind === "topup" && o.status === "paid" && got >= 1000) {
    await credit(d, o.user_id, got, "topup", `Nạp thêm ${got.toLocaleString("vi-VN")} Coin · chuyển khoản · ${o.code}`);
    return { success: true, note: "đã cộng Coin" };
  }
  // Nạp ví: cộng đúng số tiền đã chuyển (chuyển thiếu vẫn cộng phần đã nhận); mua gói kiểu cũ: phải đủ tiền
  if (o.kind === "topup" ? got < 1000 : got < o.amount) return { success: true, note: "thiếu tiền" };
  const done = await markPaid(d, o, "sepay", ref, o.kind === "topup" ? got : o.amount);
  return { success: true, note: done ? (o.kind === "topup" ? "đã cộng Coin" : "đã kích hoạt") : "đơn đã xử lý" };
}
