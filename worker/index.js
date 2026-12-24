// Fimll — Cloudflare Worker: đăng nhập, quản lý nguồn lưu, tải phim lên và phát phim (hỗ trợ tua/Range).
// Trang tĩnh do Workers Static Assets phục vụ; Worker chỉ chạy cho /api/* và /media/* (xem wrangler.jsonc).
// Thư viện phim và cấu hình nguồn lưu nằm trong D1; file phim nằm ở nguồn lưu người dùng chọn.

import { s3, createBucket } from "./s3.js";
import { gdrive } from "./gdrive.js";
import { r2binding, importLegacy, R2B_ID } from "./r2binding.js";
import { tmdb } from "./tmdb.js";
import { omdb } from "./omdb.js";
import { explore } from "./explore.js";
import { handleHhpanda } from "./hhpanda.js";
import { moderateImage } from "./moderate.js";
import * as chillx from "./chillx.js";
import { fanza, codeOf as fanzaCode, coverByCode, missingImage, IMG_RE as FANZA_IMG } from "./fanza.js";
import * as auth from "./auth.js";
import * as ai from "./ai.js";
import * as probe from "./probe.js";
import * as push from "./push.js";

// Mỗi phần 20 MiB: bội số của 256 KiB (Google Drive), ≥ 5 MB (S3), < 100 MB/request của Workers.
// Phần nhỏ + tải nhiều phần cùng lúc → nhanh hơn và rớt mạng chỉ phải gửi lại ít.
const CHUNK = 20 * 1024 * 1024;
const OLD_CHUNK = 50 * 1024 * 1024; // lượt tải dở từ bản cũ
const chunkOf = (state) => state.chunk || OLD_CHUNK;
const ID_RE = /^[a-z0-9]{12}$/;
const EXT_RE = /^[a-z0-9]{1,5}$/;
const MAX_TITLE = 200;

const KINDS = {
  r2b: { label: "Cloudflare R2 (tích hợp)" },
  s3: { label: "Lưu trữ S3" },
  gdrive: { label: "Google Drive" },
};
const providerFor = (kind, env) =>
  kind === "s3" ? s3 : kind === "gdrive" ? gdrive(env) : kind === "r2b" ? r2binding(env) : null;

// ---------- Tiện ích ----------
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
const err = (status, message) => json({ error: message }, status);
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const enc = new TextEncoder();
async function isAuthed(request, env) {
  if (!env.FIMLL_PASSWORD || !env.DB) return false;
  return !!(await auth.currentUser(request, env, await db(env)));
}
const newId = () =>
  [...crypto.getRandomValues(new Uint8Array(12))].map((b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");

async function readJson(request) {
  let body;
  try { body = await request.json(); } catch { throw new HttpError(400, "Dữ liệu gửi lên không hợp lệ"); }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "Dữ liệu gửi lên không hợp lệ");
  return body;
}

// Chuyển phụ đề .srt sang .vtt (trình duyệt chỉ đọc WebVTT).
function toVtt(text) {
  text = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n").trim();
  if (text.startsWith("WEBVTT")) return text + "\n";
  return "WEBVTT\n\n" + text.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2") + "\n";
}

// Body có độ dài cố định để chuyển tiếp từng phần lên nguồn lưu mà không bị chunked encoding.
function sized(body, length) {
  const { readable, writable } = new FixedLengthStream(length);
  body.pipeTo(writable).catch(() => {});
  return readable;
}

// ---------- Cơ sở dữ liệu ----------
// Thêm cột khi nâng cấp; hai bản Worker khởi động cùng lúc có thể cùng thêm một cột → bỏ qua lỗi "đã có cột".
async function alter(env, sql) {
  try { await env.DB.prepare(sql).run(); } catch (e) { if (!/duplicate column/i.test(String(e.message))) throw e; }
}
let schemaReady = false, schemaRun = null;
// Phiên bản cấu trúc cơ sở dữ liệu — TĂNG mỗi khi thêm bảng / cột bên dưới.
// Máy chủ mới khởi động chỉ cần 1 câu lệnh đọc phiên bản (thay vì ~30 câu kiểm tra) nếu đã đúng phiên bản.
const SCHEMA_V = "2026-11-09a";
async function db(env) {
  if (!env.DB) throw new HttpError(503, "Chưa gắn cơ sở dữ liệu D1 (binding DB). Xem README.");
  if (!schemaReady) {
    // Nhiều yêu cầu cùng lúc khi vừa khởi động: dùng chung một lần kiểm tra
    schemaRun ||= migrate(env).then(() => { schemaReady = true; }).finally(() => { schemaRun = null; });
    await schemaRun;
  }
  return env.DB;
}
async function migrate(env) {
  try {
    const v = await env.DB.prepare("SELECT value FROM settings WHERE key = 'schema_v'").first();
    if (v?.value === SCHEMA_V) return;
  } catch {} // chưa có bảng settings → tạo đủ bên dưới
  {
    await env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS storages (
        id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, config TEXT NOT NULL, created INTEGER NOT NULL)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS videos (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, duration REAL, size INTEGER, type TEXT,
        storage TEXT NOT NULL, ref TEXT, url TEXT, status TEXT NOT NULL,
        thumb BLOB, subtitle TEXT, created INTEGER NOT NULL, updated INTEGER NOT NULL,
        series TEXT, episode INTEGER)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS uploads (
        id TEXT PRIMARY KEY, video TEXT NOT NULL, state TEXT NOT NULL, created INTEGER NOT NULL)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`),
      // Nhật ký chặn tải phim (gộp theo người / phim / trình duyệt / 10 phút), giữ 30 ngày
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS dl_blocks (key TEXT PRIMARY KEY, at INTEGER NOT NULL, user_id TEXT, username TEXT,
        video TEXT, client TEXT, reason TEXT, n INTEGER NOT NULL DEFAULT 1)`),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS dl_blocks_at ON dl_blocks (at)"),
      // Theo dõi bộ phim (series = '*' → mọi phim mới), đăng ký thông báo đẩy, lịch sử thông báo tập mới
      // Kho sub: phụ đề AI đang làm (lưu từng bước — hết lượt AI làm tiếp được), chờ duyệt, đã duyệt (đăng cho mọi người)
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS subs (id TEXT PRIMARY KEY, video TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, lang TEXT,
        state TEXT, vtt TEXT, src TEXT, old TEXT, lines INTEGER, pct REAL, note TEXT, best INTEGER NOT NULL DEFAULT 1,
        user_id TEXT, username TEXT, reviewer TEXT, reviewed INTEGER, created INTEGER NOT NULL, updated INTEGER NOT NULL)`),
      env.DB.prepare(`CREATE INDEX IF NOT EXISTS subs_video ON subs (video)`),
      // Báo lỗi văng ứng dụng Android (gửi ở lần mở sau) — quản trị viên xem ở Cài đặt
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS app_crashes (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, username TEXT, device TEXT, text TEXT)`),
      // Link chia sẻ xem riêng: khách không cần tài khoản xem được đúng một phim tới khi link hết hạn
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS shares (token TEXT PRIMARY KEY, video TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL,
        views INTEGER NOT NULL DEFAULT 0, by_user TEXT)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS sub_requests (video TEXT NOT NULL, user_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (video, user_id))`),
      // Thành viên báo lỗi bản dịch phụ đề (câu nào, sai gì, đề xuất sửa) và chấm điểm bản dịch
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS sub_reports (id TEXT PRIMARY KEY, video TEXT NOT NULL, track TEXT NOT NULL, t REAL NOT NULL, e REAL,
        text TEXT, kind TEXT NOT NULL, fix TEXT, note TEXT, user_id TEXT NOT NULL, username TEXT, status TEXT NOT NULL DEFAULT 'open', created INTEGER NOT NULL, handled_by TEXT)`),
      env.DB.prepare(`CREATE INDEX IF NOT EXISTS sub_reports_status ON sub_reports (status, created)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS sub_ratings (video TEXT NOT NULL, track TEXT NOT NULL, user_id TEXT NOT NULL, stars INTEGER NOT NULL, updated INTEGER NOT NULL,
        PRIMARY KEY (video, track, user_id))`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS cut_log (id TEXT PRIMARY KEY, video TEXT NOT NULL, title TEXT, at INTEGER NOT NULL, user_id TEXT, username TEXT,
        mode TEXT, cuts TEXT NOT NULL, orig TEXT, notes TEXT, dur_before REAL, dur_after REAL, size_before INTEGER, size_after INTEGER, restored_at INTEGER)`),
      env.DB.prepare(`CREATE INDEX IF NOT EXISTS cut_log_at ON cut_log (at)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS dict_words (lang TEXT NOT NULL, word TEXT NOT NULL, data TEXT NOT NULL, hits INTEGER NOT NULL DEFAULT 0,
        created INTEGER NOT NULL, PRIMARY KEY (lang, word))`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS dict_ctx (k TEXT PRIMARY KEY, data TEXT NOT NULL, created INTEGER NOT NULL)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS vocab (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, lang TEXT NOT NULL, word TEXT NOT NULL, data TEXT NOT NULL,
        sentence TEXT, video TEXT, t REAL, created INTEGER NOT NULL, UNIQUE (user_id, lang, word))`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS phrases (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, video TEXT NOT NULL, t REAL NOT NULL, e REAL NOT NULL,
        src TEXT NOT NULL, vi TEXT, lang TEXT, title TEXT, created INTEGER NOT NULL)`),
      env.DB.prepare(`CREATE INDEX IF NOT EXISTS phrases_user ON phrases (user_id, created)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS follows (user_id TEXT NOT NULL, series TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (user_id, series))`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, created INTEGER NOT NULL)`),
      // Định dạng file phim đã đọc (biết máy nào phát được), gắn với lần sửa file (updated)
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS media_probe (id TEXT PRIMARY KEY, updated INTEGER NOT NULL, info TEXT NOT NULL)`),
      // Xem chung: phòng (trạng thái phát chung), người trong phòng, tin nhắn / thả cảm xúc
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS parties (id TEXT PRIMARY KEY, host TEXT NOT NULL, video TEXT NOT NULL, playing INTEGER NOT NULL DEFAULT 0,
        pos REAL NOT NULL DEFAULT 0, at INTEGER NOT NULL, rate REAL NOT NULL DEFAULT 1, seq INTEGER NOT NULL DEFAULT 0, by_name TEXT,
        created INTEGER NOT NULL, ended INTEGER)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS party_members (party TEXT NOT NULL, user_id TEXT NOT NULL, name TEXT NOT NULL, seen INTEGER NOT NULL,
        PRIMARY KEY (party, user_id))`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS party_msgs (id INTEGER PRIMARY KEY AUTOINCREMENT, party TEXT NOT NULL, user_id TEXT, name TEXT,
        kind TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL)`),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS party_msgs_p ON party_msgs (party, id)"),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS announces (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, series TEXT,
        title TEXT NOT NULL, video TEXT, count INTEGER NOT NULL DEFAULT 1)`),
      // Mỗi phần đã tải một dòng riêng: nhiều phần có thể tải cùng lúc (tải dưới nền) mà không ghi đè nhau
      // Phim 18+ trả phí: k = "s:<tên bộ>" (cả bộ) | "v:<id>" (phim lẻ); kind = watch (xem) | sub (phụ đề)
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS adult_unlocks (user_id TEXT NOT NULL, k TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, price INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (user_id, k, kind))`),
      // Ảnh diễn viên Góc 18+ (quản trị viên đặt; theo tên, dùng chung cho mọi phim có diễn viên đó)
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS adult_people (name TEXT PRIMARY KEY, photo BLOB, updated INTEGER NOT NULL)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS upload_parts (upload TEXT NOT NULL, n INTEGER NOT NULL, info TEXT, PRIMARY KEY (upload, n))`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS series (
        name TEXT PRIMARY KEY, description TEXT, poster BLOB, updated INTEGER NOT NULL)`),
      ...auth.SCHEMA.map((sql) => env.DB.prepare(sql)),
      ...chillx.SCHEMA.map((sql) => env.DB.prepare(sql)),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS comments (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, user_id TEXT NOT NULL, author TEXT NOT NULL,
        kind TEXT NOT NULL, stars INTEGER, text TEXT NOT NULL, spoiler INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL)`),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS comments_title ON comments (title, created)"),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS title_reactions (
        title TEXT NOT NULL, user_id TEXT NOT NULL, emoji TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (title, user_id, emoji))`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS comment_likes (
        comment TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (comment, user_id))`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL, kids INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS profile_avatars (
        profile TEXT PRIMARY KEY, data BLOB NOT NULL, updated INTEGER NOT NULL)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS profile_state (
        profile TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, updated INTEGER NOT NULL,
        PRIMARY KEY (profile, key))`),
    ]);
    // Nâng cấp cơ sở dữ liệu cũ: thêm cột phim bộ / số tập nếu chưa có.
    const cols = (await env.DB.prepare("PRAGMA table_info(videos)").all()).results.map((c) => c.name);
    if (!cols.includes("series")) await alter(env, "ALTER TABLE videos ADD COLUMN series TEXT");
    if (!cols.includes("episode")) await alter(env, "ALTER TABLE videos ADD COLUMN episode INTEGER");
    if (!cols.includes("description")) await alter(env, "ALTER TABLE videos ADD COLUMN description TEXT");
    const pcols = (await env.DB.prepare("PRAGMA table_info(profiles)").all()).results.map((c) => c.name);
    if (!pcols.includes("owner")) await alter(env, "ALTER TABLE profiles ADD COLUMN owner TEXT");
    const ucols = (await env.DB.prepare("PRAGMA table_info(users)").all()).results.map((c) => c.name);
    if (!ucols.includes("chillx")) await alter(env, "ALTER TABLE users ADD COLUMN chillx INTEGER NOT NULL DEFAULT 0");
    if (!ucols.includes("balance")) await alter(env, "ALTER TABLE users ADD COLUMN balance INTEGER NOT NULL DEFAULT 0"); // Coin trong ví
    const ocols = (await env.DB.prepare("PRAGMA table_info(chillx_orders)").all()).results.map((c) => c.name);
    if (!ocols.includes("kind")) await alter(env, "ALTER TABLE chillx_orders ADD COLUMN kind TEXT NOT NULL DEFAULT 'chillx'"); // topup = nạp Coin
    const kcols = (await env.DB.prepare("PRAGMA table_info(chillx_codes)").all()).results.map((c) => c.name);
    if (!kcols.includes("coins")) await alter(env, "ALTER TABLE chillx_codes ADD COLUMN coins INTEGER"); // mã nạp Coin
    if (!ocols.includes("credited")) await alter(env, "ALTER TABLE chillx_orders ADD COLUMN credited INTEGER");
    // Giftcode kiểu cũ (mỗi mã một lần) → bảng giftcode mới (chạy một lần)
    if (!(await getSetting(env.DB, "gift_v2"))) {
      await env.DB.batch([
        env.DB.prepare(`INSERT OR IGNORE INTO gift_codes (key, code, months, coins, uses_max, uses, note, created)
          SELECT REPLACE(code, '-', ''), code, months, COALESCE(coins, 0), 1, CASE WHEN used_by IS NULL THEN 0 ELSE 1 END, note, created FROM chillx_codes`),
        env.DB.prepare(`INSERT OR IGNORE INTO gift_redeems (key, user_id, at)
          SELECT REPLACE(code, '-', ''), used_by, COALESCE(used_at, created) FROM chillx_codes WHERE used_by IS NOT NULL`),
      ]);
      await setSetting(env.DB, "gift_v2", "1");
    }
    if (!ucols.includes("trial_at")) await alter(env, "ALTER TABLE users ADD COLUMN trial_at INTEGER"); // đã nhận phiếu trải nghiệm
    const gcols = (await env.DB.prepare("PRAGMA table_info(gift_codes)").all()).results.map((c) => c.name);
    if (!gcols.includes("kind")) await alter(env, "ALTER TABLE gift_codes ADD COLUMN kind TEXT NOT NULL DEFAULT 'gift'"); // gift | trial (phiếu trải nghiệm)
    if (!gcols.includes("days")) await alter(env, "ALTER TABLE gift_codes ADD COLUMN days INTEGER NOT NULL DEFAULT 0"); // thưởng ngày ChillX
    if (!ucols.includes("chillx_until")) await alter(env, "ALTER TABLE users ADD COLUMN chillx_until INTEGER"); // ChillX còn hạn đến
    if (!cols.includes("vip")) await alter(env, "ALTER TABLE videos ADD COLUMN vip INTEGER"); // 1 = độc quyền ChillX
    if (!cols.includes("vip_until")) await alter(env, "ALTER TABLE videos ADD COLUMN vip_until INTEGER"); // xem sớm: mở cho mọi người từ lúc này
    if (!cols.includes("hq_of")) await alter(env, "ALTER TABLE videos ADD COLUMN hq_of TEXT"); // bản chất lượng cao (4K) của phim nào
    if (!cols.includes("nx_of")) await alter(env, "ALTER TABLE videos ADD COLUMN nx_of TEXT"); // bản 720p riêng cho Switch của phim nào (status 'nx')
    if (!cols.includes("res")) await alter(env, "ALTER TABLE videos ADD COLUMN res INTEGER"); // chiều cao khung hình (720, 1080, 2160…)
    if (!cols.includes("ai_sub")) await alter(env, "ALTER TABLE videos ADD COLUMN ai_sub TEXT"); // phụ đề AI tiếng Việt (VTT) — ChillX
    if (!cols.includes("ai_lang")) await alter(env, "ALTER TABLE videos ADD COLUMN ai_lang TEXT"); // ngôn ngữ gốc AI nghe được
    if (!cols.includes("ai_src")) await alter(env, "ALTER TABLE videos ADD COLUMN ai_src TEXT"); // lời gốc (VTT) — học ngoại ngữ, ChillX
    if (!cols.includes("backup_of")) await alter(env, "ALTER TABLE videos ADD COLUMN backup_of TEXT"); // bản gốc trước khi cắt quảng cáo (status 'backup')
    if (!cols.includes("cuts")) await alter(env, "ALTER TABLE videos ADD COLUMN cuts TEXT"); // các đoạn đã cắt (giây, theo bản gốc) — JSON
    if (!cols.includes("nx_need")) await alter(env, "ALTER TABLE videos ADD COLUMN nx_need INTEGER"); // bản Switch bị bỏ sau khi cắt quảng cáo → cần tạo lại
    // Ảnh nhỏ cho thẻ phim (máy quản trị viên thu nhỏ rồi gửi lên): key = đường dẫn ảnh gốc + phiên bản
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS img_small (key TEXT PRIMARY KEY, path TEXT NOT NULL, img BLOB NOT NULL, created INTEGER NOT NULL)").run();
    if (!cols.includes("cut_ok")) await alter(env, "ALTER TABLE videos ADD COLUMN cut_ok INTEGER"); // bản gốc: lúc soát mép báo chuẩn / người xem xác nhận (đoạn cắt đổi → xoá)
    if (!cols.includes("ad_clean")) await alter(env, "ALTER TABLE videos ADD COLUMN ad_clean INTEGER"); // lúc đánh dấu "đã xoá quảng cáo" — không hiện trong Dò quảng cáo nữa
    if (!cols.includes("intro")) await alter(env, "ALTER TABLE videos ADD COLUMN intro TEXT"); // đoạn mở đầu [a, b] (giây) — tự nhận
    if (!cols.includes("credits")) await alter(env, "ALTER TABLE videos ADD COLUMN credits REAL"); // giây bắt đầu đoạn kết — tự nhận
    if (!cols.includes("ad_skip")) await alter(env, "ALTER TABLE videos ADD COLUMN ad_skip TEXT"); // đoạn quảng cáo trình phát tự bỏ qua [[a, b]] (không cắt file)
    if (!cols.includes("publish_at")) await alter(env, "ALTER TABLE videos ADD COLUMN publish_at INTEGER"); // công chiếu lúc (null = đã chiếu)
    if (!cols.includes("announced")) await alter(env, "ALTER TABLE videos ADD COLUMN announced INTEGER NOT NULL DEFAULT 1"); // 0 = chưa báo người theo dõi
    if (!cols.includes("adult")) await alter(env, "ALTER TABLE videos ADD COLUMN adult INTEGER NOT NULL DEFAULT 0"); // 1 = phim 18+
    if (!ucols.includes("adult")) await alter(env, "ALTER TABLE users ADD COLUMN adult INTEGER NOT NULL DEFAULT 0"); // 1 = được xem mục 18+
    if (!cols.includes("adult_x")) await alter(env, "ALTER TABLE videos ADD COLUMN adult_x TEXT"); // phim 18+ độc quyền: coin | chillx
    if (!cols.includes("adult_xprice")) await alter(env, "ALTER TABLE videos ADD COLUMN adult_xprice INTEGER"); // giá Coin riêng (null = giá mặc định)
    if (!ucols.includes("adult_vip_until")) await alter(env, "ALTER TABLE users ADD COLUMN adult_vip_until INTEGER"); // gói VIP 18+ còn hạn đến
    // Phụ đề phim trước khi duyệt bản này (để Hoàn lại / gỡ khỏi phim trả đúng bản cũ)
    const subcols = (await env.DB.prepare("PRAGMA table_info(subs)").all()).results.map((c) => c.name);
    if (!subcols.includes("prev_sub")) await alter(env, "ALTER TABLE subs ADD COLUMN prev_sub TEXT");
    if (!subcols.includes("prev_ai")) await alter(env, "ALTER TABLE subs ADD COLUMN prev_ai TEXT");
    if (!subcols.includes("lock")) await alter(env, "ALTER TABLE subs ADD COLUMN lock TEXT"); // tab đang làm bản này (chặn 2 tab cùng làm)
    if (!subcols.includes("qa")) await alter(env, "ALTER TABLE subs ADD COLUMN qa TEXT"); // AI tự chấm bản dịch: điểm + câu nghi lỗi (JSON)
    if (!subcols.includes("prev_set")) await alter(env, "ALTER TABLE subs ADD COLUMN prev_set INTEGER NOT NULL DEFAULT 0");
    if (!ucols.includes("adult_pin")) await alter(env, "ALTER TABLE users ADD COLUMN adult_pin TEXT"); // mã PIN vào Góc 18+ (đã băm)
    if (!ucols.includes("chillx_req")) await alter(env, "ALTER TABLE users ADD COLUMN chillx_req INTEGER"); // lúc gửi yêu cầu nâng cấp
    if (!pcols.includes("avatar")) await alter(env, "ALTER TABLE profiles ADD COLUMN avatar INTEGER"); // mốc giờ ảnh đại diện
    const scols = (await env.DB.prepare("PRAGMA table_info(series)").all()).results.map((c) => c.name);
    if (!scols.includes("intro_end")) await alter(env, "ALTER TABLE series ADD COLUMN intro_end REAL");
    if (!scols.includes("meta")) await alter(env, "ALTER TABLE series ADD COLUMN meta TEXT");
    if (!scols.includes("poster_v")) await alter(env, "ALTER TABLE series ADD COLUMN poster_v BLOB");
    if (!scols.includes("done")) await alter(env, "ALTER TABLE series ADD COLUMN done INTEGER NOT NULL DEFAULT 0"); // bộ đã hoàn thành: không gộp thêm tập
    if (!cols.includes("meta")) await alter(env, "ALTER TABLE videos ADD COLUMN meta TEXT");
    if (!cols.includes("poster_v")) await alter(env, "ALTER TABLE videos ADD COLUMN poster_v BLOB");
    if (!cols.includes("source")) await alter(env, "ALTER TABLE videos ADD COLUMN source TEXT"); // tên file gốc
    const ccols = (await env.DB.prepare("PRAGMA table_info(comments)").all()).results.map((c) => c.name);
    if (!ccols.includes("parent")) await alter(env, "ALTER TABLE comments ADD COLUMN parent TEXT");
    const lcols = (await env.DB.prepare("PRAGMA table_info(comment_likes)").all()).results.map((c) => c.name);
    if (!lcols.includes("emoji")) await alter(env, "ALTER TABLE comment_likes ADD COLUMN emoji TEXT");

    // Bucket R2 gắn thẳng vào Worker: tự thêm làm nguồn lưu (một lần) và nhập phim của bản cũ.
    if (env.MEDIA) {
      const d = env.DB;
      if (!(await getSetting(d, "r2b_registered"))) {
        await d.prepare("INSERT OR IGNORE INTO storages (id, kind, name, config, created) VALUES (?, 'r2b', ?, ?, ?)")
          .bind(R2B_ID, KINDS.r2b.label, JSON.stringify({ limitGb: "10" }), Date.now()).run();
        await setSetting(d, "r2b_registered", "1");
      }
      if (!(await getSetting(d, "legacy_imported"))) {
        const hasStorage = await d.prepare("SELECT 1 FROM storages WHERE id = ?").bind(R2B_ID).first();
        if (hasStorage) await importLegacy(env, d);
        await setSetting(d, "legacy_imported", "1");
      }
    }
    await setSetting(env.DB, "schema_v", SCHEMA_V);
  }
  return env.DB;
}
const getSetting = async (d, key) =>
  (await d.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first())?.value ?? null;
const setSetting = (d, key, value) =>
  d.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(key, value).run();

async function loadStorage(d, id) {
  const row = await d.prepare("SELECT * FROM storages WHERE id = ?").bind(id).first();
  if (!row) throw new HttpError(404, "Không tìm thấy nguồn lưu");
  return { ...row, config: JSON.parse(row.config) };
}

// Dung lượng từng nguồn: đã dùng, giới hạn, còn trống, số phim đang tải lên.
// R2/S3: tính từ thư viện, giới hạn theo limitGb (mặc định không giới hạn).
// Google Drive: dung lượng thật của tài khoản + các phim đang tải dở.
async function storageStats(d, env, rows) {
  const sums = Object.fromEntries((await d.prepare(`SELECT storage,
      COALESCE(SUM(size), 0) AS bytes,
      COALESCE(SUM(CASE WHEN status = 'uploading' THEN size ELSE 0 END), 0) AS pending,
      COALESCE(SUM(CASE WHEN status = 'uploading' THEN 1 ELSE 0 END), 0) AS active
      FROM videos GROUP BY storage`).all()).results.map((r) => [r.storage, r]));
  return Promise.all(rows.map(async (s) => {
    const u = sums[s.id] || { bytes: 0, pending: 0, active: 0 };
    let used = u.bytes;
    let limit = Number(s.config.limitGb) > 0 ? Number(s.config.limitGb) * 1e9 : null;
    if (s.kind === "gdrive") {
      const q = await providerFor("gdrive", env).quota(s.config).catch(() => null);
      if (q) {
        used = q.usage + u.pending;
        limit = limit ? Math.min(limit, q.limit) : q.limit;
      }
    }
    const free = limit == null ? Infinity : Math.max(0, limit - used);
    return { used, limit, free, active: u.active };
  }));
}

function publicStorage(row, defaultId, provider) {
  const config = {};
  for (const f of provider.fields) {
    if (provider.secrets.includes(f)) config[f] = row.config[f] ? "••••••" : "";
    else config[f] = row.config[f] || "";
  }
  return { id: row.id, kind: row.kind, name: row.name, config, isDefault: row.id === defaultId, created: row.created };
}

function cleanConfig(provider, input, previous = {}) {
  const config = {};
  for (const f of provider.fields) {
    let v = typeof input?.[f] === "string" ? input[f].trim() : "";
    // Ô bí mật để trống (hoặc còn dấu ••••) nghĩa là giữ giá trị cũ.
    if (provider.secrets.includes(f) && (!v || /^•+$/.test(v))) v = previous[f] || "";
    if (v) config[f] = v.slice(0, 2000);
  }
  return config;
}

// Ảnh bìa: JPEG/PNG/WebP, tối đa 1,5 MB (trình duyệt tự thu nhỏ trước khi gửi).
function checkImage(buf) {
  if (!buf.byteLength) throw new HttpError(400, "Chưa có ảnh");
  if (buf.byteLength > 1_500_000) throw new HttpError(413, "Ảnh bìa quá lớn (tối đa 1,5 MB)");
  const b = new Uint8Array(buf.slice(0, 12));
  const jpg = b[0] === 0xff && b[1] === 0xd8;
  const png = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  const webp = String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP";
  if (!jpg && !png && !webp) throw new HttpError(415, "Chỉ nhận ảnh JPEG, PNG hoặc WebP");
  return jpg ? "image/jpeg" : png ? "image/png" : "image/webp";
}
const imageType = (buf) => {
  const b = new Uint8Array(buf.slice(0, 4));
  return b[0] === 0x89 ? "image/png" : b[0] === 0x52 ? "image/webp" : "image/jpeg";
};

// Thông tin thêm của phim / bộ phim (người dùng tự điền).
const AGES = ["P", "K", "T13", "T16", "T18"];
function cleanMeta(m) {
  if (!m || typeof m !== "object") return null;
  const str = (v, n) => String(v ?? "").trim().slice(0, n);
  const int = (v, lo, hi) => { const x = Math.round(Number(v)); return Number.isFinite(x) && x >= lo && x <= hi ? x : null; };
  const out = {
    originalTitle: str(m.originalTitle, 200) || null,
    year: int(m.year, 1880, 2100),
    season: int(m.season, 1, 99),
    age: AGES.includes(m.age) ? m.age : null,
    genres: (Array.isArray(m.genres) ? m.genres : String(m.genres || "").split(","))
      .map((g) => str(g, 30)).filter(Boolean).slice(0, 8),
    totalEpisodes: int(m.totalEpisodes, 1, 9999),
    countries: (Array.isArray(m.countries) ? m.countries : String(m.countries || "").split(","))
      .map((g) => str(g, 30)).filter(Boolean).slice(0, 5),
    status: m.status === "done" || m.status === "ongoing" ? m.status : null,
    rating: (() => { const r = Math.round(Number(m.rating) * 10) / 10; return r > 0 && r <= 10 ? r : null; })(),
    cast: (Array.isArray(m.cast) ? m.cast : String(m.cast || "").split(","))
      .map((g) => str(g, 40)).filter(Boolean).slice(0, 20),
    ratingSource: m.ratingSource === "tmdb" ? "tmdb" : null,
    castInfo: Array.isArray(m.castInfo) ? m.castInfo.slice(0, 20).map((c) => ({
      name: str(c?.name, 40), original: str(c?.original, 40) || null, character: str(c?.character, 60) || null,
      photo: /^https?:\/\/[^\s"'<>]{5,300}$/.test(String(c?.photo || "")) ? String(c.photo) : null,
    })).filter((c) => c.name) : null,
    trailer: /^[A-Za-z0-9_-]{6,20}$/.test(String(m.trailer || "")) ? String(m.trailer) : null,
    imdbId: /^tt\d{5,10}$/.test(String(m.imdbId || "")) ? String(m.imdbId) : null,
    imdbRating: (() => { const r = Math.round(Number(m.imdbRating) * 10) / 10; return r > 0 && r <= 10 ? r : null; })(),
    imdbVotes: int(m.imdbVotes, 0, 1e9),
    tmdbVotes: int(m.tmdbVotes, 0, 1e9),
    tmdbId: int(m.tmdbId, 1, 1e9),
    tmdbType: m.tmdbType === "tv" || m.tmdbType === "movie" ? m.tmdbType : null,
    // Phim 18+ (FANZA): mã sản phẩm, hãng, ngày phát hành, thời lượng
    code: /^[A-Z0-9]{2,10}-\d{2,6}$/.test(String(m.code || "")) ? String(m.code) : null,
    studio: str(m.studio, 60) || null,
    release: /^\d{4}-\d{2}-\d{2}$/.test(String(m.release || "")) ? String(m.release) : null,
    minutes: int(m.minutes, 1, 2000),
  };
  if (!out.genres.length) out.genres = null;
  if (!out.cast.length) out.cast = null;
  return Object.values(out).some((v) => v != null) ? out : null;
}
const parseMeta = (t) => { try { return t ? JSON.parse(t) : null; } catch { return null; } };
// Lưu form "Thông tin phim": giữ lại những gì form không có (liên kết TMDB/IMDb, ảnh diễn viên, trailer…).
// Điểm vẫn giữ nguồn TMDB nếu người dùng không sửa con số.
function mergeMeta(oldRaw, body) {
  const old = parseMeta(oldRaw) || {};
  const m = { ...body };
  for (const k of ["countries", "castInfo", "trailer", "tmdbId", "tmdbType", "imdbId", "imdbVotes", "tmdbVotes", "code", "studio", "release", "minutes"]) if (!(k in m)) m[k] = old[k];
  if (!("imdbRating" in m)) m.imdbRating = old.imdbRating;
  const rating = Math.round(Number(m.rating) * 10) / 10;
  if (old.ratingSource === "tmdb" && rating === old.rating) m.ratingSource = "tmdb";
  const num = (v) => (v === "" || v == null ? null : Math.round(Number(v) * 10) / 10);
  if (num(m.imdbRating) !== num(old.imdbRating)) m.imdbVotes = null; // điểm IMDb tự nhập: bỏ số lượt chấm cũ
  // Đổi danh sách diễn viên bằng tay → bỏ ảnh của những người không còn trong danh sách
  if (Array.isArray(m.castInfo) && m.cast != null) {
    const names = new Set(String(Array.isArray(m.cast) ? m.cast.join(",") : m.cast).split(",").map((x) => x.trim()).filter(Boolean));
    m.castInfo = m.castInfo.filter((c) => names.has(c.name));
  }
  return cleanMeta(m);
}

// Ghi thông tin tìm được từ TMDB vào một phim lẻ hoặc một bộ phim (và các tập của bộ).
async function applyLookup(d, t, body, o2 = null) {
  const o = { info: true, poster: true, backdrop: true, episodes: true, stills: false, rename: false, ...(body.options || {}) };
  const info = await t.details(body.tmdbType === "movie" ? "movie" : "tv", Number(body.tmdbId), Number(body.season) || null)
    .catch((e) => { throw new HttpError(502, e.message); });
  const now = Date.now();
  const target = body.target || {};
  const imdb = o2 && info.imdbId ? await o2.rating(info.imdbId).catch(() => null) : null;
  const newMeta = (old) => cleanMeta({
    ...(old || {}),
    ...(o.info ? {
      originalTitle: info.originalTitle, year: info.year, age: info.age, genres: info.genres, countries: info.countries,
      cast: info.castInfo.map((c) => c.name), castInfo: info.castInfo, trailer: info.trailer,
      rating: info.rating, ratingSource: info.rating ? "tmdb" : null, tmdbVotes: info.votes || null,
      ...(info.type === "tv" ? { season: info.season, totalEpisodes: info.totalEpisodes, status: info.status } : {}),
    } : {}),
    tmdbId: info.id, tmdbType: info.type,
    imdbId: info.imdbId || old?.imdbId || null,
    ...(imdb ? { imdbRating: imdb.rating, imdbVotes: imdb.votes } : {}),
  });
  const done = imdb ? [`điểm IMDb ${imdb.rating}`] : [];
  const [posterImg, backdropImg] = await Promise.all([
    o.poster ? t.image(info.poster) : null, o.backdrop ? t.image(info.backdrop) : null,
  ]);

  if (target.kind === "video") {
    const v = await d.prepare("SELECT id, meta FROM videos WHERE id = ?").bind(String(target.id || "")).first();
    if (!v) throw new HttpError(404, "Không tìm thấy phim");
    const meta = newMeta(parseMeta(v.meta));
    const sets = ["meta = ?"], vals = [meta ? JSON.stringify(meta) : null];
    if (o.info && info.overview) { sets.push("description = ?"); vals.push(info.overview.slice(0, 2000)); done.push("thông tin & diễn viên"); }
    if (o.rename && info.title) { sets.push("title = ?"); vals.push(info.title.slice(0, 200)); done.push("tên phim"); }
    if (posterImg) { sets.push("poster_v = ?"); vals.push(posterImg); done.push("poster"); }
    if (backdropImg) { sets.push("thumb = ?"); vals.push(backdropImg); done.push("ảnh bìa"); }
    await d.prepare(`UPDATE videos SET ${sets.join(", ")}, updated = ? WHERE id = ?`).bind(...vals, now, v.id).run();
    return { ok: true, title: info.title, done };
  }

  // Bộ phim
  let name = String(target.name || "").trim();
  const rows = (await d.prepare("SELECT id, episode, title, description FROM videos WHERE series = ?").bind(name).all()).results;
  if (!rows.length) throw new HttpError(404, "Không tìm thấy bộ phim");
  if (o.rename && info.title) {
    const newName = info.type === "tv" && info.season > 1 ? `${info.title} Phần ${info.season}` : info.title;
    if (newName !== name) {
      await d.batch([
        ...rows.map((r) => d.prepare("UPDATE videos SET series = ?, updated = ? WHERE id = ?").bind(newName, now, r.id)),
        d.prepare("UPDATE OR IGNORE series SET name = ?, updated = ? WHERE name = ?").bind(newName, now, name),
      ]);
      name = newName;
      done.push("tên bộ phim");
    }
  }
  const old = await d.prepare("SELECT meta FROM series WHERE name = ?").bind(name).first();
  const meta = newMeta(parseMeta(old?.meta));
  await d.prepare(`INSERT INTO series (name, description, meta, updated) VALUES (?, ?, ?, ?)
      ON CONFLICT(name) DO UPDATE SET meta = excluded.meta,
        description = COALESCE(excluded.description, series.description), updated = excluded.updated`)
    .bind(name, o.info && info.overview ? info.overview.slice(0, 2000) : null, meta ? JSON.stringify(meta) : null, now).run();
  if (o.info) done.push("thông tin & diễn viên");
  if (posterImg) { await d.prepare("UPDATE series SET poster_v = ? WHERE name = ?").bind(posterImg, name).run(); done.push("poster"); }
  if (backdropImg) { await d.prepare("UPDATE series SET poster = ? WHERE name = ?").bind(backdropImg, name).run(); done.push("ảnh bìa"); }

  let epInfo = 0, epStills = 0;
  if (o.episodes || o.stills) {
    for (const r of rows) {
      const e = info.episodes.find((x) => x.episode === r.episode);
      if (!e) continue;
      const sets = [], vals = [];
      if (o.episodes && e.name && !/^(tập|episode)\s*\d+$/i.test(e.name.trim())) { sets.push("title = ?"); vals.push(e.name.slice(0, 200)); }
      if (o.episodes && e.overview) { sets.push("description = ?"); vals.push(e.overview.slice(0, 2000)); }
      if (o.stills && e.still) {
        const still = await t.image(e.still);
        if (still) { sets.push("thumb = ?"); vals.push(still); epStills++; }
      }
      if (sets.length) {
        await d.prepare(`UPDATE videos SET ${sets.join(", ")}, updated = ? WHERE id = ?`).bind(...vals, now, r.id).run();
        epInfo++;
      }
    }
    if (epInfo) done.push(`${epInfo} tập${epStills ? ` (${epStills} ảnh tập)` : ""}`);
  }
  return { ok: true, title: info.title, name, done };
}

// Khoá TMDB: Secret TMDB_KEY của Worker (an toàn nhất) hoặc khoá dán trong Cài đặt (lưu ở D1).
const tmdbKey = async (env, d) => env.TMDB_KEY || (await getSetting(d, "tmdb_key")) || "";
// Khoá FANZA (DMM Affiliate API): { apiId, affiliateId } hoặc null
const fanzaKey = async (env, d) => {
  if (env.FANZA_API_ID && env.FANZA_AFFILIATE_ID) return { apiId: env.FANZA_API_ID, affiliateId: env.FANZA_AFFILIATE_ID, secret: true };
  const k = JSON.parse((await getSetting(d, "fanza_key")) || "null");
  return k?.apiId && k?.affiliateId ? k : null;
};
// Tải ảnh từ máy chủ ảnh của FANZA (chỉ host của DMM, tối đa 3 MB)
async function fanzaImage(u) {
  if (!FANZA_IMG.test(String(u || ""))) return null;
  const res = await fetch(u, { cf: { cacheTtl: 86400, cacheEverything: true } }).catch(() => null);
  if (!res?.ok || !/^image\//.test(res.headers.get("content-type") || "") || missingImage(res.url)) return null;
  const buf = new Uint8Array(await res.arrayBuffer());
  return buf.length > 1000 && buf.length < 3_000_000 ? buf : null; // ảnh "now printing" của DMM rất nhỏ → bỏ
}
const omdbKey = async (env, d) => env.OMDB_KEY || (await getSetting(d, "omdb_key")) || "";
// Khoá API Claude (Anthropic) cho phụ đề studio (gọi qua proxy GEMINI_PROXY ở Mỹ vì Anthropic chặn trạm Hồng Kông): Secret ANTHROPIC_API_KEY trên Cloudflare, hoặc nhập trong Cài đặt
const claudeKey = async (env, d) => env.ANTHROPIC_API_KEY || (await getSetting(d, "anthropic_key")) || "";
// Khoá Gemini (Google AI Studio, miễn phí): Secret GEMINI_API_KEY hoặc nhập trong Cài đặt
const geminiKey = async (env, d) => env.GEMINI_API_KEY || (await getSetting(d, "gemini_key")) || "";
// Khoá OpenAI (ChatGPT, trả phí): Secret OPENAI_API_KEY hoặc nhập trong Cài đặt
const openaiKey = async (env, d) => env.OPENAI_API_KEY || (await getSetting(d, "openai_key")) || "";
// Model dò quảng cáo: Claude / ChatGPT / Gemini (cần khoá, xem ảnh khung hình) — còn lại (Workers AI) dùng các model nhìn ảnh miễn phí
const adEngine = async (env, d, pick) => (ai.ENGINES[pick]?.needs ? studioEngine(env, d, pick) : null);
// Model phụ đề studio cho một lần gọi: lựa chọn của lượt làm phụ đề → mặc định trong Cài đặt → GPT-OSS (Workers AI)
async function studioEngine(env, d, pick) {
  const id = ai.ENGINES[pick] ? pick : ai.ENGINES[await getSetting(d, "studio_engine")] ? await getSetting(d, "studio_engine") : ai.DEFAULT_ENGINE;
  const e = ai.ENGINES[id];
  if (e.gemini) {
    const key = await geminiKey(env, d);
    if (!key) throw new HttpError(400, "Chưa có khoá Gemini. Tạo miễn phí ở aistudio.google.com rồi dán trong Cài đặt → Phụ đề studio, hoặc chọn model Workers AI.");
    return { id, ...e, key };
  }
  if (e.openai) {
    const key = await openaiKey(env, d);
    if (!key) throw new HttpError(400, "Chưa có khoá API OpenAI. Thêm trong Cài đặt → Phụ đề studio, hoặc chọn model Workers AI (miễn phí).");
    return { id, ...e, key };
  }
  if (!e.claude) return { id, ...e };
  const key = await claudeKey(env, d);
  if (!key) throw new HttpError(400, "Chưa có khoá API Claude. Thêm trong Cài đặt → Phụ đề studio, hoặc chọn model Workers AI (miễn phí).");
  return { id, ...e, key };
}
const enginesInfo = async (env, d) => ({
  // Chưa chọn model mặc định trong Cài đặt mà có khoá Claude → Claude Opus (dịch hay nhất) là mặc định
  studioEngine: ai.ENGINES[await getSetting(d, "studio_engine")] ? await getSetting(d, "studio_engine") : (await claudeKey(env, d)) ? "claude-opus" : ai.DEFAULT_ENGINE,
  engines: Object.entries(ai.ENGINES).map(([id, e]) => ({ id, label: e.label, paid: !!e.paid, needs: e.needs || null, cost: ai.ENGINE_COST[id] ?? 0 })),
  claude: !!(await claudeKey(env, d)), claudeSecret: !!env.ANTHROPIC_API_KEY,
  gemini: !!(await geminiKey(env, d)), geminiSecret: !!env.GEMINI_API_KEY,
  openai: !!(await openaiKey(env, d)), openaiSecret: !!env.OPENAI_API_KEY,
});

// Mã bình luận của phim 18+ ("u-<id>" phim lẻ, "s-<tên bộ dạng slug>" cả bộ — giống trang web) để giấu / ẩn danh
const slugOf = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d")
  .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "bo-phim";
let adultKeysMemo = { at: 0, keys: new Set() };
async function adultTitleKeys(d) {
  if (Date.now() - adultKeysMemo.at < 60_000) return adultKeysMemo.keys;
  const keys = new Set();
  for (const r of (await d.prepare("SELECT id, series FROM videos WHERE adult = 1").all()).results) { keys.add("u-" + r.id); if (r.series) keys.add("s-" + slugOf(r.series)); }
  adultKeysMemo = { at: Date.now(), keys };
  return keys;
}
// Bình luận phim 18+ luôn ẩn danh (trừ với quản trị viên): cùng người trong cùng phim giữ cùng một số
const anonName = (uid, title) => { let h = 7; for (const c of uid + "|" + title) h = (h * 31 + c.charCodeAt(0)) >>> 0; return "Ẩn danh #" + (h % 9000 + 1000); };
// Bình luận & đánh giá của một phim, mới nhất trước.
async function listComments(d, url, user) {
  const title = String(url.searchParams.get("title") || "").slice(0, 120);
  const isAdult = (await adultTitleKeys(d)).has(title);
  if (isAdult && !(user?.role === "admin" || user?.adult)) return [];
  const anon = isAdult && user?.role !== "admin";
  const rows = (await d.prepare(`SELECT c.id, c.user_id, c.author, c.kind, c.stars, c.text, c.spoiler, c.created, c.parent,
      (SELECT COALESCE(l.emoji, 'like') FROM comment_likes l WHERE l.comment = c.id AND l.user_id = ?) AS my_reaction
      FROM comments c WHERE c.title = ? ORDER BY c.created DESC LIMIT 500`).bind(user?.id || "", title).all()).results;
  const reacts = {};
  for (const r of (await d.prepare(`SELECT l.comment, COALESCE(l.emoji, 'like') AS emoji, COUNT(*) AS n FROM comment_likes l
      JOIN comments c ON c.id = l.comment WHERE c.title = ? GROUP BY l.comment, COALESCE(l.emoji, 'like')`).bind(title).all()).results) {
    (reacts[r.comment] ||= {})[r.emoji] = r.n;
  }
  // Người bình luận đang có ChillX → huy hiệu + tên vàng
  const uids = [...new Set(rows.map((r) => r.user_id).filter((x) => x && x !== "owner"))];
  const cx = new Set(rows.some((r) => r.user_id === "owner") ? ["owner"] : []);
  for (let i = 0; i < uids.length; i += 90) {
    const part = uids.slice(i, i + 90);
    for (const u of (await d.prepare(`SELECT id, role, chillx, chillx_until FROM users WHERE id IN (${part.map(() => "?").join(",")})`).bind(...part).all()).results) {
      if (auth.chillxOf(u)) cx.add(u.id);
    }
  }
  return rows.map((r) => {
    const reactions = reacts[r.id] || {};
    const mine = !!user && r.user_id === user.id;
    return { id: r.id, author: anon ? (mine ? "Bạn (ẩn danh)" : anonName(r.user_id, title)) : r.author, kind: r.kind, stars: r.stars, text: r.text, parent: r.parent || null,
      spoiler: !!r.spoiler, created: r.created, reactions, likes: Object.values(reactions).reduce((a, n) => a + n, 0),
      myReaction: r.my_reaction || null, mine, cx: !anon && cx.has(r.user_id), anon };
  });
}
// Cảm xúc kiểu mạng xã hội cho bình luận và cho phim: mỗi người một cảm xúc, bấm lại để bỏ.
const COMMENT_EMOJI = ["like", "love", "care", "haha", "wow", "sad", "angry"];
const TITLE_EMOJI = COMMENT_EMOJI;
async function titleReactions(d, title, user) {
  const rows = (await d.prepare(`SELECT emoji, COUNT(*) AS n, MAX(user_id = ?) AS me FROM title_reactions
      WHERE title = ? AND emoji IN (${TITLE_EMOJI.map(() => "?").join(", ")}) GROUP BY emoji`)
    .bind(user?.id || "", title, ...TITLE_EMOJI).all()).results;
  return { counts: Object.fromEntries(rows.map((r) => [r.emoji, r.n])), mine: rows.filter((r) => r.me).map((r) => r.emoji) };
}
// Tổng hợp cho bảng xếp hạng: số bình luận, số đánh giá và điểm trung bình của từng phim.
async function commentSummary(d, user = null) {
  const hide = user?.role === "admin" || user?.adult ? new Set() : await adultTitleKeys(d);
  const rows = (await d.prepare(`SELECT title, COUNT(*) AS n, SUM(kind = 'review') AS reviews,
      AVG(CASE WHEN kind = 'review' THEN stars END) AS avg, MAX(created) AS last FROM comments GROUP BY title`).all()).results.filter((r) => !hide.has(r.title));
  return Object.fromEntries(rows.map((r) => [r.title, { n: r.n, reviews: r.reviews || 0,
    avg: r.avg ? Math.round(r.avg * 10) / 10 : null, last: r.last }]));
}
// Bình luận mới nhất trên toàn trang (không kèm nội dung tiết lộ).
// Phim 18+ không bao giờ hiện ở "bình luận mới" của trang chính
async function recentComments(d) {
  const hide = await adultTitleKeys(d);
  const rows = (await d.prepare(`SELECT id, title, author, kind, stars, text, spoiler, created FROM comments
      WHERE parent IS NULL ORDER BY created DESC LIMIT 60`).all()).results.filter((r) => !hide.has(r.title)).slice(0, 30);
  return rows.map((r) => ({ id: r.id, title: r.title, author: r.author, kind: r.kind, stars: r.stars,
    text: r.spoiler ? "" : r.text.slice(0, 280), spoiler: !!r.spoiler, created: r.created }));
}

// ---------- Khám phá (TMDB) ----------
// Ai đã đăng nhập đều dùng được; khách dùng được khi danh sách phim đang công khai.
// Kết quả được lưu đệm ở Cloudflare (danh sách 6 giờ, chi tiết 12 giờ) để nhanh và đỡ tốn lượt gọi TMDB.
async function handleExplore(env, d, url, path, user) {
  if (!user && !(await publicCatalogOn(env))) throw new HttpError(401, "Cần đăng nhập");
  const key = await tmdbKey(env, d);
  if (!key) throw new HttpError(503, "Chưa có khoá TMDB — chủ trang thêm trong Cài đặt → Tự tìm thông tin phim");
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKey = new Request("https://explore.cache" + path + url.search);
  const hit = cache && (await cache.match(cacheKey).catch(() => null));
  if (hit) return hit;
  const x = explore(env, key);
  const p = Math.min(500, Math.max(1, Number(url.searchParams.get("page")) || 1));
  const q = (k) => String(url.searchParams.get(k) || "").slice(0, 100);
  let data, ttl = 6 * 3600;
  try {
    if (path === "/api/explore/list") data = await x.list(q("name"), p);
    else if (path === "/api/explore/discover") {
      data = await x.discover(q("type"), { genre: q("genre").replace(/[^0-9,|]/g, ""), country: q("country").replace(/[^A-Z]/g, "").slice(0, 2),
        sort: q("sort"), year: Number(q("year")) || null, p });
    } else if (path === "/api/explore/search") data = q("q").trim() ? await x.search(q("q").trim(), p) : { page: 1, pages: 1, results: [] };
    else if (path === "/api/explore/genres") { data = await x.genres(); ttl = 7 * 86400; }
    else {
      const m = path.match(/^\/api\/explore\/title\/(movie|tv)\/(\d{1,9})$/);
      if (!m) throw new HttpError(404, "Không tìm thấy");
      data = await x.title(m[1], Number(m[2]));
      const ok = await omdbKey(env, d);
      if (ok && data.imdbId) {
        const r = await omdb(env, ok).rating(data.imdbId).catch(() => null);
        if (r) Object.assign(data, { imdbRating: r.rating, imdbVotes: r.votes });
      }
      ttl = 12 * 3600;
    }
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(e.status || 502, e.message);
  }
  const res = new Response(JSON.stringify(data), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${ttl}` },
  });
  if (cache) await cache.put(cacheKey, res.clone()).catch(() => {});
  return res;
}

// ---------- Tài khoản ----------
const publicUser = (u) => (u ? { username: u.username, role: u.role, owner: !!u.owner, chillx: !!u.chillx, chillxLife: !!u.chillxLife,
  chillxUntil: u.chillxUntil || null, chillxReq: u.chillxReq || null, balance: u.balance || 0, adult: u.role === "admin" || !!u.adult,
  adultVipUntil: u.adultVipUntil || null } : null);
function vipFields(body) {
  const mode = body.vip;
  if (mode === "chillx") return [1, null];
  if (mode === "admin") return [2, null]; // chỉ quản trị viên: ẩn hẳn với mọi tài khoản khác
  if (mode === "early") {
    const until = Number(new Date(body.vipUntil)) || Number(body.vipUntil);
    if (!Number.isFinite(until) || until < Date.now()) throw new HttpError(400, "Ngày mở cho mọi người phải ở tương lai");
    return [1, until];
  }
  return [0, null];
}
const asHttp = (e) => { throw Object.assign(new HttpError(e.status || 500, e.message), e.quota ? { quota: true } : {}); };
function withCookies(res, cookies) {
  for (const c of cookies) res.headers.append("set-cookie", c);
  return res;
}

// ---------- Hồ sơ ----------
const MAX_PROFILES = 5;
const MAX_PROFILES_CHILLX = 8;
const COLORS = ["#e50914", "#2f80ed", "#27ae60", "#f2994a", "#9b51e0", "#eb5757", "#00b8d9", "#f2c94c"];
const STATE_KEYS = ["progress", "favs", "watched", "ratings", "tmdb", "marks"];
function profileFields(body) {
  const name = String(body.name || "").trim().slice(0, 30);
  if (!name) throw new HttpError(400, "Hãy nhập tên hồ sơ");
  const color = COLORS.includes(body.color) ? body.color : COLORS[0];
  return { name, color, kids: body.kids ? 1 : 0 };
}

// Gộp dữ liệu hồ sơ từ nhiều thiết bị:
// - progress, ratings: từng mục, mục nào cập nhật sau thì thắng (kể cả mục đã xoá có deleted: true)
// - watched: hợp của hai danh sách
// - favs: cả danh sách, bản nào cập nhật sau thì thắng
function mergeState(key, oldVal, newVal, oldUpdated, newUpdated) {
  if (key === "progress" || key === "ratings" || key === "tmdb" || key === "marks") {
    const a = oldVal && typeof oldVal === "object" ? oldVal : {};
    const b = newVal && typeof newVal === "object" ? newVal : {};
    const out = { ...a };
    for (const [id, e] of Object.entries(b)) {
      if (!e || typeof e !== "object") continue;
      if (!out[id] || (Number(e.updated) || 0) >= (Number(out[id].updated) || 0)) out[id] = e;
    }
    // Bỏ các mục đã xoá quá 90 ngày
    const cutoff = Date.now() - 90 * 86_400_000;
    for (const [id, e] of Object.entries(out)) if (e.deleted && (e.updated || 0) < cutoff) delete out[id];
    return out;
  }
  if (key === "watched") {
    const list = [...(Array.isArray(newVal) ? newVal : []), ...(Array.isArray(oldVal) ? oldVal : [])];
    return [...new Set(list.map(String))].slice(0, 5000);
  }
  const fresh = newUpdated >= oldUpdated ? newVal : oldVal;
  return Array.isArray(fresh) ? fresh.map(String).slice(0, 2000) : [];
}

// Tên bộ phim (tối đa 200 ký tự) và số tập (1–9999); rỗng nghĩa là phim lẻ.
function seriesFields(body) {
  const series = String(body.series ?? "").trim().slice(0, MAX_TITLE) || null;
  const ep = Number(body.episode);
  const episode = series && Number.isInteger(ep) && ep >= 1 && ep <= 9999 ? ep : null;
  return { series, episode };
}

// Mã trang của bộ phim, giống slug() ở js/cloud.js ("s-" + slug(tên bộ)) — để xoá bình luận của bộ.
const seriesSlug = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d")
  .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "bo-phim";

// Xoá phim: file trên nguồn lưu, dòng trong D1, bình luận / lượt thích của phim;
// bộ phim không còn tập nào thì xoá luôn thông tin bộ (mô tả, ảnh bìa, mốc mở đầu) và bình luận của bộ.
// strict: nguồn lưu báo lỗi khi xoá file thì dừng (xoá một phim); không thì bỏ qua lỗi (xoá nhiều phim).
async function deleteVideos(d, env, ids, { strict = false } = {}) {
  const removed = [];
  const seriesTouched = new Set();
  const storageCache = new Map();
  for (const id of ids) {
    const v = await d.prepare("SELECT id, storage, ref, series FROM videos WHERE id = ?").bind(id).first();
    if (!v) continue;
    if (v.storage !== "link" && v.ref) {
      if (!storageCache.has(v.storage)) storageCache.set(v.storage, await loadStorage(d, v.storage).catch(() => null));
      const storage = storageCache.get(v.storage);
      if (storage) {
        await providerFor(storage.kind, env).remove(storage.config, v.ref)
          .catch((e) => { if (strict) throw new HttpError(502, e.message); });
      }
    }
    await d.batch([
      d.prepare("DELETE FROM videos WHERE id = ?").bind(id),
      d.prepare("DELETE FROM uploads WHERE video = ?").bind(id),
      ...titleCleanup(d, "u-" + id),
    ]);
    if (v.series) seriesTouched.add(v.series);
    removed.push(id);
  }
  // Xoá phim gốc: bản 4K đi kèm trở lại thành phim riêng (không mất file); bản gốc trước khi cắt quảng cáo thì xoá theo
  for (const id of removed) await d.prepare("UPDATE videos SET hq_of = NULL WHERE hq_of = ?").bind(id).run();
  if (removed.length) await purgeBackups(d, env, { ids: removed }).catch(() => {});
  if (removed.length) await purgeNx(d, env, removed).catch(() => {});
  if (removed.length) mediaVideo.clear();
  for (const name of seriesTouched) {
    const left = await d.prepare("SELECT 1 FROM videos WHERE LOWER(series) = LOWER(?) LIMIT 1").bind(name).first();
    if (left) continue;
    await d.batch([
      d.prepare("DELETE FROM series WHERE LOWER(name) = LOWER(?)").bind(name),
      ...titleCleanup(d, "s-" + seriesSlug(name)),
    ]);
  }
  return removed;
}
const titleCleanup = (d, title) => [
  d.prepare("DELETE FROM comment_likes WHERE comment IN (SELECT id FROM comments WHERE title = ?)").bind(title),
  d.prepare("DELETE FROM comments WHERE title = ?").bind(title),
  d.prepare("DELETE FROM title_reactions WHERE title = ?").bind(title),
];

// Bản gốc trước khi cắt quảng cáo: giữ 7 ngày để xem lại / khôi phục, sau đó tự xoá (cả file trên nguồn lưu)
const BACKUP_DAYS = 7;
async function purgeBackups(d, env, { ids = null } = {}) {
  const rows = ids
    ? (await d.prepare(`SELECT id, storage, ref FROM videos WHERE status = 'backup' AND backup_of IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results
    : (await d.prepare("SELECT id, storage, ref FROM videos WHERE status = 'backup' AND created < ? LIMIT 20").bind(Date.now() - BACKUP_DAYS * 86_400_000).all()).results;
  for (const r of rows) {
    if (r.storage !== "link" && r.ref) {
      const st = await loadStorage(d, r.storage).catch(() => null);
      if (st) await providerFor(st.kind, env).remove(st.config, r.ref).catch(() => {});
    }
    await d.prepare("DELETE FROM videos WHERE id = ?").bind(r.id).run();
  }
  return rows.length;
}
// Bản Switch 720p (status 'nx'): xoá theo phim gốc — khi xoá phim, đổi file (cắt quảng cáo / nén lại) hoặc tải bản Switch mới
async function purgeNx(d, env, ids) {
  if (!ids.length) return 0;
  const rows = (await d.prepare(`SELECT id, storage, ref FROM videos WHERE status = 'nx' AND nx_of IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results;
  for (const r of rows) {
    if (r.storage !== "link" && r.ref) {
      const st = await loadStorage(d, r.storage).catch(() => null);
      if (st) await providerFor(st.kind, env).remove(st.config, r.ref).catch(() => {});
    }
    await d.batch([d.prepare("DELETE FROM videos WHERE id = ?").bind(r.id), d.prepare("DELETE FROM media_probe WHERE id = ?").bind(r.id)]);
  }
  return rows.length;
}
async function restoreBackup(d, env, id) {
  const [a, bu] = await Promise.all([
    d.prepare("SELECT id, storage, ref, nx_need FROM videos WHERE id = ? AND status = 'ready'").bind(id).first(),
    d.prepare("SELECT * FROM videos WHERE status = 'backup' AND backup_of = ?").bind(id).first(),
  ]);
  if (!a || !bu) return false;
  await d.batch([
    d.prepare("UPDATE videos SET storage = ?, ref = ?, url = ?, type = ?, size = ?, duration = ?, res = COALESCE(?, res), subtitle = ?, ai_sub = ?, ai_src = ?, intro = ?, credits = ?, ad_skip = ?, updated = ? WHERE id = ?")
      .bind(bu.storage, bu.ref, bu.url, bu.type, bu.size, bu.duration, bu.res, bu.subtitle, bu.ai_sub, bu.ai_src, bu.intro, bu.credits, bu.ad_skip ?? null, Date.now(), id),
    d.prepare("DELETE FROM videos WHERE id = ?").bind(bu.id),
    d.prepare("UPDATE cut_log SET restored_at = ? WHERE video = ? AND restored_at IS NULL").bind(Date.now(), id),
    d.prepare("UPDATE videos SET ad_clean = NULL, nx_need = NULL WHERE id = ?").bind(id), // khôi phục bản gốc → quảng cáo quay lại
  ]);
  // Bản Switch đã cắt theo phim gốc (không còn đánh dấu "còn quảng cáo") → giờ lệch với bản gốc vừa khôi phục → bỏ (tạo lại ở Kiểm tra định dạng nếu cần)
  if (!a.nx_need) await purgeNx(d, env, [id]).catch(() => {});
  if (a.storage !== "link" && a.ref && a.ref !== bu.ref) {
    const st = await loadStorage(d, a.storage).catch(() => null);
    if (st) await providerFor(st.kind, env).remove(st.config, a.ref).catch(() => {});
  }
  return true;
}
// Đoạn cắt lần sau tính theo phim đã cắt → đổi về thời gian của bản gốc rồi gộp với các đoạn cắt trước
function composeCuts(prev, next) {
  const p = [...prev].sort((x, y) => x[0] - y[0]);
  const toOrig = (t) => { let o = t; for (const [a, b] of p) { if (a <= o) o += b - a; else break; } return o; };
  const all = [...p, ...next.map(([a, b]) => [toOrig(a), toOrig(a) + (b - a)])].sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const [a, b] of all) { const l = out[out.length - 1]; if (l && a <= l[1] + 0.01) l[1] = Math.max(l[1], b); else out.push([a, b]); }
  return out;
}

const videoRows = async (d) => (await d.prepare(`SELECT id, title, duration, size, type, storage, CASE WHEN storage = 'link' AND type = 'embed' THEN url END AS url, created, updated,
    series, episode, description, meta, source, hq_of, res, vip, vip_until, adult, adult_x, adult_xprice, publish_at, intro, credits, ad_skip, poster_v IS NOT NULL AS has_vposter,
    thumb IS NOT NULL AS has_thumb, subtitle IS NOT NULL AS has_sub, ai_sub IS NOT NULL AS has_ai, ai_src IS NOT NULL AS has_src, ai_lang, ad_clean, nx_need
    FROM videos WHERE status = 'ready' ORDER BY created DESC`).all()).results;

// Danh sách phim cho người đã đăng nhập (đọc phim và tên nguồn lưu song song)
// Công chiếu hẹn giờ: tới giờ mới hiện với người xem (quản trị viên luôn thấy, kèm giờ hẹn)
const unreleased = (v) => v.publish_at && v.publish_at > Date.now();
const adminOnly = (v) => v.vip === 2; // "Ai được xem: chỉ quản trị viên"
// Phim 18+: chỉ quản trị viên và tài khoản được quản trị cấp quyền mới thấy / xem được
const adultBlocked = (v, user) => !!v.adult && !(user?.role === "admin" || user?.adult);
// Phim 18+: xem miễn phí; phụ đề trả phí, mở khoá theo phim lẻ / cả bộ — 20.000 Coin (quản trị đổi được trong Cài đặt; 0 = miễn phí)
// Phim độc quyền: "coin" (mua lẻ, giá riêng hoặc mặc định 50.000) | "chillx" (chỉ ChillX). Gói VIP 18+ (theo tháng) xem mọi phim độc quyền + phụ đề miễn phí
const ADULT_SUB_PRICE = 20_000, ADULT_X_PRICE = 50_000, ADULT_VIP_PRICE = 99_000;
const ADULT_VIP_PLANS = { 1: 1, 3: 2.7, 6: 5 }; // số tháng → hệ số giá (mua dài rẻ hơn)
async function adultPrices(d) {
  const n = async (k, def) => { const v = await getSetting(d, k), x = Number(v); return v != null && v !== "" && Number.isFinite(x) && x >= 0 ? Math.round(x) : def; };
  return { watch: 0, sub: await n("adult_sub_price", ADULT_SUB_PRICE), excl: await n("adult_x_price", ADULT_X_PRICE), vip: await n("adult_vip_price", ADULT_VIP_PRICE) };
}
const vip18 = (user) => user?.role === "admin" || (user?.adultVipUntil || 0) > Date.now();
const xPrice = (v, prices) => (v.adult_xprice != null ? v.adult_xprice : prices.excl);
// Độc quyền: { adultX: "coin" | "chillx" | null, adultXPrice: số Coin | null (giá mặc định) }
function adultXFields(body) {
  const x = ["coin", "chillx"].includes(body.adultX) ? body.adultX : null;
  const p = x === "coin" && body.adultXPrice !== "" && body.adultXPrice != null ? Math.round(Number(body.adultXPrice)) : null;
  if (p != null && (!Number.isFinite(p) || p < 0 || p > 100_000_000)) throw new HttpError(400, "Giá Coin không hợp lệ");
  return [x, p];
}
const adultKey = (v) => (v.series ? "s:" + String(v.series).toLowerCase() : "v:" + v.id);
// Phim 18+ gốc của một dòng phim (bản 4K / bản 720p trỏ về phim gốc); không phải 18+ → null
async function adultBase(d, v) {
  const pid = v.hq_of || v.nx_of;
  if (!pid) return v.adult ? v : null;
  const p = await d.prepare("SELECT id, title, series, adult, adult_x, adult_xprice FROM videos WHERE id = ?").bind(pid).first();
  return p?.adult || v.adult ? p || v : null;
}
// Được xem (kind "watch") / bật phụ đề (kind "sub") chưa: phim thường xem miễn phí; độc quyền Coin phải mua (hoặc VIP 18+);
// độc quyền ChillX cần ChillX (hoặc VIP 18+); phụ đề phải mua (VIP 18+ miễn phí). Quản trị viên luôn được
async function adultPaid(d, user, base, kind) {
  if (user?.role === "admin") return true;
  if (!user?.adult) return false;
  if (kind === "watch" && !base.adult_x) return true;
  if (vip18(user)) return true;
  if (kind === "watch" && base.adult_x === "chillx") return !!user.chillx;
  const prices = await adultPrices(d);
  if ((kind === "sub" ? prices.sub : xPrice(base, prices)) === 0) return true;
  return !!(await d.prepare("SELECT 1 FROM adult_unlocks WHERE user_id = ? AND k = ? AND kind = ?").bind(user.id, adultKey(base), kind).first());
}
async function videoList(d, { admin = true, adult = admin, user = null } = {}) {
  const userId = user?.id || null;
  const [rows0, st, bk, nx] = await Promise.all([videoRows(d), d.prepare("SELECT id, name FROM storages").all(),
    d.prepare("SELECT id, backup_of, cuts, size, created, updated, cut_ok FROM videos WHERE status = 'backup'").all(),
    d.prepare("SELECT nx_of, size, res FROM videos WHERE status = 'nx'").all()]);
  const lite = new Map(nx.results.map((r) => [r.nx_of, r]));
  const backups = new Map(bk.results.map((r) => [r.backup_of, r]));
  // Bản 4K của phim 18+ cũng là 18+ (không để lộ thành phim riêng)
  const adultIds = new Set(rows0.filter((v) => v.adult).map((v) => v.id));
  const rows = (admin ? rows0 : rows0.filter((v) => !unreleased(v) && !adminOnly(v))).filter((v) => adult || !(v.adult || adultIds.has(v.hq_of)));
  // Phim 18+ đã mở khoá (xem / phụ đề) của tài khoản này
  const prices = adult && adultIds.size ? await adultPrices(d) : null;
  const paid = new Set(!admin && userId && adultIds.size && adult
    ? (await d.prepare("SELECT k, kind FROM adult_unlocks WHERE user_id = ?").bind(userId).all()).results.map((r) => r.k + "|" + r.kind) : []);
  const vip = vip18(user);
  const unlockOf = (v) => (admin || vip ? { watch: true, sub: true } : {
    watch: !v.adult_x || (v.adult_x === "chillx" ? !!user?.chillx : xPrice(v, prices) === 0 || paid.has(adultKey(v) + "|watch")),
    sub: prices.sub === 0 || paid.has(adultKey(v) + "|sub") });
  const names = Object.fromEntries(st.results.map((s) => [s.id, s.name]));
  // Bản chất lượng cao (4K) không hiện thành phim riêng mà gắn vào phim gốc; chỉ tài khoản ChillX phát được
  const hq = new Map(rows.filter((v) => v.hq_of).map((v) => [v.hq_of, v]));
  return rows.filter((v) => !v.hq_of || !rows.some((p) => p.id === v.hq_of)).map((v) => {
    const out = publicVideo(v, names);
    if (unreleased(v)) out.publishAt = v.publish_at;
    else if (v.publish_at) out.airedAt = v.publish_at; // phim hẹn giờ đã lên sóng: nhãn "Mới / Tập mới" tính từ lúc này
    const h = hq.get(v.id);
    const bu = backups.get(v.id);
    // Có bản 720p nhẹ (bản Switch) → trang web dùng khi tiết kiệm dữ liệu 4G (?lite=1)
    const lt = lite.get(v.id);
    if (v.adult) {
      out.unlock = unlockOf(v);
      out.price = { watch: v.adult_x === "coin" ? xPrice(v, prices) : 0, sub: prices.sub };
      if (v.adult_x) { out.excl = v.adult_x; if (admin) out.xprice = v.adult_xprice; } // phim độc quyền Góc 18+ (giá riêng: chỉ quản trị thấy)
    }
    if (lt) out.lite = { size: lt.size, res: lt.res || 720 };
    // Đã cắt quảng cáo: bản gốc còn giữ tới hạn (chỉ quản trị viên phát được)
    if (bu) out.backup = { id: bu.id, cuts: parseCutsJson(bu.cuts), size: bu.size, created: bu.created, until: bu.created + BACKUP_DAYS * 86_400_000, ok: !!bu.cut_ok,
      video: `/media/${bu.id}/video?v=${bu.updated}` };
    if (h) {
      const hb = backups.get(h.id);
      out.hq = { id: h.id, title: h.title, size: h.size, res: h.res || null, storageName: h.storage === "link" ? "Liên kết" : names[h.storage] || "?",
        video: `/media/${h.id}/video?v=${h.updated}`, ...(hb ? { backup: { video: `/media/${hb.id}/video?v=${hb.updated}` } } : {}) };
    }
    return out;
  });
}
async function profileList(d, user) {
  return (await d.prepare("SELECT id, name, color, kids, avatar FROM profiles WHERE COALESCE(owner, 'owner') = ? ORDER BY created")
    .bind(user.id).all()).results.map((p) => ({ ...p, kids: !!p.kids, avatar: p.avatar || null }));
}

async function seriesList(d) {
  const rows = (await d.prepare(`SELECT name, description, updated, intro_end, meta, done,
      poster IS NOT NULL AS has_poster, poster_v IS NOT NULL AS has_vposter FROM series`).all()).results;
  return rows.map((r) => ({
    name: r.name, description: r.description || "", introEnd: r.intro_end || null, meta: parseMeta(r.meta), done: !!r.done,
    vposter: r.has_vposter ? `/media/series-vposter?name=${encodeURIComponent(r.name)}&v=${r.updated}` : null,
    poster: r.has_poster ? `/media/series-poster?name=${encodeURIComponent(r.name)}&v=${r.updated}` : null,
  }));
}

// Chế độ "danh sách phim công khai": mặc định bật; tắt trong Cài đặt.
async function publicCatalogOn(env) {
  if (!env.DB) return false;
  const v = await getSetting(await db(env), "public_catalog");
  return v !== "0";
}

const parseCutsJson = (t) => { try { const x = JSON.parse(t || "[]"); return Array.isArray(x) ? x : []; } catch { return []; } };

// Trang xem của các web quen → link nhúng chính thức của họ (null = không nhận ra)
function embedUrl(u) {
  const h = u.hostname.replace(/^(www|m)\./, "");
  const yt = h === "youtu.be" ? u.pathname.slice(1) : h.endsWith("youtube.com") ? u.searchParams.get("v") || u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]+)/)?.[1] : null;
  if (yt) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(yt.split("/")[0])}?rel=0`;
  const gd = h === "drive.google.com" && u.pathname.match(/\/file\/d\/([\w-]+)/)?.[1];
  if (gd) return `https://drive.google.com/file/d/${gd}/preview`;
  const vm = h === "vimeo.com" && u.pathname.match(/^\/(\d+)/)?.[1];
  if (vm) return `https://player.vimeo.com/video/${vm}`;
  const dm = (h === "dailymotion.com" && u.pathname.match(/\/video\/(\w+)/)?.[1]) || (h === "dai.ly" && u.pathname.slice(1));
  if (dm) return `https://www.dailymotion.com/embed/video/${dm}`;
  return null;
}

function publicVideo(v, storageNames) {
  return {
    id: v.id, title: v.title, duration: v.duration, size: v.size, type: v.type, res: v.res || null,
    series: v.series || null, episode: v.episode ?? null, description: v.description || "", source: v.source || null,
    meta: parseMeta(v.meta),
    // Độc quyền ChillX (vip_until: mở cho mọi người từ lúc này — "ChillX xem trước")
    vip: v.vip === 2 ? { admin: true } : v.vip && (!v.vip_until || v.vip_until > Date.now()) ? { until: v.vip_until || null } : null,
    vposter: v.has_vposter ? `/media/${v.id}/vposter.jpg?v=${v.updated}` : null,
    adult: !!v.adult,
    storage: v.storage, storageName: v.storage === "link" ? "Liên kết" : storageNames[v.storage] || "?",
    embed: v.storage === "link" && v.type === "embed" ? v.url : undefined, // phát nhúng trang web khác
    created: v.created,
    video: `/media/${v.id}/video?v=${v.updated}`,
    thumb: v.has_thumb ? `/media/${v.id}/thumb.jpg?v=${v.updated}` : null,
    subtitle: v.has_sub ? `/media/${v.id}/sub.vtt?v=${v.updated}` : null,
    // Phụ đề AI: chỉ ChillX tải được (máy chủ kiểm tra); lang = ngôn ngữ gốc của phim
    aiSub: v.has_ai ? { url: `/media/${v.id}/ai.vtt?v=${v.updated}`, lang: v.ai_lang || null, src: v.has_src ? `/media/${v.id}/src.vtt?v=${v.updated}` : null } : null,
    intro: parseCutsJson(v.intro)[0] != null ? parseCutsJson(v.intro) : null, credits: v.credits || null,
    adSkip: v.ad_skip ? parseCutsJson(v.ad_skip) : undefined, // đoạn quảng cáo trình phát tự bỏ qua
    adClean: v.ad_clean || null, // đã xoá quảng cáo (mốc giờ) — không hiện trong Dò quảng cáo
    nxNeed: v.nx_need ? true : undefined, // bản Switch đã bị bỏ khi cắt quảng cáo → cần tạo lại
  };
}

// ---------- API ----------
// Bật lại Góc 18+ cho ứng dụng Android / trang Switch: đổi thành true (kèm ADULT_ZONE trong app)
const ADULT_IN_APPS = false;
async function handleApi(request, env, url) {
  const path = url.pathname;
  const method = request.method;
  chillx.useEnv(env);
  // Góc 18+ trên ứng dụng (Android "android", trang Switch "nx") đang tắt: không gửi phim 18+, chặn mọi API 18+
  // Nhận cả ứng dụng NetChill.nro / trình duyệt Switch qua User-Agent (bản NRO không gửi x-fimll-app → trước đây vẫn nhận phim 18+)
  const fromApp = !ADULT_IN_APPS && (!!request.headers.get("x-fimll-app") || /NetChillNX|Nintendo/i.test(request.headers.get("user-agent") || ""));
  if (fromApp && (path.startsWith("/api/adult/") || path.startsWith("/api/account/adult"))) throw new HttpError(403, "Góc 18+ không có trên ứng dụng");
  // Chống giả mạo yêu cầu từ trang web khác (CSRF): thao tác ghi phải đến từ chính trang này
  if (method !== "GET" && method !== "HEAD" && path !== "/api/pay/sepay") {
    const origin = request.headers.get("origin");
    const site = request.headers.get("sec-fetch-site");
    // (phần phim gửi bằng "tải dưới nền" do trình duyệt tự gửi nên chỉ kiểm tra Origin)
    const bgPart = /^\/api\/upload\/[a-z0-9]+\/part$/.test(path);
    if ((origin && origin !== url.origin) || (!bgPart && site && site !== "same-origin" && site !== "none")) {
      throw new HttpError(403, "Yêu cầu không hợp lệ");
    }
  }

  // Mở trang: trạng thái + (boot=1) danh sách phim, bộ phim, hồ sơ trong MỘT lượt gọi, các câu đọc chạy song song
  if (path === "/api/status") {
    const d = env.DB ? await db(env) : null;
    const [user, publicCatalog] = await Promise.all([
      d && env.FIMLL_PASSWORD ? auth.currentUser(request, env, d, { fresh: true }) : null,
      d ? publicCatalogOn(env) : false,
    ]);
    const out = { enabled: true, configured: !!env.FIMLL_PASSWORD, db: !!env.DB, authed: !!user, publicCatalog, user: publicUser(user) };
    if (user && url.searchParams.get("boot")) {
      const [videos, series, profiles] = await Promise.all([videoList(d, { admin: user.role === "admin", adult: !fromApp && (user.role === "admin" || !!user.adult), user }), seriesList(d), profileList(d, user)]);
      out.boot = { videos, series, profiles };
    }
    return json(out);
  }

  // Danh sách phim công khai: ai cũng xem được tên, ảnh, mô tả, danh sách tập — KHÔNG có link phát phim.
  if ((path === "/api/public/videos" || path === "/api/public/series") && method === "GET") {
    if (!(await publicCatalogOn(env))) throw new HttpError(403, "Danh sách phim đang ở chế độ riêng tư");
    const d = await db(env);
    if (path === "/api/public/series") return json(await seriesList(d));
    const rows = (await videoRows(d)).filter((v) => !v.hq_of && !unreleased(v) && !adminOnly(v) && !v.adult);
    return json(rows.map((v) => {
      const pv = publicVideo(v, {});
      delete pv.video; delete pv.subtitle; delete pv.storage; delete pv.storageName; delete pv.size; delete pv.type; delete pv.embed;
      return { ...pv, locked: true };
    }));
  }
  // Link chia sẻ: khách mở share.html?t=… → thông tin phim + vé phát 6 giờ (cấp mới mỗi lần mở, tới khi link hết hạn)
  const shm = path.match(/^\/api\/public\/share\/([a-z0-9]{20})$/);
  if (shm && method === "GET") {
    const d = await db(env);
    const sh = await d.prepare("SELECT * FROM shares WHERE token = ?").bind(shm[1]).first();
    if (!sh || sh.expires < Date.now()) throw new HttpError(410, "Link chia sẻ đã hết hạn hoặc đã bị thu hồi");
    const v = await d.prepare(`SELECT id, title, series, episode, description, duration, meta, updated, thumb IS NOT NULL AS has_thumb, subtitle IS NOT NULL AS has_sub
        FROM videos WHERE id = ? AND status = 'ready'`).bind(sh.video).first();
    if (!v) throw new HttpError(404, "Phim không còn");
    await d.prepare("UPDATE shares SET views = views + 1 WHERE token = ?").bind(sh.token).run();
    const pt = await playTicket(env, d, v.id, { id: "share", chillx: true });
    let meta = {}; try { meta = JSON.parse(v.meta || "{}") || {}; } catch {}
    return json({ title: v.title, series: v.series, episode: v.episode, description: v.description || meta.overview || "", duration: v.duration,
      year: meta.year || null, expires: sh.expires,
      video: `/media/${v.id}/video?pt=${encodeURIComponent(pt)}`,
      thumb: v.has_thumb ? `/media/${v.id}/thumb.jpg?v=${v.updated}&pt=${encodeURIComponent(pt)}` : null,
      subtitle: v.has_sub ? `/media/${v.id}/sub.vtt?pt=${encodeURIComponent(pt)}` : null });
  }
  // Bình luận cho khách: chỉ đọc, và chỉ khi danh sách phim đang công khai.
  if (path === "/api/public/comments" && method === "GET") {
    if (!(await publicCatalogOn(env))) throw new HttpError(403, "Đăng nhập để xem bình luận");
    return json(await listComments(await db(env), url, null));
  }
  if (path === "/api/public/reactions" && method === "GET") {
    if (!(await publicCatalogOn(env))) throw new HttpError(403, "Đăng nhập để xem");
    return json(await titleReactions(await db(env), String(url.searchParams.get("title") || "").slice(0, 120), null));
  }
  if ((path === "/api/public/comments/summary" || path === "/api/public/comments/recent") && method === "GET") {
    if (!(await publicCatalogOn(env))) throw new HttpError(403, "Đăng nhập để xem bình luận");
    const d = await db(env);
    return json(path.endsWith("summary") ? await commentSummary(d) : await recentComments(d));
  }
  // HHPANDA: nguồn phim ngoài, proxy qua Worker để tránh CORS trên trình duyệt.
  if (path.startsWith("/api/hhpanda/")) return handleHhpanda(request, path, url);

  if (!env.FIMLL_PASSWORD) throw new HttpError(503, "Chưa đặt mật khẩu FIMLL_PASSWORD cho Worker.");

  if (path === "/api/login" && method === "POST") {
    const d = await db(env);
    const r = await auth.login(request, env, d, url, await readJson(request)).catch(asHttp);
    return withCookies(json({ ok: true, user: r.user }), r.cookies);
  }
  // Ứng dụng Switch mở trình duyệt: đổi mã chuyển phiên (một lần, 2 phút) lấy phiên đăng nhập rồi vào trang Switch
  if (path === "/api/handoff" && method === "GET") {
    const d = await db(env);
    const cookies = await auth.useHandoff(request, env, d, url, url.searchParams.get("t")).catch(() => null);
    const next = url.searchParams.get("next") || "";
    const to = /^\/nx\.html(\?p=[\w-]{1,48})?(#\/[\w\-\/%.]*)?$/.test(next) ? next : "/nx.html";
    return withCookies(new Response(null, { status: 302, headers: { location: to, "cache-control": "no-store" } }), cookies || []);
  }
  if (path === "/api/logout" && method === "POST") {
    const d = await db(env);
    mediaAuth.clear(); mediaChillx.clear(); auth.clearSessionMemo();
    return withCookies(json({ ok: true }), await auth.logout(request, d, url));
  }

  // Xin cấp tài khoản (khách chưa đăng nhập): gửi yêu cầu → chờ quản trị viên duyệt (khách tự gửi mail báo từ máy mình)
  if (path === "/api/acc-request" && method === "POST") {
    const d = await db(env);
    const ip = request.headers.get("cf-connecting-ip") || "";
    const r = await auth.newAccountRequest(d, await readJson(request), ip, newId).catch(asHttp);
    return json({ ok: true, id: r.id });
  }
  if (path === "/api/acc-request" && method === "GET") return json(await auth.accountRequestStatus(await db(env), url.searchParams.get("id")));

  const d = await db(env);
  // Ngân hàng báo tiền vào (SePay) → tự kích hoạt ChillX; xác thực bằng khoá webhook, không cần đăng nhập
  if (path === "/api/pay/sepay" && method === "POST") return json(await chillx.sepayWebhook(request, d, auth.timingSafeEqual).catch(asHttp));
  // Tài khoản / ví / ChillX: luôn đọc mới; còn lại dùng phiên nhớ vài giây cho nhanh
  const user = await auth.currentUser(request, env, d, { fresh: path === "/api/me" || path.startsWith("/api/account/") || path.startsWith("/api/chillx") });
  if (path.startsWith("/api/explore/") && method === "GET") return handleExplore(env, d, url, path, user);
  if (!user) throw new HttpError(401, "Cần đăng nhập");
  // Tài khoản "chỉ xem": chỉ được đọc danh sách phim và quản lý hồ sơ / mật khẩu của chính mình.
  const viewerOk = (method === "GET" && ["/api/videos", "/api/series", "/api/likes", "/api/settings", "/api/me"].includes(path)) ||
    path.startsWith("/api/profiles") || path.startsWith("/api/account/") || path.startsWith("/api/comments") ||
    path === "/api/reactions";
  if (user.role !== "admin" && !viewerOk) throw new HttpError(403, "Tài khoản của bạn chỉ có quyền xem, không sửa được.");

  if (path === "/api/account/handoff" && method === "POST") return json({ token: await auth.createHandoff(d, user) });

  // ----- Xem chung (Watch Party) -----
  // Mọi người trong phòng cùng điều khiển (phát / dừng / tua / đổi tập); máy hỏi trạng thái mỗi ~1,5 giây.
  // Tạo phòng: đặc quyền ChillX. Vào phòng bằng mã / liên kết: mọi tài khoản.
  const partyM = path.match(/^\/api\/account\/party(?:\/([A-Z0-9]{6}))?(?:\/(state|msg|leave))?$/);
  if (partyM) {
    const [, code, act] = partyM;
    const now = Date.now();
    const nameOf = (x) => String(x || user.username).trim().slice(0, 24) || user.username;
    if (!code && method === "POST") {
      const b = await readJson(request);
      if (!ID_RE.test(String(b.video || ""))) throw new HttpError(400, "Phim không hợp lệ");
      await d.batch([
        d.prepare("DELETE FROM party_msgs WHERE party IN (SELECT id FROM parties WHERE created < ?)").bind(now - 86_400_000),
        d.prepare("DELETE FROM party_members WHERE party IN (SELECT id FROM parties WHERE created < ?)").bind(now - 86_400_000),
        d.prepare("DELETE FROM parties WHERE created < ?").bind(now - 86_400_000),
      ]);
      const id = Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[x % 32]).join("");
      const name = nameOf(b.name);
      await d.batch([
        d.prepare("INSERT INTO parties (id, host, video, playing, pos, at, rate, seq, by_name, created) VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?)")
          .bind(id, user.id, b.video, b.playing ? 1 : 0, Math.max(0, Number(b.pos) || 0), now, name, now),
        d.prepare("INSERT INTO party_members (party, user_id, name, seen) VALUES (?, ?, ?, ?)").bind(id, user.id, name, now),
        d.prepare("INSERT INTO party_msgs (party, user_id, name, kind, text, at) VALUES (?, ?, ?, 'sys', ?, ?)").bind(id, user.id, name, `${name} đã tạo phòng`, now),
      ]);
      return json({ code: id });
    }
    const p = code && await d.prepare("SELECT * FROM parties WHERE id = ?").bind(code).first();
    if (!p || p.ended || p.created < now - 86_400_000) throw new HttpError(404, p?.ended ? "Chủ phòng đã đóng phòng xem chung" : "Không tìm thấy phòng xem chung (mã sai hoặc đã hết hạn)");
    const name = nameOf(url.searchParams.get("name"));
    if (!act && method === "GET") {
      const since = Math.max(0, Number(url.searchParams.get("since")) || 0);
      const was = await d.prepare("SELECT seen FROM party_members WHERE party = ? AND user_id = ?").bind(code, user.id).first();
      const ops = [d.prepare(`INSERT INTO party_members (party, user_id, name, seen) VALUES (?, ?, ?, ?)
        ON CONFLICT(party, user_id) DO UPDATE SET seen = excluded.seen, name = excluded.name`).bind(code, user.id, name, now)];
      if (!was || was.seen < now - 60_000) ops.push(d.prepare("INSERT INTO party_msgs (party, user_id, name, kind, text, at) VALUES (?, ?, ?, 'sys', ?, ?)").bind(code, user.id, name, `${name} đã vào phòng`, now));
      await d.batch(ops);
      const [members, msgs] = await Promise.all([
        d.prepare("SELECT user_id, name FROM party_members WHERE party = ? AND seen > ? ORDER BY seen").bind(code, now - 20_000).all(),
        d.prepare("SELECT id, user_id, name, kind, text, at FROM party_msgs WHERE party = ? AND id > ? ORDER BY id DESC LIMIT 60").bind(code, since).all(),
      ]);
      return json({
        code, now, host: p.host === user.id, video: p.video,
        state: { playing: !!p.playing, pos: p.pos, at: p.at, rate: p.rate, seq: p.seq, by: p.by_name },
        members: members.results.map((r) => ({ name: r.name, me: r.user_id === user.id, host: r.user_id === p.host })),
        msgs: msgs.results.reverse().map((r) => ({ id: r.id, name: r.name, me: r.user_id === user.id, kind: r.kind, text: r.text, at: r.at })),
      });
    }
    if (act === "state" && method === "POST") {
      const b = await readJson(request);
      const video = ID_RE.test(String(b.video || "")) ? b.video : p.video;
      const rate = Math.min(3, Math.max(0.25, Number(b.rate) || 1));
      const row = await d.prepare("UPDATE parties SET video = ?, playing = ?, pos = ?, at = ?, rate = ?, seq = seq + 1, by_name = ? WHERE id = ? RETURNING seq")
        .bind(video, b.playing ? 1 : 0, Math.max(0, Number(b.pos) || 0), now, rate, nameOf(b.name), code).first();
      if (video !== p.video) await d.prepare("INSERT INTO party_msgs (party, user_id, name, kind, text, at) VALUES (?, ?, ?, 'sys', ?, ?)")
        .bind(code, user.id, nameOf(b.name), `${nameOf(b.name)} đã chuyển phim / tập`, now).run();
      return json({ seq: row?.seq, at: now });
    }
    if (act === "msg" && method === "POST") {
      const b = await readJson(request);
      const kind = b.kind === "react" ? "react" : "chat";
      const text = kind === "react" ? (["😂", "❤️", "😮", "😢", "👏", "🔥", "😱", "🤣"].includes(b.text) ? b.text : null) : String(b.text || "").trim().slice(0, 200);
      if (!text) throw new HttpError(400, "Tin nhắn trống");
      // Chống spam: tối đa 30 tin / phút / người
      const n = await d.prepare("SELECT COUNT(*) AS n FROM party_msgs WHERE party = ? AND user_id = ? AND at > ?").bind(code, user.id, now - 60_000).first();
      if ((n?.n || 0) >= 30) throw new HttpError(429, "Gửi chậm lại một chút nhé");
      await d.prepare("INSERT INTO party_msgs (party, user_id, name, kind, text, at) VALUES (?, ?, ?, ?, ?, ?)").bind(code, user.id, nameOf(b.name), kind, text, now).run();
      return json({ ok: true });
    }
    if (act === "leave" && method === "POST") {
      const b = await readJson(request).catch(() => ({}));
      const ops = [d.prepare("DELETE FROM party_members WHERE party = ? AND user_id = ?").bind(code, user.id),
        d.prepare("INSERT INTO party_msgs (party, user_id, name, kind, text, at) VALUES (?, ?, ?, 'sys', ?, ?)").bind(code, user.id, nameOf(b.name),
          p.host === user.id ? `${nameOf(b.name)} (chủ phòng) đã đóng phòng` : `${nameOf(b.name)} đã rời phòng`, now)];
      if (p.host === user.id) ops.push(d.prepare("UPDATE parties SET ended = ? WHERE id = ?").bind(now, code));
      await d.batch(ops);
      return json({ ok: true });
    }
    throw new HttpError(404, "Không tìm thấy");
  }

  // ----- Học ngoại ngữ qua phim (ChillX): sổ tay câu thoại + AI giải nghĩa -----
  if (path === "/api/account/phrases" && method === "GET") {
    return json((await d.prepare("SELECT id, video, t, e, src, vi, lang, title, created FROM phrases WHERE user_id = ? ORDER BY created DESC LIMIT 1000").bind(user.id).all()).results);
  }
  if (path === "/api/account/phrases" && method === "POST") {
    if (!user.chillx) throw new HttpError(403, "Sổ tay học ngoại ngữ dành cho tài khoản ChillX");
    const b = await readJson(request);
    const t = Number(b.t), e = Number(b.e), src = String(b.src || "").trim().slice(0, 300);
    if (!ID_RE.test(String(b.video || "")) || !Number.isFinite(t) || !src) throw new HttpError(400, "Câu thoại không hợp lệ");
    const v = await d.prepare("SELECT title, series, episode FROM videos WHERE id = ? AND status = 'ready'").bind(b.video).first();
    if (!v) throw new HttpError(404, "Không tìm thấy phim");
    const dup = await d.prepare("SELECT id FROM phrases WHERE user_id = ? AND video = ? AND ABS(t - ?) < 0.3").bind(user.id, b.video, t).first();
    if (dup) return json({ ok: true, id: dup.id, dup: true });
    if (((await d.prepare("SELECT COUNT(*) AS n FROM phrases WHERE user_id = ?").bind(user.id).first())?.n || 0) >= 1000) throw new HttpError(400, "Sổ tay đầy (1.000 câu) — xoá bớt câu cũ nhé");
    const id = newId();
    await d.prepare("INSERT INTO phrases (id, user_id, video, t, e, src, vi, lang, title, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(id, user.id, b.video, t, Number.isFinite(e) && e > t ? e : t + 3, src, String(b.vi || "").trim().slice(0, 300) || null,
        String(b.lang || "").slice(0, 20) || null, v.series ? `${v.series} · Tập ${v.episode ?? "?"}` : v.title, Date.now()).run();
    return json({ ok: true, id });
  }
  const phm = path.match(/^\/api\/account\/phrases\/([a-z0-9]{12})$/);
  if (phm && method === "DELETE") {
    await d.prepare("DELETE FROM phrases WHERE id = ? AND user_id = ?").bind(phm[1], user.id).run();
    return json({ ok: true });
  }
  if (path === "/api/account/ai/explain" && method === "POST") {
    if (!user.chillx) throw new HttpError(403, "Giải nghĩa câu thoại dành cho tài khoản ChillX");
    const b = await readJson(request);
    const src = String(b.src || "").trim().slice(0, 300);
    if (!src) throw new HttpError(400, "Thiếu câu thoại");
    const now = Date.now(), win = 6 * 3_600_000, lk = `explain|${user.id}`;
    const n = await d.prepare(`INSERT INTO login_fail (key, count, first) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET
        count = CASE WHEN login_fail.first < ? THEN 1 ELSE login_fail.count + 1 END,
        first = CASE WHEN login_fail.first < ? THEN excluded.first ELSE login_fail.first END RETURNING count`).bind(lk, now, now - win, now - win).first();
    if ((n?.count || 0) > 80) throw new HttpError(429, "Bạn hỏi nhiều quá — thử lại sau vài giờ nhé");
    const v = ID_RE.test(String(b.video || "")) && await d.prepare("SELECT title, series FROM videos WHERE id = ?").bind(b.video).first();
    return json(await ai.explainLine(env, { src, vi: String(b.vi || "").slice(0, 300), lang: String(b.lang || "").slice(0, 20), title: v ? v.series || v.title : "" }).catch(asHttp));
  }

  // Từ điển (ChillX): tra một từ trong câu thoại. Mục từ lưu vào kho chung — mỗi từ chỉ soạn bằng AI một lần cho mọi người dùng
  if (path === "/api/account/dict" && method === "POST") {
    if (!user.chillx) throw new HttpError(403, "Từ điển khi xem phim dành cho tài khoản ChillX");
    const b = await readJson(request);
    const lang = /^[a-z]{2}$/.test(String(b.lang || "")) ? b.lang : "en";
    let word = String(b.word || "").normalize("NFC").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/[’`]/g, "'").slice(0, 40);
    if (/^[a-z]/i.test(word) || lang === "en") word = word.toLowerCase();
    if (!word || /^\d+$/.test(word)) throw new HttpError(400, "Hãy chọn một từ");
    const sentence = String(b.sentence || "").trim().slice(0, 300);
    const row = await d.prepare("SELECT data FROM dict_words WHERE lang = ? AND word = ?").bind(lang, word).first();
    let base = row ? JSON.parse(row.data) : null;
    const hash = sentence ? [...new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(sentence.toLowerCase())))].slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join("") : "";
    const ck = `${lang}|${word}|${hash}`;
    const crow = base && sentence && await d.prepare("SELECT data FROM dict_ctx WHERE k = ?").bind(ck).first();
    if (base && (!sentence || crow)) {
      await d.prepare("UPDATE dict_words SET hits = hits + 1 WHERE lang = ? AND word = ?").bind(lang, word).run();
      return json({ ...base, context: crow ? JSON.parse(crow.data) : null, cached: true });
    }
    const now = Date.now(), win = 6 * 3_600_000, lk = `dict|${user.id}`;
    const n = await d.prepare(`INSERT INTO login_fail (key, count, first) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET
        count = CASE WHEN login_fail.first < ? THEN 1 ELSE login_fail.count + 1 END,
        first = CASE WHEN login_fail.first < ? THEN excluded.first ELSE login_fail.first END RETURNING count`).bind(lk, now, now - win, now - win).first();
    if ((n?.count || 0) > 300) throw new HttpError(429, "Bạn tra nhiều quá — thử lại sau vài giờ nhé (từ đã có trong kho vẫn tra được)");
    const r = await ai.lookupWord(env, { word, lang, sentence, base }).catch(asHttp);
    const ops = [];
    if (!base) ops.push(d.prepare("INSERT OR IGNORE INTO dict_words (lang, word, data, hits, created) VALUES (?, ?, ?, 1, ?)").bind(lang, word, JSON.stringify(r.base), now));
    if (r.context && sentence) ops.push(d.prepare("INSERT OR REPLACE INTO dict_ctx (k, data, created) VALUES (?, ?, ?)").bind(ck, JSON.stringify(r.context), now));
    if (ops.length) await d.batch(ops);
    base = r.base;
    return json({ ...base, context: r.context });
  }
  // Nói theo (ChillX): AI nghe câu người học đọc → chữ; trang tự so với câu gốc để chấm từng từ
  if (path === "/api/account/ai/speak" && method === "POST") {
    if (!user.chillx) throw new HttpError(403, "Luyện nói theo phim dành cho tài khoản ChillX");
    const b = await readJson(request);
    const now = Date.now(), win = 6 * 3_600_000, lk = `speak|${user.id}`;
    const n = await d.prepare(`INSERT INTO login_fail (key, count, first) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET
        count = CASE WHEN login_fail.first < ? THEN 1 ELSE login_fail.count + 1 END,
        first = CASE WHEN login_fail.first < ? THEN excluded.first ELSE login_fail.first END RETURNING count`).bind(lk, now, now - win, now - win).first();
    if ((n?.count || 0) > 200) throw new HttpError(429, "Bạn luyện nhiều quá — nghỉ một chút rồi thử lại sau vài giờ nhé");
    const lang = /^[a-z]{2}$/.test(String(b.lang || "")) ? b.lang : null;
    return json(await ai.hearSpeech(env, { audio: b.audio, lang }).catch(asHttp));
  }
  if (path === "/api/account/vocab" && method === "GET") {
    return json((await d.prepare("SELECT id, lang, word, data, sentence, video, t, created FROM vocab WHERE user_id = ? ORDER BY created DESC LIMIT 3000").bind(user.id).all())
      .results.map((r) => ({ ...r, data: JSON.parse(r.data) })));
  }
  if (path === "/api/account/vocab" && method === "POST") {
    if (!user.chillx) throw new HttpError(403, "Sổ từ vựng dành cho tài khoản ChillX");
    const b = await readJson(request);
    const lang = /^[a-z]{2}$/.test(String(b.lang || "")) ? b.lang : "en", word = String(b.word || "").slice(0, 40);
    const row = word && await d.prepare("SELECT data FROM dict_words WHERE lang = ? AND word = ?").bind(lang, word).first();
    if (!row) throw new HttpError(400, "Hãy tra từ trước khi lưu");
    const data = JSON.parse(row.data);
    if (b.context && typeof b.context === "object") data.context = { vi: String(b.context.vi || "").slice(0, 200), note: String(b.context.note || "").slice(0, 300), sense: Number(b.context.sense) || 0 };
    if (((await d.prepare("SELECT COUNT(*) AS n FROM vocab WHERE user_id = ?").bind(user.id).first())?.n || 0) >= 3000) throw new HttpError(400, "Sổ từ vựng đầy (3.000 từ) — xoá bớt nhé");
    const id = newId();
    await d.prepare(`INSERT INTO vocab (id, user_id, lang, word, data, sentence, video, t, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (user_id, lang, word) DO UPDATE SET data = excluded.data, sentence = COALESCE(excluded.sentence, vocab.sentence), video = COALESCE(excluded.video, vocab.video), t = COALESCE(excluded.t, vocab.t)`)
      .bind(id, user.id, lang, word, JSON.stringify(data), String(b.sentence || "").slice(0, 300) || null, ID_RE.test(String(b.video || "")) ? b.video : null,
        Number.isFinite(Number(b.t)) && b.t != null ? Number(b.t) : null, Date.now()).run();
    return json({ ok: true });
  }
  const vcm = path.match(/^\/api\/account\/vocab\/([a-z0-9]{12})$/);
  if (vcm && method === "DELETE") {
    await d.prepare("DELETE FROM vocab WHERE id = ? AND user_id = ?").bind(vcm[1], user.id).run();
    return json({ ok: true });
  }

  // Thành viên xin phụ đề cho phim chưa có (quản trị viên thấy ở Kho sub)
  if (path === "/api/account/subreq" && method === "POST") {
    const b = await readJson(request);
    if (!ID_RE.test(String(b.video || ""))) throw new HttpError(400, "Phim không hợp lệ");
    if (b.on === false) await d.prepare("DELETE FROM sub_requests WHERE video = ? AND user_id = ?").bind(b.video, user.id).run();
    else await d.prepare("INSERT OR IGNORE INTO sub_requests (video, user_id, at) VALUES (?, ?, ?)").bind(b.video, user.id, Date.now()).run();
    const n = await d.prepare("SELECT COUNT(*) AS n FROM sub_requests WHERE video = ?").bind(b.video).first();
    return json({ ok: true, n: n?.n || 0 });
  }
  // ----- Báo lỗi bản dịch phụ đề & chấm điểm (mọi thành viên) -----
  // { video, track: "sub" | "ai", t, e, text, kind, fix, note }
  if (path === "/api/account/subreport" && method === "POST") {
    const b = await readJson(request);
    if (!ID_RE.test(String(b.video || ""))) throw new HttpError(400, "Phim không hợp lệ");
    const kind = ["meaning", "spelling", "name", "timing", "missing", "other"].includes(b.kind) ? b.kind : "other";
    const t = Number(b.t);
    if (!Number.isFinite(t) || t < 0) throw new HttpError(400, "Thiếu thời điểm của câu");
    const now = Date.now();
    const n = await d.prepare("SELECT COUNT(*) AS n FROM sub_reports WHERE user_id = ? AND created > ?").bind(user.id, now - 86_400_000).first();
    if ((n?.n || 0) >= 40) throw new HttpError(429, "Hôm nay bạn đã báo 40 lỗi — cảm ơn bạn! Mai báo tiếp nhé");
    const cut = (x, k) => String(x ?? "").trim().slice(0, k) || null;
    await d.prepare(`INSERT INTO sub_reports (id, video, track, t, e, text, kind, fix, note, user_id, username, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(newId(), b.video, b.track === "ai" ? "ai" : "sub", t, Number.isFinite(Number(b.e)) ? Number(b.e) : null, cut(b.text, 400), kind, cut(b.fix, 400), cut(b.note, 500),
        user.id, user.username || null, now).run();
    return json({ ok: true });
  }
  // Chấm điểm bản dịch 1–5 sao (mỗi tài khoản một phiếu / phim / loại phụ đề); GET trả trung bình + phiếu của mình
  if (path === "/api/account/subrate") {
    const video = method === "GET" ? url.searchParams.get("video") : (await readJson(request.clone())).video;
    if (!ID_RE.test(String(video || ""))) throw new HttpError(400, "Phim không hợp lệ");
    if (method === "POST") {
      const b = await readJson(request);
      const stars = Math.round(Number(b.stars));
      if (!(stars >= 1 && stars <= 5)) throw new HttpError(400, "Chọn từ 1 đến 5 sao");
      await d.prepare(`INSERT INTO sub_ratings (video, track, user_id, stars, updated) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(video, track, user_id) DO UPDATE SET stars = excluded.stars, updated = excluded.updated`).bind(video, b.track === "ai" ? "ai" : "sub", user.id, stars, Date.now()).run();
    }
    const rows = (await d.prepare("SELECT track, AVG(stars) AS avg, COUNT(*) AS n, SUM(CASE WHEN user_id = ? THEN stars ELSE 0 END) AS mine FROM sub_ratings WHERE video = ? GROUP BY track")
      .bind(user.id, video).all()).results;
    return json(Object.fromEntries(rows.map((r) => [r.track, { avg: Math.round(r.avg * 10) / 10, n: r.n, mine: r.mine || 0 }])));
  }
  if (path === "/api/account/subreq" && method === "GET") {
    return json((await d.prepare("SELECT video FROM sub_requests WHERE user_id = ?").bind(user.id).all()).results.map((r) => r.video));
  }

  // ----- Theo dõi phim & thông báo đẩy -----
  if (path === "/api/account/follows" && method === "GET") {
    return json((await d.prepare("SELECT series FROM follows WHERE user_id = ?").bind(user.id).all()).results.map((r) => r.series));
  }
  if (path === "/api/account/follows" && method === "POST") {
    const b = await readJson(request);
    const series = String(b.series || "").trim().slice(0, MAX_TITLE);
    if (!series) throw new HttpError(400, "Thiếu tên bộ phim");
    if (b.on) await d.prepare("INSERT OR IGNORE INTO follows (user_id, series, created) VALUES (?, ?, ?)").bind(user.id, series, Date.now()).run();
    else await d.prepare("DELETE FROM follows WHERE user_id = ? AND LOWER(series) = LOWER(?)").bind(user.id, series).run();
    return json({ ok: true });
  }
  if (path === "/api/account/push/key" && method === "GET") return json({ key: (await push.vapid(d, getSetting, setSetting)).pub });
  if (path === "/api/account/push" && method === "POST") {
    const b = await readJson(request);
    let ep;
    try { ep = new URL(String(b.endpoint || "")); } catch { throw new HttpError(400, "Đăng ký thông báo không hợp lệ"); }
    if (ep.protocol !== "https:" || ep.href.length > 1000) throw new HttpError(400, "Đăng ký thông báo không hợp lệ");
    await d.prepare("INSERT INTO push_subs (endpoint, user_id, created) VALUES (?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id")
      .bind(ep.href, user.id, Date.now()).run();
    if (url.protocol === "https:" && !(await getSetting(d, "site_origin"))) await setSetting(d, "site_origin", url.origin);
    return json({ ok: true });
  }
  if (path === "/api/account/push/remove" && method === "POST") {
    await d.prepare("DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?").bind(String((await readJson(request)).endpoint || ""), user.id).run();
    return json({ ok: true });
  }
  // Ứng dụng Android: báo lỗi văng lần trước (giữ 100 bản gần nhất)
  if (path === "/api/account/app/crash" && method === "POST") {
    const b = await readJson(request);
    await d.prepare("INSERT INTO app_crashes (at, username, device, text) VALUES (?, ?, ?, ?)")
      .bind(Date.now(), user.username || user.id, String(b.device || "").slice(0, 300), String(b.text || "").slice(0, 12_000)).run();
    await d.prepare("DELETE FROM app_crashes WHERE id NOT IN (SELECT id FROM app_crashes ORDER BY id DESC LIMIT 100)").run();
    return json({ ok: true });
  }
  // Mẫu hình ảnh quảng cáo (dò quảng cáo theo từ khoá): dùng chung mọi máy của quản trị viên.
  // PUT gộp: mỗi từ khoá giữ mẫu dài hơn (đầy đủ hơn); DELETE ?key= xoá một mẫu
  if (path === "/api/adtpl") {
    if (user.role !== "admin") throw new HttpError(403, "Chỉ quản trị viên");
    let cur = {};
    try { cur = JSON.parse(await getSetting(d, "ad_templates") || "{}") || {}; } catch {}
    // _del: { khoá: lúc xoá } — máy khác còn giữ mẫu cũ thì không gửi lại được (tránh mẫu đã xoá "sống lại")
    const del = cur._del || {};
    const save = async () => {
      const keys = Object.keys(cur).filter((k) => k !== "_del").sort((x, y) => (cur[y].at || 0) - (cur[x].at || 0)).slice(0, 60);
      for (const k of Object.keys(del)) if (Date.now() - del[k] > 90 * 86_400_000) delete del[k];
      cur = { ...Object.fromEntries(keys.map((k) => [k, cur[k]])), _del: del };
      await setSetting(d, "ad_templates", JSON.stringify(cur));
      return json(cur);
    };
    if (method === "GET") return json(cur);
    if (method === "PUT") {
      const b = await readJson(request);
      for (const [k, v] of Object.entries(b.templates || {})) {
        if (!/^[a-z0-9]{3,60}$/.test(k) || !Array.isArray(v?.h) || !(v.len > 0 && v.len <= 300) || v.h.length > 700) continue;
        const at = Number(v.at) || Date.now(), ok = !!v.ok, c = cur[k];
        if (del[k] && at <= del[k]) continue;
        // Mẫu đã duyệt (quản trị viên bấm cắt) thắng mẫu tự học; cùng loại thì giữ mẫu dài hơn
        if (!c || (ok && !c.ok) || (ok === !!c.ok && v.len > c.len + 0.5))
          cur[k] = { len: v.len, h: v.h.map((x) => (typeof x === "string" && /^[01]{64}$/.test(x) ? x : null)), raw: String(v.raw || k).slice(0, 80), at, ok };
      }
      return save();
    }
    if (method === "DELETE") {
      const k = url.searchParams.get("key") || "";
      if (/^[a-z0-9]{3,60}$/.test(k)) { delete cur[k]; del[k] = Date.now(); }
      return save();
    }
  }
  if (path === "/api/app/crashes" && method === "GET") {
    if (user.role !== "admin") throw new HttpError(403, "Chỉ quản trị viên");
    return json((await d.prepare("SELECT id, at, username, device, text FROM app_crashes ORDER BY id DESC LIMIT 30").all()).results);
  }
  if (path === "/api/app/crashes" && method === "DELETE") {
    if (user.role !== "admin") throw new HttpError(403, "Chỉ quản trị viên");
    await d.prepare("DELETE FROM app_crashes").run();
    return json({ ok: true });
  }
  // Ứng dụng Android hỏi định kỳ: tin tập mới / phim mới dành cho người này kể từ lần hỏi trước (theo dõi bộ, theo dõi mọi phim)
  if (path === "/api/account/announces" && method === "GET") {
    const since = Math.max(Number(url.searchParams.get("since")) || 0, Date.now() - 3 * 86_400_000);
    const rows = (await d.prepare(`SELECT a.* FROM announces a WHERE a.at > ? AND (a.series IS NULL OR a.series NOT LIKE '__test:%') AND EXISTS (SELECT 1 FROM follows f WHERE f.user_id = ?
        AND (f.series = '*' OR f.series = 'v:' || a.video OR (a.series IS NOT NULL AND LOWER(f.series) = LOWER(a.series)))) ORDER BY a.id DESC LIMIT 20`).bind(since, user.id).all()).results;
    return json({ now: Date.now(), items: rows.map((a) => ({ id: a.id, at: a.at, title: a.title, series: a.series, video: a.video, count: a.count })) });
  }
  // Service worker nhận thông báo rỗng → hỏi tin mới nhất dành cho người này để hiện
  if (path === "/api/account/push/latest" && method === "GET") {
    const a = await d.prepare(`SELECT a.* FROM announces a WHERE a.at > ? AND (a.series = ? OR EXISTS (SELECT 1 FROM follows f WHERE f.user_id = ?
        AND (f.series = '*' OR f.series = 'v:' || a.video OR (a.series IS NOT NULL AND LOWER(f.series) = LOWER(a.series))))) ORDER BY a.id DESC LIMIT 1`)
      .bind(Date.now() - 2 * 86_400_000, "__test:" + user.id, user.id).first();
    if (!a) return json({ title: "Net & Chill", body: "Có phim mới — mở để xem", url: "#/" });
    return json({ title: a.title, body: a.series?.startsWith("__test:") ? "Thông báo đẩy đã hoạt động trên thiết bị này 🎉" : "Bấm để xem ngay trên Net & Chill",
      url: a.video ? `#/watch/u-${a.video}` : "#/", tag: "ann-" + a.id });
  }
  // Gửi thử thông báo tới các thiết bị của chính mình
  if (path === "/api/account/push/test" && method === "POST") {
    const subs = (await d.prepare("SELECT endpoint FROM push_subs WHERE user_id = ?").bind(user.id).all()).results;
    if (!subs.length) throw new HttpError(400, "Thiết bị này chưa bật thông báo");
    await d.prepare("INSERT INTO announces (at, series, title, video, count) VALUES (?, ?, ?, NULL, 1)").bind(Date.now(), "__test:" + user.id, "Thử thông báo").run();
    const subject = (await getSetting(d, "site_origin")) || "mailto:noreply@netchill.app";
    const dead = await push.sendAll(await push.vapid(d, getSetting, setSetting), subs, subject);
    for (const ep of dead) await d.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(ep).run();
    return json({ sent: subs.length - dead.length });
  }
  // Lịch chiếu: các tập / phim hẹn giờ công chiếu
  if (path === "/api/account/schedule" && method === "GET") {
    const rows = (await d.prepare(`SELECT id, title, series, episode, publish_at, vip, vip_until, adult, updated, thumb IS NOT NULL AS has_thumb FROM videos
        WHERE status = 'ready' AND hq_of IS NULL AND publish_at > ? ORDER BY publish_at LIMIT 100`).bind(Date.now()).all()).results;
    return json(rows.filter((r) => (user.role === "admin" || r.vip !== 2) && !adultBlocked(r, user) && !(fromApp && r.adult)).map((r) => ({ id: r.id, title: r.title, series: r.series, episode: r.episode, at: r.publish_at,
      vip: !!r.vip, thumb: r.has_thumb ? `/media/${r.id}/thumb.jpg?v=${r.updated}` : null })));
  }
  // Quản trị viên: báo ngay (không chờ 5 phút)
  if (path === "/api/push/run" && method === "POST") return json(await announce(env));

  // Nhật ký chặn tải phim (quản trị viên)
  if (path === "/api/dl-blocks" && method === "GET") {
    const rows = (await d.prepare(`SELECT b.at, b.username, b.video, b.client, b.reason, b.n, v.title, v.series, v.episode
      FROM dl_blocks b LEFT JOIN videos v ON v.id = b.video ORDER BY b.at DESC LIMIT 60`).all()).results;
    return json(rows);
  }
  // ----- ChillX AI -----
  // Chép lời + dịch một đoạn tiếng của phim (chỉ quản trị viên — tốn lượt Workers AI)
  // Nghe bằng GPT / OpenAI: trình duyệt gửi thẳng file WAV (nhị phân) — không đọc JSON / giải mã base64 cả MB trên Worker (vượt giới hạn CPU → lỗi 503)
  // ?id&start&lang&hear=gpt|openai&hint ; thân = audio/wav
  if (path === "/api/ai/transcribe-bin" && method === "POST") {
    const q = url.searchParams, vid = q.get("id") || "";
    const v = ID_RE.test(vid) && await d.prepare("SELECT title, series, episode FROM videos WHERE id = ?").bind(vid).first();
    if (!v) throw new HttpError(404, "Không tìm thấy phim");
    const len = Number(request.headers.get("content-length") || 0);
    if (len > 6_000_000) throw new HttpError(413, "Đoạn âm thanh quá dài");
    const bin = new Uint8Array(await request.arrayBuffer());
    const hear = ["gpt", "openai"].includes(q.get("hear")) ? q.get("hear") : null;
    const lang = /^[a-z]{2}$/.test(q.get("lang") || "") ? q.get("lang") : null;
    return json(await ai.transcribeChunk(env, { bin, start: Number(q.get("start")) || 0, lang, translate: false, hear, hint: String(q.get("hint") || "").slice(0, 600),
      openaiKey: hear ? await openaiKey(env, d) : "", title: v.series ? `${v.series} (tập ${v.episode ?? "?"}: ${v.title})` : v.title, context: [] }).catch(asHttp));
  }
  if (path === "/api/ai/transcribe" && method === "POST") {
    const b = await readJson(request);
    const v = ID_RE.test(String(b.id || "")) && await d.prepare("SELECT title, series, episode FROM videos WHERE id = ?").bind(b.id).first();
    if (!v) throw new HttpError(404, "Không tìm thấy phim");
    const lang = /^[a-z]{2}$/.test(String(b.lang || "")) ? b.lang : null;
    const context = Array.isArray(b.context) ? b.context.slice(-3).map((x) => String(x).slice(0, 200)) : [];
    // Có khoá Gemini → dùng làm dự phòng nghe lời thoại khi Workers AI hết lượt (dù dịch bằng model nào)
    const gk = await geminiKey(env, d);
    const hearWith = gk ? { ...ai.ENGINES["gemini-flash"], key: gk } : null;
    // Kiểm tra đoạn "không nghe ra lời": lời thoại / rên, thở / nhạc / tiếng động / im lặng (cần khoá Gemini)
    if (b.classify) {
      if (!hearWith) throw new HttpError(400, "Cần khoá Gemini (miễn phí, aistudio.google.com) — thêm trong Cài đặt → Phụ đề studio");
      if (typeof b.audio !== "string" || b.audio.length < 1000 || b.audio.length > 4_000_000) throw new HttpError(400, "Đoạn âm thanh không hợp lệ");
      return json(await ai.classifyClip(env, hearWith, { audio: b.audio, lang }).catch(asHttp));
    }
    return json(await ai.transcribeChunk(env, { audio: b.audio, start: Number(b.start) || 0, lang, glossary: String(b.glossary || "").slice(0, 600), translate: b.translate !== false,
      deep: !!b.deep, hear: ["gemini", "openai", "gpt"].includes(b.hear) ? b.hear : null, hint: String(b.hint || "").slice(0, 600),
      openaiKey: await openaiKey(env, d), // cả khi không chọn OpenAI: dự phòng khi Workers AI / Gemini hết lượt
      strict: b.strict === true && ["gemini", "openai", "gpt"].includes(b.hear),
      title: v.series ? `${v.series} (tập ${v.episode ?? "?"}: ${v.title})` : v.title, context, hearWith }).catch(asHttp));
  }
  // Dò quảng cáo: AI xem một ảnh lưới khung hình (chỉ quản trị viên)
  if (path === "/api/ai/adscan" && method === "POST") {
    const b = await readJson(request);
    return json(await ai.adScan(env, { image: b.image, count: b.count, engine: await adEngine(env, d, b.engine) }).catch(asHttp));
  }
  // ----- Kho sub (quản trị viên) -----
  if (path === "/api/subs" && method === "GET") {
    const [rows, reqs] = await Promise.all([
      d.prepare(`SELECT s.id, s.video, s.kind, s.status, s.lang, s.lines, s.pct, s.note, s.best, s.username, s.reviewer, s.reviewed, s.created, s.updated,
          json_extract(s.qa, '$.score') AS qa_score, (SELECT COUNT(*) FROM json_each(s.qa, '$.issues') WHERE json_extract(value, '$.done') IS NULL) AS qa_n,
          v.title, v.series, v.episode, v.duration FROM subs s LEFT JOIN videos v ON v.id = s.video ORDER BY s.updated DESC LIMIT 500`).all(),
      d.prepare(`SELECT r.video, COUNT(*) AS n, MAX(r.at) AS at, v.title, v.series, v.episode, v.subtitle IS NOT NULL AS has_sub
          FROM sub_requests r JOIN videos v ON v.id = r.video AND v.status = 'ready' GROUP BY r.video ORDER BY n DESC, at DESC LIMIT 200`).all(),
    ]);
    const name = (r) => (r.series ? `${r.series} · Tập ${r.episode ?? "?"}` : r.title || "Phim đã xoá");
    return json({
      subs: rows.results.map((r) => ({ ...r, title: name(r) })),
      requests: reqs.results.filter((r) => !r.has_sub).map((r) => ({ video: r.video, n: r.n, at: r.at, title: name(r) })),
    });
  }
  // ----- Quản trị: báo lỗi bản dịch của thành viên -----
  if (path === "/api/subreports" && method === "GET") {
    const st = ["open", "fixed", "dismissed"].includes(url.searchParams.get("status")) ? url.searchParams.get("status") : "open";
    const [rows, rates] = await Promise.all([
      d.prepare(`SELECT r.*, v.title, v.series, v.episode FROM sub_reports r LEFT JOIN videos v ON v.id = r.video WHERE r.status = ? ORDER BY r.created DESC LIMIT 500`).bind(st).all(),
      d.prepare(`SELECT video, track, AVG(stars) AS avg, COUNT(*) AS n FROM sub_ratings GROUP BY video, track`).all(),
    ]);
    const counts = Object.fromEntries((await d.prepare("SELECT status, COUNT(*) AS n FROM sub_reports GROUP BY status").all()).results.map((r) => [r.status, r.n]));
    const name = (r) => (r.series ? `${r.series} · Tập ${r.episode ?? "?"}` : r.title || "Phim đã xoá");
    return json({ reports: rows.results.map((r) => ({ ...r, title: name(r) })), counts,
      ratings: rates.results.map((r) => ({ video: r.video, track: r.track, avg: Math.round(r.avg * 10) / 10, n: r.n })) });
  }
  const srm = path.match(/^\/api\/subreports\/([a-z0-9]{12})(?:\/(apply))?$/);
  if (srm) {
    const r = await d.prepare("SELECT * FROM sub_reports WHERE id = ?").bind(srm[1]).first();
    if (!r) throw new HttpError(404, "Không tìm thấy báo lỗi");
    const who = user.username || user.id;
    // Áp dụng câu sửa đề xuất (hoặc chữ quản trị viên gõ lại) vào phụ đề đang đăng của phim, đúng câu ở thời điểm đó
    if (srm[2] === "apply" && method === "POST") {
      const b = await readJson(request);
      const fix = String(b.text ?? r.fix ?? "").trim().slice(0, 400);
      if (!fix) throw new HttpError(400, "Chưa có câu sửa");
      const col = r.track === "ai" ? "ai_sub" : "subtitle";
      const v = await d.prepare(`SELECT ${col} AS vtt FROM videos WHERE id = ?`).bind(r.video).first();
      if (!v?.vtt) throw new HttpError(404, "Phim không còn phụ đề này");
      const cues = ai.parseCues(v.vtt, { keepTags: true });
      let k = cues.findIndex((c) => r.t >= c.s - 0.05 && r.t <= c.e + 0.05);
      if (k < 0) k = cues.reduce((best, c, i) => (Math.abs(c.s - r.t) < Math.abs((cues[best]?.s ?? Infinity) - r.t) ? i : best), -1);
      if (k < 0 || Math.abs(cues[k].s - r.t) > 10) throw new HttpError(404, "Không tìm thấy câu ở thời điểm này");
      const fxTag = /^<c\.fx-[a-z.]+>/i.exec(cues[k].t)?.[0]; // câu có hiệu ứng → giữ hiệu ứng, chỉ thay chữ
      cues[k] = { ...cues[k], t: fxTag ? `${fxTag}${fix}</c>` : fix };
      const vtt = ai.toVtt(cues), both = await d.prepare("SELECT subtitle = ai_sub AS same FROM videos WHERE id = ?").bind(r.video).first();
      await d.batch([
        // Phụ đề và phụ đề AI là cùng một bản (duyệt từ Kho sub) → sửa cả hai
        d.prepare(`UPDATE videos SET ${both?.same ? "subtitle = ?, ai_sub = ?" : `${col} = ?`}, updated = ? WHERE id = ?`).bind(...(both?.same ? [vtt, vtt] : [vtt]), Date.now(), r.video),
        // Bản đã duyệt trong Kho sub cũng sửa theo (Hoàn lại / duyệt lại sau này không mất câu đã sửa)
        d.prepare("UPDATE subs SET vtt = ?, updated = ? WHERE video = ? AND status = 'approved' AND vtt = ?").bind(vtt, Date.now(), r.video, v.vtt),
        d.prepare("UPDATE sub_reports SET status = 'fixed', handled_by = ? WHERE id = ?").bind(who, r.id),
      ]);
      mediaVideo.clear();
      return json({ ok: true, old: cues[k] && r.text, now: fix });
    }
    if (method === "PUT") {
      const b = await readJson(request);
      const st = ["open", "fixed", "dismissed"].includes(b.status) ? b.status : "dismissed";
      await d.prepare("UPDATE sub_reports SET status = ?, handled_by = ? WHERE id = ?").bind(st, who, r.id).run();
      return json({ ok: true });
    }
    if (method === "DELETE") {
      await d.prepare("DELETE FROM sub_reports WHERE id = ?").bind(r.id).run();
      return json({ ok: true });
    }
  }
  if (path === "/api/subs" && method === "POST") {
    const b = await readJson(request);
    const kind = ["studio", "retr", "upgrade"].includes(b.kind) ? b.kind : "studio";
    const v = ID_RE.test(String(b.video || "")) && await d.prepare("SELECT id FROM videos WHERE id = ? AND status = 'ready'").bind(b.video).first();
    if (!v) throw new HttpError(404, "Không tìm thấy phim");
    // Đang có bản làm dở cùng loại → làm tiếp bản đó (không mất phần đã dịch)
    const open = await d.prepare("SELECT id, state, best, pct, status, updated, lock FROM subs WHERE video = ? AND kind = ? AND status IN ('working', 'paused') ORDER BY updated DESC").bind(b.video, kind).first();
    const now = Date.now(), tab = String(b.tab || "").slice(0, 40) || null;
    if (open) {
      // Tab / máy khác đang làm bản này (vừa lưu tiến độ trong 3 phút) → không cho làm song song (tốn gấp đôi lượt AI, ghi đè nhau)
      if (open.status === "working" && now - open.updated < 180_000 && open.lock && open.lock !== tab)
        throw new HttpError(409, `Bản phụ đề này đang được làm ở tab / máy khác (lưu ${Math.round((now - open.updated) / 1000)} giây trước) — đóng tab kia, hoặc đợi 3 phút rồi bấm Làm tiếp`);
      await d.prepare("UPDATE subs SET status = 'working', note = NULL, lock = ?, updated = ? WHERE id = ?").bind(tab, now, open.id).run();
      return json({ id: open.id, state: open.state ? JSON.parse(open.state) : null, best: !!open.best, pct: open.pct || 0, resumed: true });
    }
    const id = newId();
    await d.prepare(`INSERT INTO subs (id, video, kind, status, best, pct, user_id, username, created, updated, lock) VALUES (?, ?, ?, 'working', ?, 0, ?, ?, ?, ?, ?)`)
      .bind(id, b.video, kind, b.best === false ? 0 : 1, user.id, user.username, now, now, tab).run();
    return json({ id, state: null, best: b.best !== false });
  }
  // Nhập phụ đề từ file (.srt / .vtt / .ass, đã đọc thành câu trên máy) → bản chờ duyệt trong Kho sub
  // { video, cues: [{ s, e, t }], lang, name } → { id, lines }
  if (path === "/api/subs/import" && method === "POST") {
    const b = await readJson(request), now = Date.now();
    const v = ID_RE.test(String(b.video || "")) && await d.prepare("SELECT id FROM videos WHERE id = ?").bind(b.video).first();
    if (!v) throw new HttpError(404, "Không tìm thấy phim");
    // VTT dựng sẵn từ trình duyệt (nhẹ cho máy chủ); không có thì dựng từ câu
    const pre = typeof b.vtt === "string" && b.vtt.startsWith("WEBVTT") && b.vtt.length < 3_000_000 && b.vtt.includes("-->") ? b.vtt : null;
    const list = pre ? [] : (Array.isArray(b.cues) ? b.cues : []).slice(0, 20000)
      .filter((c) => Number.isFinite(c?.s) && Number.isFinite(c?.e) && typeof c.t === "string" && c.t.trim())
      .map((c) => ({ s: Math.max(0, c.s), e: Math.max(c.e, c.s + 0.3), t: c.t.trim().slice(0, 400) })).sort((x, y) => x.s - y.s);
    if (!pre && !list.length) throw new HttpError(400, "File phụ đề không có câu nào đọc được");
    const vtt = pre || ai.toVtt(list), id = newId(), lang = /^[a-z]{2,3}$/.test(String(b.lang || "")) ? b.lang : "vi";
    const name = String(b.name || "").slice(0, 120);
    await d.prepare(`INSERT INTO subs (id, video, kind, status, lang, vtt, lines, pct, note, best, user_id, username, created, updated)
        VALUES (?, ?, 'file', 'pending', ?, ?, ?, 100, ?, 1, ?, ?, ?, ?)`)
      .bind(id, v.id, lang, vtt, (vtt.match(/-->/g) || []).length, name ? `Nhập từ file: ${name}` : "Nhập từ file", user.id, user.username, now, now).run();
    return json({ id, lines: (vtt.match(/-->/g) || []).length });
  }
  // Sửa phụ đề đang dùng của phim (từ báo lỗi): bản đã duyệt → mở lại; đang có bản chờ duyệt → dùng bản đó;
  // phụ đề tải lên bằng file (không có trong Kho sub) → nhập vào Kho sub thành bản chờ duyệt. { video, track: "sub" | "ai" } → { id }
  if (path === "/api/subs/fix" && method === "POST") {
    const b = await readJson(request), now = Date.now();
    const v = ID_RE.test(String(b.video || "")) && await d.prepare("SELECT id, subtitle, ai_sub, ai_lang FROM videos WHERE id = ?").bind(b.video).first();
    if (!v) throw new HttpError(404, "Không tìm thấy phim");
    const pend = await d.prepare("SELECT id FROM subs WHERE video = ? AND status = 'pending' ORDER BY updated DESC LIMIT 1").bind(v.id).first();
    if (pend) return json({ id: pend.id, how: "pending" });
    const appr = await d.prepare("SELECT id FROM subs WHERE video = ? AND status = 'approved' ORDER BY reviewed DESC LIMIT 1").bind(v.id).first();
    if (appr) {
      await d.prepare("UPDATE subs SET status = 'pending', note = ?, updated = ? WHERE id = ?").bind("Hoàn lại để sửa (từ báo lỗi) — phim vẫn dùng bản này tới khi duyệt lại", now, appr.id).run();
      return json({ id: appr.id, how: "reopened" });
    }
    const vtt = b.track === "ai" ? v.ai_sub || v.subtitle : v.subtitle || v.ai_sub;
    if (!vtt) throw new HttpError(404, "Phim này chưa có phụ đề");
    const id = newId();
    await d.prepare(`INSERT INTO subs (id, video, kind, status, lang, vtt, lines, pct, note, best, user_id, username, created, updated)
        VALUES (?, ?, 'import', 'pending', ?, ?, ?, 100, ?, 1, ?, ?, ?, ?)`)
      .bind(id, v.id, v.ai_lang || null, vtt, (vtt.match(/-->/g) || []).length, "Phụ đề đang dùng của phim — sửa rồi duyệt lại", user.id, user.username, now, now).run();
    return json({ id, how: "imported" });
  }
  const sbm = path.match(/^\/api\/subs\/([a-z0-9]{12})(?:\/(state|result|lines|qa|approve|reject|reopen|restore))?$/);
  if (sbm) {
    const sid = sbm[1], act = sbm[2];
    const row = await d.prepare("SELECT * FROM subs WHERE id = ?").bind(sid).first();
    if (!row) throw new HttpError(404, "Không tìm thấy bản phụ đề");
    const now = Date.now();
    if (!act && method === "GET") {
      const v = await d.prepare("SELECT title, series, episode, subtitle IS NOT NULL AS has_sub, updated FROM videos WHERE id = ?").bind(row.video).first();
      return json({ ...row, state: row.state ? JSON.parse(row.state) : null, title: v ? (v.series ? `${v.series} · Tập ${v.episode ?? "?"}` : v.title) : "Phim đã xoá",
        video_updated: v?.updated || 0, has_sub: !!v?.has_sub });
    }
    if (!act && method === "DELETE") { await d.prepare("DELETE FROM subs WHERE id = ?").bind(sid).run(); return json({ ok: true }); }
    const b = method === "POST" || method === "PUT" ? await readJson(request) : {};
    // Lưu tiến độ sau mỗi bước (nghe xong một đoạn / dịch xong một lô) — hết lượt AI thì làm tiếp từ đây
    if (act === "state" && method === "PUT") {
      const st = JSON.stringify(b.state ?? null);
      if (st.length > 3_000_000) throw new HttpError(413, "Dữ liệu tiến độ quá lớn");
      const status = ["working", "paused"].includes(b.status) ? b.status : "working";
      // Chỉ ghi khi bản còn đang làm / tạm dừng (bản đã xong / đã duyệt không bị một tab cũ ghi đè trở lại)
      const w = await d.prepare("UPDATE subs SET state = ?, pct = ?, status = ?, note = ?, lang = COALESCE(?, lang), updated = ? WHERE id = ? AND status IN ('working', 'paused')")
        .bind(st, Math.max(0, Math.min(100, Number(b.pct) || 0)), status, b.note ? String(b.note).slice(0, 300) : null, b.lang ? String(b.lang).slice(0, 20) : null, now, sid).run();
      if (!w.meta?.changes) throw new HttpError(409, "Bản phụ đề này đã xong hoặc đã được duyệt — dừng lượt làm cũ");
      return json({ ok: true });
    }
    // VTT dựng sẵn từ trình duyệt (nhẹ cho máy chủ): chỉ kiểm tra đầu file và kích thước
    const vttIn = (x) => (typeof x === "string" && x.startsWith("WEBVTT") && x.length < 3_000_000 && x.includes("-->") ? x : null);
    const vttOf = (cues, key) => {
      const list = (Array.isArray(cues) ? cues : []).filter((c) => Number.isFinite(c?.s) && Number.isFinite(c?.e) && typeof c[key] === "string" && c[key].trim())
        .map((c) => ({ s: c.s, e: Math.max(c.e, c.s + 0.5), t: c[key].trim().slice(0, 400) })).sort((x, y) => x.s - y.s);
      return list.length ? ai.toVtt(list) : null;
    };
    // Điểm AI tự chấm: { score 0–10, n câu đã chấm, skip đoạn không chấm được, issues: [{ s, t, kind, note, fix }] }
    const qaOf = (q) => {
      if (!q || typeof q !== "object" || !Number.isFinite(Number(q.score))) return null;
      const str = (x, n) => String(x ?? "").slice(0, n);
      const issues = (Array.isArray(q.issues) ? q.issues : []).filter((x) => Number.isFinite(Number(x?.s))).slice(0, 400)
        .map((x) => ({ s: Number(x.s), t: str(x.t, 300), kind: ai.GRADE_KINDS.includes(x.kind) ? x.kind : "unnatural", note: str(x.note, 160), fix: str(x.fix, 300), ...(x.done ? { done: x.done === "fixed" ? "fixed" : "skip" } : {}) }));
      return JSON.stringify({ score: Math.max(0, Math.min(10, Math.round(Number(q.score) * 10) / 10)), n: Number(q.n) || 0, skip: Number(q.skip) || 0, issues, at: now,
        ...(ai.ENGINES[q.engine] ? { engine: q.engine } : {}) });
    };
    if (act === "qa" && method === "PUT") {
      await d.prepare("UPDATE subs SET qa = ?, updated = ? WHERE id = ?").bind(qaOf(b.qa), now, sid).run();
      return json({ ok: true });
    }
    // Xong: bản dịch cuối vào Kho sub, chờ quản trị viên duyệt
    if (act === "result" && method === "PUT") {
      const pre = vttIn(b.vtt);
      const vtt = pre || vttOf(b.cues, "t");
      if (!vtt) throw new HttpError(400, "Phụ đề trống");
      const src = pre ? vttIn(b.srcVtt) : vttOf(b.cues, "src"), old = pre ? vttIn(b.oldVtt) : vttOf(b.cues, "old");
      const n = (vtt.match(/-->/g) || []).length;
      const w = await d.prepare("UPDATE subs SET vtt = ?, src = ?, old = ?, lines = ?, qa = ?, lang = COALESCE(?, lang), status = 'pending', pct = 100, state = NULL, note = NULL, lock = NULL, updated = ? WHERE id = ? AND status IN ('working', 'paused')")
        .bind(vtt, src, old, n, qaOf(b.qa), b.lang ? String(b.lang).slice(0, 20) : null, now, sid).run();
      if (!w.meta?.changes) throw new HttpError(409, "Bản phụ đề này đã xong hoặc đã được duyệt");
      return json({ ok: true, lines: n });
    }
    // Quản trị viên sửa từng câu khi duyệt
    if (act === "lines" && method === "PUT") {
      const pre = vttIn(b.vtt);
      const vtt = pre || vttOf(b.cues, "t");
      if (!vtt) throw new HttpError(400, "Phụ đề trống");
      // Kèm lời gốc (câu nghe lại) / mã ngôn ngữ gốc đã sửa → lưu luôn; không gửi thì giữ như cũ
      const src = pre ? vttIn(b.srcVtt) : vttOf(b.cues, "src"), lang = /^[a-z]{2,3}(-[a-z]{2})?$/i.test(String(b.lang || "")) ? String(b.lang).toLowerCase() : null;
      await d.prepare("UPDATE subs SET vtt = ?, src = COALESCE(?, src), lang = COALESCE(?, lang), lines = ?, updated = ? WHERE id = ?")
        .bind(vtt, src, lang, (vtt.match(/-->/g) || []).length, now, sid).run();
      return json({ ok: true });
    }
    // Duyệt & đăng: thành phụ đề chính của phim (mọi tài khoản xem được) + phụ đề AI / lời gốc cho chế độ học
    if (act === "approve" && method === "POST") {
      if (!row.vtt || row.status !== "pending") throw new HttpError(409, row.status === "approved" ? "Bản này đã được duyệt rồi" : "Chỉ duyệt được bản đang chờ duyệt");
      await d.batch([
        // Nhớ phụ đề phim đang dùng TRƯỚC lần duyệt đầu của bản này (duyệt lại sau khi Hoàn lại thì giữ bản cũ đã nhớ)
        d.prepare(`UPDATE subs SET prev_sub = CASE WHEN prev_set = 1 THEN prev_sub ELSE (SELECT subtitle FROM videos WHERE id = ?) END,
            prev_ai = CASE WHEN prev_set = 1 THEN prev_ai ELSE (SELECT ai_sub FROM videos WHERE id = ?) END, prev_set = 1 WHERE id = ?`).bind(row.video, row.video, sid),
        d.prepare("UPDATE videos SET subtitle = ?, ai_sub = ?, ai_src = COALESCE(?, ai_src), ai_lang = COALESCE(?, ai_lang), updated = ? WHERE id = ?")
          .bind(row.vtt, row.vtt, row.src, row.lang, now, row.video),
        d.prepare("UPDATE subs SET status = 'replaced', updated = ? WHERE video = ? AND status = 'approved' AND id <> ?").bind(now, row.video, sid),
        // Các bản khác của phim đang chờ duyệt / tạm dừng → Lưu trữ (không còn chờ duyệt; khôi phục được)
        d.prepare("UPDATE subs SET status = 'archived', note = ?, lock = NULL, updated = ? WHERE video = ? AND status IN ('pending', 'paused') AND id <> ?")
          .bind(`Lưu trữ — đã duyệt bản khác (${user.username || "quản trị viên"})`, now, row.video, sid),
        d.prepare("UPDATE subs SET status = 'approved', reviewer = ?, reviewed = ?, updated = ? WHERE id = ?").bind(user.username, now, now, sid),
        d.prepare("DELETE FROM sub_requests WHERE video = ?").bind(row.video),
      ]);
      mediaVideo.clear();
      return json({ ok: true });
    }
    // Hoàn lại bản đã duyệt để sửa: { takedown }: false = phim vẫn dùng bản này tới khi duyệt lại;
    // true = gỡ khỏi phim, trả phụ đề phim về đúng bản trước khi duyệt (không có thì phim tạm không có phụ đề)
    if (act === "reopen" && method === "POST") {
      if (row.status !== "approved") throw new HttpError(409, "Chỉ hoàn lại được bản đã duyệt");
      const ops = [d.prepare("UPDATE subs SET status = 'pending', note = ?, updated = ? WHERE id = ?")
        .bind(b.takedown ? "Hoàn lại để sửa — đã gỡ khỏi phim, phim dùng lại phụ đề trước đó" : "Hoàn lại để sửa — phim vẫn dùng bản này tới khi duyệt lại", now, sid)];
      if (b.takedown) {
        ops.push(d.prepare("UPDATE videos SET subtitle = ?, ai_sub = ?, updated = ? WHERE id = ?").bind(row.prev_set ? row.prev_sub : null, row.prev_set ? row.prev_ai : null, now, row.video));
        // Bản trước đó (đã bị thay) → đã duyệt lại
        if (row.prev_sub) ops.push(d.prepare(`UPDATE subs SET status = 'approved', updated = ? WHERE id = (SELECT id FROM subs WHERE video = ? AND status = 'replaced'
            AND vtt = ? ORDER BY reviewed DESC LIMIT 1)`).bind(now, row.video, row.prev_sub));
      }
      await d.batch(ops);
      mediaVideo.clear();
      return json({ ok: true, takedown: !!b.takedown, restored: !!(b.takedown && row.prev_sub) });
    }
    // Lưu trữ / đã thay / từ chối → đưa về chờ duyệt (để xem lại, duyệt thay bản đang dùng)
    if (act === "restore" && method === "POST") {
      if (!["archived", "replaced", "rejected"].includes(row.status) || !row.vtt) throw new HttpError(409, "Bản này không ở trong Lưu trữ");
      await d.prepare("UPDATE subs SET status = 'pending', note = ?, updated = ? WHERE id = ?").bind("Khôi phục từ Lưu trữ", now, sid).run();
      return json({ ok: true });
    }
    if (act === "reject" && method === "POST") {
      if (row.status === "approved") throw new HttpError(409, "Bản này đang dùng trên phim — bấm Hoàn lại để sửa, hoặc gỡ khỏi phim trước");
      await d.prepare("UPDATE subs SET status = 'rejected', note = ?, reviewer = ?, reviewed = ?, updated = ? WHERE id = ?")
        .bind(b.note ? String(b.note).slice(0, 300) : null, user.username, now, now, sid).run();
      return json({ ok: true });
    }
    throw new HttpError(404, "Không tìm thấy");
  }
  // Lịch sử cắt quảng cáo (quản trị viên): mọi lần cắt, kể cả đã khôi phục / bản gốc đã xoá
  if (path === "/api/cutlog" && method === "GET") {
    const rows = (await d.prepare(`SELECT l.*, v.title AS cur_title, v.series, v.episode, v.status AS v_status,
        (SELECT b.id FROM videos b WHERE b.status = 'backup' AND b.backup_of = l.video) AS backup_id,
        (SELECT b.created FROM videos b WHERE b.status = 'backup' AND b.backup_of = l.video) AS backup_at
      FROM cut_log l LEFT JOIN videos v ON v.id = l.video ORDER BY l.at DESC LIMIT 500`).all()).results;
    return json(rows.map((r) => ({
      id: r.id, video: r.video, title: r.series ? `${r.series} · Tập ${r.episode ?? "?"}` : r.cur_title || r.title, at: r.at, by: r.username, mode: r.mode,
      cuts: parseCutsJson(r.cuts), orig: parseCutsJson(r.orig || r.cuts), notes: (() => { try { return JSON.parse(r.notes || "[]"); } catch { return []; } })(),
      durBefore: r.dur_before, durAfter: r.dur_after, sizeBefore: r.size_before, sizeAfter: r.size_after, restoredAt: r.restored_at,
      gone: r.v_status !== "ready", backup: !r.restored_at && r.backup_id ? { until: r.backup_at + BACKUP_DAYS * 86_400_000 } : null,
    })));
  }
  const clm = path.match(/^\/api\/cutlog\/([a-z0-9]{12})$/);
  if (clm && method === "DELETE") {
    await d.prepare("DELETE FROM cut_log WHERE id = ?").bind(clm[1]).run();
    return json({ ok: true });
  }
  // Link chia sẻ xem không cần tài khoản — chỉ quản trị viên (tới 30 ngày), xem / thu hồi được link của mọi quản trị viên (?all=1)
  if (path === "/api/account/shares") {
    if (user.role !== "admin") throw new HttpError(403, "Chỉ quản trị viên tạo được link chia sẻ");
    const admin = user.role === "admin", mine = user.username || user.id, now = Date.now();
    if (method === "GET") {
      const all = admin && url.searchParams.get("all") === "1";
      const rows = (await d.prepare(`SELECT s.token, s.video, s.created, s.expires, s.views, s.by_user, v.title, v.series, v.episode
          FROM shares s LEFT JOIN videos v ON v.id = s.video WHERE s.expires > ? ${all ? "" : "AND s.by_user = ?"} ORDER BY s.created DESC LIMIT 300`)
        .bind(...(all ? [now] : [now, mine])).all()).results;
      return json(rows.map((r) => ({ ...r, url: `${url.origin}/share.html?t=${r.token}` })));
    }
    if (method === "POST") {
      const b = await readJson(request);
      const id = String(b.video || "");
      const v = ID_RE.test(id) && await d.prepare("SELECT id, hq_of, vip, vip_until, status, publish_at FROM videos WHERE id = ? AND status = 'ready'").bind(id).first();
      if (!v || (adminOnly(v) && !admin)) throw new HttpError(404, "Không tìm thấy phim");
      if (!admin) {
        if (unreleased(v)) throw new HttpError(403, "Phim chưa tới giờ công chiếu");
        if (v.hq_of || (v.vip && (!v.vip_until || v.vip_until > now))) throw new HttpError(403, "Phim độc quyền ChillX không chia sẻ ra ngoài được");
        const n = await d.prepare("SELECT COUNT(*) AS n FROM shares WHERE by_user = ? AND expires > ?").bind(mine, now).first();
        if ((n?.n || 0) >= 10) throw new HttpError(429, "Bạn đang có 10 link chia sẻ còn hạn — thu hồi bớt rồi tạo link mới");
      }
      const hours = Math.min(admin ? 24 * 30 : 24 * 7, Math.max(1, Number(b.hours) || 24));
      const token = (newId() + newId()).slice(0, 20);
      await d.prepare("INSERT INTO shares (token, video, created, expires, by_user) VALUES (?, ?, ?, ?, ?)").bind(token, id, now, now + hours * 3_600_000, mine).run();
      return json({ token, url: `${url.origin}/share.html?t=${token}`, expires: now + hours * 3_600_000 });
    }
    if (method === "DELETE") {
      const t = String(url.searchParams.get("t") || "");
      await (admin ? d.prepare("DELETE FROM shares WHERE token = ?").bind(t) : d.prepare("DELETE FROM shares WHERE token = ? AND by_user = ?").bind(t, mine)).run();
      return json({ ok: true });
    }
  }
  // Ứng dụng Android: link phát phim (thẳng từ kho lưu trữ nếu được) + phụ đề + mốc mở đầu / đoạn kết
  const apm = path.match(/^\/api\/account\/app\/play\/([a-z0-9]{12})$/);
  if (apm && method === "GET") {
    const id = apm[1];
    const v = await d.prepare("SELECT id, title, series, storage, ref, url, type, hq_of, vip, vip_until, adult, adult_x, adult_xprice, status, publish_at, updated FROM videos WHERE id = ? AND status = 'ready'").bind(id).first();
    if (!v || adultBlocked(v, user) || (fromApp && await adultBase(d, v))) throw new HttpError(404, "Không tìm thấy phim");
    if (v.adult && !(await adultPaid(d, user, v, "watch"))) throw new HttpError(402, "Phim độc quyền Góc 18+ — mở khoá trong trang phim");
    if (unreleased(v) && user.role !== "admin") throw new HttpError(403, "Phim chưa tới giờ công chiếu");
    if (adminOnly(v) && user.role !== "admin") throw new HttpError(404, "Không tìm thấy phim");
    if ((v.hq_of || (v.vip && (!v.vip_until || v.vip_until > Date.now()))) && !user.chillx) throw new HttpError(403, v.hq_of ? "Bản chất lượng cao chỉ dành cho tài khoản ChillX" : "Phim độc quyền ChillX");
    if (v.storage === "link" && v.type === "embed") throw new HttpError(409, "Phim này chiếu nhúng từ web khác — hãy xem trên trình duyệt (web Net & Chill)");
    // Trang Switch (?codec=1) / ứng dụng tiết kiệm dữ liệu (?lite=1: đang dùng 4G, Switch cầm tay): có bản 720p riêng thì phát bản đó
    let nxv = null;
    if (url.searchParams.get("codec") === "1" || url.searchParams.get("lite") === "1") {
      nxv = await d.prepare("SELECT id, storage, ref, url, type, updated FROM videos WHERE nx_of = ? AND status = 'nx' ORDER BY updated DESC LIMIT 1").bind(id).first();
      if (nxv) Object.assign(v, { id: nxv.id, storage: nxv.storage, ref: nxv.ref, url: nxv.url, type: nxv.type, updated: nxv.updated });
    }
    const type = /^(video|audio)\//.test(v.type || "") ? v.type : "video/mp4";
    // ?codec=1: kèm định dạng phim (trang Switch báo rõ "Switch không phát được định dạng này" thay vì lỗi 2800-2900)
    const codec = url.searchParams.get("codec") === "1" ? await probeVideo(env, d, v).catch(() => null) : undefined;
    if (v.storage === "link") return json({ url: v.url, direct: true, type, codec });
    const st = await loadStorage(d, v.storage);
    const prov = providerFor(st.kind, env);
    // ?proxy=1: máy không phát được link thẳng của kho (Switch, mạng chặn tên miền kho…) → phát qua máy chủ kèm vé
    const fs = codec?.container === "mp4" && codec?.faststart === false && !!env.MEDIA;
    if (prov.presign && url.searchParams.get("proxy") !== "1" && !fs) {
      try { return json({ url: await prov.presign(st.config, v.ref, APP_TTL / 1000), direct: true, type, codec, nx: !!nxv, expires: Date.now() + APP_TTL }); }
      catch (e) { console.warn("presign", e?.message); }
    }
    return json({ url: `${url.origin}/media/${v.id}/video?pt=${await playTicket(env, d, v.id, user)}${fs ? "&fs=1" : ""}`, direct: false, type, codec, nx: !!nxv, expires: Date.now() + APP_TTL });
  }
  // Phụ đề studio: hồ sơ phim (nhân vật, xưng hô, thuật ngữ) → dịch nháp theo lô → biên tập soát lại
  if ((path === "/api/ai/bible" || path === "/api/ai/studio") && method === "POST") {
    const b = await readJson(request);
    const v = ID_RE.test(String(b.id || "")) && await d.prepare("SELECT title, series, episode, description FROM videos WHERE id = ?").bind(b.id).first();
    if (!v) throw new HttpError(404, "Không tìm thấy phim");
    const arr = (x, n) => (Array.isArray(x) ? x : []).slice(0, n).map((y) => String(y ?? "").slice(0, 300));
    const title = v.series ? `${v.series} (tập ${v.episode ?? "?"}: ${v.title})` : v.title, from = String(b.lang || "").slice(0, 10);
    const engine = await studioEngine(env, d, b.engine);
    if (path === "/api/ai/bible") {
      const ser = v.series && await d.prepare("SELECT description FROM series WHERE name = ?").bind(v.series).first();
      return json(await ai.subtitleBible(env, { title, from, description: ser?.description || v.description, lines: arr(b.lines, 3000), engine }).catch(asHttp));
    }
    const big = b.step === "review" || b.step === "grade";
    const lines = arr(b.lines, big ? 60 : 40), bible = String(b.bible || "").slice(0, 4500), before = arr(b.before, 12), after = arr(b.after, 6);
    if (!lines.length && !(big && Array.isArray(b.vi) && b.vi.length)) throw new HttpError(400, "Thiếu câu thoại");
    if (b.step === "polish") return json(await ai.studioPolish(env, { lines, draft: arr(b.draft, 40), before, bible, title, from, engine }).catch(asHttp));
    if (b.step === "upgrade") return json(await ai.studioUpgrade(env, { lines, before, after, bible, title, engine }).catch(asHttp));
    if (b.step === "shorten") return json(await ai.studioShorten(env, { lines, max: (Array.isArray(b.max) ? b.max : []).slice(0, 40).map((n) => Math.max(8, Math.min(120, Number(n) || 42))), title, engine }).catch(asHttp));
    if (b.step === "grade") return json(await ai.studioGrade(env, { lines, vi: arr(b.vi, 60), before, bible, title, from, engine }).catch(asHttp));
    if (b.step === "review") return json(await ai.studioReview(env, { lines: arr(b.lines, 60), vi: arr(b.vi, 60), before, bible, title, from, engine }).catch(asHttp));
    return json(await ai.studioDraft(env, { lines, before, after, bible, title, from, engine }).catch(asHttp));
  }
  // Dịch lại phụ đề AI sát nghĩa từ lời gốc đã có (không phải nghe lại): { id, lines, context, after, glossary, lang }
  if (path === "/api/ai/translate" && method === "POST") {
    const b = await readJson(request);
    const v = ID_RE.test(String(b.id || "")) && await d.prepare("SELECT title, series, episode FROM videos WHERE id = ?").bind(b.id).first();
    if (!v) throw new HttpError(404, "Không tìm thấy phim");
    const arr = (x, n) => (Array.isArray(x) ? x : []).slice(0, n).map((y) => String(y ?? "").slice(0, 300));
    const lines = arr(b.lines, 40);
    if (!lines.length) throw new HttpError(400, "Thiếu câu thoại");
    return json(await ai.translateLines(env, lines, { from: String(b.lang || "").slice(0, 10), context: arr(b.context, 6).slice(-6), after: arr(b.after, 4),
      glossary: String(b.glossary || "").slice(0, 600), title: v.series ? `${v.series} (tập ${v.episode ?? "?"}: ${v.title})` : v.title }).catch(asHttp));
  }
  if (path === "/api/ai/adverify" && method === "POST") {
    const b = await readJson(request);
    return json(await ai.adVerify(env, { image: b.image, engine: await adEngine(env, d, b.engine) }).catch(asHttp));
  }
  // "Tối nay xem gì?" — AI chọn 3 phim trong kho theo yêu cầu. { q, kids }
  if (path === "/api/account/ai/pick" && method === "POST") {
    const b = await readJson(request);
    const q = String(b.q || "").trim().slice(0, 300);
    if (q.length < 2) throw new HttpError(400, "Hãy nói bạn muốn xem gì");
    const now = Date.now(), win = 6 * 3_600_000, lk = `pick|${user.id}`;
    const n = await d.prepare(`INSERT INTO login_fail (key, count, first) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET
        count = CASE WHEN login_fail.first < ? THEN 1 ELSE login_fail.count + 1 END,
        first = CASE WHEN login_fail.first < ? THEN excluded.first ELSE login_fail.first END RETURNING count`).bind(lk, now, now - win, now - win).first();
    if ((n?.count || 0) > (user.chillx ? 60 : 15)) throw new HttpError(429, user.chillx ? "Bạn hỏi nhiều quá — thử lại sau vài giờ nhé" : "Hết lượt gợi ý — thử lại sau vài giờ, hoặc nâng cấp ChillX để hỏi nhiều hơn");
    const rows = (await videoRows(d)).filter((v) => !v.hq_of && !unreleased(v) && !v.adult && !adminOnly(v)); // không gợi ý phim 18+ / chỉ quản trị
    const meta = (v) => parseMeta(v.meta) || {};
    const kidsOk = (m) => !b.kids || (Number(m.age) || 0) <= 13 || (m.genres || []).some((g) => /hoạt hình|gia đình|animation|family/i.test(g));
    // Gom tập thành bộ: mỗi bộ một dòng
    const items = [], seen = new Set();
    for (const v of rows) {
      const m = meta(v);
      if (!kidsOk(m)) continue;
      if (v.series) {
        const k = v.series.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        items.push({ series: v.series, title: v.series, id: v.id, genres: (m.genres || []).slice(0, 4).join(", "), year: m.year, rating: m.imdbRating || m.rating, desc: String(v.description || m.overview || "").slice(0, 140) });
      } else items.push({ id: v.id, title: v.title, genres: (m.genres || []).slice(0, 4).join(", "), year: m.year, rating: m.imdbRating || m.rating, desc: String(v.description || m.overview || "").slice(0, 140) });
    }
    if (!items.length) throw new HttpError(404, "Kho phim chưa có phim nào để gợi ý");
    const picks = await ai.pickMovies(env, { q, items }).catch(asHttp);
    return json({ picks: picks.map((p) => ({ id: p.id, series: p.series || null, title: p.title, reason: p.reason })) });
  }
  // Khoá giải mã phim cho service worker của trang (theo phiên đăng nhập + phim)
  if (path === "/api/account/play-key" && method === "GET") {
    const id = String(url.searchParams.get("id") || "");
    if (!ID_RE.test(id)) throw new HttpError(400, "Phim không hợp lệ");
    const k = await encKeyOf(env, d, request, id);
    return json({ k: b64(k.raw), n: b64(k.nonce), t: k.tag });
  }
  // "Nãy giờ có gì?" — tóm tắt đoạn vừa xem (ChillX). { id, at: giây đang xem, kind: "5" | "10" | "all" | "prev" }
  if (path === "/api/account/ai/recap" && method === "POST") {
    if (!user.chillx) throw new HttpError(403, "“Nãy giờ có gì?” dành cho tài khoản ChillX");
    const b = await readJson(request);
    const kind = ["5", "10", "all", "prev"].includes(String(b.kind)) ? String(b.kind) : "5";
    let v = ID_RE.test(String(b.id || "")) && await d.prepare("SELECT id, title, series, episode, description, subtitle, ai_sub FROM videos WHERE id = ? AND status = 'ready'").bind(b.id).first();
    if (!v) throw new HttpError(404, "Không tìm thấy phim");
    let at = Math.max(0, Number(b.at) || 0);
    if (kind === "prev") {
      if (!v.series || !v.episode) throw new HttpError(400, "Phim này không có tập trước");
      v = await d.prepare(`SELECT id, title, series, episode, description, subtitle, ai_sub FROM videos
          WHERE LOWER(series) = LOWER(?) AND episode < ? AND status = 'ready' AND hq_of IS NULL ORDER BY episode DESC LIMIT 1`).bind(v.series, v.episode).first();
      if (!v) throw new HttpError(404, "Không tìm thấy tập trước");
      at = Infinity;
    }
    const all = ai.parseCues(v.ai_sub || v.subtitle);
    if (!all.length) throw new HttpError(404, "Phim chưa có phụ đề nên AI chưa tóm tắt được — nhờ quản trị viên bấm “Phụ đề AI” cho phim này");
    const from = kind === "5" ? at - 300 : kind === "10" ? at - 600 : 0;
    const cues = all.filter((c) => c.s <= at && c.e >= from);
    if (cues.length < 2) throw new HttpError(404, kind === "prev" ? "Tập trước gần như không có lời thoại" : "Đoạn vừa xem gần như không có lời thoại");
    // Giới hạn: 40 lượt / 6 giờ mỗi tài khoản (tính trước khi gọi AI)
    const now = Date.now(), win = 6 * 3_600_000, lk = `recap|${user.id}`;
    const n = await d.prepare(`INSERT INTO login_fail (key, count, first) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET
        count = CASE WHEN login_fail.first < ? THEN 1 ELSE login_fail.count + 1 END,
        first = CASE WHEN login_fail.first < ? THEN excluded.first ELSE login_fail.first END RETURNING count`).bind(lk, now, now - win, now - win).first();
    if ((n?.count || 0) > 40) throw new HttpError(429, "Bạn đã dùng “Nãy giờ có gì?” nhiều lần — thử lại sau vài giờ nhé");
    const text = await ai.recap(env, { cues, title: v.series || v.title, episode: v.series ? `${v.episode} — ${v.title}` : null,
      kind, minutes: Number(kind) || 0, description: v.description }).catch(asHttp);
    return json({ text, episode: v.episode ?? null, from: Math.max(0, from), to: Number.isFinite(at) ? at : null });
  }

  // ----- Bình luận & đánh giá -----
  if (path === "/api/reactions" && method === "GET") {
    return json(await titleReactions(d, String(url.searchParams.get("title") || "").slice(0, 120), user));
  }
  if (path === "/api/reactions" && method === "POST") {
    const body = await readJson(request);
    const title = String(body.title || "").slice(0, 120);
    if (!title || !TITLE_EMOJI.includes(body.emoji)) throw new HttpError(400, "Cảm xúc không hợp lệ");
    const had = await d.prepare("SELECT 1 FROM title_reactions WHERE title = ? AND user_id = ? AND emoji = ?").bind(title, user.id, body.emoji).first();
    await d.batch([
      d.prepare("DELETE FROM title_reactions WHERE title = ? AND user_id = ?").bind(title, user.id),
      ...(had ? [] : [d.prepare("INSERT INTO title_reactions (title, user_id, emoji, created) VALUES (?, ?, ?, ?)").bind(title, user.id, body.emoji, Date.now())]),
    ]);
    return json(await titleReactions(d, title, user));
  }
  if (path === "/api/comments/summary" && method === "GET") return json(await commentSummary(d, user));
  if (path === "/api/comments/recent" && method === "GET") return json(await recentComments(d));
  if (path === "/api/comments" && method === "GET") {
    return json(await listComments(d, url, user));
  }
  if (path === "/api/comments" && method === "POST") {
    const body = await readJson(request);
    const title = String(body.title || "").slice(0, 120);
    const text = String(body.text || "").trim().slice(0, 2000);
    let parent = null;
    if (body.parent) { // trả lời: luôn là bình luận, gắn vào bình luận gốc cùng phim
      const pc = await d.prepare("SELECT id, title, parent FROM comments WHERE id = ?").bind(String(body.parent)).first();
      if (!pc || pc.title !== title) throw new HttpError(404, "Bình luận gốc đã bị xoá");
      parent = pc.parent || pc.id;
    }
    if ((await adultTitleKeys(d)).has(title) && !(user.role === "admin" || user.adult)) throw new HttpError(404, "Không tìm thấy phim");
    const kind = body.kind === "review" && !parent ? "review" : "comment";
    const stars = kind === "review" ? Math.round(Number(body.stars)) : null;
    if (!title) throw new HttpError(400, "Thiếu phim");
    if (kind === "review" && !(stars >= 1 && stars <= 10)) throw new HttpError(400, "Hãy chọn số sao (1–10)");
    if (kind === "comment" && !text) throw new HttpError(400, parent ? "Hãy viết câu trả lời" : "Hãy viết bình luận");
    const recent = (await d.prepare("SELECT COUNT(*) AS n FROM comments WHERE user_id = ? AND created > ?")
      .bind(user.id, Date.now() - 3_600_000).first()).n;
    if (recent >= 60) throw new HttpError(429, "Bạn bình luận nhanh quá, thử lại sau ít phút");
    const author = (String(body.author || "").trim().slice(0, 30) || user.username) + (body.author ? ` (${user.username})` : "");
    if (kind === "review") { // mỗi người một đánh giá cho mỗi phim: viết lại thì sửa bản cũ (giữ câu trả lời, lượt thích)
      const old = await d.prepare("SELECT id FROM comments WHERE title = ? AND user_id = ? AND kind = 'review'").bind(title, user.id).first();
      if (old) {
        await d.prepare("UPDATE comments SET author = ?, stars = ?, text = ?, spoiler = ?, created = ? WHERE id = ?")
          .bind(author, stars, text, body.spoiler ? 1 : 0, Date.now(), old.id).run();
        return json({ id: old.id });
      }
    }
    const id = newId();
    await d.prepare("INSERT INTO comments (id, title, user_id, author, kind, stars, text, spoiler, created, parent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(id, title, user.id, author, kind, stars, text, body.spoiler ? 1 : 0, Date.now(), parent).run();
    return json({ id });
  }
  const cl = path.match(/^\/api\/comments\/([a-z0-9]{12})\/like$/);
  if (cl && method === "POST") {
    if (!(await d.prepare("SELECT 1 FROM comments WHERE id = ?").bind(cl[1]).first())) throw new HttpError(404, "Không tìm thấy bình luận");
    const body = await readJson(request).catch(() => ({}));
    const emoji = COMMENT_EMOJI.includes(body.emoji) ? body.emoji : "like";
    const had = await d.prepare("SELECT COALESCE(emoji, 'like') AS emoji FROM comment_likes WHERE comment = ? AND user_id = ?").bind(cl[1], user.id).first();
    if (had && had.emoji === emoji) { // bấm lại cảm xúc đang chọn = bỏ
      await d.prepare("DELETE FROM comment_likes WHERE comment = ? AND user_id = ?").bind(cl[1], user.id).run();
    } else {
      await d.prepare(`INSERT INTO comment_likes (comment, user_id, emoji) VALUES (?, ?, ?)
          ON CONFLICT(comment, user_id) DO UPDATE SET emoji = excluded.emoji`).bind(cl[1], user.id, emoji).run();
    }
    const rows = (await d.prepare("SELECT COALESCE(emoji, 'like') AS emoji, COUNT(*) AS n FROM comment_likes WHERE comment = ? GROUP BY 1")
      .bind(cl[1]).all()).results;
    const reactions = Object.fromEntries(rows.map((r) => [r.emoji, r.n]));
    return json({ myReaction: had && had.emoji === emoji ? null : emoji, reactions,
      likes: Object.values(reactions).reduce((a, n) => a + n, 0) });
  }
  const cm = path.match(/^\/api\/comments\/([a-z0-9]{12})$/);
  if (cm && method === "DELETE") {
    const c = await d.prepare("SELECT user_id FROM comments WHERE id = ?").bind(cm[1]).first();
    if (!c) throw new HttpError(404, "Không tìm thấy bình luận");
    if (c.user_id !== user.id && user.role !== "admin") throw new HttpError(403, "Bạn chỉ xoá được bình luận của mình");
    await d.batch([ // xoá kèm các câu trả lời và lượt thích
      d.prepare("DELETE FROM comment_likes WHERE comment = ? OR comment IN (SELECT id FROM comments WHERE parent = ?)").bind(cm[1], cm[1]),
      d.prepare("DELETE FROM comments WHERE id = ? OR parent = ?").bind(cm[1], cm[1]),
    ]);
    return json({ ok: true });
  }

  // ----- Tài khoản -----
  if (path === "/api/me" && method === "GET") return json(publicUser(user));
  if (path === "/api/account/password" && method === "POST") {
    await auth.changeOwnPassword(d, user, await readJson(request)).catch(asHttp);
    return json({ ok: true });
  }
  // ----- Ảnh diễn viên Góc 18+ -----
  // GET danh sách tên đã có ảnh; GET ?name= ảnh (tài khoản được vào 18+); PUT / DELETE ?name= đổi / xoá ảnh (quản trị viên)
  if (path === "/api/adult/people" && method === "GET") {
    if (!user.adult && user.role !== "admin") throw new HttpError(403, "Tài khoản chưa được cấp quyền xem phim 18+");
    const rows = (await d.prepare("SELECT name, updated FROM adult_people WHERE photo IS NOT NULL").all()).results;
    return json({ people: rows.map((r) => ({ name: r.name, v: r.updated })) });
  }
  // Đổi tên / gộp diễn viên trong mọi phim 18+ (vd "Marina Yuzuki" → "Yuzuki Marina"); ảnh đi theo tên mới (tên mới đã có ảnh thì giữ ảnh đó)
  if (path === "/api/adult/people/rename" && method === "POST") {
    if (user.role !== "admin") throw new HttpError(403, "Chỉ quản trị viên");
    const b = await readJson(request);
    const from = String(b.from || "").trim().slice(0, 80), to = String(b.to || "").trim().slice(0, 80);
    if (!from || !to || from === to) throw new HttpError(400, "Tên cũ / tên mới không hợp lệ");
    const rows = (await d.prepare("SELECT id, meta FROM videos WHERE adult = 1 AND meta LIKE ?").bind(`%${from.replace(/[%_]/g, "")}%`).all()).results;
    const now = Date.now(), ops = [];
    for (const r of rows) {
      let meta; try { meta = JSON.parse(r.meta); } catch { continue; }
      if (!Array.isArray(meta?.cast) || !meta.cast.includes(from)) continue;
      meta.cast = [...new Set(meta.cast.map((c) => (c === from ? to : c)))];
      if (Array.isArray(meta.castInfo)) meta.castInfo = meta.castInfo.map((c) => (c?.name === from ? { ...c, name: to } : c));
      ops.push(d.prepare("UPDATE videos SET meta = ?, updated = ? WHERE id = ?").bind(JSON.stringify(meta), now, r.id));
    }
    const pf = await d.prepare("SELECT name FROM adult_people WHERE name = ?").bind(from).first(), pt = await d.prepare("SELECT name FROM adult_people WHERE name = ?").bind(to).first();
    if (pf && !pt) ops.push(d.prepare("UPDATE adult_people SET name = ?, updated = ? WHERE name = ?").bind(to, now, from));
    else if (pf) ops.push(d.prepare("DELETE FROM adult_people WHERE name = ?").bind(from));
    if (ops.length) await d.batch(ops);
    return json({ ok: true, films: ops.length - (pf ? 1 : 0) });
  }
  if (path === "/api/adult/people/photo") {
    const name = String(url.searchParams.get("name") || "").trim().slice(0, 80);
    if (!name) throw new HttpError(400, "Thiếu tên diễn viên");
    if (method === "GET") {
      if (!user.adult && user.role !== "admin") throw new HttpError(403, "Tài khoản chưa được cấp quyền xem phim 18+");
      const row = await d.prepare("SELECT photo FROM adult_people WHERE name = ?").bind(name).first();
      if (!row?.photo) throw new HttpError(404, "Chưa có ảnh");
      return new Response(new Uint8Array(row.photo), { headers: { "content-type": imageType(row.photo), "cache-control": "private, max-age=604800" } });
    }
    if (user.role !== "admin") throw new HttpError(403, "Chỉ quản trị viên đổi được ảnh diễn viên");
    if (method === "DELETE") {
      await d.prepare("DELETE FROM adult_people WHERE name = ?").bind(name).run();
      return json({ ok: true });
    }
    if (method === "PUT") {
      const buf = await request.arrayBuffer();
      checkImage(buf);
      const now = Date.now();
      await d.prepare(`INSERT INTO adult_people (name, photo, updated) VALUES (?, ?, ?)
          ON CONFLICT(name) DO UPDATE SET photo = excluded.photo, updated = excluded.updated`).bind(name, buf, now).run();
      return json({ ok: true, v: now });
    }
  }
  // ----- Phim 18+ trả phí -----
  if (path === "/api/account/adult" && method === "GET") {
    if (!user.adult && user.role !== "admin") throw new HttpError(403, "Tài khoản chưa được cấp quyền xem phim 18+");
    const [unlocks, u] = await Promise.all([d.prepare("SELECT k, kind, at, price FROM adult_unlocks WHERE user_id = ? ORDER BY at DESC").bind(user.id).all(),
      d.prepare("SELECT balance, adult_vip_until, adult_pin IS NOT NULL AS has_pin FROM users WHERE id = ?").bind(user.id).first()]);
    const prices = await adultPrices(d);
    return json({ prices, unlocks: unlocks.results, balance: u?.balance || 0, free: user.role === "admin", hasPin: !!u?.has_pin,
      vipUntil: u?.adult_vip_until || null, vipPlans: Object.entries(ADULT_VIP_PLANS).map(([m, k]) => ({ months: Number(m), price: Math.round(prices.vip * k / 1000) * 1000 })) });
  }
  // Mua / gia hạn gói VIP 18+ bằng Coin
  if (path === "/api/account/adult/vip" && method === "POST") {
    if (!user.adult || user.role === "admin" || user.owner) throw new HttpError(400, user.role === "admin" ? "Quản trị viên luôn có VIP 18+" : "Tài khoản chưa được cấp quyền xem phim 18+");
    const months = Number((await readJson(request)).months);
    if (!ADULT_VIP_PLANS[months]) throw new HttpError(400, "Gói không hợp lệ");
    const price = Math.round((await adultPrices(d)).vip * ADULT_VIP_PLANS[months] / 1000) * 1000;
    const balance = price ? await chillx.debit(d, user.id, price, "adult", `VIP 18+ ${months} tháng`) : (await d.prepare("SELECT balance FROM users WHERE id = ?").bind(user.id).first())?.balance;
    if (balance == null) throw new HttpError(402, `Không đủ Coin — cần ${price.toLocaleString("vi-VN")} Coin. Nạp thêm trong Ví Coin`);
    const r = await d.prepare("UPDATE users SET adult_vip_until = MAX(COALESCE(adult_vip_until, 0), ?) + ? WHERE id = ? RETURNING adult_vip_until")
      .bind(Date.now(), months * 30 * 86_400_000, user.id).first();
    mediaChillx.clear(); auth.clearSessionMemo();
    return json({ ok: true, balance, vipUntil: r.adult_vip_until });
  }
  // Mã PIN Góc 18+ (4–6 số): đặt / đổi / bỏ — chủ trang (không có dòng trong bảng users) không dùng được
  if ((path === "/api/account/adult/pin" || path === "/api/account/adult/verify") && method === "POST") {
    if (!user.adult && user.role !== "admin") throw new HttpError(403, "Tài khoản chưa được cấp quyền xem phim 18+");
    if (user.owner) throw new HttpError(400, "Tài khoản chủ trang không đặt được mã PIN");
    const b = await readJson(request), now = Date.now(), lk = `adultpin|${user.id}`;
    const row = await d.prepare("SELECT adult_pin FROM users WHERE id = ?").bind(user.id).first();
    // Chặn dò mã: quá 8 lần / 15 phút → khoá
    const check = async (pin) => {
      const tries = await d.prepare(`INSERT INTO login_fail (key, count, first) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET
          count = CASE WHEN login_fail.first < ? THEN 1 ELSE login_fail.count + 1 END,
          first = CASE WHEN login_fail.first < ? THEN excluded.first ELSE login_fail.first END
        RETURNING count`).bind(lk, now, now - 15 * 60_000, now - 15 * 60_000).first();
      if ((tries?.count || 0) > 8) throw new HttpError(429, "Nhập sai quá nhiều lần. Thử lại sau 15 phút");
      if (!auth.timingSafeEqual(await auth.pinHash(user.id, String(pin || "")), row?.adult_pin || "")) {
        await new Promise((r) => setTimeout(r, 400));
        throw new HttpError(400, "Mã PIN không đúng");
      }
      await d.prepare("DELETE FROM login_fail WHERE key = ?").bind(lk).run();
    };
    if (path.endsWith("/verify")) {
      if (row?.adult_pin) await check(b.pin);
      return json({ ok: true });
    }
    if (row?.adult_pin) await check(b.current);
    if (b.pin == null) {
      await d.prepare("UPDATE users SET adult_pin = NULL WHERE id = ?").bind(user.id).run();
      return json({ ok: true, hasPin: false });
    }
    if (!/^\d{4,6}$/.test(String(b.pin))) throw new HttpError(400, "Mã PIN gồm 4–6 chữ số");
    await d.prepare("UPDATE users SET adult_pin = ? WHERE id = ?").bind(await auth.pinHash(user.id, String(b.pin)), user.id).run();
    return json({ ok: true, hasPin: true });
  }
  if (path === "/api/account/adult/unlock" && method === "POST") {
    const b = await readJson(request);
    const kind = b.kind === "watch" ? "watch" : "sub"; // watch: mua phim độc quyền (Coin); sub: mua phụ đề
    const v = ID_RE.test(String(b.video || "")) && await d.prepare("SELECT id, title, series, adult, adult_x, adult_xprice, hq_of, nx_of FROM videos WHERE id = ? AND status = 'ready'").bind(b.video).first();
    const base = v && await adultBase(d, v);
    if (!base || adultBlocked(base, user)) throw new HttpError(404, "Không tìm thấy phim");
    if (await adultPaid(d, user, base, kind)) return json({ ok: true, already: true });
    if (kind === "watch" && base.adult_x === "chillx") throw new HttpError(400, "Phim độc quyền ChillX — nâng cấp ChillX hoặc mua VIP 18+ để xem");
    const prices = await adultPrices(d);
    const price = kind === "sub" ? prices.sub : xPrice(base, prices), key = adultKey(base), now = Date.now();
    // Ghi quyền trước (bấm 2 lần cũng chỉ trừ 1 lần), trừ Coin không được thì gỡ quyền
    const ins = await d.prepare("INSERT OR IGNORE INTO adult_unlocks (user_id, k, kind, at, price) VALUES (?, ?, ?, ?, ?)").bind(user.id, key, kind, now, price).run();
    if (!ins.meta?.changes) return json({ ok: true, already: true });
    const name = base.series ? `bộ ${base.series}` : base.title;
    const balance = await chillx.debit(d, user.id, price, "adult", `Mở khoá ${kind === "sub" ? "phụ đề" : "phim độc quyền"} 18+: ${name}`).catch(() => null);
    if (balance == null) {
      await d.prepare("DELETE FROM adult_unlocks WHERE user_id = ? AND k = ? AND kind = ?").bind(user.id, key, kind).run();
      throw new HttpError(402, `Không đủ Coin — cần ${price.toLocaleString("vi-VN")} Coin. Nạp thêm trong Ví Coin`);
    }
    mediaChillx.clear();
    return json({ ok: true, balance, key, kind });
  }
  if (path.startsWith("/api/account/chillx/") || path.startsWith("/api/account/wallet") || path === "/api/account/giftcodes" || (path === "/api/account/chillx" && method === "GET")) {
    const r = await chillx.handleAccount(request, d, path, method, user, readJson).catch(asHttp);
    if (r) return json(r);
  }
  if (path === "/api/chillx" || path.startsWith("/api/chillx/")) {
    const r = await chillx.handleAdmin(request, d, url, path, method, readJson).catch(asHttp);
    if (r) return json(r);
  }
  // Thành viên gửi / huỷ yêu cầu nâng cấp ChillX — quản trị viên duyệt trong Quản lý tài khoản
  if (path === "/api/account/chillx" && (method === "POST" || method === "DELETE")) {
    if (user.chillx) throw new HttpError(400, "Tài khoản đã có ChillX");
    const req = method === "POST" ? Date.now() : null;
    await d.prepare("UPDATE users SET chillx_req = ? WHERE id = ?").bind(req, user.id).run();
    return json({ chillxReq: req });
  }
  if (path === "/api/account/logout-all" && method === "POST") {
    mediaAuth.clear(); mediaChillx.clear(); auth.clearSessionMemo();
    return withCookies(json({ ok: true }), await auth.logout(request, d, url, { all: true, user }));
  }
  // Ảnh nhỏ cho thẻ phim: danh sách ảnh chưa có bản nhỏ (máy quản trị viên tự thu nhỏ ngầm) / gửi bản nhỏ lên
  if (path === "/api/img-small/missing" && method === "GET") {
    const [vs, ss, have] = await Promise.all([
      d.prepare("SELECT id, updated, thumb IS NOT NULL AS t, poster_v IS NOT NULL AS p FROM videos WHERE status = 'ready' AND (thumb IS NOT NULL OR poster_v IS NOT NULL)").all(),
      d.prepare("SELECT name, updated, poster IS NOT NULL AS t, poster_v IS NOT NULL AS p FROM series WHERE poster IS NOT NULL OR poster_v IS NOT NULL").all(),
      d.prepare("SELECT key FROM img_small").all(),
    ]);
    const got = new Set(have.results.map((r) => r.key)), out = [];
    const add = (path, name, v, tall) => { const key = `${path}|${name}|${v}`; if (!got.has(key)) out.push({ key, tall, url: `${path}?${name ? `name=${encodeURIComponent(name)}&` : ""}v=${v}` }); };
    for (const r of vs.results) { if (r.t) add(`/media/${r.id}/thumb.jpg`, "", r.updated, false); if (r.p) add(`/media/${r.id}/vposter.jpg`, "", r.updated, true); }
    for (const r of ss.results) { if (r.t) add("/media/series-poster", r.name, r.updated, false); if (r.p) add("/media/series-vposter", r.name, r.updated, true); }
    return json({ total: out.length, items: out.slice(0, 60) });
  }
  if (path === "/api/img-small" && method === "PUT") {
    const key = String(url.searchParams.get("key") || "");
    const m = /^(\/media\/(?:series-poster|series-vposter|[a-z0-9]{12}\/(?:thumb|vposter)\.jpg))\|/.exec(key);
    if (!m || key.length > 400) throw new HttpError(400, "Khoá ảnh không hợp lệ");
    const buf = await request.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > 400_000) throw new HttpError(413, "Ảnh nhỏ quá lớn");
    const prefix = key.slice(0, key.lastIndexOf("|") + 1); // cùng ảnh, phiên bản cũ → xoá
    await d.batch([
      d.prepare("DELETE FROM img_small WHERE path = ? AND substr(key, 1, ?) = ? AND key != ?").bind(m[1], prefix.length, prefix, key),
      d.prepare("INSERT OR REPLACE INTO img_small (key, path, img, created) VALUES (?, ?, ?, ?)").bind(key, m[1], buf, Date.now()),
    ]);
    return json({ ok: true });
  }
  // Yêu cầu cấp tài khoản: danh sách / duyệt / từ chối / duyệt tất cả
  if (path === "/api/acc-requests" && method === "GET") return json(await auth.listAccountRequests(d));
  const arm = path.match(/^\/api\/acc-requests\/([a-z0-9]{24})$/);
  const arms = path.match(/^\/api\/acc-requests\/([a-z0-9]{24})\/seen$/);
  if (arms && method === "POST") return json(await auth.seenAccountRequest(d, arms[1]));
  if (arm && method === "POST") return json(await auth.decideAccountRequest(d, arm[1], (await readJson(request)).approve !== false, newId).catch(asHttp));
  if (path === "/api/acc-requests/approve-all" && method === "POST") {
    const ids = (await d.prepare("SELECT id FROM acc_requests WHERE status = 'pending' ORDER BY created").all()).results.map((r) => r.id);
    let ok = 0; const failed = [];
    for (const id of ids) { try { await auth.decideAccountRequest(d, id, true, newId); ok++; } catch (e) { failed.push(e.message); } }
    return json({ ok, failed });
  }
  if (path === "/api/users" && method === "GET") return json(await auth.listUsers(d));
  if (path === "/api/users" && method === "POST") return json(await auth.createUser(d, await readJson(request), newId).catch(asHttp));
  const um0 = path.match(/^\/api\/users\/([a-z0-9]{12})$/);
  if (um0 && method === "PATCH") { await auth.updateUser(d, um0[1], await readJson(request)).catch(asHttp); mediaAuth.clear(); mediaChillx.clear(); auth.clearSessionMemo(); return json({ ok: true }); }
  if (um0 && method === "DELETE") { await auth.deleteUser(d, um0[1]); mediaAuth.clear(); mediaChillx.clear(); auth.clearSessionMemo(); return json({ ok: true }); }

  // ----- Nguồn lưu -----
  if (path === "/api/storages" && method === "GET") {
    const rows = (await d.prepare("SELECT * FROM storages ORDER BY created").all()).results
      .map((r) => ({ ...r, config: JSON.parse(r.config) }));
    const def = await getSetting(d, "default_storage");
    const stats = await storageStats(d, env, rows);
    return json(rows.map((r, i) => ({
      ...publicStorage(r, def, providerFor(r.kind, env)),
      usage: { used: stats[i].used, limit: stats[i].limit, active: stats[i].active },
    })));
  }
  // ----- Đăng nhập Google để tự cài nguồn lưu Google Drive -----
  // Cần một OAuth client (tạo 1 lần trong Google Cloud, hoặc Secret GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).
  // Bấm "Đăng nhập Google" → Google hỏi quyền → quay về /api/gdrive/callback → tự lấy refresh token, tạo thư mục, thêm nguồn lưu.
  if (path === "/api/gdrive/client" && method === "GET") {
    const saved = JSON.parse((await getSetting(d, "gdrive_client")) || "null");
    return json({ ready: !!(env.GOOGLE_CLIENT_ID || saved?.clientId), secret: !!env.GOOGLE_CLIENT_ID, clientId: env.GOOGLE_CLIENT_ID || saved?.clientId || "",
      redirect: `${url.origin}/api/gdrive/callback` });
  }
  if (path === "/api/gdrive/auth" && method === "POST") {
    const b = await readJson(request);
    const saved = JSON.parse((await getSetting(d, "gdrive_client")) || "null");
    let clientId = env.GOOGLE_CLIENT_ID || String(b.clientId || "").trim() || saved?.clientId;
    let clientSecret = env.GOOGLE_CLIENT_SECRET || String(b.clientSecret || "").trim() || (clientId === saved?.clientId ? saved?.clientSecret : "");
    if (!clientId || !clientSecret) throw new HttpError(400, "Thiếu Client ID / Client Secret của Google");
    if (!/\.apps\.googleusercontent\.com$/.test(clientId)) throw new HttpError(400, "Client ID phải có dạng …apps.googleusercontent.com");
    if (!env.GOOGLE_CLIENT_ID) await setSetting(d, "gdrive_client", JSON.stringify({ clientId, clientSecret }));
    const state = newId() + newId();
    await setSetting(d, "gdrive_oauth", JSON.stringify({ state, name: String(b.name || "").slice(0, 80), limitGb: String(b.limitGb || ""), at: Date.now() }));
    const q = new URLSearchParams({ client_id: clientId, redirect_uri: `${url.origin}/api/gdrive/callback`, response_type: "code",
      scope: "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email", access_type: "offline", prompt: "consent", state });
    return json({ url: "https://accounts.google.com/o/oauth2/v2/auth?" + q });
  }
  if (path === "/api/gdrive/callback" && method === "GET") {
    const back = (msg, ok = false) => Response.redirect(`${url.origin}/#/settings/${ok ? "gdrive-ok" : "gdrive-err"}/${encodeURIComponent(msg)}`, 302);
    const pend = JSON.parse((await getSetting(d, "gdrive_oauth")) || "null");
    await setSetting(d, "gdrive_oauth", "");
    if (url.searchParams.get("error")) return back(url.searchParams.get("error") === "access_denied" ? "Bạn đã huỷ đăng nhập Google" : "Google báo lỗi: " + url.searchParams.get("error"));
    if (!pend || pend.state !== url.searchParams.get("state") || Date.now() - pend.at > 15 * 60_000) return back("Phiên đăng nhập hết hạn, bấm Đăng nhập Google lại");
    const saved = JSON.parse((await getSetting(d, "gdrive_client")) || "null");
    const clientId = env.GOOGLE_CLIENT_ID || saved?.clientId, clientSecret = env.GOOGLE_CLIENT_SECRET || saved?.clientSecret;
    const tok = await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code: url.searchParams.get("code") || "", client_id: clientId, client_secret: clientSecret,
        redirect_uri: `${url.origin}/api/gdrive/callback`, grant_type: "authorization_code" }) })).json().catch(() => ({}));
    if (!tok.refresh_token) return back("Không lấy được quyền từ Google: " + (tok.error_description || tok.error || "thiếu refresh token"));
    const auth = { authorization: "Bearer " + tok.access_token };
    // Thư mục riêng cho phim (quyền drive.file chỉ thấy file do Net & Chill tạo)
    const folder = await (await fetch("https://www.googleapis.com/drive/v3/files?fields=id", { method: "POST", headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ name: "Net & Chill — phim", mimeType: "application/vnd.google-apps.folder" }) })).json().catch(() => ({}));
    const email = (await (await fetch("https://www.googleapis.com/oauth2/v2/userinfo", { headers: auth })).json().catch(() => ({}))).email || "";
    const provider = providerFor("gdrive", env);
    const config = cleanConfig(provider, { clientId, clientSecret, refreshToken: tok.refresh_token, folderId: folder.id || "" });
    let message;
    try { message = await provider.test(config); } catch (e) { return back(e.message); }
    // Đã có nguồn của đúng tài khoản Google này → cập nhật quyền thay vì thêm trùng
    const rows = (await d.prepare("SELECT id, config FROM storages WHERE kind = 'gdrive'").all()).results;
    const same = email && rows.find((r) => JSON.parse(r.config).email === email);
    if (email) config.email = email;
    if (same) {
      const old = JSON.parse(same.config);
      await d.prepare("UPDATE storages SET config = ? WHERE id = ?").bind(JSON.stringify({ ...config, folderId: old.folderId || config.folderId }), same.id).run();
      return back(`Đã kết nối lại Google Drive ${email}`, true);
    }
    const id = newId();
    await d.prepare("INSERT INTO storages (id, kind, name, config, created) VALUES (?, ?, ?, ?, ?)")
      .bind(id, "gdrive", pend.name || `Google Drive${email ? ` (${email})` : ""}`, JSON.stringify(config), Date.now()).run();
    if (!(await getSetting(d, "default_storage"))) await setSetting(d, "default_storage", id);
    return back(message, true);
  }
  // ----- Tự cài nguồn lưu: dán 1 khoá → máy chủ tự tạo bucket (+ khoá riêng cho bucket), kiểm tra rồi thêm -----
  if (path === "/api/storages/auto" && method === "POST") {
    const b = await readJson(request);
    const str = (x) => String(x || "").trim();
    const bucketName = () => "netchill-" + newId().slice(0, 10);
    const limitGb = str(b.limitGb);
    let cfg, name;
    if (b.preset === "r2") {
      // Cloudflare API token (quyền R2 Edit): khoá S3 của R2 = id của token + SHA-256 của token
      const token = str(b.token);
      if (!token) throw new HttpError(400, "Dán API token của Cloudflare");
      const cf = async (p, init = {}) => {
        const r = await fetch("https://api.cloudflare.com/client/v4" + p, { ...init, headers: { authorization: "Bearer " + token, "content-type": "application/json", ...(init.headers || {}) } });
        const j = await r.json().catch(() => ({}));
        if (!j.success) throw new HttpError(400, [6003, 6111, 1000, 9109].includes(j.errors?.[0]?.code) || r.status === 401
          ? "API token Cloudflare không đúng hoặc đã bị xoá — tạo token mới rồi dán lại" : "Cloudflare: " + (j.errors?.[0]?.message || r.status));
        return j.result;
      };
      const ver = await cf("/user/tokens/verify");
      const accounts = await cf("/accounts?per_page=5");
      if (!accounts?.length) throw new HttpError(400, "Token chưa được cấp quyền cho tài khoản Cloudflare nào");
      const acc = accounts[0].id, bucket = str(b.bucket) || bucketName();
      if (!str(b.bucket)) await cf(`/accounts/${acc}/r2/buckets`, { method: "POST", body: JSON.stringify({ name: bucket }) })
        .catch((e) => { throw new HttpError(400, /not enabled|10042/i.test(e.message) ? "Tài khoản Cloudflare này chưa bật R2 — vào Dashboard → R2 → bật (cần thêm thẻ) rồi thử lại" : e.message); });
      const secret = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)))].map((x) => x.toString(16).padStart(2, "0")).join("");
      cfg = { preset: "r2", endpoint: `https://${acc}.r2.cloudflarestorage.com`, region: "auto", bucket, accessKeyId: ver.id, secretAccessKey: secret, limitGb: limitGb || "10" };
      name = `Cloudflare R2 (${accounts[0].name || "tài khoản khác"})`;
    } else if (b.preset === "b2") {
      // Khoá chính Backblaze → tạo bucket riêng tư + khoá chỉ dùng được cho bucket đó (khoá chính không lưu lại)
      const keyId = str(b.keyId), key = str(b.key);
      if (!keyId || !key) throw new HttpError(400, "Dán keyID và applicationKey (Master Application Key)");
      const auth = await (await fetch("https://api.backblazeb2.com/b2api/v3/b2_authorize_account", { headers: { authorization: "Basic " + btoa(`${keyId}:${key}`) } })).json().catch(() => ({}));
      if (!auth.authorizationToken) throw new HttpError(400, "Backblaze: " + (auth.message || "sai keyID / applicationKey"));
      const api = auth.apiInfo?.storageApi?.apiUrl, s3url = auth.apiInfo?.storageApi?.s3ApiUrl;
      const b2 = async (fn, body) => {
        const r = await fetch(`${api}/b2api/v3/${fn}`, { method: "POST", headers: { authorization: auth.authorizationToken }, body: JSON.stringify(body) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new HttpError(400, "Backblaze: " + (j.code === "unauthorized" ? "cần Master Application Key (khoá chính) để tự tạo bucket" : j.message || r.status));
        return j;
      };
      const bucket = bucketName();
      const bk = await b2("b2_create_bucket", { accountId: auth.accountId, bucketName: bucket, bucketType: "allPrivate" });
      const k = await b2("b2_create_key", { accountId: auth.accountId, keyName: bucket, bucketIds: [bk.bucketId],
        capabilities: ["listBuckets", "listFiles", "readFiles", "shareFiles", "writeFiles", "deleteFiles"] }).catch(() =>
        b2("b2_create_key", { accountId: auth.accountId, keyName: bucket, bucketId: bk.bucketId, capabilities: ["listBuckets", "listFiles", "readFiles", "shareFiles", "writeFiles", "deleteFiles"] }));
      cfg = { preset: "b2", endpoint: s3url, region: (s3url.match(/s3\.([a-z0-9-]+)\.backblazeb2/i) || [])[1] || "us-west-004", bucket,
        accessKeyId: k.applicationKeyId, secretAccessKey: k.applicationKey, limitGb: limitGb || "10" };
      name = "Backblaze B2";
    } else if (b.preset === "tigris" || b.preset === "c2") {
      const accessKeyId = str(b.accessKeyId), secretAccessKey = str(b.secretAccessKey);
      if (!accessKeyId || !secretAccessKey) throw new HttpError(400, "Dán Access Key và Secret Key");
      const region = b.preset === "tigris" ? "auto" : (/^[a-z]{2}-\d{3}$/.test(str(b.region)) ? str(b.region) : "us-001");
      cfg = b.preset === "tigris"
        ? { preset: "tigris", endpoint: "https://t3.storage.dev", region, style: "vhost", bucket: str(b.bucket) || bucketName(), accessKeyId, secretAccessKey, limitGb: limitGb || "5" }
        : { preset: "c2", endpoint: `https://${region}.s3.synologyc2.net`, region, bucket: str(b.bucket) || bucketName(), accessKeyId, secretAccessKey, limitGb: limitGb || "15" };
      if (!str(b.bucket)) await createBucket(cfg).catch((e) => { throw new HttpError(400, e.message); });
      name = b.preset === "tigris" ? "Tigris" : `Synology C2 (${region})`;
    } else throw new HttpError(400, "Nguồn lưu này chưa hỗ trợ tự cài");
    const provider = providerFor("s3", env);
    const config = cleanConfig(provider, cfg);
    // Khoá / bucket mới tạo có thể cần vài giây mới dùng được → thử lại vài lần
    let message;
    for (let i = 0; ; i++) {
      try { message = await provider.test(config); break; }
      catch (e) { if (i >= 4) throw new HttpError(400, e.message); await new Promise((r) => setTimeout(r, 2000)); }
    }
    const id = newId();
    await d.prepare("INSERT INTO storages (id, kind, name, config, created) VALUES (?, ?, ?, ?, ?)")
      .bind(id, "s3", str(b.name).slice(0, 80) || name, JSON.stringify(config), Date.now()).run();
    if (!(await getSetting(d, "default_storage"))) await setSetting(d, "default_storage", id);
    return json({ id, message: `Đã tự cài ${name}: ${message}` });
  }
  if (path === "/api/storages" && method === "POST") {
    const body = await readJson(request);
    const provider = providerFor(body.kind, env);
    if (!provider) throw new HttpError(400, "Loại nguồn lưu không hỗ trợ");
    const config = cleanConfig(provider, body.config);
    try { provider.validate(config); } catch (e) { throw new HttpError(400, e.message); }
    const message = await provider.test(config).catch((e) => { throw new HttpError(400, e.message); });
    const id = newId();
    const name = String(body.name || "").trim().slice(0, 80) || KINDS[body.kind].label;
    await d.prepare("INSERT INTO storages (id, kind, name, config, created) VALUES (?, ?, ?, ?, ?)")
      .bind(id, body.kind, name, JSON.stringify(config), Date.now()).run();
    if (!(await getSetting(d, "default_storage"))) await setSetting(d, "default_storage", id);
    return json({ id, message });
  }
  const sm = path.match(/^\/api\/storages\/([a-z0-9]{12})(?:\/(test|default))?$/);
  if (sm) {
    const [, id, action] = sm;
    const row = await loadStorage(d, id);
    const provider = providerFor(row.kind, env);
    if (action === "test" && method === "POST") {
      return json({ message: await provider.test(row.config).catch((e) => { throw new HttpError(400, e.message); }) });
    }
    if (action === "default" && method === "POST") {
      await setSetting(d, "default_storage", id);
      return json({ ok: true });
    }
    if (!action && method === "PUT") {
      const body = await readJson(request);
      const config = cleanConfig(provider, body.config, row.config);
      try { provider.validate(config); } catch (e) { throw new HttpError(400, e.message); }
      const message = await provider.test(config).catch((e) => { throw new HttpError(400, e.message); });
      const name = String(body.name || "").trim().slice(0, 80) || row.name;
      await d.prepare("UPDATE storages SET name = ?, config = ? WHERE id = ?").bind(name, JSON.stringify(config), id).run();
      return json({ ok: true, message });
    }
    if (!action && method === "DELETE") {
      const used = (await d.prepare("SELECT COUNT(*) AS n FROM videos WHERE storage = ?").bind(id).first()).n;
      if (used) throw new HttpError(409, `Nguồn này đang chứa ${used} phim. Hãy xoá các phim đó trước.`);
      await d.prepare("DELETE FROM storages WHERE id = ?").bind(id).run();
      if ((await getSetting(d, "default_storage")) === id) {
        const next = await d.prepare("SELECT id FROM storages ORDER BY created LIMIT 1").first();
        await setSetting(d, "default_storage", next?.id || "");
      }
      return json({ ok: true });
    }
  }

  // Số hồ sơ đã thích (👍 hoặc 👍👍) từng phim — hiện ở nút ★ trên trang chi tiết.
  if (path === "/api/likes" && method === "GET") {
    const rows = (await d.prepare("SELECT value FROM profile_state WHERE key = 'ratings'").all()).results;
    const counts = {};
    for (const r of rows) {
      let map = {};
      try { map = JSON.parse(r.value) || {}; } catch {}
      for (const [id, e] of Object.entries(map)) if (e && !e.deleted && e.v >= 2) counts[id] = (counts[id] || 0) + 1;
    }
    return json(counts);
  }

  // ----- Hồ sơ người xem -----
  if (path === "/api/profiles" && method === "GET") {
    return json(await profileList(d, user));
  }
  if (path === "/api/profiles" && method === "POST") {
    const body = await readJson(request);
    const count = (await d.prepare("SELECT COUNT(*) AS n FROM profiles WHERE COALESCE(owner, 'owner') = ?").bind(user.id).first()).n;
    const max = user.chillx ? MAX_PROFILES_CHILLX : MAX_PROFILES;
    if (count >= max) throw new HttpError(400, `Tối đa ${max} hồ sơ` + (user.chillx ? "" : " — nâng cấp ChillX để có 8 hồ sơ"));
    const p = profileFields(body);
    const id = newId();
    await d.prepare("INSERT INTO profiles (id, name, color, kids, created, owner) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, p.name, p.color, p.kids, Date.now(), user.id).run();
    return json({ id, ...p, kids: !!p.kids, avatar: null });
  }
  const pm = path.match(/^\/api\/profiles\/([a-z0-9]{12})(?:(\/state)|(\/avatar))?$/);
  if (pm) {
    const [, pid, state, avatar] = pm;
    const prof = await d.prepare("SELECT id FROM profiles WHERE id = ? AND COALESCE(owner, 'owner') = ?").bind(pid, user.id).first();
    if (!prof) throw new HttpError(404, "Không tìm thấy hồ sơ");
    // Ảnh đại diện: chỉ nhận ảnh đã qua kiểm duyệt (không vi phạm tiêu chuẩn cộng đồng)
    if (avatar && method === "GET") {
      const row = await d.prepare("SELECT data, updated FROM profile_avatars WHERE profile = ?").bind(pid).first();
      if (!row) throw new HttpError(404, "Hồ sơ chưa có ảnh đại diện");
      return new Response(new Uint8Array(row.data), { headers: {
        "content-type": imageType(row.data), "x-content-type-options": "nosniff",
        "cache-control": url.searchParams.has("v") ? "private, max-age=31536000, immutable" : "private, no-cache" } });
    }
    if (avatar && method === "PUT") {
      const buf = await request.arrayBuffer();
      const type = checkImage(buf);
      if (buf.byteLength > 400_000) throw new HttpError(413, "Ảnh đại diện quá lớn (tối đa 400 KB)");
      const verdict = await moderateImage(env, buf, type).catch(asHttp);
      if (!verdict.ok) throw new HttpError(422, "Ảnh này vi phạm tiêu chuẩn cộng đồng nên không dùng được làm ảnh đại diện"
        + (verdict.reason ? ` (${verdict.reason.replace(/[.\s]+$/, "")})` : "") + ". Hãy chọn ảnh khác.");
      const now = Date.now();
      await d.batch([
        d.prepare("INSERT INTO profile_avatars (profile, data, updated) VALUES (?, ?, ?) ON CONFLICT (profile) DO UPDATE SET data = excluded.data, updated = excluded.updated")
          .bind(pid, buf, now),
        d.prepare("UPDATE profiles SET avatar = ? WHERE id = ?").bind(now, pid),
      ]);
      return json({ avatar: now });
    }
    if (avatar && method === "DELETE") {
      await d.batch([
        d.prepare("DELETE FROM profile_avatars WHERE profile = ?").bind(pid),
        d.prepare("UPDATE profiles SET avatar = NULL WHERE id = ?").bind(pid),
      ]);
      return json({ avatar: null });
    }
    if (avatar) throw new HttpError(405, "Không hỗ trợ");
    if (!state && method === "PATCH") {
      const p = profileFields(await readJson(request));
      await d.prepare("UPDATE profiles SET name = ?, color = ?, kids = ? WHERE id = ?").bind(p.name, p.color, p.kids, pid).run();
      return json({ ok: true });
    }
    if (!state && method === "DELETE") {
      await d.batch([
        d.prepare("DELETE FROM profiles WHERE id = ?").bind(pid),
        d.prepare("DELETE FROM profile_avatars WHERE profile = ?").bind(pid),
        d.prepare("DELETE FROM profile_state WHERE profile = ?").bind(pid),
      ]);
      return json({ ok: true });
    }
    if (state && method === "GET") {
      const rows = (await d.prepare("SELECT key, value, updated FROM profile_state WHERE profile = ?").bind(pid).all()).results;
      return json(Object.fromEntries(rows.map((r) => [r.key, { value: JSON.parse(r.value), updated: r.updated }])));
    }
    if (state && method === "PUT") {
      const body = await readJson(request);
      const key = String(body.key || "");
      if (!STATE_KEYS.includes(key)) throw new HttpError(400, "Khoá dữ liệu không hợp lệ");
      const updated = Math.min(Date.now(), Number(body.updated) || Date.now());
      // Hai máy cùng lưu một lúc: chỉ ghi khi dữ liệu chưa bị máy khác đổi kể từ lúc đọc, nếu đã đổi thì gộp lại từ đầu
      for (let attempt = 0; attempt < 5; attempt++) {
        const old = await d.prepare("SELECT value, updated FROM profile_state WHERE profile = ? AND key = ?").bind(pid, key).first();
        const merged = mergeState(key, old ? JSON.parse(old.value) : null, body.value, old?.updated || 0, updated);
        const text = JSON.stringify(merged);
        if (text.length > 400_000) throw new HttpError(413, "Dữ liệu hồ sơ quá lớn");
        const stamp = Math.max(updated, old?.updated || 0);
        const r = old
          ? await d.prepare("UPDATE profile_state SET value = ?, updated = ? WHERE profile = ? AND key = ? AND value = ?")
            .bind(text, stamp, pid, key, old.value).run()
          : await d.prepare("INSERT OR IGNORE INTO profile_state (profile, key, value, updated) VALUES (?, ?, ?, ?)")
            .bind(pid, key, text, stamp).run();
        if (r.meta?.changes !== 0) return json({ value: merged, updated: stamp });
      }
      throw new HttpError(409, "Dữ liệu đang được lưu từ máy khác, thử lại");
    }
  }

  // ----- Phim -----
  if (path === "/api/videos" && method === "GET") return json(await videoList(d, { admin: user.role === "admin", adult: !fromApp && (user.role === "admin" || !!user.adult), user }));

  if (path === "/api/videos/link" && method === "POST") {
    const body = await readJson(request);
    let link;
    // Dán cả mã <iframe src="…"> của trang khác cũng được
    const raw = String(body.url || "").trim(), src = raw.match(/<iframe[^>]*\ssrc=["']([^"']+)/i)?.[1];
    try { link = new URL(src || raw); } catch { throw new HttpError(400, "Liên kết không hợp lệ"); }
    if (!/^https?:$/.test(link.protocol)) throw new HttpError(400, "Liên kết phải bắt đầu bằng http:// hoặc https://");
    // Link trang xem phim của web khác (không phải file video) → phát nhúng (iframe), web mình chỉ là trình chiếu
    let type = embedUrl(link);
    if (type) link = new URL(type);
    else {
      const r = await fetch(link.href, { headers: { range: "bytes=0-1" }, redirect: "follow", signal: AbortSignal.timeout(10_000) }).catch(() => null);
      if (r && /text\/html/i.test(r.headers.get("content-type") || "")) {
        // Chỉ tin khi trang mở được: trang chặn bot của Cloudflare (403) cũng có SAMEORIGIN mà trình duyệt người xem lại mở bình thường
        if (r.ok && (/deny|sameorigin/i.test(r.headers.get("x-frame-options") || "") || /frame-ancestors(?![^;]*\*)/i.test(r.headers.get("content-security-policy") || "")))
          throw new HttpError(400, "Trang này không cho web khác nhúng phim. Hãy dùng link nhúng (embed) của trang hoặc link file video trực tiếp.");
        type = "embed";
      }
      r?.body?.cancel();
    }
    const title = String(body.title || "").trim().slice(0, MAX_TITLE) ||
      (type ? link.hostname.replace(/^www\./, "") : decodeURIComponent(link.pathname.split("/").pop() || "Phim").replace(/\.[^.]+$/, ""));
    const id = newId(), now = Date.now();
    const { series, episode } = seriesFields(body);
    const adult = body.adult || (series && await d.prepare("SELECT 1 FROM videos WHERE series = ? AND adult = 1 LIMIT 1").bind(series).first()) ? 1 : 0;
    await d.prepare(`INSERT INTO videos (id, title, duration, storage, url, status, created, updated, series, episode, announced, adult, type)
        VALUES (?, ?, ?, 'link', ?, 'ready', ?, ?, ?, ?, 0, ?, ?)`)
      .bind(id, title, Number(body.duration) || null, link.href, now, now, series, episode, adult, type ? "embed" : null).run();
    return json({ id });
  }

  // Tải lên nhiều phần: start → part (tuần tự) → complete
  if (path === "/api/upload/start" && method === "POST") {
    const body = await readJson(request);
    const ext = String(body.ext || "").toLowerCase();
    if (!EXT_RE.test(ext)) throw new HttpError(400, "Đuôi file không hợp lệ");
    const size = Number(body.size);
    if (!(size > 0)) throw new HttpError(400, "Kích thước file không hợp lệ");

    // Dọn các lượt tải bị bỏ dở quá 3 ngày (đóng trình duyệt giữa chừng mà không tải tiếp).
    const stale = Date.now() - 3 * 86_400_000;
    // Huỷ phiên tải dở trên nguồn lưu trước khi xoá dòng (không để lại phần rác chiếm dung lượng)
    for (const up of (await d.prepare("SELECT state FROM uploads WHERE created < ? LIMIT 20").bind(stale).all()).results) {
      try {
        const st = JSON.parse(up.state);
        const sto = await loadStorage(d, st.storage);
        await providerFor(sto.kind, env).abort(sto.config, st);
      } catch {}
    }
    await d.batch([
      d.prepare("DELETE FROM videos WHERE status = 'uploading' AND created < ?").bind(stale),
      d.prepare("DELETE FROM uploads WHERE created < ?").bind(stale),
      d.prepare("DELETE FROM upload_parts WHERE upload NOT IN (SELECT id FROM uploads)"),
    ]);

    // Tự chọn nguồn: nguồn còn trống nhiều nhất (bằng nhau thì nguồn đang rảnh); bỏ qua nguồn không đủ chỗ.
    let storageId = body.storage;
    if (!storageId) {
      const rows = (await d.prepare("SELECT * FROM storages ORDER BY created").all()).results
        .map((r) => ({ ...r, config: JSON.parse(r.config) }));
      if (!rows.length) throw new HttpError(400, "Chưa có nguồn lưu nào. Hãy thêm nguồn lưu trong Cài đặt.");
      const stats = await storageStats(d, env, rows);
      const fits = rows.map((r, i) => ({ id: r.id, ...stats[i] })).filter((x) => x.free >= size);
      if (!fits.length) {
        throw new HttpError(507, `Các nguồn lưu không còn đủ chỗ cho file ${(size / 1e9).toFixed(2)} GB. Hãy xoá bớt phim hoặc thêm nguồn lưu.`);
      }
      // Ưu tiên kho còn trống nhiều nhất; bằng nhau thì chọn kho đang không bận tải phim khác
      fits.sort((a, b) => (b.free === a.free ? a.active - b.active : b.free > a.free ? 1 : -1));
      storageId = fits[0].id;
    }
    const storage = await loadStorage(d, storageId);
    const provider = providerFor(storage.kind, env);
    // Chỉ nhận kiểu video / âm thanh (tránh phát file dưới dạng trang web trên tên miền này)
    const rawType = String(body.type || "").toLowerCase();
    const type = /^(video|audio)\/[\w.+-]{1,60}$/.test(rawType) ? rawType : "video/" + ext;
    const title = String(body.title || "").trim().slice(0, MAX_TITLE) || "Không tên";
    // Tải bản chất lượng cao / bản nén gắn vào một phim có sẵn: ẩn khỏi danh sách ngay từ đầu
    const hqOf = body.hqOf ? String(body.hqOf) : null;
    if (hqOf) {
      const parent = ID_RE.test(hqOf) && await d.prepare("SELECT id, hq_of FROM videos WHERE id = ? AND status = 'ready'").bind(hqOf).first();
      if (!parent || (parent.hq_of && !body.replace)) throw new HttpError(404, "Không tìm thấy phim gốc để gắn bản chất lượng cao");
      // replace: file thay thế (vd đã cắt quảng cáo) — chỉ tạm gắn vào phim đó cho tới khi đổi file
      if (!body.replace && await d.prepare("SELECT 1 FROM videos WHERE hq_of = ? AND status = 'ready'").bind(hqOf).first()) throw new HttpError(409, "Phim này đã có bản chất lượng cao");
    }
    // Bản riêng cho Switch (trình duyệt Switch chỉ phát tới 720p): ẩn hẳn, chỉ trang Switch dùng
    const nxOf = !hqOf && body.nxOf ? String(body.nxOf) : null;
    if (nxOf && !(ID_RE.test(nxOf) && await d.prepare("SELECT 1 FROM videos WHERE id = ? AND status = 'ready'").bind(nxOf).first())) throw new HttpError(404, "Không tìm thấy phim gốc để gắn bản Switch");
    const res = Math.round(Number(body.res)) || null;
    const id = newId(), uploadId = newId(), now = Date.now();
    // Đăng ở mục Phim 18+, hoặc thêm tập vào một bộ 18+ → phim 18+ ngay từ đầu (không lúc nào lộ ra danh sách thường)
    const sf = hqOf || nxOf ? { series: null, episode: null } : seriesFields(body);
    const adult = body.adult || (sf.series && await d.prepare("SELECT 1 FROM videos WHERE series = ? AND adult = 1 LIMIT 1").bind(sf.series).first()) ? 1 : 0;
    // Đăng phim hẹn giờ công chiếu: phim ẩn với người xem tới đúng giờ này (cron tự công bố và gửi thông báo)
    const publishAt = !hqOf && Number(body.publishAt) > now + 60_000 ? Math.min(Number(body.publishAt), now + 366 * 86_400_000) : null;
    const key = provider.keyFor(storage.config, id, ext);
    const state = await provider.start(storage.config, { key, type, size, origin: url.origin })
      .catch((e) => { throw new HttpError(502, e.message); });
    await d.batch([
      d.prepare(`INSERT INTO videos (id, title, duration, size, type, storage, ref, status, created, updated, series, episode, source, hq_of, nx_of, res, publish_at, adult)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'uploading', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(id, title, Number(body.duration) || null, size, type, storageId, key, now, now,
          sf.series, sf.episode, String(body.filename || "").slice(0, 300) || null,
          hqOf, nxOf, res > 0 && res < 10000 ? res : null, nxOf ? null : publishAt, adult),
      d.prepare("INSERT INTO uploads (id, video, state, created) VALUES (?, ?, ?, ?)")
        .bind(uploadId, id, JSON.stringify({ ...state, size, storage: storageId, chunk: CHUNK }), now),
    ]);
    return json({ id, uploadId, chunkSize: CHUNK, storage: storageId, storageName: storage.name, parallel: Array.isArray(state.parts), ...driveDirect(state, url, env) });
  }

  // Các lượt tải đang dở (để tải tiếp sau khi mất mạng / tắt màn hình / tải lại trang)
  // Dò tập lỗi: đọc thử 2 byte đầu của từng file trên nguồn lưu (mỗi lần tối đa 12 phim, trang gửi lần lượt từng nhóm)
  if (path === "/api/videos/check" && method === "POST") {
    const ids = (await readJson(request)).ids;
    if (!Array.isArray(ids) || !ids.length || ids.length > 12 || !ids.every((x) => ID_RE.test(String(x)))) throw new HttpError(400, "Danh sách phim không hợp lệ");
    const rows = (await d.prepare(`SELECT id, storage, ref, url, size, duration, status, type AS vtype FROM videos WHERE id IN (${ids.map(() => "?").join(",")})`)
      .bind(...ids).all()).results;
    const stores = new Map();
    const probe = new Request("https://check.local/", { headers: { range: "bytes=0-1" } });
    const results = await Promise.all(rows.map(async (v) => {
      const out = { id: v.id, problems: [] };
      if (v.status !== "ready") out.problems.push("uploading");
      if (!v.duration && v.vtype !== "embed") out.problems.push("duration");
      try {
        let res;
        // Giới hạn 10 giây mỗi file: nguồn lưu / liên kết không trả lời thì báo lỗi, không treo cả lượt dò
        const limit = (p) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("quá 10 giây không trả lời")), 10_000))]);
        if (v.storage === "link") res = await limit(fetch(v.url, { headers: { range: "bytes=0-1" }, signal: AbortSignal.timeout(10_000) }));
        else {
          if (!stores.has(v.storage)) stores.set(v.storage, loadStorage(d, v.storage).catch(() => null));
          const st = await stores.get(v.storage);
          if (!st) { out.problems.push("nostorage"); return out; }
          if (!v.ref) { out.problems.push("missing"); return out; }
          res = await limit(providerFor(st.kind, env).serve(st.config, v.ref, probe));
        }
        res.body?.cancel().catch(() => {});
        if (res.status === 404 || res.status === 410) out.problems.push("missing");
        else if (!res.ok) out.problems.push("storage:" + res.status);
        else {
          const total = Number((res.headers.get("content-range") || "").split("/")[1]) || (res.status === 200 ? Number(res.headers.get("content-length")) : 0);
          if (v.storage !== "link" && v.size && total && total !== v.size) out.problems.push("size");
          const type = res.headers.get("content-type") || "";
          if (v.storage === "link" && v.vtype !== "embed" && /text\/html/i.test(type)) out.problems.push("notvideo");
        }
      } catch (e) { out.problems.push("storage:" + String(e?.message || e).slice(0, 80)); }
      return out;
    }));
    for (const id of ids) if (!rows.some((r) => r.id === id)) results.push({ id, problems: ["gone"] });
    return json(results);
  }
  // Phiên Drive mở kèm origin của trang → trình duyệt tải thẳng lên Google (không qua Worker). Tắt: biến DIRECT_UPLOAD = "0"
  function driveDirect(state, url, env) {
    return state.session && state.origin === url.origin && env.DIRECT_UPLOAD !== "0" ? { session: state.session } : {};
  }
  if (path === "/api/uploads" && method === "GET") {
    await purgeBackups(d, env).catch(() => {}); // dọn bản gốc quá 7 ngày (mỗi lần mở Phim của tôi)
    const rows = (await d.prepare(`SELECT u.id AS uploadId, u.state, u.created, v.id, v.title, v.series, v.episode, v.size, v.storage, v.source
        FROM uploads u JOIN videos v ON v.id = u.video WHERE v.status = 'uploading' ORDER BY u.created DESC`).all()).results;
    const names = Object.fromEntries((await d.prepare("SELECT id, name FROM storages").all()).results.map((x) => [x.id, x.name]));
    const partsOf = {};
    for (const p of (await d.prepare("SELECT upload, n FROM upload_parts").all()).results) (partsOf[p.upload] ||= []).push(p.n);
    return json(rows.filter((r) => !JSON.parse(r.state).src).map((r) => { // bỏ lượt chuyển kho (không phải phim tải dở)
      const st = JSON.parse(r.state);
      const done = [...new Set([...(st.done || []), ...(st.parts || []).map((x) => x.n), ...(partsOf[r.uploadId] || [])])].sort((a, b) => a - b);
      return { uploadId: r.uploadId, id: r.id, title: r.title, series: r.series, episode: r.episode, size: r.size, source: r.source || null,
        created: r.created, storageName: names[r.storage] || "", chunkSize: chunkOf(st), total: Math.ceil(r.size / chunkOf(st)), done,
        parallel: Array.isArray(st.parts), ...driveDirect(st, url, env) };
    }));
  }

  const um = path.match(/^\/api\/upload\/([a-z0-9]{12})\/(part|complete|abort|copy|urls|status)$/);
  if (um) {
    const [, uploadId, action] = um;
    const up = await d.prepare("SELECT * FROM uploads WHERE id = ?").bind(uploadId).first();
    if (!up) throw new HttpError(404, "Không tìm thấy phiên tải lên");
    const state = JSON.parse(up.state);
    // Huỷ: luôn dọn sạch trên máy chủ, kể cả khi nguồn lưu lỗi / đã bị gỡ (không để sót "phim tải dở")
    if (action === "abort" && method === "POST") {
      try {
        const st = await loadStorage(d, state.storage);
        await providerFor(st.kind, env).abort(st.config, state);
      } catch (e) { console.warn("abort", e?.message); }
      await d.batch([
        d.prepare("DELETE FROM videos WHERE id = ? AND status = 'uploading'").bind(up.video),
        d.prepare("DELETE FROM uploads WHERE id = ?").bind(uploadId),
        d.prepare("DELETE FROM upload_parts WHERE upload = ?").bind(uploadId),
      ]);
      return json({ ok: true });
    }
    const storage = await loadStorage(d, state.storage);
    const provider = providerFor(storage.kind, env);

    // Chuyển kho: máy chủ đọc đoạn thứ n từ kho cũ rồi ghi thẳng vào kho mới
    if (action === "copy" && method === "POST") {
      if (!state.src) throw new HttpError(400, "Không phải phiên chuyển kho");
      const n = Number(url.searchParams.get("n"));
      const chunk = chunkOf(state), total = Math.ceil(state.size / chunk);
      if (!(Number.isInteger(n) && n >= 1 && n <= total)) throw new HttpError(400, "Số thứ tự phần không hợp lệ");
      const offset = (n - 1) * chunk, length = Math.min(chunk, state.size - offset);
      const from = await loadStorage(d, state.src.storage);
      const res = await providerFor(from.kind, env).serve(from.config, state.src.ref,
        new Request("https://copy.local/", { headers: { range: `bytes=${offset}-${offset + length - 1}` } })).catch((e) => { throw new HttpError(502, "Đọc kho cũ: " + e.message); });
      if (res.status !== 206 && !(res.status === 200 && offset === 0 && length === state.size)) {
        res.body?.cancel?.();
        throw new HttpError(502, `Kho cũ không trả đúng đoạn phim (${res.status})`);
      }
      if (Array.isArray(state.parts)) {
        const next = await provider.part(storage.config, { ...state, parts: [] }, { n, offset, length, body: sized(res.body, length) })
          .catch((e) => { throw new HttpError(502, e.message); });
        const info = next.parts.find((x) => x.n === n);
        const w = await d.prepare(`INSERT INTO upload_parts (upload, n, info) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM uploads WHERE id = ?)
            ON CONFLICT(upload, n) DO UPDATE SET info = excluded.info`).bind(uploadId, n, JSON.stringify(info), uploadId).run();
        if (!w.meta?.changes) throw new HttpError(404, "Lượt chuyển kho đã bị huỷ");
        return json({ ok: true });
      }
      const next = await provider.part(storage.config, state, { n, offset, length, body: sized(res.body, length) })
        .catch((e) => { throw new HttpError(502, e.message); });
      next.done = [...new Set([...(state.done || []), n])].sort((a, b) => a - b);
      await d.prepare("UPDATE uploads SET state = ? WHERE id = ?").bind(JSON.stringify(next), uploadId).run();
      return json({ ok: true });
    }
    // Tải thẳng lên kho S3 (R2 có khoá, B2…): { parts: [n…] } → link PUT có chữ ký cho từng phần; trình duyệt gửi phim thẳng tới kho,
    // không qua Worker (nhanh hơn, không tốn CPU / giới hạn của Worker). Kho chưa cho trình duyệt PUT (CORS) → { direct: false }.
    if (action === "urls" && method === "POST") {
      if (!provider.presignPart || !Array.isArray(state.parts) || env.DIRECT_UPLOAD === "0") return json({ direct: false });
      const cfg = storage.config;
      if (cfg.cors !== "ok" && !(cfg.cors === "no" && Date.now() - (cfg.corsAt || 0) < 86_400_000)) {
        const ok = await provider.ensureCors(cfg).catch(() => false);
        Object.assign(cfg, { cors: ok ? "ok" : "no", corsAt: Date.now() });
        await d.prepare("UPDATE storages SET config = ? WHERE id = ?").bind(JSON.stringify(cfg), storage.id).run();
      }
      if (cfg.cors !== "ok") return json({ direct: false });
      const chunk = chunkOf(state), total = Math.ceil(state.size / chunk);
      const ns = [...new Set((await readJson(request)).parts || [])].map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= total).slice(0, 100);
      const urls = {};
      for (const n of ns) urls[n] = await provider.presignPart(cfg, state, n, 6 * 3600);
      return json({ direct: true, urls });
    }
    // Google Drive tải thẳng: hỏi phiên đã nhận tới byte nào (trình duyệt không đọc được trả lời này vì CORS) → ghi lại các phần đã đủ
    if (action === "status" && method === "GET") {
      if (!provider.status || !state.session) throw new HttpError(400, "Kho này không hỏi trạng thái được");
      const st = await provider.status(storage.config, state).catch((e) => { throw new HttpError(502, e.message); });
      const chunk = chunkOf(state), full = st.fileId ? Math.ceil(state.size / chunk) : Math.floor(st.received / chunk);
      const next = { ...state, done: Array.from({ length: full }, (_, i) => i + 1), ...(st.fileId ? { fileId: st.fileId } : {}) };
      await d.prepare("UPDATE uploads SET state = ? WHERE id = ?").bind(JSON.stringify(next), uploadId).run();
      return json({ received: st.received, done: !!st.fileId });
    }
    // Phần đã tải thẳng lên kho xong: ghi nhận (để "Tải tiếp" biết phần nào xong); ETag lấy lại từ kho khi hoàn tất
    if (action === "part" && method === "POST" && url.searchParams.get("direct") === "1" && state.session) {
      const bytes = Math.min(state.size, Math.max(0, Number(url.searchParams.get("bytes")) || 0)), chunk = chunkOf(state);
      const full = bytes >= state.size ? Math.ceil(state.size / chunk) : Math.floor(bytes / chunk);
      const next = { ...state, done: [...new Set([...(state.done || []), ...Array.from({ length: full }, (_, i) => i + 1)])].sort((a, b) => a - b) };
      await d.prepare("UPDATE uploads SET state = ? WHERE id = ?").bind(JSON.stringify(next), uploadId).run();
      return json({ ok: true });
    }
    if (action === "part" && method === "POST" && url.searchParams.get("direct") === "1") {
      const n = Number(url.searchParams.get("n"));
      if (!(Number.isInteger(n) && n >= 1 && n <= Math.ceil(state.size / chunkOf(state)))) throw new HttpError(400, "Số thứ tự phần không hợp lệ");
      await d.prepare(`INSERT INTO upload_parts (upload, n, info) VALUES (?, ?, ?) ON CONFLICT(upload, n) DO UPDATE SET info = excluded.info`)
        .bind(uploadId, n, JSON.stringify({ n, etag: null })).run();
      return json({ ok: true });
    }
    if (action === "part" && method === "PUT") {
      const n = Number(url.searchParams.get("n"));
      const chunk = chunkOf(state);
      const total = Math.ceil(state.size / chunk);
      if (!(Number.isInteger(n) && n >= 1 && n <= total)) throw new HttpError(400, "Số thứ tự phần không hợp lệ");
      const offset = (n - 1) * chunk;
      const length = Math.min(chunk, state.size - offset);
      // Có trình duyệt (tải dưới nền trên điện thoại) gửi không kèm content-length: vẫn nhận, độ dài được
      // kiểm tra khi ghi (FixedLengthStream báo lỗi nếu thiếu / thừa byte).
      const cl = request.headers.get("content-length");
      if ((cl !== null && Number(cl) !== length) || !request.body) {
        throw new HttpError(400, `Phần ${n} phải dài đúng ${length} byte`);
      }
      if (Array.isArray(state.parts)) { // R2 / S3: các phần độc lập, tải song song được
        const next = await provider.part(storage.config, { ...state, parts: [] }, { n, offset, length, body: sized(request.body, length) })
          .catch((e) => { throw new HttpError(502, e.message); });
        const info = next.parts.find((x) => x.n === n);
        // Chỉ ghi khi phiên còn (phần gửi xong sau khi đã bấm Huỷ thì bỏ, không để rác)
        const w = await d.prepare(`INSERT INTO upload_parts (upload, n, info) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM uploads WHERE id = ?)
            ON CONFLICT(upload, n) DO UPDATE SET info = excluded.info`).bind(uploadId, n, JSON.stringify(info), uploadId).run();
        if (!w.meta?.changes) throw new HttpError(404, "Phiên tải lên đã bị huỷ");
        return json({ ok: true });
      }
      // Google Drive: tải tuần tự, trạng thái nằm trong phiên
      const next = await provider.part(storage.config, state, { n, offset, length, body: sized(request.body, length) })
        .catch((e) => { throw new HttpError(502, e.message); });
      next.done = [...new Set([...(state.done || []), n])].sort((a, b) => a - b);
      await d.prepare("UPDATE uploads SET state = ? WHERE id = ?").bind(JSON.stringify(next), uploadId).run();
      return json({ ok: true });
    }
    if (action === "complete" && method === "POST") {
      if (Array.isArray(state.parts)) {
        const rows = (await d.prepare("SELECT n, info FROM upload_parts WHERE upload = ?").bind(uploadId).all()).results;
        const byN = new Map(state.parts.map((x) => [x.n, x]));
        for (const r of rows) byN.set(r.n, JSON.parse(r.info));
        const total = Math.ceil(state.size / chunkOf(state));
        const missing = Array.from({ length: total }, (_, i) => i + 1).filter((n) => !byN.has(n));
        // Phần tải thẳng lên kho: hỏi kho ETag (và kiểm tra kho đã nhận đủ)
        if ([...byN.values()].some((x) => !x.etag)) {
          const listed = await provider.listParts(storage.config, state).catch((e) => { throw new HttpError(502, e.message); });
          const got = new Map(listed.map((x) => [x.n, x]));
          for (const [n, x] of byN) if (!x.etag) {
            const g = got.get(n);
            if (g?.etag) byN.set(n, { n, etag: g.etag }); else { byN.delete(n); await d.prepare("DELETE FROM upload_parts WHERE upload = ? AND n = ?").bind(uploadId, n).run(); }
          }
          const lost = Array.from({ length: total }, (_, i) => i + 1).filter((n) => !byN.has(n));
          if (lost.length) throw new HttpError(409, `Kho chưa nhận đủ ${lost.length} phần, hãy tải tiếp`);
        }
        if (missing.length) throw new HttpError(409, `Còn thiếu ${missing.length} phần, hãy tải tiếp`);
        state.parts = [...byN.values()];
      }
      // Drive tải thẳng từ trình duyệt: máy chủ chưa thấy mã file → hỏi phiên (Google trả mã file khi đã nhận đủ)
      if (state.session && !state.fileId && provider.status) {
        const st = await provider.status(storage.config, state).catch((e) => { throw new HttpError(502, e.message); });
        if (!st.fileId) throw new HttpError(409, `Google Drive mới nhận ${Math.floor((st.received / state.size) * 100)}% — hãy tải tiếp`);
        state.fileId = st.fileId;
      }
      const ref = await provider.complete(storage.config, state).catch((e) => { throw new HttpError(502, e.message); });
      // Bản Switch mới thay bản Switch cũ của cùng phim
      const nx = await d.prepare("SELECT nx_of FROM videos WHERE id = ?").bind(up.video).first();
      if (nx?.nx_of) {
        await purgeNx(d, env, [nx.nx_of]).catch(() => {});
        // Bản Switch mới (tạo từ file đã cắt, hoặc bản Switch vừa cắt quảng cáo) → hết đánh dấu "bản Switch còn quảng cáo"
        await d.prepare("UPDATE videos SET nx_need = NULL WHERE id = ?").bind(nx.nx_of).run();
      }
      await d.batch([
        d.prepare("UPDATE videos SET ref = ?, status = CASE WHEN nx_of IS NULL THEN 'ready' ELSE 'nx' END, announced = CASE WHEN hq_of IS NULL AND nx_of IS NULL THEN 0 ELSE 1 END, updated = ? WHERE id = ?").bind(ref, Date.now(), up.video),
        d.prepare("DELETE FROM uploads WHERE id = ?").bind(uploadId),
        d.prepare("DELETE FROM upload_parts WHERE upload = ?").bind(uploadId),
      ]);
      return json({ id: up.video });
    }
  }

  // Thao tác nhiều phim: gộp thành bộ (đánh số tập theo thứ tự gửi lên), tách khỏi bộ, đổi tên bộ, xoá.
  if (path === "/api/videos/bulk" && method === "POST") {
    const body = await readJson(request);
    const ids = Array.isArray(body.ids) ? [...new Set(body.ids.filter((x) => ID_RE.test(String(x))))] : [];
    if (!ids.length || ids.length > 500) throw new HttpError(400, "Danh sách phim không hợp lệ");
    const now = Date.now();
    if (body.action === "merge" || body.action === "rename-series") {
      const series = String(body.series || "").trim().slice(0, MAX_TITLE);
      if (!series) throw new HttpError(400, "Hãy nhập tên bộ phim");
      if (body.action === "rename-series") {
        await d.batch(ids.map((id) => d.prepare("UPDATE videos SET series = ?, updated = ? WHERE id = ?").bind(series, now, id)));
        const from = String(body.from || "").trim();
        if (from && from !== series) {
          await d.prepare("UPDATE OR IGNORE series SET name = ?, updated = ? WHERE name = ?").bind(series, now, from).run();
          // Tên mới đã có sẵn một bộ: giữ bộ đó, bỏ dòng cũ để không còn bộ "mồ côi"
          await d.prepare("DELETE FROM series WHERE name = ? AND NOT EXISTS (SELECT 1 FROM videos WHERE series = ?)").bind(from, from).run();
        }
      } else {
        const start = Math.max(1, Math.min(9999, Number(body.startEpisode) || 1));
        await d.batch(ids.map((id, i) => d.prepare("UPDATE videos SET series = ?, episode = ?, updated = ? WHERE id = ?")
          .bind(series, Math.min(9999, start + i), now, id)));
      }
      return json({ ok: true, count: ids.length });
    }
    // Đánh số lại tập (nhận diện thứ tự tập): episodes[i] là số tập mới của ids[i]
    // Độc quyền ChillX cho nhiều phim / cả bộ: mode "all" (mọi người) | "chillx" (chỉ ChillX) | "early" (ChillX xem trước đến until)
    // Đánh dấu / bỏ đánh dấu phim 18+ cho nhiều phim / cả bộ
    if (body.action === "adult") {
      const [x, xp] = adultXFields(body);
      adultKeysMemo.at = 0;
      await d.batch(ids.map((id) => d.prepare("UPDATE videos SET adult = ?, adult_x = ?, adult_xprice = ?, updated = ? WHERE id = ?").bind(body.adult ? 1 : 0, body.adult ? x : null, body.adult ? xp : null, now, id)));
      mediaVideo.clear();
      return json({ ok: true });
    }
    // Đánh dấu / bỏ đánh dấu "đã xoá quảng cáo" (không đổi updated → không làm mới link phim / bộ nhớ đệm)
    if (body.action === "adclean") {
      await d.batch(ids.map((id) => d.prepare("UPDATE videos SET ad_clean = ? WHERE id = ?").bind(body.on ? now : null, id)));
      return json({ ok: true });
    }
    if (body.action === "vip") {
      const [vip, until] = vipFields(body);
      await d.batch(ids.map((id) => d.prepare("UPDATE videos SET vip = ?, vip_until = ?, updated = ? WHERE id = ?").bind(vip, until, now, id)));
      mediaVideo.clear();
      return json({ ok: true });
    }
    if (body.action === "renumber") {
      const eps = Array.isArray(body.episodes) ? body.episodes.map(Number) : [];
      if (eps.length !== ids.length || !eps.every((n) => Number.isInteger(n) && n >= 1 && n <= 9999)) throw new HttpError(400, "Số tập không hợp lệ");
      await d.batch(ids.map((id, i) => d.prepare("UPDATE videos SET episode = ?, updated = ? WHERE id = ? AND series IS NOT NULL").bind(eps[i], now, id)));
      return json({ ok: true, count: ids.length });
    }
    if (body.action === "unmerge") {
      await d.batch(ids.map((id) => d.prepare("UPDATE videos SET series = NULL, episode = NULL, updated = ? WHERE id = ?").bind(now, id)));
      return json({ ok: true, count: ids.length });
    }
    if (body.action === "delete") {
      const removed = await deleteVideos(d, env, ids);
      return json({ ok: true, count: removed.length, ids: removed });
    }
    throw new HttpError(400, "Thao tác không hỗ trợ");
  }

  // Thông tin bộ phim: mô tả và ảnh bìa riêng cho cả bộ.
  if (path === "/api/series" && method === "GET") return json(await seriesList(d));
  if (path === "/api/settings" && method === "GET") {
    return json({ publicCatalog: await publicCatalogOn(env), tmdb: !!(await tmdbKey(env, d)), tmdbSecret: !!env.TMDB_KEY,
      omdb: !!(await omdbKey(env, d)), omdbSecret: !!env.OMDB_KEY, adultPrices: await adultPrices(d), fanza: !!(await fanzaKey(env, d)), fanzaSecret: !!env.FANZA_API_ID, ...(await enginesInfo(env, d)) });
  }
  if (path === "/api/settings" && method === "PUT") {
    const body = await readJson(request);
    if ("publicCatalog" in body) await setSetting(d, "public_catalog", body.publicCatalog ? "1" : "0");
    for (const [k, key] of [["adultSubPrice", "adult_sub_price"], ["adultXPrice", "adult_x_price"], ["adultVipPrice", "adult_vip_price"]]) if (k in body) {
      const n = Math.round(Number(body[k]));
      if (!Number.isFinite(n) || n < 0 || n > 100_000_000) throw new HttpError(400, "Giá Coin không hợp lệ");
      await setSetting(d, key, String(n));
    }
    let message;
    if ("fanzaApiId" in body) {
      const apiId = String(body.fanzaApiId || "").trim(), affiliateId = String(body.fanzaAffiliateId || "").trim();
      if (apiId || affiliateId) {
        if (!apiId || !affiliateId) throw new HttpError(400, "Cần cả API ID và Affiliate ID");
        message = await fanza(apiId, affiliateId).test().catch((e) => { throw new HttpError(400, e.message); });
        await setSetting(d, "fanza_key", JSON.stringify({ apiId, affiliateId }));
      } else await setSetting(d, "fanza_key", "");
    }
    if ("tmdbKey" in body) {
      const key = String(body.tmdbKey || "").trim();
      if (key) {
        message = await tmdb(env, key).test().catch((e) => { throw new HttpError(400, e.message); });
        await setSetting(d, "tmdb_key", key);
      } else await setSetting(d, "tmdb_key", "");
    }
    if ("omdbKey" in body) {
      const key = String(body.omdbKey || "").trim();
      if (key) {
        message = await omdb(env, key).test().catch((e) => { throw new HttpError(400, e.message); });
        await setSetting(d, "omdb_key", key);
      } else await setSetting(d, "omdb_key", "");
    }
    if ("anthropicKey" in body) {
      const key = String(body.anthropicKey || "").trim();
      if (key) {
        // Kiểm tra khoá bằng danh sách model (không tốn tiền)
        const { default: Anthropic } = await import("@anthropic-ai/sdk");
        await ai.anthropicClient(Anthropic, env, { apiKey: key, maxRetries: 1 }).models.list({ limit: 1 })
          .catch((e) => { throw new HttpError(400, e?.status === 401 ? "Khoá API Claude không đúng" : `Không kiểm tra được khoá Claude: ${String(e?.message || e).slice(0, 120)}`); });
        await setSetting(d, "anthropic_key", key);
        message = "Khoá Claude hợp lệ";
      } else await setSetting(d, "anthropic_key", "");
    }
    if ("geminiKey" in body) {
      const key = String(body.geminiKey || "").trim();
      if (key) {
        // Kiểm tra khoá bằng danh sách model (không tốn lượt)
        const r = await ai.geminiFetch(env, "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { headers: { "x-goog-api-key": key } }).catch(() => null);
        if (!r?.ok) throw new HttpError(400, r ? "Khoá Gemini không đúng — chép lại từ aistudio.google.com/apikey" : "Không kết nối được Google để kiểm tra khoá");
        await setSetting(d, "gemini_key", key);
        message = "Khoá Gemini hợp lệ";
      } else await setSetting(d, "gemini_key", "");
    }
    if ("openaiKey" in body) {
      const key = String(body.openaiKey || "").trim();
      if (key) {
        // Kiểm tra khoá bằng danh sách model (không tốn tiền)
        const r = await fetch("https://api.openai.com/v1/models", { headers: { authorization: `Bearer ${key}` } }).catch(() => null);
        if (!r?.ok) throw new HttpError(400, r?.status === 401 ? "Khoá API OpenAI không đúng" : r ? `Không kiểm tra được khoá OpenAI (${r.status})` : "Không kết nối được OpenAI để kiểm tra khoá");
        const ids = ((await r.json().catch(() => ({}))).data || []).map((m) => m.id);
        await setSetting(d, "openai_key", key);
        const has = ["gpt-6.1-sol", "gpt-6-sol", "gpt-6-luna"].filter((m) => ids.includes(m));
        message = has.length ? `Khoá OpenAI hợp lệ — dùng được ${has.join(", ")}` : "Đã lưu khoá OpenAI (chưa thấy model GPT-6 trong danh sách — kiểm tra lại quyền của khoá)";
      } else await setSetting(d, "openai_key", "");
    }
    if ("studioEngine" in body) {
      if (!ai.ENGINES[body.studioEngine]) throw new HttpError(400, "Model không hợp lệ");
      await setSetting(d, "studio_engine", body.studioEngine);
    }
    return json({ publicCatalog: await publicCatalogOn(env), tmdb: !!(await tmdbKey(env, d)), tmdbSecret: !!env.TMDB_KEY,
      omdb: !!(await omdbKey(env, d)), omdbSecret: !!env.OMDB_KEY, adultPrices: await adultPrices(d), fanza: !!(await fanzaKey(env, d)), fanzaSecret: !!env.FANZA_API_ID, ...(await enginesInfo(env, d)), message });
  }

  // ----- Tự tìm thông tin phim (TMDB) -----
  // ----- Phim 18+: tìm thông tin theo mã (FANZA) -----
  if (path === "/api/adult/lookup" && method === "GET") {
    const k = await fanzaKey(env, d);
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 100);
    if (!q) throw new HttpError(400, "Nhập mã phim, ví dụ JUFD-832");
    // Chưa có khoá FANZA: ảnh bìa theo mã + AI tìm trên web (Gemini / ChatGPT) để lấy tên, diễn viên, thể loại, hãng
    if (!k) {
      const code = fanzaCode(q);
      if (!code) throw new HttpError(400, "Không thấy mã phim (vd JUFD-832) trong ô tìm");
      const useAi = url.searchParams.get("ai") !== "0";
      const [image, web] = await Promise.all([coverByCode(code),
        useAi ? ai.adultWebLookup(env, code, { geminiKey: await geminiKey(env, d), openaiKey: await openaiKey(env, d) }).catch((e) => ({ error: e.message })) : null]);
      const info = web?.info;
      if (!image && !info) return json({ code, noKey: true, aiError: web?.error || null, items: [] });
      return json({ code, noKey: true, via: info ? web.via : null, aiError: web?.error || null,
        items: [{ cid: null, title: "", cast: [], genres: [], ...(info || {}), code, image, noKey: true, ai: !!info }] });
    }
    return json(await fanza(k.apiId, k.affiliateId).search(q).catch((e) => { throw new HttpError(502, e.message); }));
  }
  // Xem ảnh FANZA qua máy chủ (để trình duyệt cắt poster dọc từ ảnh bìa)
  if (path === "/api/adult/img" && method === "GET") {
    const img = await fanzaImage(String(url.searchParams.get("u") || ""));
    if (!img) throw new HttpError(404, "Không tải được ảnh");
    return new Response(img, { headers: { "content-type": imageType(img), "cache-control": "private, max-age=86400" } });
  }
  // Ghi thông tin tìm được vào phim: { id, item (kết quả tìm), vi: { title, genres } (bản dịch, không bắt buộc), rename, cover }
  if (path === "/api/adult/apply" && method === "POST") {
    const b = await readJson(request), it = b.item || {}, vi = b.vi || {};
    const v = ID_RE.test(String(b.id || "")) && await d.prepare("SELECT id, title, meta, description, adult FROM videos WHERE id = ?").bind(b.id).first();
    if (!v) throw new HttpError(404, "Không tìm thấy phim");
    const str = (x, n) => String(x ?? "").trim().slice(0, n);
    const arr = (x, n, m = 40) => (Array.isArray(x) ? x : []).map((y) => str(y, m)).filter(Boolean).slice(0, n);
    const code = /^[A-Z0-9]{2,10}-\d{2,6}$/.test(String(it.code || "")) ? it.code : null;
    const jpTitle = str(it.title, 200), viTitle = str(vi.title, 200);
    const meta = mergeMeta(v.meta, {
      originalTitle: jpTitle || null, year: it.year, age: "T18", cast: arr(it.cast, 20),
      genres: arr(vi.genres?.length ? vi.genres : it.genres, 8, 30), countries: ["Nhật Bản"],
      code, studio: str(it.maker, 60), release: it.date, minutes: it.minutes,
    });
    const sets = ["meta = ?", "adult = 1"], vals = [JSON.stringify(meta)], done = ["thông tin, diễn viên, thể loại"];
    if (b.rename) { sets.push("title = ?"); vals.push(str([code, viTitle || jpTitle].filter(Boolean).join(" "), MAX_TITLE) || v.title); done.push("tên phim"); }
    const desc = [viTitle || jpTitle, str(vi.summary, 600), [it.maker && `Hãng: ${str(it.maker, 60)}`, it.date && `Phát hành: ${str(it.date, 10)}`, it.minutes && `${Number(it.minutes) | 0} phút`].filter(Boolean).join(" · ")].filter(Boolean).join("\n");
    if (desc && !v.description) { sets.push("description = ?"); vals.push(desc.slice(0, 2000)); }
    if (b.cover !== false) { const img = await fanzaImage(it.image); if (img) { sets.push("thumb = ?"); vals.push(img); done.push("ảnh bìa"); } }
    await d.prepare(`UPDATE videos SET ${sets.join(", ")}, updated = ? WHERE id = ?`).bind(...vals, Date.now(), v.id).run();
    adultKeysMemo.at = 0; mediaVideo.clear();
    return json({ ok: true, done });
  }
  if (path.startsWith("/api/lookup/")) {
    const key = await tmdbKey(env, d);
    if (!key) throw new HttpError(400, "Chưa có khoá TMDB. Thêm trong Cài đặt → Tự tìm thông tin phim.");
    const t = tmdb(env, key);
    if (path === "/api/lookup/search" && method === "GET") {
      const q = String(url.searchParams.get("q") || "").trim().slice(0, 150);
      if (!q) throw new HttpError(400, "Nhập tên phim để tìm");
      const results = await t.search(q, url.searchParams.get("type"), Number(url.searchParams.get("year")) || null)
        .catch((e) => { throw new HttpError(502, e.message); });
      return json(results);
    }
    if (path === "/api/lookup/apply" && method === "POST") {
      return json(await applyLookup(d, t, await readJson(request), await omdbKey(env, d) ? omdb(env, await omdbKey(env, d)) : null));
    }
  }
  if (path === "/api/series" && method === "PUT") {
    const body = await readJson(request);
    const name = String(body.name || "").trim().slice(0, MAX_TITLE);
    if (!name) throw new HttpError(400, "Thiếu tên bộ phim");
    const description = String(body.description ?? "").trim().slice(0, 2000) || null;
    const old = await d.prepare("SELECT meta FROM series WHERE name = ?").bind(name).first();
    const meta = body.meta ? mergeMeta(old?.meta, body.meta) : null;
    // done: bộ đã hoàn thành (trọn bộ) → hộp "gộp vào đâu" khi tải phim lên không hiện bộ này nữa; không gửi thì giữ nguyên
    await d.prepare(`INSERT INTO series (name, description, meta, updated, done) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(name) DO UPDATE SET description = excluded.description,
          meta = CASE WHEN ? THEN excluded.meta ELSE series.meta END, updated = excluded.updated,
          done = CASE WHEN ? THEN excluded.done ELSE series.done END`)
      .bind(name, description, meta ? JSON.stringify(meta) : null, Date.now(), body.done ? 1 : 0, "meta" in body ? 1 : 0, "done" in body ? 1 : 0).run();
    return json({ ok: true });
  }
  // Mốc kết thúc phần mở đầu của cả bộ (giây); null để bỏ.
  if (path === "/api/series/intro" && method === "PUT") {
    const body = await readJson(request);
    const name = String(body.name || "").trim().slice(0, MAX_TITLE);
    if (!name) throw new HttpError(400, "Thiếu tên bộ phim");
    const t = Number(body.introEnd);
    const introEnd = Number.isFinite(t) && t > 0 && t < 3600 ? Math.round(t * 10) / 10 : null;
    await d.prepare(`INSERT INTO series (name, intro_end, updated) VALUES (?, ?, ?)
        ON CONFLICT(name) DO UPDATE SET intro_end = excluded.intro_end, updated = excluded.updated`)
      .bind(name, introEnd, Date.now()).run();
    return json({ ok: true, introEnd });
  }

  // Ảnh bìa ngang (poster) và poster dọc (vposter) của cả bộ
  const sp = path.match(/^\/api\/series\/(poster|vposter)$/);
  if (sp && (method === "PUT" || method === "DELETE")) {
    const col = sp[1] === "poster" ? "poster" : "poster_v";
    const name = String(url.searchParams.get("name") || "").trim().slice(0, MAX_TITLE);
    if (!name) throw new HttpError(400, "Thiếu tên bộ phim");
    if (method === "DELETE") {
      await d.prepare(`UPDATE series SET ${col} = NULL, updated = ? WHERE name = ?`).bind(Date.now(), name).run();
      return json({ ok: true });
    }
    const buf = await request.arrayBuffer();
    checkImage(buf);
    await d.prepare(`INSERT INTO series (name, ${col}, updated) VALUES (?, ?, ?)
        ON CONFLICT(name) DO UPDATE SET ${col} = excluded.${col}, updated = excluded.updated`)
      .bind(name, buf, Date.now()).run();
    return json({ ok: true });
  }

  const vm = path.match(/^\/api\/videos\/([a-z0-9]{12})(?:\/(thumb|subtitle|vposter|hq|swap|aisub|replace|restore|backup|marks|skip|publish|move|share|probe|nx|nxcuts|cutok))?$/);
  if (vm && ID_RE.test(vm[1])) {
    const [, id, sub] = vm;
    const v = await d.prepare("SELECT id, storage, ref FROM videos WHERE id = ?").bind(id).first();
    if (!v) throw new HttpError(404, "Không tìm thấy phim");
    const touch = (sql, ...args) => d.prepare(sql).bind(...args, Date.now(), id).run();

    // Định dạng file phim + máy nào phát được (trình duyệt Switch, Android / LineageOS)
    if (sub === "probe" && method === "GET") {
      const full = await d.prepare("SELECT id, storage, ref, updated FROM videos WHERE id = ?").bind(id).first();
      if (url.searchParams.get("fresh")) await d.prepare("DELETE FROM media_probe WHERE id = ?").bind(id).run();
      const out = await probeVideo(env, d, full);
      const nx = await d.prepare("SELECT id, size, res, updated FROM videos WHERE nx_of = ? AND status = 'nx' ORDER BY updated DESC LIMIT 1").bind(id).first();
      return json(out && { ...out, nx: nx || null });
    }
    // Gỡ bản Switch 720p của phim này
    if (sub === "nx" && method === "DELETE") {
      return json({ removed: await purgeNx(d, env, [id]) });
    }
    // Các đoạn cần cắt khỏi bản Switch cho khớp phim gốc: mọi lần cắt quảng cáo phim gốc sau lúc tạo bản Switch, gộp về giờ của bản Switch
    if (sub === "nxcuts" && method === "GET") {
      const nx = await d.prepare("SELECT id, created FROM videos WHERE nx_of = ? AND status = 'nx' ORDER BY updated DESC LIMIT 1").bind(id).first();
      if (!nx) return json({ cuts: [] });
      const rows = (await d.prepare("SELECT cuts FROM cut_log WHERE video = ? AND at > ? AND restored_at IS NULL ORDER BY at").bind(id, nx.created).all()).results;
      return json({ cuts: rows.reduce((acc, r) => composeCuts(acc, parseCutsJson(r.cuts)), []) });
    }

    // Gắn phim này làm bản chất lượng cao (4K) của phim khác: { of: id phim gốc } — { of: null } để gỡ
    if (sub === "hq" && method === "PUT") {
      const of = (await readJson(request)).of || null;
      if (of) {
        if (of === id || !ID_RE.test(of)) throw new HttpError(400, "Phim gốc không hợp lệ");
        const parent = await d.prepare("SELECT id, hq_of FROM videos WHERE id = ? AND status = 'ready'").bind(of).first();
        if (!parent) throw new HttpError(404, "Không tìm thấy phim gốc");
        if (parent.hq_of) throw new HttpError(400, "Phim gốc đang là bản 4K của phim khác");
        if (await d.prepare("SELECT 1 FROM videos WHERE hq_of = ?").bind(id).first()) throw new HttpError(400, "Phim này đang có bản 4K riêng — gỡ bản đó trước");
        await d.batch([
          d.prepare("UPDATE videos SET hq_of = NULL WHERE hq_of = ?").bind(of), // mỗi phim chỉ một bản 4K
          d.prepare("UPDATE videos SET hq_of = ?, updated = ? WHERE id = ?").bind(of, Date.now(), id),
        ]);
      } else await d.prepare("UPDATE videos SET hq_of = NULL, updated = ? WHERE id = ?").bind(Date.now(), id).run();
      mediaVideo.clear();
      return json({ ok: true });
    }
    // Nén phim đã có: bản nén vừa tải lên (đang gắn vào phim này) đổi file với phim này → phim giữ nguyên mã, tiến độ xem,
    // bình luận… nhưng phát bản nén; file gốc chuyển sang làm bản chất lượng cao. { with: id bản nén, dropOriginal: xoá luôn bản gốc }
    if (sub === "swap" && method === "POST") {
      const b = await readJson(request);
      const cols = "storage, ref, url, type, size, res";
      const [a, c] = await Promise.all([
        d.prepare(`SELECT id, ${cols}, hq_of FROM videos WHERE id = ? AND status = 'ready'`).bind(id).first(),
        ID_RE.test(String(b.with || "")) && d.prepare(`SELECT id, ${cols}, hq_of FROM videos WHERE id = ? AND status = 'ready'`).bind(b.with).first(),
      ]);
      if (!a || !c || c.hq_of !== id) throw new HttpError(400, "Bản nén không thuộc phim này");
      const now = Date.now(), set = (to, from) => d.prepare("UPDATE videos SET storage = ?, ref = ?, url = ?, type = ?, size = ?, res = ?, updated = ? WHERE id = ?")
        .bind(from.storage, from.ref, from.url, from.type, from.size, from.res, now, to);
      await d.batch([set(id, c), set(c.id, a),
        d.prepare("UPDATE videos SET title = (SELECT title FROM videos WHERE id = ?) WHERE id = ?").bind(id, c.id)]); // bản gốc mang tên phim
      mediaVideo.clear();
      if (b.dropOriginal) await deleteVideos(d, env, [c.id]);
      return json({ ok: true, hq: b.dropOriginal ? null : c.id });
    }
    // Chuyển kho: tạo bản sao (đang tải) trên kho đích, gắn tạm vào phim này; trình duyệt gọi /api/upload/:uid/copy cho từng đoạn
    // (máy chủ tự chép từ kho cũ sang kho mới, dữ liệu không đi qua máy người dùng) → complete → swap { dropOriginal } là xong.
    if (sub === "move" && method === "POST") {
      const b = await readJson(request);
      const src = await d.prepare("SELECT id, title, duration, size, type, storage, ref, res, status FROM videos WHERE id = ?").bind(id).first();
      if (!src || src.status !== "ready") throw new HttpError(404, "Không tìm thấy phim");
      if (src.storage === "link") throw new HttpError(400, "Phim dạng liên kết không nằm trong kho nào để chuyển");
      if (!src.size || !src.ref) throw new HttpError(400, "Phim chưa có thông tin dung lượng, không chuyển được");
      if (b.to === src.storage) throw new HttpError(400, "Phim đã nằm ở kho này");
      const rows = (await d.prepare("SELECT * FROM storages ORDER BY created").all()).results.map((r) => ({ ...r, config: JSON.parse(r.config) }));
      const ti = rows.findIndex((r) => r.id === b.to);
      if (ti < 0) throw new HttpError(404, "Không tìm thấy kho đích");
      const stats = await storageStats(d, env, rows);
      if (stats[ti].free < src.size) throw new HttpError(507, `Kho “${rows[ti].name}” không còn đủ chỗ (cần ${(src.size / 1e9).toFixed(2)} GB)`);
      // Đang có lượt chuyển dở của phim này → huỷ lượt cũ trước
      for (const old of (await d.prepare(`SELECT u.id, u.state FROM uploads u JOIN videos v ON v.id = u.video WHERE v.hq_of = ? AND v.status = 'uploading'`).bind(id).all()).results) {
        const st = JSON.parse(old.state);
        if (!st.src) continue;
        try { const o = await loadStorage(d, st.storage); await providerFor(o.kind, env).abort(o.config, st); } catch {}
        await d.batch([d.prepare("DELETE FROM videos WHERE id = (SELECT video FROM uploads WHERE id = ?)").bind(old.id),
          d.prepare("DELETE FROM uploads WHERE id = ?").bind(old.id), d.prepare("DELETE FROM upload_parts WHERE upload = ?").bind(old.id)]);
      }
      const dest = rows[ti], provider = providerFor(dest.kind, env);
      const ext = (String(src.ref).match(/\.([a-z0-9]{2,5})$/i)?.[1] || String(src.type || "").split("/")[1] || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "") || "mp4";
      const copyId = newId(), uploadId = newId(), now = Date.now();
      const key = provider.keyFor(dest.config, copyId, ext);
      const st0 = await provider.start(dest.config, { key, type: src.type || "video/mp4", size: src.size }).catch((e) => { throw new HttpError(502, e.message); });
      await d.batch([
        d.prepare(`INSERT INTO videos (id, title, duration, size, type, storage, ref, status, created, updated, hq_of, res)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'uploading', ?, ?, ?, ?)`).bind(copyId, `${src.title} (chuyển kho)`.slice(0, MAX_TITLE), src.duration, src.size, src.type, dest.id, key, now, now, id, src.res),
        d.prepare("INSERT INTO uploads (id, video, state, created) VALUES (?, ?, ?, ?)")
          .bind(uploadId, copyId, JSON.stringify({ ...st0, size: src.size, storage: dest.id, chunk: CHUNK, src: { storage: src.storage, ref: src.ref } }), now),
      ]);
      return json({ copyId, uploadId, chunkSize: CHUNK, total: Math.ceil(src.size / CHUNK), parallel: Array.isArray(st0.parts), to: dest.name });
    }
    // Link chia sẻ xem riêng: { hours } → link cho khách xem phim này không cần tài khoản (hết hạn tự khoá)
    if (sub === "share" && method === "POST") {
      const b = await readJson(request);
      const hours = Math.min(24 * 30, Math.max(1, Number(b.hours) || 24));
      const token = (newId() + newId()).slice(0, 20), now = Date.now();
      await d.prepare("INSERT INTO shares (token, video, created, expires, by_user) VALUES (?, ?, ?, ?, ?)").bind(token, id, now, now + hours * 3_600_000, user.username || user.id).run();
      return json({ token, url: `${url.origin}/share.html?t=${token}`, expires: now + hours * 3_600_000 });
    }
    if (sub === "share" && method === "GET") {
      return json((await d.prepare("SELECT token, created, expires, views FROM shares WHERE video = ? AND expires > ? ORDER BY created DESC").bind(id, Date.now()).all()).results
        .map((r) => ({ ...r, url: `${url.origin}/share.html?t=${r.token}` })));
    }
    if (sub === "share" && method === "DELETE") {
      await d.prepare("DELETE FROM shares WHERE token = ? AND video = ?").bind(String(url.searchParams.get("t") || ""), id).run();
      return json({ ok: true });
    }
    // Lịch công chiếu: { at: ms (hẹn giờ) | null (chiếu ngay), vip? } — chỉ đổi giờ, không đụng tên / mô tả
    if (sub === "publish" && method === "PUT") {
      const b = await readJson(request), now = Date.now();
      const at = Number(b.at) > now + 30_000 ? Math.min(Number(b.at), now + 366 * 86_400_000) : null;
      await touch("UPDATE videos SET publish_at = ?, announced = CASE WHEN ? IS NOT NULL THEN 0 ELSE announced END, updated = ? WHERE id = ?", at, at);
      if ("vip" in b) { const [vip, until] = vipFields(b); await touch("UPDATE videos SET vip = ?, vip_until = ?, updated = ? WHERE id = ?", vip, until); }
      mediaVideo.clear();
      if (!at) await announce(env).catch((e) => console.warn("announce", e?.message)); // chiếu ngay → báo người theo dõi luôn
      return json({ ok: true, at });
    }
    if (!sub && method === "PATCH") {
      const body = await readJson(request);
      const title = String(body.title || "").trim().slice(0, MAX_TITLE);
      if (!title) throw new HttpError(400, "Tên phim không được để trống");
      const { series, episode } = seriesFields(body);
      const description = String(body.description ?? "").trim().slice(0, 2000) || null;
      await touch("UPDATE videos SET title = ?, series = ?, episode = ?, description = ?, updated = ? WHERE id = ?",
        title, series, episode, description);
      if ("vip" in body) { const [vip, until] = vipFields(body); await touch("UPDATE videos SET vip = ?, vip_until = ?, updated = ? WHERE id = ?", vip, until); mediaVideo.clear(); }
      if ("adult" in body) {
        const [x, xp] = adultXFields(body);
        adultKeysMemo.at = 0;
        await touch("UPDATE videos SET adult = ?, adult_x = ?, adult_xprice = ?, updated = ? WHERE id = ?", body.adult ? 1 : 0, body.adult ? x : null, body.adult ? xp : null);
        mediaVideo.clear(); mediaChillx.clear();
      }
      // Công chiếu hẹn giờ: { publishAt: ms | null } — tới giờ phim tự hiện và người theo dõi nhận thông báo
      if ("publishAt" in body) {
        const at = Number(body.publishAt) || null;
        await touch("UPDATE videos SET publish_at = ?, announced = CASE WHEN ? IS NOT NULL THEN 0 ELSE announced END, updated = ? WHERE id = ?", at && at > Date.now() ? at : null, at && at > Date.now() ? at : null);
        mediaVideo.clear();
      }
      if ("meta" in body) {
        const old = await d.prepare("SELECT meta FROM videos WHERE id = ?").bind(id).first();
        const meta = body.meta ? mergeMeta(old?.meta, body.meta) : null;
        await touch("UPDATE videos SET meta = ?, updated = ? WHERE id = ?", meta ? JSON.stringify(meta) : null);
      }
      return json({ ok: true });
    }
    if (!sub && method === "DELETE") {
      await deleteVideos(d, env, [id], { strict: true });
      return json({ ok: true });
    }
    if (sub === "thumb" && method === "PUT") {
      const buf = await request.arrayBuffer();
      checkImage(buf);
      await touch("UPDATE videos SET thumb = ?, updated = ? WHERE id = ?", buf);
      return json({ ok: true });
    }
    if (sub === "vposter" && method === "PUT") {
      const buf = await request.arrayBuffer();
      checkImage(buf);
      await touch("UPDATE videos SET poster_v = ?, updated = ? WHERE id = ?", buf);
      return json({ ok: true });
    }
    if (sub === "vposter" && method === "DELETE") {
      await touch("UPDATE videos SET poster_v = NULL, updated = ? WHERE id = ?");
      return json({ ok: true });
    }
    if (sub === "subtitle" && method === "PUT") {
      const text = await request.text();
      if (text.length > 1_500_000) throw new HttpError(413, "Phụ đề quá lớn");
      await touch("UPDATE videos SET subtitle = ?, updated = ? WHERE id = ?", toVtt(text));
      return json({ ok: true });
    }
    if (sub === "subtitle" && method === "DELETE") {
      await touch("UPDATE videos SET subtitle = NULL, updated = ? WHERE id = ?");
      return json({ ok: true });
    }
    // Thay file phim bằng bản vừa tải lên (vd đã cắt quảng cáo): { with: id file mới (đang tạm gắn vào phim này), cuts: [[a, b]], duration }
    // Phim giữ nguyên mã / tên / tập / bình luận; file cũ bị xoá; phụ đề (cả phụ đề AI) được cắt + dời giờ cho khớp.
    // Đánh dấu đã soát mép (soát báo chuẩn / người xem xác nhận): { on } — mục Đã cắt quảng cáo chỉ đếm phim chưa soát
    if (sub === "cutok" && method === "POST") {
      const b = await readJson(request);
      await d.prepare("UPDATE videos SET cut_ok = ? WHERE status = 'backup' AND backup_of = ?").bind(b.on === false ? null : Date.now(), id).run();
      return json({ ok: true });
    }
    if (sub === "replace" && method === "POST") {
      const b = await readJson(request);
      const [a, c] = await Promise.all([
        d.prepare("SELECT id, title, storage, ref, url, type, size, duration, res, subtitle, ai_sub, ai_src, intro, credits, ad_skip, hq_of, series, episode FROM videos WHERE id = ? AND status = 'ready'").bind(id).first(),
        ID_RE.test(String(b.with || "")) && d.prepare("SELECT id, storage, ref, url, type, size, hq_of FROM videos WHERE id = ? AND status = 'ready'").bind(b.with).first(),
      ]);
      if (!a || !c || c.hq_of !== id) throw new HttpError(400, "File thay thế không thuộc phim này");
      const cuts = (Array.isArray(b.cuts) ? b.cuts : []).filter((x) => Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1]) && x[1] > x[0]).slice(0, 200);
      const dur = Number(b.duration);
      // Cắt lại từ bản gốc (soát mép): file mới cắt thẳng từ bản gốc đang lưu, đoạn cắt theo giờ bản gốc → thay bản đã cắt,
      // bản gốc giữ nguyên. Không khôi phục trước nên lỗi giữa chừng thì phim vẫn là bản đã cắt cũ (không lộ quảng cáo)
      if (b.recut) {
        const bu = await d.prepare("SELECT * FROM videos WHERE status = 'backup' AND backup_of = ?").bind(id).first();
        if (!bu) throw new HttpError(409, "Không còn bản gốc để cắt lại");
        if (!cuts.length) throw new HttpError(400, "Chưa có đoạn cắt");
        const now0 = Date.now();
        const shiftT = (t) => { let n = t; for (const [x, y] of cuts) { if (t >= y) n -= y - x; else if (t > x) n -= t - x; } return Math.max(0, n); };
        const oi = parseCutsJson(bu.intro);
        const skips = parseCutsJson(bu.ad_skip).map(([x, y]) => [shiftT(x), shiftT(y)]).filter(([x, y]) => y - x >= 1);
        for (const x of (Array.isArray(b.skips) ? b.skips : []).slice(0, 200)) if (Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1]) && x[1] - x[0] >= 0.05 && x[0] >= 0) skips.push([+x[0], +x[1]]);
        skips.sort((x, y) => x[0] - y[0]);
        for (let i = 1; i < skips.length; i++) if (skips[i][0] <= skips[i - 1][1] + 0.05) { skips[i - 1][1] = Math.max(skips[i - 1][1], skips[i][1]); skips.splice(i--, 1); }
        await d.batch([
          d.prepare("UPDATE videos SET cuts = ?, cut_ok = ? WHERE id = ?").bind(JSON.stringify(cuts), b.verified ? now0 : null, bu.id), // giờ đã soát chuẩn / người xem chọn → coi như đã soát
          d.prepare(`UPDATE videos SET storage = ?, ref = ?, url = ?, type = ?, size = ?, duration = COALESCE(?, duration), subtitle = ?, ai_sub = ?, ai_src = ?, intro = ?, credits = ?, ad_skip = ?, ad_clean = ?, updated = ? WHERE id = ?`)
            .bind(c.storage, c.ref, c.url, c.type, c.size, Number.isFinite(dur) && dur > 0 ? dur : null, ai.cutVtt(bu.subtitle, cuts), ai.cutVtt(bu.ai_sub, cuts), ai.cutVtt(bu.ai_src, cuts),
              oi.length === 2 ? JSON.stringify([shiftT(oi[0]), shiftT(oi[1])]) : null, bu.credits ? shiftT(bu.credits) : null, skips.length ? JSON.stringify(skips) : null, now0, now0, id),
          d.prepare("DELETE FROM videos WHERE id = ?").bind(c.id),
          d.prepare("DELETE FROM uploads WHERE video = ?").bind(c.id),
          ...(!a.hq_of ? [
            d.prepare("UPDATE cut_log SET restored_at = ? WHERE video = ? AND restored_at IS NULL").bind(now0, id), // lần cắt cũ được thay
            d.prepare(`INSERT INTO cut_log (id, video, title, at, user_id, username, mode, cuts, orig, notes, dur_before, dur_after, size_before, size_after)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(newId(), id, a.series ? `${a.series} · Tập ${a.episode ?? "?"}` : a.title, now0 + 1, user.id, user.username,
              ["auto", "smart", "keyword", "review", "manual"].includes(b.mode) ? b.mode : "review", JSON.stringify(cuts), JSON.stringify(cuts),
              JSON.stringify((Array.isArray(b.notes) ? b.notes : []).slice(0, 200).map((x) => String(x || "").slice(0, 80))),
              bu.duration || null, Number.isFinite(dur) && dur > 0 ? dur : null, bu.size || null, c.size || null),
          ] : []),
        ]);
        mediaVideo.clear();
        if (a.storage !== "link" && a.ref && a.ref !== c.ref && a.ref !== bu.ref) { // file bản đã cắt cũ
          const st = await loadStorage(d, a.storage).catch(() => null);
          if (st) await providerFor(st.kind, env).remove(st.config, a.ref).catch(() => {});
        }
        // Bản Switch: đã cắt theo lần cắt cũ → giờ lệch, bỏ (như khi khôi phục); còn nguyên quảng cáo → cắt tiếp theo đoạn mới
        let nxPending = false;
        if (!a.hq_of) {
          const nx = await d.prepare("SELECT nx_need FROM videos WHERE id = ?").bind(id).first();
          if (!nx?.nx_need) await purgeNx(d, env, [id]).catch(() => {});
          else nxPending = !!(await d.prepare("SELECT 1 FROM videos WHERE nx_of = ? AND status = 'nx' LIMIT 1").bind(id).first());
        }
        return json({ ok: true, nxPending });
      }
      // Giữ bản gốc (mặc định): lần cắt đầu → file cũ thành bản lưu; đã có bản lưu (cắt thêm lần nữa) → gộp đoạn cắt, xoá file trung gian
      const keep = b.keepBackup !== false;
      const old = keep && await d.prepare("SELECT id, cuts FROM videos WHERE status = 'backup' AND backup_of = ?").bind(id).first();
      const now0 = Date.now();
      const backupSql = !keep ? [] : old
        ? [d.prepare("UPDATE videos SET cuts = ?, cut_ok = NULL WHERE id = ?").bind(JSON.stringify(composeCuts(parseCutsJson(old.cuts), cuts)), old.id)]
        : [d.prepare(`INSERT INTO videos (id, title, duration, size, type, storage, ref, url, status, created, updated, subtitle, ai_sub, ai_src, res, backup_of, cuts, intro, credits, ad_skip)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'backup', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .bind(newId(), a.title, a.duration, a.size, a.type, a.storage, a.ref, a.url, now0, now0, a.subtitle, a.ai_sub, a.ai_src, a.res, id, JSON.stringify(cuts), a.intro, a.credits, a.ad_skip)];
      // Dời mốc mở đầu / đoạn kết theo các đoạn đã cắt
      // Đoạn cắt tính theo giờ của bản gốc (lần cắt thứ 2 trở đi: cộng lại các đoạn đã cắt trước) → xem lại được từ bản gốc
      const oldCuts = parseCutsJson(old?.cuts).slice().sort((x, y) => x[0] - y[0]);
      const toOrig = (t, end) => { let o = t; for (const [p, q] of oldCuts) if (end ? p < o : p <= o) o += q - p; return o; };
      const origCuts = cuts.map(([x, y]) => [toOrig(x, false), toOrig(y, true)]);
      const shiftT = (t) => { let n = t; for (const [x, y] of cuts) { if (t >= y) n -= y - x; else if (t > x) n -= t - x; } return Math.max(0, n); };
      const oi = parseCutsJson(a.intro);
      const newIntro = oi.length === 2 ? JSON.stringify([shiftT(oi[0]), shiftT(oi[1])]) : null;
      const newCredits = a.credits ? shiftT(a.credits) : null;
      // Đoạn bỏ qua: dời giờ theo chỗ cắt; đoạn đã bị cắt mất (còn < 1 giây) thì bỏ
      const skips = parseCutsJson(a.ad_skip).map(([x, y]) => [shiftT(x), shiftT(y)]).filter(([x, y]) => y - x >= 1);
      // Phần lẻ quảng cáo sau khung chính (cắt không nén chỉ cắt được tới khung chính): trình phát bỏ qua — giờ đã theo file mới
      for (const x of (Array.isArray(b.skips) ? b.skips : []).slice(0, 200)) if (Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1]) && x[1] - x[0] >= 0.05 && x[0] >= 0) skips.push([+x[0], +x[1]]);
      skips.sort((x, y) => x[0] - y[0]);
      for (let i = 1; i < skips.length; i++) if (skips[i][0] <= skips[i - 1][1] + 0.05) { skips[i - 1][1] = Math.max(skips[i - 1][1], skips[i][1]); skips.splice(i--, 1); }
      await d.batch([
        ...backupSql,
        d.prepare(`UPDATE videos SET storage = ?, ref = ?, url = ?, type = ?, size = ?, duration = COALESCE(?, duration), subtitle = ?, ai_sub = ?, updated = ? WHERE id = ?`)
          .bind(c.storage, c.ref, c.url, c.type, c.size, Number.isFinite(dur) && dur > 0 ? dur : null,
            cuts.length ? ai.cutVtt(a.subtitle, cuts) : a.subtitle, cuts.length ? ai.cutVtt(a.ai_sub, cuts) : a.ai_sub, Date.now(), id),
        d.prepare("UPDATE videos SET intro = ?, credits = ?, ad_skip = ?, ai_src = ? WHERE id = ?").bind(newIntro, newCredits, skips.length ? JSON.stringify(skips) : null, cuts.length ? ai.cutVtt(a.ai_src, cuts) : a.ai_src, id),
        // Đã cắt quảng cáo → tự vào mục "Đã xoá quảng cáo"
        ...(cuts.length ? [d.prepare("UPDATE videos SET ad_clean = ? WHERE id = ?").bind(now0, id)] : []),
        d.prepare("DELETE FROM videos WHERE id = ?").bind(c.id), // chỉ xoá dòng tạm — file của nó giờ thuộc phim này
        // Lịch sử cắt quảng cáo (chỉ ghi cho bản chính, bản chất lượng cao đi kèm thì không)
        ...(cuts.length && !a.hq_of ? [d.prepare(`INSERT INTO cut_log (id, video, title, at, user_id, username, mode, cuts, orig, notes, dur_before, dur_after, size_before, size_after)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(newId(), id, a.series ? `${a.series} · Tập ${a.episode ?? "?"}` : a.title, now0, user.id, user.username,
          ["auto", "smart", "keyword", "review", "manual"].includes(b.mode) ? b.mode : "manual", JSON.stringify(cuts), JSON.stringify(origCuts),
          JSON.stringify((Array.isArray(b.notes) ? b.notes : []).slice(0, 200).map((x) => String(x || "").slice(0, 80))),
          a.duration || null, Number.isFinite(dur) && dur > 0 ? dur : null, a.size || null, c.size || null)] : []),
        d.prepare("DELETE FROM uploads WHERE video = ?").bind(c.id),
      ]);
      mediaVideo.clear();
      // Xoá file cũ trên nguồn lưu (trừ khi vừa cất làm bản gốc)
      if ((!keep || old) && a.storage !== "link" && a.ref && a.ref !== c.ref) {
        const st = await loadStorage(d, a.storage).catch(() => null);
        if (st) await providerFor(st.kind, env).remove(st.config, a.ref).catch(() => {});
      }
      // Bản Switch giữ nguyên nhưng còn quảng cáo → đánh dấu; trang cắt tiếp bản Switch cùng các đoạn (ghép không nén, /nxcuts) để khớp giờ phụ đề
      const nxPending = !a.hq_of && cuts.length > 0 && !!(await d.prepare("SELECT 1 FROM videos WHERE nx_of = ? AND status = 'nx' LIMIT 1").bind(id).first());
      if (nxPending) await d.prepare("UPDATE videos SET nx_need = 1 WHERE id = ?").bind(id).run();
      return json({ ok: true, nxPending });
    }
    // Đoạn quảng cáo trình phát tự bỏ qua (không cắt file): { ranges: [[a, b]] } — thay toàn bộ, [] = xoá hết.
    // Không đổi updated → không làm mới link phim / bộ nhớ đệm
    if (sub === "skip" && method === "POST") {
      const b = await readJson(request);
      const r = (Array.isArray(b.ranges) ? b.ranges : []).filter((x) => Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1]) && x[0] >= 0 && x[1] - x[0] >= 1)
        .map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]).sort((x, y) => x[0] - y[0]);
      const merged = [];
      for (const x of r) { const l = merged[merged.length - 1]; if (l && x[0] <= l[1] + 0.5) l[1] = Math.max(l[1], x[1]); else merged.push(x); }
      await d.prepare("UPDATE videos SET ad_skip = ? WHERE id = ?").bind(merged.length ? JSON.stringify(merged.slice(0, 50)) : null, id).run();
      return json({ ok: true, ranges: merged.slice(0, 50) });
    }
    // Mốc tự nhận từ vân tay các tập: { intro: [a, b] | null, credits: giây | null }
    if (sub === "marks" && method === "POST") {
      const b = await readJson(request);
      const intro = Array.isArray(b.intro) && b.intro.length === 2 && b.intro.every(Number.isFinite) && b.intro[1] > b.intro[0] ? JSON.stringify(b.intro.map((x) => Math.round(x * 100) / 100)) : null;
      const credits = Number.isFinite(b.credits) && b.credits > 0 ? b.credits : null;
      await touch("UPDATE videos SET intro = ?, credits = ?, updated = ? WHERE id = ?", intro, credits);
      return json({ ok: true });
    }
    // Khôi phục bản gốc (trước khi cắt quảng cáo): file + phụ đề trở lại như cũ, bản đã cắt bị xoá
    if (sub === "restore" && method === "POST") {
      // Phim + bản chất lượng cao đi kèm (nếu cũng đã cắt) cùng khôi phục
      const hq = await d.prepare("SELECT id FROM videos WHERE hq_of = ? AND status = 'ready'").bind(id).first();
      const ok = await restoreBackup(d, env, id);
      if (hq) await restoreBackup(d, env, hq.id);
      if (!ok) throw new HttpError(404, "Không còn bản gốc để khôi phục");
      mediaVideo.clear();
      return json({ ok: true });
    }
    // Xoá bản gốc ngay (đã xem lại, cắt đúng) — giải phóng dung lượng
    if (sub === "backup" && method === "DELETE") {
      const hq = await d.prepare("SELECT id FROM videos WHERE hq_of = ? AND status = 'ready'").bind(id).first();
      const n = await purgeBackups(d, env, { ids: hq ? [id, hq.id] : [id] });
      mediaVideo.clear();
      return json({ ok: true, removed: n });
    }
    // Lưu phụ đề AI (trang quản trị ghép từ các đoạn đã chép lời): { cues: [{ s, e, t }], lang }
    if (sub === "aisub" && method === "PUT") {
      const b = await readJson(request);
      const cues = (Array.isArray(b.cues) ? b.cues : []).filter((c) => Number.isFinite(c?.s) && Number.isFinite(c?.e) && typeof c.t === "string" && c.t.trim())
        .map((c) => ({ s: c.s, e: Math.max(c.e, c.s + 0.5), t: c.t.trim().slice(0, 300) })).sort((a, b2) => a.s - b2.s);
      if (!cues.length) throw new HttpError(400, "Không nghe được lời thoại nào trong phim");
      const vtt = ai.toVtt(cues);
      // Lời gốc (tiếng nước ngoài) cùng mốc giờ — cho chế độ học ngoại ngữ (phụ đề song ngữ)
      const raw = (Array.isArray(b.cues) ? b.cues : []).filter((c) => Number.isFinite(c?.s) && Number.isFinite(c?.e) && typeof c.src === "string" && c.src.trim())
        .map((c) => ({ s: c.s, e: Math.max(c.e, c.s + 0.5), t: c.src.trim().slice(0, 300) })).sort((a, b2) => a.s - b2.s);
      const srcVtt = raw.length >= cues.length / 2 ? ai.toVtt(raw) : null;
      if (vtt.length + (srcVtt?.length || 0) > 2_500_000) throw new HttpError(413, "Phụ đề quá lớn");
      await touch("UPDATE videos SET ai_sub = ?, ai_src = ?, ai_lang = ?, updated = ? WHERE id = ?", vtt, srcVtt, String(b.lang || "").slice(0, 20) || null);
      // Phim chưa có phụ đề: dùng luôn bản studio làm phụ đề chính cho mọi người xem (không chỉ ChillX)
      if (b.primary === true) await d.prepare("UPDATE videos SET subtitle = ? WHERE id = ? AND (subtitle IS NULL OR ? = 1)").bind(vtt, id, b.replaceSub === true ? 1 : 0).run();
      return json({ ok: true, cues: cues.length });
    }
    if (sub === "aisub" && method === "DELETE") {
      await touch("UPDATE videos SET ai_sub = NULL, ai_src = NULL, ai_lang = NULL, updated = ? WHERE id = ?");
      return json({ ok: true });
    }
  }
  throw new HttpError(404, "Không tìm thấy");
}

// ---------- Phát phim ----------
// Phát phim nhanh hơn: trình duyệt gửi nhiều yêu cầu tải từng đoạn (Range) khi bắt đầu xem / tua.
// Ghi nhớ ngắn hạn trong Worker: phiên đăng nhập (60 giây), thông tin file phim (2 phút), nguồn lưu (5 phút)
// để mỗi đoạn không phải tra cơ sở dữ liệu lại.
const memo = (ttl, max = 500) => {
  const m = new Map();
  return {
    get(k) { const e = m.get(k); if (e && e.exp > Date.now()) return e.v; m.delete(k); return undefined; },
    set(k, v) { if (m.size >= max) m.clear(); m.set(k, { v, exp: Date.now() + ttl }); return v; },
    clear() { m.clear(); },
  };
};
const mediaAuth = memo(15_000), mediaVideo = memo(120_000), mediaStorage = memo(300_000, 50), mediaChillx = memo(15_000), mediaNx = memo(120_000);

async function handleMedia(request, env, url) {
  // Video mẫu để thử phát trên Switch (app/test/*): phục vụ qua Worker để có tải từng đoạn (Range / 206) như phim thật
  const tm = /^\/media\/test\/([a-z0-9-]+\.(mp4|vtt))$/.exec(url.pathname);
  if (tm) {
    const res = await env.ASSETS.fetch(new Request(new URL(`/app/test/${tm[1]}`, url.origin)));
    if (!res.ok) return new Response("Không tìm thấy", { status: 404 });
    const buf = new Uint8Array(await res.arrayBuffer()), total = buf.length;
    const type = tm[2] === "vtt" ? "text/vtt; charset=utf-8" : "video/mp4";
    const r = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") || "");
    if (!r) return new Response(buf, { headers: { "content-type": type, "accept-ranges": "bytes", "content-length": String(total) } });
    let a = r[1] === "" ? Math.max(0, total - Number(r[2])) : Number(r[1]), b = r[1] !== "" && r[2] ? Math.min(total - 1, Number(r[2])) : total - 1;
    if (a >= total || a > b) return new Response(null, { status: 416, headers: { "content-range": `bytes */${total}` } });
    return new Response(buf.slice(a, b + 1), { status: 206, headers: { "content-type": type, "accept-ranges": "bytes",
      "content-range": `bytes ${a}-${b}/${total}`, "content-length": String(b - a + 1) } });
  }
  const isImage = /^\/media\/(series-poster|series-vposter|[a-z0-9]{12}\/(thumb|vposter)\.jpg)$/.test(url.pathname);
  const ck = request.headers.get("cookie") || "";
  let authed = !!(ck && mediaAuth.get(ck));
  if (!authed) { authed = await isAuthed(request, env); if (authed && ck) mediaAuth.set(ck, true); }
  // Ứng dụng Android: vé phát (pt) thay cho cookie đăng nhập
  const pm = !authed && /^\/media\/([a-z0-9]{12})\/(?:video|thumb\.jpg|sub\.vtt)$/.exec(url.pathname);
  if (pm && url.searchParams.get("pt")) authed = !!(await checkTicket(env, await db(env), pm[1], url.searchParams.get("pt")));
  if (!authed && !(isImage && (await publicCatalogOn(env)))) throw new HttpError(401, "Cần đăng nhập");
  // Ảnh bìa / poster: link có ?v=<lần sửa> → nội dung không bao giờ đổi. Lưu đệm ở trạm Cloudflare (sau khi đã kiểm tra đăng nhập)
  // → lần sau không đọc cơ sở dữ liệu; trình duyệt giữ 1 năm. Chỉ đọc đúng cột ảnh (trước đây đọc cả dòng phim kèm phụ đề)
  if (isImage && url.searchParams.get("s") === "1") return smallImage(env, url);
  if (isImage) return cachedImage(url, () => imageResponse(env, url));
  const m = url.pathname.match(/^\/media\/([a-z0-9]{12})\/(video|enc|thumb\.jpg|vposter\.jpg|sub\.vtt|ai\.vtt|src\.vtt)$/);
  if (!m) throw new HttpError(404, "Không tìm thấy");
  return mediaRest(request, env, url, m);
}
const IMG_KEEP = "private, max-age=31536000, immutable";
// Ảnh nhỏ (?s=1): thẻ phim chỉ rộng vài trăm điểm ảnh → ảnh 480px nhẹ hơn ảnh gốc 1280px nhiều lần. Chưa có bản nhỏ → trả ảnh gốc
// (không lưu đệm lâu, để khi có bản nhỏ thì dùng ngay)
const smallKey = (url) => `${url.pathname}|${url.searchParams.get("name") || ""}|${url.searchParams.get("v") || ""}`;
async function smallImage(env, url) {
  const full = new URL(url); full.searchParams.delete("s");
  if (!url.searchParams.has("v")) return cachedImage(full, () => imageResponse(env, full));
  const ck = typeof caches !== "undefined" ? new Request(`${url.origin}${url.pathname}?${new URLSearchParams([...url.searchParams].filter(([k]) => k !== "pt"))}`) : null;
  if (ck) {
    const hit = await caches.default.match(ck).catch(() => null);
    if (hit) return new Response(hit.body, { headers: { "content-type": "image/jpeg", "cache-control": IMG_KEEP, "x-cache": "HIT" } });
  }
  const row = await (await db(env)).prepare("SELECT img FROM img_small WHERE key = ?").bind(smallKey(url)).first();
  if (!row) {
    const res = await cachedImage(full, () => imageResponse(env, full));
    return new Response(res.body, { headers: { "content-type": res.headers.get("content-type") || "image/jpeg", "cache-control": "private, max-age=120", "x-small": "miss" } });
  }
  const body = new Uint8Array(row.img);
  if (ck) await caches.default.put(ck, new Response(body, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000" } })).catch(() => {});
  return new Response(body, { headers: { "content-type": "image/jpeg", "cache-control": IMG_KEEP } });
}
async function cachedImage(url, make) {
  const versioned = url.searchParams.has("v");
  const key = versioned && typeof caches !== "undefined" ? new Request(`${url.origin}${url.pathname}?${new URLSearchParams([...url.searchParams].filter(([k]) => k !== "pt"))}`) : null;
  if (key) {
    const hit = await caches.default.match(key).catch(() => null);
    if (hit) return new Response(hit.body, { headers: { "content-type": hit.headers.get("content-type") || "image/jpeg", "cache-control": IMG_KEEP, "x-cache": "HIT" } });
  }
  const res = await make();
  if (!versioned) return res;
  const body = await res.arrayBuffer(), type = res.headers.get("content-type") || "image/jpeg";
  if (key) await caches.default.put(key, new Response(body, { headers: { "content-type": type, "cache-control": "public, max-age=31536000" } })).catch(() => {});
  return new Response(body, { headers: { "content-type": type, "cache-control": IMG_KEEP } });
}
async function imageResponse(env, url) {
  const d = await db(env);
  if (url.pathname === "/media/series-poster" || url.pathname === "/media/series-vposter") {
    const col = url.pathname.endsWith("vposter") ? "poster_v" : "poster";
    const row = await d.prepare(`SELECT ${col} AS img FROM series WHERE name = ?`)
      .bind(String(url.searchParams.get("name") || "")).first();
    if (!row?.img) throw new HttpError(404, "Chưa có ảnh");
    return new Response(new Uint8Array(row.img), {
      headers: { "content-type": imageType(row.img), "cache-control": "private, max-age=86400" },
    });
  }
  const [, id, what] = url.pathname.match(/^\/media\/([a-z0-9]{12})\/(thumb|vposter)\.jpg$/);
  const col = what === "thumb" ? "thumb" : "poster_v";
  const row = await d.prepare(`SELECT ${col} AS img FROM videos WHERE id = ? AND status = 'ready'`).bind(id).first();
  if (!row) throw new HttpError(404, "Không tìm thấy phim");
  if (!row.img) throw new HttpError(404, what === "thumb" ? "Chưa có ảnh bìa" : "Chưa có poster");
  return new Response(new Uint8Array(row.img), { headers: { "content-type": imageType(row.img), "cache-control": "private, max-age=86400" } });
}
async function mediaRest(request, env, url, m) {
  const [, id, what] = m;
  const d = await db(env);
  if (what === "video") return streamVideo(request, env, d, id);
  if (what === "enc") return streamVideo(request, env, d, id, { enc: true });
  const v = await d.prepare("SELECT * FROM videos WHERE id = ? AND status = 'ready'").bind(id).first();
  if (!v) throw new HttpError(404, "Không tìm thấy phim");
  const cache = { "cache-control": "private, max-age=86400" };
  // Phụ đề phim 18+: phải mở khoá phụ đề (20.000 Coin) — không lưu đệm chung
  if (/\.vtt$/.test(what)) {
    const base = await adultBase(d, v);
    if (base) {
      const u = await auth.currentUser(request, env, d);
      if (adultBlocked(base, u)) throw new HttpError(404, "Không tìm thấy phim");
      if (!(await adultPaid(d, u, base, "sub"))) throw new HttpError(402, "Phụ đề phim 18+ cần mở khoá bằng Coin");
      cache["cache-control"] = "private, no-store";
    }
  }

  if (what === "ai.vtt") {
    if (!(await auth.currentUser(request, env, d))?.chillx) throw new HttpError(403, "Phụ đề AI dành cho tài khoản ChillX");
    if (!v.ai_sub) throw new HttpError(404, "Chưa có phụ đề AI");
    return new Response(v.ai_sub, { headers: { "content-type": "text/vtt; charset=utf-8", "cache-control": "private, max-age=3600" } });
  }
  if (what === "src.vtt") {
    if (!(await auth.currentUser(request, env, d))?.chillx) throw new HttpError(403, "Học ngoại ngữ qua phim dành cho tài khoản ChillX");
    if (!v.ai_src) throw new HttpError(404, "Chưa có lời gốc");
    return new Response(v.ai_src, { headers: { "content-type": "text/vtt; charset=utf-8", "cache-control": "private, max-age=3600" } });
  }
  if (what === "sub.vtt") {
    if (!v.subtitle) throw new HttpError(404, "Chưa có phụ đề");
    return new Response(v.subtitle, { headers: { "content-type": "text/vtt; charset=utf-8", ...cache } });
  }
  throw new HttpError(404, "Không tìm thấy");
}

// Chống tải phim: file phim chỉ trả về cho trình phát của chính trang này. Trình duyệt hiện đại gắn nhãn Sec-Fetch-* cho mọi yêu cầu:
// thẻ <video> → dest "video"; mở link trong tab / tải về → "document" / không có nhãn (phần mềm tải như IDM). Công cụ của quản trị viên
// (nén, dò quảng cáo, phụ đề AI) đọc file bằng fetch → dest "empty" → chỉ quản trị viên. Không chặn được 100% (quay màn hình…) nhưng
// chặn được mở link trực tiếp, nhấn giữ → Tải video, trang khác nhúng phim và phần mềm bắt link tải.
// ---------- Mã hoá dữ liệu phim khi phát ----------
// Máy chủ mã hoá từng đoạn (AES-128-CTR, tua được tới bất kỳ byte nào); service worker của trang giải mã rồi đưa cho thẻ <video>.
// Khoá riêng cho từng phiên đăng nhập + từng phim: bắt được đường truyền (Cốc Cốc, IDM…) cũng chỉ có dữ liệu đã mã hoá.
const ENC_CHUNK = 4 * 1024 * 1024; // mỗi lần tối đa 4 MB (trang xin 2 MB)
let encSecret = null;
async function encSecretOf(env, d) {
  if (env.ENC_SECRET) return env.ENC_SECRET;
  if (encSecret) return encSecret;
  let v = await getSetting(d, "enc_secret");
  if (!v) {
    v = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await setSetting(d, "enc_secret", v);
    v = (await getSetting(d, "enc_secret")) || v; // hai yêu cầu tạo cùng lúc → dùng bản đã lưu
  }
  return (encSecret = v);
}
const sessionToken = (request) => {
  for (const part of (request.headers.get("cookie") || "").split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === auth.SESSION_COOKIE) return part.slice(i + 1);
  }
  return "";
};
async function encKeyOf(env, d, request, id) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(await encSecretOf(env, d)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${sessionToken(request)}|${id}`)));
  const tag = [...mac.slice(24, 28)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return { raw: mac.slice(0, 16), nonce: mac.slice(16, 24), tag };
}
const counterAt = (nonce, offset) => {
  const c = new Uint8Array(16);
  c.set(nonce, 0);
  new DataView(c.buffer).setBigUint64(8, BigInt(Math.floor(offset / 16)));
  return c;
};
// Mã hoá AES-CTR theo luồng: gom tới ~64 KB (bội số của 16 byte) rồi mã hoá với bộ đếm đúng vị trí byte trong file
function ctrStream(key, nonce, offset) {
  let buf = new Uint8Array(0), pos = offset;
  const run = async (data, ctl) => {
    ctl.enqueue(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CTR", counter: counterAt(nonce, pos), length: 64 }, key, data)));
    pos += data.length;
  };
  return new TransformStream({
    async transform(chunk, ctl) {
      const next = new Uint8Array(buf.length + chunk.length);
      next.set(buf); next.set(chunk, buf.length); buf = next;
      if (buf.length < 65536) return;
      const n = buf.length - (buf.length % 16);
      await run(buf.subarray(0, n), ctl);
      buf = buf.slice(n);
    },
    async flush(ctl) { if (buf.length) await run(buf, ctl); },
  });
}
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const hasCookie = (request, name, value) => (request.headers.get("cookie") || "").split(/;\s*/).includes(`${name}=${value}`);

// Nhận ra trình duyệt / phần mềm tải từ User-Agent (để ghi nhật ký chặn tải)
const CLIENTS = [[/coc_coc_browser|CocCoc/i, "Cốc Cốc"], [/Internet Download Manager|\bIDM\b/i, "IDM"], [/\bADM\b|Advanced Download/i, "ADM"],
  [/\b1DM\b/i, "1DM"], [/curl|wget|python|aria2|okhttp|Go-http|libcurl|yt-dlp|youtube-dl|ffmpeg|Lavf|Java\//i, "Phần mềm tải"],
  [/Edg\//, "Edge"], [/OPR\/|Opera/, "Opera"], [/Firefox|FxiOS/, "Firefox"], [/SamsungBrowser/, "Samsung Internet"], [/CriOS|Chrome/, "Chrome"], [/Safari/, "Safari"]];
const clientOf = (ua) => CLIENTS.find(([re]) => re.test(ua))?.[1] || "Không rõ";

// Chống tải phim: file phim chỉ trả về cho thẻ <video> của chính trang này. Trình duyệt gắn nhãn Sec-Fetch-* cho mọi yêu cầu:
// thẻ video → dest "video", mode "no-cors", có Referer là trang của mình. Mở link trong tab → "document"; bộ tải của Cốc Cốc (Savior),
// IDM, ADM… gửi lại link với nhãn khác / không nhãn / không Referer → chặn. Công cụ của quản trị viên (nén, dò quảng cáo, phụ đề AI)
// đọc bằng fetch có gắn x-fimll-tool → chỉ tài khoản quản trị viên. Không chặn được quay màn hình.
async function guardDownload(request, env, d, id) {
  const h = (k) => request.headers.get(k) || "";
  const dest = h("sec-fetch-dest"), site = h("sec-fetch-site"), mode = h("sec-fetch-mode"), ua = h("user-agent"), ref = h("referer");
  const origin = new URL(request.url).origin + "/";
  const fromPage = ref.startsWith(origin);
  let reason = null;
  if (site === "cross-site" || site === "same-site") reason = "Trang khác nhúng phim";
  else if (dest === "video" || dest === "audio") {
    // Máy này đang phát phim mã hoá (service worker giải mã) → không còn lý do lấy file thô: ai lấy là bộ tải
    if (hasCookie(request, "fimll_enc", "1")) reason = "Lấy file thô khi phim đang mã hoá";
    else if (mode && mode !== "no-cors") reason = "Giả làm trình phát (sai chế độ yêu cầu)";
    else if (!fromPage) reason = "Gửi lại link phim ngoài trang";
    else return;
  } else if (dest === "empty") {
    if (h("x-fimll-tool") === "1" && fromPage && (await auth.currentUser(request, env, d))?.role === "admin") return;
    reason = "Tải bằng lệnh / bộ tải của trình duyệt";
  } else if (dest === "document" || dest === "iframe") reason = "Mở link phim trực tiếp";
  else if (dest) reason = `Yêu cầu lạ (${dest.slice(0, 20)})`;
  else {
    // Không có nhãn Sec-Fetch: Safari cũ (trước iOS 16.4) vẫn cho phát nếu yêu cầu đến từ chính trang; còn lại (phần mềm tải) chặn
    const oldSafari = /AppleWebKit/.test(ua) && /Safari|Mobile\//.test(ua) && !/Chrome|CriOS|Chromium|Edg|Firefox|FxiOS|OPR|coc_coc/i.test(ua);
    if (oldSafari && fromPage) return;
    reason = "Phần mềm tải (không có nhãn trình duyệt)";
  }
  // Ghi nhật ký (gộp các lần thử lặp lại trong 10 phút) để quản trị viên xem ở Cài đặt
  try {
    const u = await auth.currentUser(request, env, d).catch(() => null);
    const now = Date.now(), client = clientOf(ua);
    const key = `${u?.id || "-"}|${id}|${client}|${reason}|${Math.floor(now / 600_000)}`;
    await d.batch([
      d.prepare(`INSERT INTO dl_blocks (key, at, user_id, username, video, client, reason, n) VALUES (?, ?, ?, ?, ?, ?, ?, 1)
        ON CONFLICT(key) DO UPDATE SET n = n + 1, at = excluded.at`).bind(key, now, u?.id || null, u?.username || null, id, client, reason),
      d.prepare("DELETE FROM dl_blocks WHERE at < ?").bind(now - 30 * 86_400_000),
    ]);
  } catch (e) { console.warn("dl_blocks", e?.message); }
  if (dest === "document" || dest === "iframe") {
    return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Net & Chill</title>
      <body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#141414;color:#eee;font:16px system-ui,sans-serif;text-align:center;padding:24px">
      <div><h1 style="font-size:1.3rem">Không tải phim về được</h1><p style="color:#aaa">Phim chỉ xem được trong trình phát của Net & Chill.</p>
      <a href="/" style="display:inline-block;margin-top:10px;padding:10px 22px;border-radius:6px;background:#e50914;color:#fff;text-decoration:none;font-weight:700">Mở Net & Chill</a></div>`,
      { status: 403, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  }
  throw new HttpError(403, reason === "Trang khác nhúng phim" ? "Không được phát phim của Net & Chill trên trang khác" : "Không tải phim về được — hãy xem trong trình phát của Net & Chill");
}

// Ứng dụng Android (trình phát gốc, không WebView): vé phát ký HMAC gắn với phim + tài khoản + hạn dùng (6 giờ).
// Kho S3 (B2, R2 qua S3, Wasabi…) → link có chữ ký phát THẲNG từ kho; kho khác → link qua Worker kèm vé này.
const APP_TTL = 6 * 3_600_000;
async function playSig(env, d, payload) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(await encSecretOf(env, d)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("play|" + payload)))].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function playTicket(env, d, id, user) {
  const p = `${id}.${user.id}.${Date.now() + APP_TTL}.${user.chillx ? 1 : 0}`;
  return `${p.slice(id.length + 1)}.${await playSig(env, d, p)}`;
}
async function checkTicket(env, d, id, t) {
  const m = /^([a-z0-9_-]{1,40})\.(\d{13})\.([01])\.([a-f0-9]{32})$/.exec(String(t || ""));
  if (!m || Number(m[2]) < Date.now()) return null;
  return auth.timingSafeEqual(m[4], await playSig(env, d, `${id}.${m[1]}.${m[2]}.${m[3]}`)) ? { user: m[1], chillx: m[3] === "1" } : null;
}

const PROBE_V = 4;   // tăng khi đổi cách kết luận → đọc lại

// "Faststart ảo" cho MP4 có mục lục (moov) ở cuối: máy chủ đọc moov, cộng lại vị trí dữ liệu, cất vào R2 (MEDIA) rồi khi phát
// ghép luồng [0, P) + moov' + [P, moovPos) + [moovPos + moovSize, total) — tổng dung lượng không đổi, file gốc giữ nguyên.
async function fsPlan(env, d, v, storage) {
  if (!env.MEDIA) return null;
  const key = `faststart/${v.id}-${v.updated || 0}.moov`;
  const head = await env.MEDIA.head(key);
  if (head?.customMetadata?.plan) return { key, ...JSON.parse(head.customMetadata.plan) };
  const prov = providerFor(storage.kind, env);
  const get = async (range) => {
    const r = await prov.serve(storage.config, v.ref, new Request("https://probe.invalid/", { headers: { range } }));
    if (!r.ok) throw new Error(`Nguồn lưu trả về lỗi ${r.status}`);
    const total = Number(/\/(\d+)$/.exec(r.headers.get("content-range") || "")?.[1] || r.headers.get("content-length") || 0);
    return { b: new Uint8Array(await r.arrayBuffer()), total };
  };
  const first = await get("bytes=0-65535");
  const boxes = probe.topBoxes(first.b, first.total);
  const mdat = boxes.find((b) => b.type === "mdat");
  if (!mdat || boxes.some((b) => b.type === "moov")) return null;            // moov đã ở đầu → không cần
  const moovPos = mdat.pos + mdat.size;
  const hdr = (await get(`bytes=${moovPos}-${moovPos + 15}`)).b;
  if (String.fromCharCode(...hdr.subarray(4, 8)) !== "moov") return null;
  let moovSize = ((hdr[0] << 24) >>> 0) + (hdr[1] << 16) + (hdr[2] << 8) + hdr[3];
  if (moovSize === 1) moovSize = (((hdr[8] << 24) >>> 0) + (hdr[9] << 16) + (hdr[10] << 8) + hdr[11]) * 4294967296 + ((hdr[12] << 24) >>> 0) + (hdr[13] << 16) + (hdr[14] << 8) + hdr[15];
  if (moovSize < 16 || moovSize > 64 * 1024 * 1024) return null;
  const moov = (await get(`bytes=${moovPos}-${moovPos + moovSize - 1}`)).b;
  if (moov.length !== moovSize || !probe.patchMoov(moov, moovSize)) return null;
  const plan = { P: mdat.pos, moovPos, moovSize, total: first.total };
  await env.MEDIA.put(key, moov, { customMetadata: { plan: JSON.stringify(plan) } });
  return { key, ...plan };
}
async function serveFaststart(request, env, v, storage, plan) {
  const { P, moovPos, moovSize, total, key } = plan;
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") || "");
  let a = 0, b = total - 1;
  if (m) {
    if (m[1] === "" && m[2]) { a = Math.max(0, total - Number(m[2])); }
    else { a = Number(m[1]); if (m[2]) b = Math.min(total - 1, Number(m[2])); }
    if (a >= total || a > b) return new Response(null, { status: 416, headers: { "content-range": `bytes */${total}` } });
  }
  // Các đoạn của luồng ảo: [đầu ảo, cuối ảo, nguồn, vị trí trong nguồn]
  const segs = [[0, P, "src", 0], [P, P + moovSize, "moov", 0], [P + moovSize, moovPos + moovSize, "src", P]];
  if (moovPos + moovSize < total) segs.push([moovPos + moovSize, total, "src", moovPos + moovSize]);
  const prov = providerFor(storage.kind, env);
  const parts = segs.filter(([s, e]) => e > a && s <= b).map(([s, e, src, off]) => {
    const from = Math.max(a, s) - s + off, to = Math.min(b + 1, e) - s + off - 1;
    return { src, from, to };
  });
  const open = async (p) => {
    const r = p.src === "moov"
      ? await env.MEDIA.get(key, { range: { offset: p.from, length: p.to - p.from + 1 } })
      : await prov.serve(storage.config, v.ref, new Request("https://fs.invalid/", { headers: { range: `bytes=${p.from}-${p.to}` } }));
    if (!r?.body || (r.status && !r.ok)) throw new HttpError(502, "Nguồn lưu trả về lỗi");
    return r.body;
  };
  const headers = new Headers({ "content-type": "video/mp4", "accept-ranges": "bytes", "content-length": String(b - a + 1),
    "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff", "content-disposition": "inline" });
  if (m) headers.set("content-range", `bytes ${a}-${b}/${total}`);
  const status = m ? 206 : 200;
  if (request.method === "HEAD") return new Response(null, { status, headers });
  // Một đoạn (phần lớn yêu cầu khi đang xem / tua): trả thẳng luồng của nguồn — không tốn CPU của Worker
  if (parts.length === 1) return new Response(await open(parts[0]), { status, headers });
  // Nhiều đoạn (lần đầu đọc từ byte 0): nối bằng pipeTo — trình chạy tự chuyển dữ liệu, không lặp từng mẩu bằng JavaScript
  // (gói miễn phí chỉ cho ~10 ms CPU mỗi yêu cầu; vòng lặp đọc/ghi bằng JS với phim dài sẽ bị cắt giữa chừng)
  const { readable, writable } = typeof FixedLengthStream === "function" ? new FixedLengthStream(b - a + 1) : new TransformStream();
  const first = await open(parts[0]);
  (async () => {
    try {
      await first.pipeTo(writable, { preventClose: true });
      for (const p of parts.slice(1)) await (await open(p)).pipeTo(writable, { preventClose: true });
      await writable.close();
    } catch (e) { await writable.abort(e).catch(() => {}); }
  })();
  return new Response(readable, { status, headers });
}

// Đọc định dạng file phim: 512 KB đầu (MKV / MP4 có moov ở đầu), không thấy thì 4 MB cuối (MP4 moov ở cuối). Nhớ kết quả theo lần sửa file.
async function probeVideo(env, d, v) {
  const hit = await d.prepare("SELECT updated, info FROM media_probe WHERE id = ?").bind(v.id).first();
  const cached = hit && hit.updated === v.updated ? JSON.parse(hit.info) : null;
  if (cached?.pv === PROBE_V) return cached;
  if (v.storage === "link") return null;
  const st = await loadStorage(d, v.storage);
  const prov = providerFor(st.kind, env);
  const get = async (range) => {
    const r = await prov.serve(st.config, v.ref, new Request("https://probe.invalid/", { headers: { range } }));
    if (!r.ok) throw new HttpError(502, `Nguồn lưu trả về lỗi ${r.status}`);
    const total = Number(/\/(\d+)$/.exec(r.headers.get("content-range") || "")?.[1] || r.headers.get("content-length") || 0);
    return { b: new Uint8Array(await r.arrayBuffer()), total };
  };
  const head = await get("bytes=0-524287");
  let info = probe.parseMedia(head.b);
  if (info.container === "mp4" && !info.moov && head.total > head.b.length) {
    // Mục lục ở cuối file: lấy đúng chỗ ngay sau hộp mdat (biết từ đầu file), không đoán 4 MB cuối; dò trên bản rút gọn (bỏ bảng chỉ mục lớn)
    const after = probe.topBoxes(head.b, head.total).find((x) => x.type === "?");
    const from = after && after.pos < head.total ? after.pos : Math.max(head.b.length, head.total - 4_194_304);
    const tail = await get(`bytes=${from}-${Math.min(head.total - 1, from + 4_194_303)}`);
    info = { ...info, ...probe.parseMedia(probe.compactMoov(tail.b)), container: "mp4", faststart: false };
  }
  const out = { ...probe.verdict(info), pv: PROBE_V };
  await d.prepare("INSERT INTO media_probe (id, updated, info) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET updated = excluded.updated, info = excluded.info")
    .bind(v.id, v.updated, JSON.stringify(out)).run();
  return out;
}

async function streamVideo(request, env, d, id, { enc = false } = {}) {
  // Chỉ lấy vài cột cần thiết (không kéo theo ảnh bìa / phụ đề) và nhớ ngắn hạn
  let v = mediaVideo.get(id);
  if (!v) {
    v = await d.prepare("SELECT id, title, series, storage, ref, url, type, hq_of, nx_of, vip, vip_until, adult, adult_x, adult_xprice, status, publish_at, updated FROM videos WHERE id = ? AND status IN ('ready', 'backup', 'nx')").bind(id).first();
    if (!v) throw new HttpError(404, "Không tìm thấy phim");
    mediaVideo.set(id, v);
  }
  if (enc) {
    // Chỉ service worker của trang (gắn x-fimll-sw) được lấy dữ liệu mã hoá; mỗi lần một đoạn có giới hạn, bắt đầu ở bội số của 16 byte
    if (request.headers.get("x-fimll-sw") !== "1" || /cross-site|same-site/.test(request.headers.get("sec-fetch-site") || "")) throw new HttpError(403, "Không được");
    if (v.storage === "link") throw new HttpError(409, "Phim liên kết ngoài không mã hoá được");
    const m = /^bytes=(\d+)-(\d+)$/.exec(request.headers.get("range") || "");
    if (!m || Number(m[1]) % 16 || Number(m[2]) < Number(m[1]) || Number(m[2]) - Number(m[1]) >= ENC_CHUNK) throw new HttpError(400, "Đoạn dữ liệu không hợp lệ");
  }
  const ticket = !enc && await checkTicket(env, d, id, new URL(request.url).searchParams.get("pt"));
  if (!enc && !ticket && env.ALLOW_DOWNLOAD !== "1" && v.storage !== "link") { const page = await guardDownload(request, env, d, id); if (page) return page; }
  if (unreleased(v) && (await auth.currentUser(request, env, d))?.role !== "admin") throw new HttpError(403, "Phim chưa tới giờ công chiếu");
  // Bản gốc trước khi cắt quảng cáo: chỉ quản trị viên xem lại được
  if (v.status === "backup" && (await auth.currentUser(request, env, d))?.role !== "admin") throw new HttpError(403, "Chỉ quản trị viên xem được bản gốc");
  // Chỉ quản trị viên (link chia sẻ có vé riêng thì vẫn xem được)
  if (adminOnly(v) && !ticket && (await auth.currentUser(request, env, d))?.role !== "admin") throw new HttpError(404, "Không tìm thấy phim");
  // Phim 18+ (cả bản 4K / 720p của nó): chỉ tài khoản được cấp quyền; phim độc quyền phải mở khoá / ChillX / VIP 18+
  // (link chia sẻ của quản trị có vé riêng thì vẫn xem được)
  if (!ticket && (v.adult || v.hq_of || v.nx_of)) {
    const ck = "a:" + v.id + ":" + (request.headers.get("cookie") || "");
    let ok = mediaChillx.get(ck);
    if (ok === undefined) {
      const base = await adultBase(d, v);
      if (!base) ok = 1;
      else {
        const u = await auth.currentUser(request, env, d);
        ok = adultBlocked(base, u) ? 0 : (await adultPaid(d, u, base, "watch")) ? 1 : 2;
      }
      mediaChillx.set(ck, ok);
    }
    if (!ok) throw new HttpError(404, "Không tìm thấy phim");
    if (ok === 2) throw new HttpError(402, "Phim độc quyền Góc 18+ — mở khoá trong trang phim");
  }
  // Bản 4K và phim độc quyền / xem trước: chỉ tài khoản ChillX còn hạn
  const vipNow = v.vip && (!v.vip_until || v.vip_until > Date.now());
  if ((v.hq_of || vipNow) && !ticket?.chillx) {
    const ck = "x:" + (request.headers.get("cookie") || "");
    let ok = mediaChillx.get(ck);
    if (ok === undefined) ok = mediaChillx.set(ck, !!(await auth.currentUser(request, env, d))?.chillx);
    if (!ok) throw new HttpError(403, v.hq_of ? "Bản chất lượng cao chỉ dành cho tài khoản ChillX" : "Phim độc quyền ChillX");
  }
  // ?lite=1 (tiết kiệm dữ liệu 4G): có bản 720p thì phát bản đó — cùng id phim nên vé, khoá mã hoá, tiến độ xem giữ nguyên
  if (new URL(request.url).searchParams.get("lite") === "1" && v.status === "ready") {
    let nx = mediaNx.get(id);
    if (nx === undefined) nx = mediaNx.set(id, await d.prepare("SELECT storage, ref, url, type, updated FROM videos WHERE nx_of = ? AND status = 'nx' ORDER BY updated DESC LIMIT 1").bind(id).first() || null);
    if (nx) v = { ...v, storage: nx.storage, ref: nx.ref, url: nx.url, type: nx.type, updated: nx.updated };
  }
  if (v.storage === "link") return Response.redirect(v.url, 302); // phim liên kết ngoài: file không nằm ở đây, không chặn được
  const storage = mediaStorage.get(v.storage) || mediaStorage.set(v.storage, await loadStorage(d, v.storage));
  // ?fs=1 (trang Switch): MP4 mục lục ở cuối → ghép luồng có mục lục ở đầu
  if (!enc && new URL(request.url).searchParams.get("fs") === "1") {
    const plan = await fsPlan(env, d, v, storage).catch((e) => { console.warn("faststart", e?.message); return null; });
    if (plan) return serveFaststart(request, env, v, storage, plan);
  }
  const upstream = await providerFor(storage.kind, env).serve(storage.config, v.ref, request);
  if (upstream.status === 416) {
    return new Response(null, { status: 416, headers: { "content-range": upstream.headers.get("content-range") || "bytes */*" } });
  }
  if (!upstream.ok) throw new HttpError(upstream.status === 404 ? 404 : 502, `Nguồn lưu trả về lỗi ${upstream.status}`);
  if (enc) {
    const range = upstream.headers.get("content-range") || "";
    const start = Number(/bytes (\d+)-/.exec(range)?.[1] ?? 0);
    const key = await encKeyOf(env, d, request, id);
    const ck = await crypto.subtle.importKey("raw", key.raw, "AES-CTR", false, ["encrypt"]);
    // Mã hoá theo luồng (từng khối 64 KB): dữ liệu từ nguồn lưu về tới đâu gửi đi tới đó, không chờ đủ cả đoạn 2 MB
    return new Response(upstream.body.pipeThrough(ctrStream(ck, key.nonce, start)), { status: upstream.status, headers: {
      "content-type": "application/octet-stream", "content-range": range, "cache-control": "private, no-store",
      "x-key-tag": key.tag, "x-media-type": /^(video|audio)\//.test(v.type || "") ? v.type : "video/mp4", "x-content-type-options": "nosniff",
    } });
  }
  const headers = new Headers();
  for (const h of ["content-length", "content-range", "etag", "last-modified"]) {
    const val = upstream.headers.get(h);
    if (val) headers.set(h, val);
  }
  headers.set("content-type", /^(video|audio)\//.test(v.type || "") ? v.type : "video/mp4");
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", "private, max-age=3600");
  headers.set("x-content-type-options", "nosniff");
  headers.set("content-disposition", "inline");
  headers.set("vary", "Sec-Fetch-Dest, Sec-Fetch-Site");
  return new Response(request.method === "HEAD" ? null : upstream.body, { status: upstream.status, headers });
}

// ---------- Báo tập mới / phim mới cho người theo dõi (chạy mỗi 5 phút, và khi quản trị viên bấm) ----------
// Gom các phim đã sẵn sàng mà chưa báo (kể cả phim hẹn giờ vừa tới giờ công chiếu) theo bộ → 1 thông báo / bộ.
async function announce(env) {
  const d = await db(env);
  const now = Date.now();
  const rows = (await d.prepare(`SELECT id, title, series, episode, vip, adult FROM videos WHERE status = 'ready' AND announced = 0 AND hq_of IS NULL
      AND (publish_at IS NULL OR publish_at <= ?) ORDER BY series, episode LIMIT 200`).bind(now).all()).results;
  if (!rows.length) return { groups: 0, sent: 0 };
  // Phim "chỉ quản trị viên" không báo cho ai (vẫn đánh dấu đã xử lý)
  // Phim 18+ cũng không gửi thông báo đẩy (tránh hiện tên phim trên màn hình khoá)
  const hidden = rows.filter((r) => r.vip === 2 || r.adult);
  if (hidden.length) await d.batch(hidden.map((r) => d.prepare("UPDATE videos SET announced = 1 WHERE id = ?").bind(r.id)));
  rows.splice(0, rows.length, ...rows.filter((r) => r.vip !== 2 && !r.adult));
  if (!rows.length) return { groups: 0, sent: 0 };
  const groups = new Map();
  for (const r of rows) { const k = r.series ? "s:" + r.series.toLowerCase() : "v:" + r.id; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  const keys = await push.vapid(d, getSetting, setSetting);
  const subject = (await getSetting(d, "site_origin")) || "mailto:noreply@netchill.app";
  let sent = 0;
  for (const list of groups.values()) {
    const series = list[0].series;
    const first = list.reduce((a, b) => ((b.episode ?? 1e9) < (a.episode ?? 1e9) ? b : a));
    const title = series ? (list.length > 1 ? `${series}: ${list.length} tập mới` : `${series} · Tập ${first.episode ?? "?"} đã lên sóng`) : `Phim mới: ${first.title}`;
    await d.prepare("INSERT INTO announces (at, series, title, video, count) VALUES (?, ?, ?, ?, ?)").bind(now, series || null, title, first.id, list.length).run();
    const subs = (await d.prepare(`SELECT DISTINCT p.endpoint FROM push_subs p JOIN follows f ON f.user_id = p.user_id
        WHERE f.series = '*' OR f.series = ? OR (? IS NOT NULL AND LOWER(f.series) = LOWER(?))`).bind("v:" + first.id, series || null, series || null).all()).results;
    const dead = await push.sendAll(keys, subs, subject);
    for (const ep of dead) await d.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(ep).run();
    sent += subs.length - dead.length;
  }
  await d.batch(rows.map((r) => d.prepare("UPDATE videos SET announced = 1 WHERE id = ?").bind(r.id)));
  await d.prepare("DELETE FROM announces WHERE at < ?").bind(now - 30 * 86_400_000).run();
  return { groups: groups.size, sent };
}

// Proxy gọi Gemini từ Mỹ (locationHint "wnam" khi tạo lần đầu): chỉ chuyển tiếp yêu cầu tới generativelanguage.googleapis.com
import { DurableObject } from "cloudflare:workers";
// File tĩnh lớn hơn 25 MB (giới hạn mỗi file của Cloudflare, vd NetChill.nro có trình phát mpv ~30 MB): lưu thành nhiều phần
// <base>.0, <base>.1… (tools/app-version.py tự chia) rồi ghép liền khi tải — ứng dụng cũ vẫn tải đúng link /app/NetChill.nro
async function serveParts(request, env, url, base) {
  const parts = [];
  for (let i = 0; i < 8; i++) {
    const r = await env.ASSETS.fetch(new Request(new URL(`${base}.${i}`, url.origin)));
    if (!r.ok) { r.body?.cancel(); break; }
    parts.push(r);
  }
  if (!parts.length) return new Response("Không tìm thấy", { status: 404 });
  const lens = parts.map((r) => Number(r.headers.get("content-length") || 0)), total = lens.every(Boolean) ? lens.reduce((n, x) => n + x, 0) : 0;
  const name = url.pathname.split("/").pop();
  const headers = { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-cache",
    ...(total ? { "content-length": String(total) } : {}) };
  if (request.method === "HEAD") { for (const r of parts) r.body?.cancel(); return new Response(null, { headers }); }
  const { readable, writable } = total ? new FixedLengthStream(total) : new TransformStream();
  (async () => {
    try { for (const r of parts) await r.body.pipeTo(writable, { preventClose: true }); await writable.close(); }
    catch (e) { await writable.abort(e).catch(() => {}); }
  })();
  return new Response(readable, { headers });
}

export class GeminiProxy extends DurableObject {
  async fetch(request) {
    const u = new URL(request.url);
    if (u.hostname !== "generativelanguage.googleapis.com" && u.hostname !== "api.anthropic.com") return new Response("forbidden", { status: 403 });
    return fetch(request);
  }
}

// Tiết kiệm băng thông: danh sách phim / thư viện ứng dụng (vài trăm KB) chỉ tải lại khi có thay đổi.
// Máy khách gửi If-None-Match → không đổi thì trả 304 rỗng (trình duyệt, OkHttp của ứng dụng Android, trình duyệt Switch tự làm).
const ETAG_PATHS = /^\/api\/(videos|series|status|likes|reactions|public\/(catalog|videos|series))$/;
async function withEtag(request, res) {
  if (res.status !== 200 || !(res.headers.get("content-type") || "").includes("application/json")) return res;
  const body = await res.arrayBuffer();
  if (body.byteLength > 8 * 1024 * 1024) return new Response(body, res);
  const tag = `W/"${[...new Uint8Array(await crypto.subtle.digest("SHA-1", body))].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("")}"`;
  const headers = new Headers(res.headers);
  headers.set("etag", tag);
  headers.set("cache-control", "private, no-cache");  // lưu trên máy nhưng lần nào cũng hỏi lại máy chủ
  if ((request.headers.get("if-none-match") || "").split(/,\s*/).includes(tag)) {
    headers.delete("content-length"); headers.delete("content-type");
    return new Response(null, { status: 304, headers });
  }
  return new Response(body, { status: 200, headers });
}

export default {
  // Cron (wrangler.jsonc → triggers.crons): báo tập mới / phim tới giờ công chiếu
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(announce(env).catch((e) => console.warn("announce", e?.message)));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith("/api/")) {
        const res = await handleApi(request, env, url);
        return request.method === "GET" && ETAG_PATHS.test(url.pathname) ? await withEtag(request, res) : res;
      }
      if (url.pathname.startsWith("/media/")) return await handleMedia(request, env, url);
      if (url.pathname === "/app/NetChill.nro") return await serveParts(request, env, url, "/app/nro/NetChill.nro");
      return env.ASSETS.fetch(request);
    } catch (e) {
      if (e instanceof HttpError) return e.quota ? json({ error: e.message, quota: true }, e.status) : err(e.status, e.message);
      return err(500, "Lỗi máy chủ: " + (e?.message || e));
    }
  },
};
