// ChillX AI (Workers AI, binding AI): phụ đề tiếng Việt tự động + "Nãy giờ có gì?" (tóm tắt đoạn vừa xem, không tiết lộ phần sau).
// Phụ đề: trình duyệt quản trị viên tách tiếng phim thành từng đoạn ~30 giây (WAV 16 kHz) → Whisper chép lời → dịch sang tiếng Việt.
const WHISPER = "@cf/openai/whisper-large-v3-turbo";
const LLMS = ["@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"];
const M2M = "@cf/meta/m2m100-1.2b";

const httpErr = (status, message) => Object.assign(new Error(message), { status });
const needAi = (env) => { if (!env.AI?.run) throw httpErr(503, "Chưa bật Workers AI (binding AI trong wrangler.jsonc)"); };

// Câu Whisper hay "bịa" ra ở đoạn không có lời (nhạc nền, im lặng)
const JUNK = /(subscribe|đăng ký kênh|đăng kí kênh|cảm ơn các bạn đã (theo dõi|xem)|hẹn gặp lại các bạn|thank(s| you) for watching|subtitles? by|ghiền mì gõ|amara\.org|字幕|請不吝點贊|ご視聴ありがとう)/i;

const fmt = (t) => {
  const ms = Math.max(0, Math.round(t * 1000));
  const h = Math.floor(ms / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000), s = Math.floor((ms % 60_000) / 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`;
};
export const toVtt = (cues) => "WEBVTT\n\n" + cues.map((c) => `${fmt(c.s)} --> ${fmt(c.e)}\n${c.t}`).join("\n\n") + "\n";

// Đọc phụ đề VTT / SRT → [{ s, e, t }]
export function parseCues(text) {
  const out = [];
  const time = (x) => { const p = x.trim().replace(",", ".").split(":").map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };
  for (const block of String(text || "").replace(/\r/g, "").split(/\n{2,}/)) {
    const lines = block.split("\n");
    const i = lines.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const [a, b] = lines[i].split("-->");
    const t = lines.slice(i + 1).join(" ").replace(/<[^>]+>/g, "").trim();
    const s = time(a), e = time(b.split(/\s/).filter(Boolean)[0] || a);
    if (t && Number.isFinite(s)) out.push({ s, e: Number.isFinite(e) ? e : s + 2, t });
  }
  return out;
}

async function llm(env, messages, { max = 1200, json = false } = {}) {
  let last;
  for (const model of LLMS) {
    try {
      const r = await env.AI.run(model, { messages, max_tokens: max, temperature: 0.2, ...(json ? { response_format: { type: "json_object" } } : {}) });
      const out = r?.response ?? r?.result?.response ?? r;
      if (out && typeof out === "object") return out;
      const text = String(out ?? "").trim();
      if (text) return text;
    } catch (e) { last = e; console.warn("ai", model, e?.message); }
  }
  throw httpErr(503, "AI đang bận, thử lại sau ít phút" + (last?.message ? ` (${last.message.slice(0, 80)})` : ""));
}

// Dịch một nhóm câu thoại sang tiếng Việt, giữ đúng số dòng
async function translate(env, lines, { from, title, context }) {
  if (!lines.length) return [];
  const sys = `Bạn là biên dịch viên phụ đề phim chuyên nghiệp. Dịch từng câu thoại sang tiếng Việt tự nhiên, ngắn gọn như phụ đề rạp, đúng ngữ cảnh,
xưng hô phù hợp (anh/em, cậu/tớ, ông/cháu…), giữ nguyên tên riêng. Không thêm giải thích. Trả về JSON dạng {"lines": ["…", "…"]} với ĐÚNG ${lines.length} phần tử, cùng thứ tự.`;
  const user = `Phim: ${title || "không rõ"}${context?.length ? `\nCâu thoại ngay trước (chỉ để hiểu ngữ cảnh, không dịch):\n${context.join("\n")}` : ""}
Dịch ${lines.length} câu sau:\n${JSON.stringify(lines)}`;
  try {
    const out = await llm(env, [{ role: "system", content: sys }, { role: "user", content: user }], { max: 200 + lines.join(" ").length * 3, json: true });
    const j = typeof out === "object" ? out : JSON.parse(String(out).match(/\{[\s\S]*\}/)?.[0] || "{}");
    const arr = Array.isArray(j) ? j : j.lines;
    if (Array.isArray(arr) && arr.length === lines.length && arr.every((x) => typeof x === "string" && x.trim())) return arr.map((x) => x.trim());
  } catch (e) { console.warn("translate", e?.message); }
  // Dự phòng: dịch máy từng câu
  const src = from && from.length === 2 ? from : "en";
  return Promise.all(lines.map((t) => env.AI.run(M2M, { text: t, source_lang: src, target_lang: "vi" })
    .then((r) => r?.translated_text || t).catch(() => t)));
}

// Chép lời một đoạn tiếng (base64 WAV), dịch nếu không phải tiếng Việt. start: giây bắt đầu của đoạn trong phim.
export async function transcribeChunk(env, { audio, start = 0, lang, title, context }) {
  needAi(env);
  if (typeof audio !== "string" || audio.length < 1000) throw httpErr(400, "Thiếu dữ liệu âm thanh");
  if (audio.length > 4_000_000) throw httpErr(413, "Đoạn âm thanh quá dài");
  const r = await env.AI.run(WHISPER, { audio, task: "transcribe", vad_filter: true, ...(lang ? { language: lang } : {}) })
    .catch((e) => { throw httpErr(503, "Không nhận diện được giọng nói lúc này: " + (e?.message || "").slice(0, 80)); });
  const detected = r?.transcription_info?.language || lang || "";
  const segs = (r?.segments || [])
    .filter((x) => x.text?.trim() && !JUNK.test(x.text) && !(x.no_speech_prob > 0.6 && x.avg_logprob < -0.8) && !(x.compression_ratio > 2.6))
    .map((x) => ({ s: start + Number(x.start || 0), e: start + Number(x.end || x.start || 0), t: x.text.trim().replace(/\s+/g, " ") }));
  // Câu quá dài → chia đôi theo thời gian cho dễ đọc
  const cues = [];
  for (const c of segs) {
    if (c.e - c.s > 7 && c.t.length > 80) {
      const words = c.t.split(" "), half = Math.ceil(words.length / 2), mid = c.s + (c.e - c.s) / 2;
      cues.push({ s: c.s, e: mid, t: words.slice(0, half).join(" ") }, { s: mid, e: c.e, t: words.slice(half).join(" ") });
    } else cues.push({ ...c, e: Math.max(c.e, c.s + 0.8) });
  }
  const vi = detected === "vi" || detected === "vietnamese";
  if (!vi && cues.length) {
    const tr = await translate(env, cues.map((c) => c.t), { from: detected, title, context });
    cues.forEach((c, i) => { c.src = c.t; c.t = tr[i] || c.t; });
  }
  return { lang: detected, cues };
}

// "Nãy giờ có gì?": tóm tắt lời thoại trong một khoảng, chỉ dựa trên phần đã xem
export async function recap(env, { cues, title, episode, kind, minutes, description }) {
  needAi(env);
  let text = cues.map((c) => `[${Math.floor(c.s / 60)}:${String(Math.floor(c.s % 60)).padStart(2, "0")}] ${c.t}`).join("\n");
  if (text.length > 24_000) text = text.slice(-24_000); // giữ phần gần nhất
  const what = kind === "prev" ? "toàn bộ tập trước" : kind === "all" ? "từ đầu tới chỗ đang xem" : `${minutes} phút vừa qua`;
  const sys = `Bạn là trợ lý xem phim của Net & Chill. Người xem bị lỡ một đoạn và muốn biết chuyện gì đã xảy ra (${what}).
Dựa DUY NHẤT vào lời thoại được cung cấp, tóm tắt bằng tiếng Việt: 3–6 gạch đầu dòng ngắn, rõ ai làm gì, mâu thuẫn / bí ẩn đang mở.
TUYỆT ĐỐI không đoán hay tiết lộ điều xảy ra sau đoạn này, không bịa chi tiết không có trong lời thoại. Nếu lời thoại quá ít, nói ngắn gọn điều nghe được.
Không chào hỏi, không mở đầu kiểu "Dưới đây là". Mỗi gạch đầu dòng bắt đầu bằng "• ".`;
  const user = `Phim: ${title}${episode ? ` — tập ${episode}` : ""}${description ? `\nGiới thiệu chung (không phải nội dung tập): ${description.slice(0, 400)}` : ""}
Lời thoại (${what}):\n${text}`;
  const out = await llm(env, [{ role: "system", content: sys }, { role: "user", content: user }], { max: 700 });
  return String(typeof out === "object" ? out.response || JSON.stringify(out) : out).trim();
}

// Dò quảng cáo: AI xem ảnh lưới (tối đa 9 khung hình đánh số 1–9) → khung nào là quảng cáo bị chèn vào phim
const VISION = ["@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/google/gemma-3-12b-it"];
const AD_PROMPT = (n) => `Ảnh này ghép ${n} khung hình cắt từ MỘT bộ phim, mỗi ô có số thứ tự màu vàng ở góc trên bên trái (1–${n}, đọc từ trái sang phải, trên xuống dưới).
Có kẻ đã chèn QUẢNG CÁO vào phim (thường là web cờ bạc / cá cược / nhà cái / casino / game bài / xổ số / slot). Hãy chỉ ra ô nào là quảng cáo.
CHỈ đánh dấu một ô khi ĐỌC ĐƯỢC chữ quảng cáo rõ ràng trên hình: tên miền / tên web (vd ABC88.COM), tên nhà cái, "nạp tiền", "tặng 100%",
"khuyến mãi", "đăng ký nhận", "hoàn trả", số điện thoại / Telegram / Zalo, hoặc logo casino / bàn bài / slot / thẻ cược rõ ràng.
- kind "gambling": cả khung hình là quảng cáo cờ bạc / cá cược / casino / nhà cái.
- kind "ad": cả khung hình là quảng cáo khác (không phải cảnh phim).
- kind "overlay": vẫn là cảnh phim nhưng có băng rôn / chữ quảng cáo cờ bạc đè lên.
TUYỆT ĐỐI KHÔNG tính: cảnh phim bình thường (kể cả cảnh tối, mờ, nhoè, chuyển cảnh, cận cảnh đồ vật, văn phòng, đường phố có biển hiệu),
phụ đề phim, logo nhà đài / hãng phim / web phim nhỏ ở góc, chữ tiêu đề / giới thiệu phim, màn hình đen. Không chắc thì KHÔNG đánh dấu.
Chỉ trả về JSON: {"ads":[{"tile":<số ô>,"kind":"gambling|ad|overlay","text":"<chữ quảng cáo đọc được trên hình, nguyên văn>","confidence":<0-1>}]} — không có thì {"ads":[]}.`;

const VERIFY_PROMPT = `Ảnh này ghép vài khung hình liên tiếp lấy từ CÙNG MỘT ĐOẠN của một bộ phim. Đoạn này có phải QUẢNG CÁO bị chèn vào phim không
(web cờ bạc / cá cược / nhà cái / casino / game bài / quảng cáo sản phẩm khác)? Chỉ trả lời "có" khi đọc được chữ quảng cáo rõ ràng (tên miền, tên nhà cái,
khuyến mãi, nạp tiền, số điện thoại / Telegram…) hoặc thấy rõ giao diện casino / bàn cược. Cảnh phim tối, mờ, chuyển cảnh, cảnh đời thường → "không".
Chỉ trả về JSON: {"ad":true|false,"kind":"gambling|ad","text":"<chữ quảng cáo đọc được, nguyên văn>","confidence":<0-1>}`;

// Chữ "quảng cáo" AI đưa ra phải là chữ đọc được thật (có chữ / số), không phải mô tả chung chung
const realText = (t) => { const x = String(t || "").trim(); return x.length >= 3 && /[a-z0-9]/i.test(x) && !/^(quảng cáo|ad|advertisement|không rõ|n\/a|none|unknown)$/i.test(x); };

async function vision(env, prompt, image, max = 400) {
  let last;
  for (const model of VISION) {
    try {
      const r = await env.AI.run(model, {
        messages: [{ role: "user", content: [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: "data:image/jpeg;base64," + image } }] }],
        max_tokens: max, temperature: 0,
      });
      const out = r?.response ?? r?.result?.response ?? r;
      const j = out && typeof out === "object" ? out : JSON.parse(String(out ?? "").match(/\{[\s\S]*\}/)?.[0] || "null");
      if (j && typeof j === "object") return j;
    } catch (e) { last = e; console.warn("vision", model, e?.message); }
  }
  throw httpErr(503, "AI chưa xem được ảnh lúc này, thử lại sau" + (last?.message ? ` (${last.message.slice(0, 60)})` : ""));
}
const checkImage = (image) => { if (typeof image !== "string" || image.length < 1000 || image.length > 2_000_000) throw httpErr(400, "Ảnh không hợp lệ"); };

export async function adScan(env, { image, count }) {
  needAi(env);
  checkImage(image);
  const n = Math.max(1, Math.min(9, Math.round(Number(count) || 9)));
  const j = await vision(env, AD_PROMPT(n), image);
  const ads = (Array.isArray(j.ads) ? j.ads : [])
    .map((a) => ({ tile: Math.round(Number(a.tile)), kind: ["gambling", "ad", "overlay"].includes(a.kind) ? a.kind : "ad",
      text: String(a.text || "").slice(0, 80), confidence: Math.max(0, Math.min(1, Number(a.confidence) || 0.5)) }))
    // Không đọc được chữ quảng cáo nào → bỏ (tránh nhận nhầm cảnh tối / mờ là quảng cáo)
    .filter((a) => a.tile >= 1 && a.tile <= n && realText(a.text) && a.confidence >= 0.5);
  return { ads };
}

// Kiểm tra lại một đoạn nghi là quảng cáo (ảnh lưới các khung trong đoạn, độ phân giải cao hơn)
export async function adVerify(env, { image }) {
  needAi(env);
  checkImage(image);
  const j = await vision(env, VERIFY_PROMPT, image, 200);
  const text = String(j.text || "").slice(0, 80);
  const confidence = Math.max(0, Math.min(1, Number(j.confidence) || 0.5));
  return { ad: j.ad === true && realText(text), kind: j.kind === "gambling" ? "gambling" : "ad", text, confidence };
}

// Cắt bỏ các đoạn [a, b] khỏi phụ đề và dời giờ các câu phía sau cho khớp phim đã cắt
export function cutVtt(text, cuts) {
  if (!text) return text;
  const cues = parseCues(text);
  const sorted = [...cuts].sort((x, y) => x[0] - y[0]);
  const map = (t) => { let n = t; for (const [a, b] of sorted) { if (t >= b) n -= b - a; else if (t > a) n -= t - a; } return Math.max(0, n); };
  const kept = cues.filter((c) => !sorted.some(([a, b]) => c.s >= a && c.e <= b)).map((c) => ({ s: map(c.s), e: map(c.e), t: c.t }))
    .filter((c) => c.e - c.s > 0.2);
  return kept.length ? toVtt(kept) : null;
}
