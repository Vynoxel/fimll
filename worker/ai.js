// ChillX AI (Workers AI, binding AI): phụ đề tiếng Việt tự động + "Nãy giờ có gì?" (tóm tắt đoạn vừa xem, không tiết lộ phần sau).
// Phụ đề: trình duyệt quản trị viên tách tiếng phim thành từng đoạn ~30 giây (WAV 16 kHz) → Whisper chép lời → dịch sang tiếng Việt.
const WHISPER = "@cf/openai/whisper-large-v3-turbo";
const LLMS = ["@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"];
const M2M = "@cf/meta/m2m100-1.2b";

const httpErr = (status, message) => Object.assign(new Error(message), { status });
const needAi = (env) => { if (!env.AI?.run) throw httpErr(503, "Chưa bật Workers AI (binding AI trong wrangler.jsonc)"); };
// Hết lượt Workers AI miễn phí trong ngày (lỗi 4006) → báo rõ một lần, trang dừng các việc dùng AI thay vì báo lỗi từng tập
const QUOTA_MSG = "Hết lượt AI miễn phí hôm nay (Workers AI: 10.000 neuron/ngày, làm mới lúc 7:00 sáng giờ Việt Nam). Bật gói Workers Paid để dùng thêm, hoặc thử lại ngày mai.";
const isQuota = (e) => /\b4006\b|daily free allocation|neurons/i.test(e?.message || "");
const quotaErr = () => Object.assign(httpErr(429, QUOTA_MSG), { quota: true });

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
    } catch (e) { if (isQuota(e)) throw quotaErr(); last = e; console.warn("ai", model, e?.message); }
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
    .catch((e) => { throw isQuota(e) ? quotaErr() : httpErr(503, "Không nhận diện được giọng nói lúc này: " + (e?.message || "").slice(0, 80)); });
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
// Mô hình xem ảnh: thử lần lượt (Gemma không dùng được với nhiều tài khoản → bỏ); Llama 3.2 Vision cần "đồng ý" giấy phép một lần
const VISION = ["@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/meta/llama-3.2-11b-vision-instruct", "@cf/mistralai/mistral-small-3.1-24b-instruct"];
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

// Đọc JSON từ câu trả lời của AI một cách dễ dãi: bỏ ```json, nháy đơn, dấu phẩy thừa, True/False…
export function looseJson(text) {
  if (text && typeof text === "object") return text;
  const t = String(text ?? "").replace(/```(?:json)?/gi, "").trim();
  const i = t.indexOf("{"), j = t.lastIndexOf("}");
  if (i < 0 || j <= i) return null;
  const body = t.slice(i, j + 1);
  for (const fix of [(x) => x, (x) => x.replace(/,\s*([}\]])/g, "$1").replace(/\bTrue\b/g, "true").replace(/\bFalse\b/g, "false").replace(/\bNone\b/g, "null"),
    (x) => x.replace(/'/g, '"').replace(/,\s*([}\]])/g, "$1")]) {
    try { const v = JSON.parse(fix(body)); if (v && typeof v === "object") return v; } catch {}
  }
  return null;
}
async function vision(env, prompt, image, max = 400) {
  const errs = [];
  for (const model of VISION) {
    const run = () => env.AI.run(model, {
      messages: [{ role: "user", content: [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: "data:image/jpeg;base64," + image } }] }],
      max_tokens: max, temperature: 0,
    });
    try {
      let r;
      try { r = await run(); } catch (e) {
        // Llama 3.2 Vision: phải gửi "agree" một lần để chấp nhận giấy phép của Meta
        if (!/agree/i.test(e?.message || "")) throw e;
        await env.AI.run(model, { prompt: "agree" }).catch(() => {});
        r = await run();
      }
      const out = r?.response ?? r?.result?.response ?? r;
      const j = looseJson(out);
      if (j) return j;
      const raw = String(out ?? "").trim();
      if (raw) return { _raw: raw }; // trả lời không phải JSON — để hàm gọi tự đọc
      errs.push(`${model.split("/").pop()}: trả lời rỗng`);
    } catch (e) {
      if (isQuota(e)) throw quotaErr(); // hết lượt chung cho cả tài khoản — thử mô hình khác cũng vô ích
      errs.push(`${model.split("/").pop()}: ${(e?.message || "lỗi").slice(0, 70)}`); console.warn("vision", model, e?.message);
    }
  }
  throw httpErr(503, "AI chưa xem được ảnh lúc này, thử lại sau (" + errs.join(" · ") + ")");
}
const checkImage = (image) => { if (typeof image !== "string" || image.length < 1000 || image.length > 2_000_000) throw httpErr(400, "Ảnh không hợp lệ"); };

export async function adScan(env, { image, count }) {
  needAi(env);
  checkImage(image);
  const n = Math.max(1, Math.min(9, Math.round(Number(count) || 9)));
  const j = await vision(env, AD_PROMPT(n), image);
  // Không phải JSON: tìm "tile": số trong câu trả lời; không có thì coi như không thấy quảng cáo
  if (j._raw) j.ads = [...j._raw.matchAll(/tile"?\s*[:=]\s*(\d+)[^}]*?text"?\s*[:=]\s*"([^"]{3,80})"/gi)].map((m) => ({ tile: m[1], kind: /gambl|cờ bạc|casino|cược/i.test(m[0]) ? "gambling" : "ad", text: m[2], confidence: 0.6 }));
  const ads = (Array.isArray(j) ? j : Array.isArray(j.ads) ? j.ads : j.tile != null ? [j] : [])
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
  if (j._raw) { j.ad = /"?ad"?\s*[:=]\s*true/i.test(j._raw); j.text = j._raw.match(/text"?\s*[:=]\s*"([^"]{3,80})"/i)?.[1] || ""; j.confidence = 0.6; }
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

// "Tối nay xem gì?": AI chọn 3 phim trong kho hợp với tâm trạng / yêu cầu của người xem
export async function pickMovies(env, { q, items }) {
  needAi(env);
  const list = items.slice(0, 220).map((x, i) => `#${i + 1} | ${x.title}${x.series ? " (phim bộ)" : ""} | ${x.genres || "?"} | ${x.year || "?"}${x.rating ? ` | ★${x.rating}` : ""}${x.desc ? ` | ${x.desc}` : ""}`).join("\n");
  const sys = `Bạn là trợ lý chọn phim của Net & Chill. Chỉ được chọn phim CÓ TRONG DANH SÁCH (theo số #). Chọn đúng 3 phim hợp nhất với yêu cầu,
khác nhau, mỗi phim kèm 1 câu lý do ngắn (tiếng Việt, tối đa 25 chữ, nói vì sao hợp yêu cầu, không spoil). Nếu không phim nào hợp hẳn thì chọn gần nhất.
Chỉ trả về JSON: {"picks":[{"n":<số #>,"reason":"..."}]}`;
  const out = await llm(env, [{ role: "system", content: sys }, { role: "user", content: `Yêu cầu: ${q}\n\nDanh sách phim:\n${list}` }], { max: 500, json: true });
  const j = looseJson(out) || {};
  const picks = (Array.isArray(j) ? j : Array.isArray(j.picks) ? j.picks : [])
    .map((p) => ({ i: Math.round(Number(p.n ?? p.id ?? p.index)) - 1, reason: String(p.reason || "").slice(0, 160) }))
    .filter((p) => p.i >= 0 && p.i < Math.min(items.length, 220));
  const seen = new Set();
  return picks.filter((p) => !seen.has(p.i) && seen.add(p.i)).slice(0, 3).map((p) => ({ ...items[p.i], reason: p.reason }));
}

// Học ngoại ngữ qua phim: giải nghĩa một câu thoại (từ / cụm từ đáng học, ngữ pháp, cách đọc) bằng tiếng Việt
export async function explainLine(env, { src, vi, lang, title }) {
  needAi(env);
  const sys = `Bạn là giáo viên ngoại ngữ cho người Việt, dạy qua câu thoại trong phim. Giải thích NGẮN GỌN bằng tiếng Việt cho câu thoại được đưa.
Chỉ trả về JSON: {"meaning":"<nghĩa tự nhiên của cả câu>","reading":"<phiên âm / cách đọc nếu là tiếng Hàn, Nhật, Trung, Thái… (romaja / romaji / pinyin…), tiếng Anh thì để trống>",
"words":[{"w":"<từ hoặc cụm từ trong câu, nguyên văn>","r":"<cách đọc nếu cần>","m":"<nghĩa tiếng Việt>"}],"note":"<1–2 câu về ngữ pháp / sắc thái / cách dùng đáng nhớ>"}
Tối đa 5 từ / cụm từ đáng học nhất (bỏ từ quá dễ). Không bịa nội dung phim.`;
  const user = `Phim: ${title || "?"}\nNgôn ngữ: ${lang || "?"}\nCâu thoại: ${src}${vi ? `\nBản dịch máy (có thể chưa chuẩn): ${vi}` : ""}`;
  const out = await llm(env, [{ role: "system", content: sys }, { role: "user", content: user }], { max: 600, json: true });
  const j = looseJson(out) || {};
  const s = (x, n) => String(x ?? "").trim().slice(0, n);
  return {
    meaning: s(j.meaning, 400), reading: s(j.reading, 400), note: s(j.note, 500),
    words: (Array.isArray(j.words) ? j.words : []).slice(0, 6).map((w) => ({ w: s(w?.w, 60), r: s(w?.r, 80), m: s(w?.m, 160) })).filter((w) => w.w && w.m),
  };
}
