// ChillX AI (Workers AI, binding AI): phụ đề tiếng Việt tự động + "Nãy giờ có gì?" (tóm tắt đoạn vừa xem, không tiết lộ phần sau).
// Phụ đề: trình duyệt quản trị viên tách tiếng phim thành từng đoạn ~30 giây (WAV 16 kHz) → Whisper chép lời → dịch sang tiếng Việt.
const WHISPER = "@cf/openai/whisper-large-v3-turbo";
const LLMS = ["@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"];
const M2M = "@cf/meta/m2m100-1.2b";
// Dịch phụ đề studio: gpt-oss-120b (đa ngôn ngữ tốt nhất trên Workers AI, có suy luận, ngữ cảnh 128k) → dự phòng Llama 70B → Llama 4 Scout
const GPT_OSS = "@cf/openai/gpt-oss-120b";
const TRANSLATORS = [GPT_OSS, LLMS[1], LLMS[0]];

// ---------- Chọn model cho phụ đề studio ----------
// Workers AI miễn phí (10.000 neuron/ngày) hoặc Claude (Anthropic, trả phí theo lượng dùng, cần khoá API):
// Claude viết tiếng Việt tự nhiên nhất — xưng hô, tiểu từ, thành ngữ như người Việt dịch.
const DEEPSEEK = "@cf/deepseek-ai/deepseek-v4-pro-0813";
// needs: khoá cần có ("claude" | "gemini" | "openai"); paid: tính tiền theo lượng dùng
export const ENGINES = {
  // Xếp từ dịch hay nhất → kém nhất (hộp chọn model hiện đúng thứ tự này)
  "claude-opus": { label: "Claude Opus 5.5 · hay nhất, như người Việt dịch (trả phí)", claude: "claude-opus-5-5", effort: "high", needs: "claude", paid: true },
  "claude-sonnet": { label: "Claude Sonnet 5.5 · rất hay, rẻ hơn (trả phí)", claude: "claude-sonnet-5-5", effort: "high", needs: "claude", paid: true },
  // ChatGPT (OpenAI, trả phí): Sol cân bằng hay / giá, Luna rất rẻ — model đầu không có (đổi tên) thì thử model sau
  "gpt-sol": { label: "GPT-6.1 Sol · ChatGPT, rất hay, giá vừa (trả phí)", openai: ["gpt-6.1-sol", "gpt-6-sol"], needs: "openai", paid: true },
  "gemini-flash": { label: "Gemini 3.8 Flash · Google, miễn phí — hay nhất sau Claude (cần khoá AI Studio)", gemini: "gemini-3.8-flash", needs: "gemini" },
  "cf-deepseek": { label: "DeepSeek V4 Pro · Workers AI (miễn phí, rất hay)", models: [DEEPSEEK, GPT_OSS, LLMS[1]] },
  "claude-haiku": { label: "Claude Haiku 5.5 · nhanh, rẻ nhất (trả phí)", claude: "claude-haiku-5-5", effort: "medium", needs: "claude", paid: true },
  "gpt-luna": { label: "GPT-6 Luna · ChatGPT, nhanh, rất rẻ (trả phí)", openai: ["gpt-6-luna"], needs: "openai", paid: true },
  "cf-gpt-oss": { label: "GPT-OSS 120B · Workers AI (miễn phí)", models: [GPT_OSS, LLMS[1], LLMS[0]] },
  "cf-llama70b": { label: "Llama 3.3 70B · Workers AI (miễn phí)", models: [LLMS[1], GPT_OSS, LLMS[0]] },
  "cf-scout": { label: "Llama 4 Scout · Workers AI (miễn phí, nhanh)", models: [LLMS[0], LLMS[1], GPT_OSS] },
};
export const DEFAULT_ENGINE = "cf-gpt-oss";
// Ước tính chi phí 1 tập ~45 phút (~700 câu, qua hồ sơ → nháp → biên tập → đọc lại), USD — để hiện trong hộp chọn
export const ENGINE_COST = { "claude-opus": 4, "claude-sonnet": 2, "claude-haiku": 0.15, "gpt-sol": 1.3, "gpt-luna": 0.07 };
// Model cần khoá riêng (không chạy trên Workers AI)
const keyed = (e) => !!(e?.claude || e?.gemini || e?.openai);

// Gemini API chặn một số vùng (trạm Cloudflare Hồng Kông gần Việt Nam…) → gửi qua Durable Object đặt ở Mỹ nếu có
export function geminiFetch(env, url, init) {
  const ns = env?.GEMINI_PROXY;
  if (!ns) return fetch(url, init);
  return ns.get(ns.idFromName("gemini-us-west"), { locationHint: "wnam" }).fetch(new Request(url, init));
}
// Claude cũng chặn trạm Hồng Kông (403 "Request not allowed") → cho SDK Anthropic đi qua cùng proxy ở Mỹ
export const anthropicClient = (Anthropic, env, opts) => new Anthropic({ ...opts, fetch: (url, init) => geminiFetch(env, url, init) });
const geminiErr = (status, msg) => /location is not supported/i.test(msg)
  ? httpErr(400, "Google chặn Gemini ở vùng máy chủ đang chạy — kiểm tra lại cấu hình Durable Object GEMINI_PROXY (wrangler.jsonc) rồi deploy lại")
  : null;

// Gọi Gemini (Google AI Studio, gói miễn phí giới hạn số lượt / phút và / ngày)
async function geminiText(env, eng, messages, max) {
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const contents = messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  // Phim có cảnh bạo lực / chửi thề: chỉ chặn nội dung mức cao, tránh bị từ chối nhầm cả lô thoại
  const safetySettings = ["HARM_CATEGORY_HARASSMENT", "HARM_CATEGORY_HATE_SPEECH", "HARM_CATEGORY_SEXUALLY_EXPLICIT", "HARM_CATEGORY_DANGEROUS_CONTENT"]
    .map((category) => ({ category, threshold: "BLOCK_ONLY_HIGH" }));
  const res = await geminiFetch(env, `https://generativelanguage.googleapis.com/v1beta/models/${eng.gemini}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": eng.key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, safetySettings,
      generationConfig: { temperature: 0.4, maxOutputTokens: Math.min(65_000, Math.max(8000, max * 4)), responseMimeType: "application/json" } }),
  }).catch(() => { throw httpErr(503, "Không kết nối được Gemini, thử lại sau"); });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = j.error?.message || String(res.status);
    const loc = geminiErr(res.status, msg); if (loc) throw loc;
    if (res.status === 429) throw Object.assign(httpErr(429, "Hết lượt Gemini miễn phí lúc này (giới hạn theo phút / ngày) — tiến độ đã lưu, đợi một lúc rồi bấm Làm tiếp ở Kho sub, hoặc chọn model khác"), { quota: true });
    if (res.status === 400 && /API key|API_KEY/i.test(msg)) throw httpErr(400, "Khoá API Gemini không đúng — sửa trong Cài đặt → Phụ đề studio");
    if (res.status === 403) throw httpErr(400, "Khoá Gemini không dùng được model này (" + msg.slice(0, 100) + ")");
    throw httpErr(503, "Gemini lỗi: " + msg.slice(0, 140));
  }
  const cand = j.candidates?.[0];
  if (!cand?.content) throw httpErr(422, "Gemini từ chối đoạn này" + (cand?.finishReason ? ` (${cand.finishReason})` : "") + " — thử model khác cho phim này");
  return (cand.content.parts || []).map((x) => x.text || "").join("").trim();
}

// Gọi Claude qua SDK chính thức (stream để câu trả lời dài không bị ngắt giữa chừng)
async function claudeText(env, eng, messages, max) {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = anthropicClient(Anthropic, env, { apiKey: eng.key, maxRetries: 3 });
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const req = {
    model: eng.claude,
    max_tokens: Math.min(64_000, Math.max(16_000, max * 4)), // gồm cả phần suy nghĩ trước khi dịch
    // Phần quy tắc dài giống nhau ở mọi lô → nhớ đệm, các lô sau rẻ hơn
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    messages: messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role, content: m.content })),
    output_config: { effort: eng.effort || "high" },
  };
  // Opus / Sonnet: bộ lọc an toàn có thể từ chối nhầm (phim có cảnh bạo lực, chửi thề) → để máy chủ tự chuyển model dự phòng
  const fb = eng.claude !== "claude-haiku-5-5";
  let r;
  try {
    r = fb ? await client.beta.messages.stream({ ...req, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }).finalMessage()
      : await client.messages.stream(req).finalMessage();
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw httpErr(400, "Khoá API Claude không đúng hoặc đã bị thu hồi — sửa trong Cài đặt → Phụ đề studio");
    if (e instanceof Anthropic.PermissionDeniedError) throw httpErr(400, "Khoá API Claude không có quyền dùng model này");
    if (e instanceof Anthropic.RateLimitError) throw httpErr(429, "Claude đang giới hạn tốc độ — đợi 1 phút rồi làm tiếp");
    if (e instanceof Anthropic.BadRequestError && /credit|balance|billing/i.test(e.message)) throw httpErr(402, "Tài khoản Claude hết tiền — nạp thêm ở console.anthropic.com rồi làm tiếp");
    if (e instanceof Anthropic.APIError) throw httpErr(503, `Claude lỗi (${e.status ?? "mạng"}): ${String(e.message).slice(0, 120)}`);
    throw e;
  }
  if (r.stop_reason === "refusal") throw httpErr(422, "Claude từ chối đoạn này — thử chọn model Workers AI cho phim này");
  return r.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
}

// ChatGPT qua Responses API của OpenAI (fetch thẳng, không cần thư viện)
async function openaiText(eng, messages, max) {
  const instructions = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const input = messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role, content: m.content }));
  let last;
  for (const model of eng.openai) {
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST", headers: { authorization: `Bearer ${eng.key}`, "content-type": "application/json" },
      body: JSON.stringify({ model, instructions, input, max_output_tokens: Math.min(64_000, Math.max(16_000, max * 4)), store: false }),
    }).catch(() => null);
    if (!res) { last = httpErr(503, "Không kết nối được OpenAI"); continue; }
    const j = await res.json().catch(() => ({}));
    const code = j.error?.code || j.error?.type || "", msg = String(j.error?.message || res.status);
    if (res.ok) {
      const parts = (j.output || []).filter((o) => o?.type === "message").flatMap((o) => o.content || []);
      if (parts.some((c) => c?.type === "refusal")) throw httpErr(422, "ChatGPT từ chối đoạn này — thử model khác cho phim này");
      const text = parts.map((c) => c?.text || "").join("").trim();
      if (!text) throw httpErr(503, "ChatGPT không trả lời" + (j.incomplete_details?.reason ? ` (${j.incomplete_details.reason})` : ""));
      return text;
    }
    if (res.status === 404 || code === "model_not_found") { last = httpErr(400, `Khoá OpenAI không dùng được model ${model}`); continue; }
    if (res.status === 401) throw httpErr(400, "Khoá API OpenAI không đúng hoặc đã bị thu hồi — sửa trong Cài đặt → Phụ đề studio");
    if (code === "insufficient_quota") throw Object.assign(httpErr(402, "Tài khoản OpenAI hết tiền / hết hạn mức — nạp thêm ở platform.openai.com rồi làm tiếp"), { quota: true });
    if (res.status === 429) throw httpErr(429, "ChatGPT đang giới hạn tốc độ — đợi 1 phút rồi làm tiếp");
    throw httpErr(res.status >= 500 ? 503 : 400, `ChatGPT lỗi (${res.status}): ${msg.slice(0, 140)}`);
  }
  throw last || httpErr(503, "ChatGPT lỗi");
}

const httpErr = (status, message) => Object.assign(new Error(message), { status });
const needAi = (env) => { if (!env.AI?.run) throw httpErr(503, "Chưa bật Workers AI (binding AI trong wrangler.jsonc)"); };
// Hết lượt Workers AI miễn phí trong ngày (lỗi 4006) → báo rõ một lần, trang dừng các việc dùng AI thay vì báo lỗi từng tập
const QUOTA_MSG = "Hết lượt AI miễn phí hôm nay (Workers AI: 10.000 neuron/ngày, làm mới lúc 7:00 sáng giờ Việt Nam). Thêm khoá Gemini (miễn phí) ở Cài đặt → Phụ đề studio để Gemini nghe thay khi Workers AI hết lượt, hoặc bật gói Workers Paid.";
const isQuota = (e) => /\b4006\b|daily free allocation|neurons/i.test(e?.message || "");
const quotaErr = () => Object.assign(httpErr(429, QUOTA_MSG), { quota: true });

// Câu Whisper hay "bịa" ra ở đoạn không có lời (nhạc nền, im lặng)
// gồm cả các câu "ảo" quen thuộc của Whisper khi chỉ có nhạc / im lặng (vd "Satsang with Mooji", "Thanks for watching")
// Chữ ký phụ đề / tên trang: chặn ở bất kỳ đâu; câu chào kênh ("stay tuned", "thanks for watching"…): chỉ chặn khi cả câu chỉ có vậy
// ("Thank you." đứng riêng là câu thoại thường gặp → không chặn ở đây, chỉ chặn khi nghe lại chỗ thiếu)
const JUNK = /(subtitles? by|captions? by|transcribed by|transcript(ion)? by|amara\.org|castingwords|rev\.com|satsang|mooji|ghiền mì gõ|字幕|請不吝點贊|ご視聴ありがとう|продолжение следует|sous-titr|mbc 뉴스|untertitel|subscribe to (my|our|the) channel|like and subscribe|đăng k[ýí] kênh|www\.\S|\b[a-z0-9-]+\.(com|net|org|vn)\b|©|♪|♫|^\W*((please )?subscribe|don't forget to subscribe|please like|thank(s| you)( so much)? for (watching|listening)|(we'll|we will) be right back|stay tuned|see you (in the )?next (video|time)|bye[- ]bye|cảm ơn các bạn đã (theo dõi|xem)( video)?|hẹn gặp lại các bạn( trong video sau)?|music|applause|laughter|silence|nhạc|tiếng nhạc)\W*$)/i;

const fmt = (t) => {
  const ms = Math.max(0, Math.round(t * 1000));
  const h = Math.floor(ms / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000), s = Math.floor((ms % 60_000) / 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`;
};
// Chữ trong câu không được có dòng trống (sẽ cắt câu làm đôi) hay "-->" (bị đọc nhầm thành dòng giờ)
const cueText = (t) => String(t).replace(/\r/g, "").replace(/\n\s*\n+/g, "\n").replace(/-->/g, "→").trim();
export const toVtt = (cues) => "WEBVTT\n\n" + cues.map((c) => `${fmt(c.s)} --> ${fmt(Math.max(c.e, c.s + 0.1))}\n${cueText(c.t)}`).join("\n\n") + "\n";

// Đọc phụ đề VTT / SRT → [{ s, e, t }]
// keepTags: giữ thẻ trong chữ (vd hiệu ứng <c.fx-omni.mid>…</c>) khi chỉ sửa một câu rồi ghi lại cả bộ
export function parseCues(text, { keepTags = false } = {}) {
  const out = [];
  const time = (x) => { const p = x.trim().replace(",", ".").split(":").map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };
  for (const block of String(text || "").replace(/\r/g, "").split(/\n{2,}/)) {
    const lines = block.split("\n");
    const i = lines.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const [a, b] = lines[i].split("-->");
    const t0 = lines.slice(i + 1).join(keepTags ? "\n" : " ");
    const t = (keepTags ? t0 : t0.replace(/<[^>]+>/g, "")).trim();
    const s = time(a), e = time(b.split(/\s/).filter(Boolean)[0] || a);
    if (t && Number.isFinite(s)) out.push({ s, e: Number.isFinite(e) ? e : s + 2, t });
  }
  return out;
}

// Lấy chữ trả về: kiểu Workers AI ({ response }), kiểu OpenAI Chat ({ choices }) hoặc Responses ({ output: [{ type: "message", content }] })
const textOf = (r) => r?.response ?? r?.result?.response ?? r?.choices?.[0]?.message?.content
  ?? (Array.isArray(r?.output) ? r.output.filter((o) => o?.type === "message").flatMap((o) => o.content || []).map((c) => c?.text || "").join("") || undefined : undefined) ?? r;
async function llm(env, messages, { max = 1200, json = false, models = LLMS, engine = null } = {}) {
  if (engine?.claude) return claudeText(env, engine, messages, max);
  if (engine?.openai) return openaiText(engine, messages, max);
  if (engine?.gemini) return geminiText(env, engine, messages, max);
  if (engine?.models) models = engine.models;
  let last;
  for (const model of models) {
    try {
      // Mô hình suy luận (gpt-oss) cần thêm chỗ cho phần suy nghĩ; không ép response_format (tự đọc JSON trong câu trả lời)
      const reasoning = model === GPT_OSS || model === DEEPSEEK;
      const r = await env.AI.run(model, reasoning ? { messages, max_tokens: max + 4000, temperature: 0.3 }
        : { messages, max_tokens: max, temperature: 0.2, ...(json ? { response_format: { type: "json_object" } } : {}) });
      const out = textOf(r);
      if (out && typeof out === "object") return out;
      const text = String(out ?? "").trim();
      if (text) return text;
    } catch (e) { if (isQuota(e)) throw quotaErr(); last = e; console.warn("ai", model, e?.message); }
  }
  throw httpErr(503, "AI đang bận, thử lại sau ít phút" + (last?.message ? ` (${last.message.slice(0, 80)})` : ""));
}

// Dịch một nhóm câu thoại sang tiếng Việt SÁT NGHĨA, giữ đúng số dòng.
// glossary: sổ tên riêng / xưng hô giữa các nhân vật, mang từ nhóm câu này sang nhóm sau để cả phim dịch nhất quán.
const TR_SYS = (n) => `Bạn là biên dịch viên phụ đề phim hàng đầu Việt Nam. Dịch ${n} câu thoại được đánh số sang tiếng Việt.
YÊU CẦU SÁT NGHĨA (quan trọng nhất):
- Đủ ý từng câu: không bỏ ý, không thêm ý, không tóm tắt, không "làm mềm" câu chửi / câu gắt.
- Giữ đúng: phủ định, thì (đã / đang / sẽ / vừa), số lượng, mức độ, câu hỏi hay câu khẳng định, sắc thái (mỉa mai, đùa, tức giận, lịch sự, tán tỉnh).
- Thành ngữ, tiếng lóng, chơi chữ → dùng cách nói tương đương tự nhiên của người Việt, KHÔNG dịch word-by-word.
- Xưng hô theo quan hệ nhân vật (anh/em, cậu/tớ, mày/tao, ông/cháu, sếp/tôi…) và GIỮ NHẤT QUÁN theo "Sổ xưng hô" nếu có.
- Giữ nguyên tên riêng, tên địa danh; chức danh dịch chuẩn (Detective → thám tử, Your Majesty → bệ hạ…).
- Một câu bị ngắt sang dòng sau thì dịch sao cho hai dòng nối liền mạch, mỗi dòng vẫn ứng đúng phần lời của nó.
- Văn phong phụ đề: tự nhiên, gọn, đọc kịp; không chú thích, không ngoặc giải thích.
Trả về JSON: {"lines":["<dịch dòng 1>", …] (ĐÚNG ${n} phần tử, cùng thứ tự), "glossary":"<sổ xưng hô cập nhật: tên nhân vật = cách gọi, ai xưng gì với ai; tối đa 400 ký tự>"}`;
export async function translateLines(env, lines, { from, title, context, after, glossary } = {}) {
  if (!lines.length) return { lines: [], glossary: glossary || "" };
  const user = `Phim: ${title || "không rõ"}${from ? ` · ngôn ngữ gốc: ${from}` : ""}
${glossary ? `Sổ xưng hô (đã thống nhất từ đầu phim): ${glossary}\n` : ""}${context?.length ? `Lời thoại ngay TRƯỚC (chỉ để hiểu ngữ cảnh, không dịch):\n${context.join("\n")}\n` : ""}${after?.length ? `Lời thoại ngay SAU (chỉ để hiểu ngữ cảnh, không dịch):\n${after.join("\n")}\n` : ""}
Dịch ${lines.length} dòng sau:\n${lines.map((l, i) => `${i + 1}. ${l}`).join("\n")}`;
  const msgs = [{ role: "system", content: TR_SYS(lines.length) }, { role: "user", content: user }];
  // Mô hình lớn (dịch tốt hơn) trước, dự phòng mô hình nhanh
  for (const models of [[LLMS[1]], [LLMS[0]]]) {
    try {
      const out = await llm(env, msgs, { max: 300 + lines.join(" ").length * 4, json: true, models });
      const j = looseJson(out) || {};
      const arr = (Array.isArray(j) ? j : j.lines || []).map((x) => String(typeof x === "object" ? x?.text ?? x?.t ?? "" : x).replace(/^\s*\d+[.)]\s*/, "").trim());
      if (arr.length === lines.length && arr.every(Boolean)) return { lines: arr, glossary: String(j.glossary || glossary || "").slice(0, 600) };
    } catch (e) { if (e.quota) throw e; console.warn("translate", e?.message); }
  }
  // Dự phòng: dịch máy từng câu
  const src = from && from.length === 2 ? from : "en";
  return { glossary: glossary || "", lines: await Promise.all(lines.map((t) => env.AI.run(M2M, { text: t, source_lang: src, target_lang: "vi" })
    .then((r) => r?.translated_text || t).catch(() => t))) };
}

// Chép lời một đoạn tiếng (base64 WAV), dịch nếu không phải tiếng Việt. start: giây bắt đầu của đoạn trong phim.
// Gemini nghe thay Whisper (khi Workers AI hết lượt miễn phí / chưa bật): chép nguyên văn lời thoại kèm mốc giờ trong đoạn
async function geminiHear(env, eng, { audio, lang, context, deep = false, hint = "" }) {
  const sys = `Bạn là người chép lời phụ đề. Nghe đoạn âm thanh phim và chép NGUYÊN VĂN lời thoại bằng đúng ngôn ngữ đang nói (không dịch).${deep ? `
Nghe thật kỹ: chép cả câu rất ngắn, tiếng hét, tiếng hô (vd tên nhân vật / tên dạng biến hình khi hô lên), câu nói nhỏ hoặc bị nhạc nền, tiếng nổ, tiếng ồn lấn át; nhiều người nói chồng thì tách từng người.` : ""}${hint ? `
Tên riêng có thể xuất hiện (viết đúng chính tả này): ${hint}.` : ""}
Chia theo từng câu / lượt nói, mỗi câu kèm thời điểm bắt đầu và kết thúc (giây, tính từ đầu đoạn âm thanh, chính xác tới 0,1 giây).
Bỏ qua nhạc nền, tiếng động, đoạn im lặng; không bịa lời khi không nghe rõ.${lang ? ` Phim nói ngôn ngữ "${lang}": chỉ chép lời bằng đúng ngôn ngữ này; chỗ nào không nghe ra thì bỏ qua, KHÔNG đoán thành ngôn ngữ khác.` : ""}
Chỉ trả về JSON: {"lang":"<mã ISO 639-1, vd en, ko, zh, ja>","segments":[{"start":0.0,"end":2.4,"text":"…"}]} — không có lời thoại thì segments rỗng.`;
  const res = await geminiFetch(env, `https://generativelanguage.googleapis.com/v1beta/models/${eng.gemini}:generateContent`, {
    method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": eng.key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: sys }] },
      contents: [{ role: "user", parts: [
        ...(context?.length ? [{ text: `Lời thoại ngay trước (để giữ cách viết tên riêng): ${context.join(" ").slice(-300)}` }] : []),
        { inlineData: { mimeType: "audio/wav", data: audio } },
      ] }],
      safetySettings: ["HARM_CATEGORY_HARASSMENT", "HARM_CATEGORY_HATE_SPEECH", "HARM_CATEGORY_SEXUALLY_EXPLICIT", "HARM_CATEGORY_DANGEROUS_CONTENT"].map((category) => ({ category, threshold: "BLOCK_ONLY_HIGH" })),
      generationConfig: { temperature: 0, responseMimeType: "application/json", maxOutputTokens: 8000 },
    }),
  }).catch(() => { throw httpErr(503, "Không kết nối được Gemini, thử lại sau"); });
  const j = await res.json().catch(() => ({}));
  if (res.status === 429) throw Object.assign(httpErr(429, "Workers AI và Gemini đều đã hết lượt miễn phí lúc này — tiến độ đã lưu, đợi một lúc rồi bấm Làm tiếp ở Kho sub"), { quota: true });
  if (!res.ok) throw geminiErr(res.status, String(j.error?.message || "")) || httpErr(res.status === 400 ? 400 : 503, "Gemini không nghe được đoạn này: " + String(j.error?.message || res.status).slice(0, 120));
  const out = looseJson((j.candidates?.[0]?.content?.parts || []).map((x) => x.text || "").join("")) || {};
  return {
    transcription_info: { language: String(out.lang || lang || "").slice(0, 5).toLowerCase() },
    segments: (Array.isArray(out.segments) ? out.segments : []).map((x) => ({ start: Number(x.start) || 0, end: Number(x.end) || Number(x.start) || 0, text: String(x.text || "") })),
  };
}

// Kiểm tra một đoạn "không nghe ra lời": có lời thoại thật không, hay chỉ là rên / thở / cười, nhạc, tiếng động, im lặng (Gemini nghe được cả loại âm thanh)
export async function classifyClip(env, eng, { audio, lang }) {
  const sys = `Bạn nghe một đoạn âm thanh ngắn trích từ phim${lang ? ` (phim nói ngôn ngữ "${lang}")` : ""}. Xác định trong đoạn có LỜI THOẠI hay không.
Lời thoại = có người nói thành chữ, kể cả rất ngắn (vd "はい", "うん", "ok", "no").
Chỉ trả về JSON: {"kind":"speech|vocal|music|noise|silence","text":"<nếu speech: chép NGUYÊN VĂN lời nói bằng đúng ngôn ngữ đang nói; còn lại để rỗng>","lang":"<mã ISO 639-1 của lời nói hoặc rỗng>"}
- speech: có lời nói thành chữ
- vocal: tiếng người nhưng không thành chữ (rên, thở, cười, khóc, hét)
- music: nhạc, tiếng hát nền
- noise: tiếng động khác
- silence: gần như im lặng
Không chắc có chữ thì KHÔNG chọn speech, không bịa lời.`;
  const res = await geminiFetch(env, `https://generativelanguage.googleapis.com/v1beta/models/${eng.gemini}:generateContent`, {
    method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": eng.key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: sys }] },
      contents: [{ role: "user", parts: [{ inlineData: { mimeType: "audio/wav", data: audio } }] }],
      safetySettings: ["HARM_CATEGORY_HARASSMENT", "HARM_CATEGORY_HATE_SPEECH", "HARM_CATEGORY_SEXUALLY_EXPLICIT", "HARM_CATEGORY_DANGEROUS_CONTENT"].map((category) => ({ category, threshold: "BLOCK_ONLY_HIGH" })),
      generationConfig: { temperature: 0, responseMimeType: "application/json", maxOutputTokens: 1000 },
    }),
  }).catch(() => { throw httpErr(503, "Không kết nối được Gemini, thử lại sau"); });
  const j = await res.json().catch(() => ({}));
  if (res.status === 429) throw Object.assign(httpErr(429, "Gemini đã hết lượt miễn phí lúc này — đợi một lúc rồi bấm Làm tiếp"), { quota: true });
  if (!res.ok) throw geminiErr(res.status, String(j.error?.message || "")) || httpErr(503, "Gemini không nghe được đoạn này: " + String(j.error?.message || res.status).slice(0, 120));
  const out = looseJson((j.candidates?.[0]?.content?.parts || []).map((x) => x.text || "").join("")) || {};
  const kind = ["speech", "vocal", "music", "noise", "silence"].includes(out.kind) ? out.kind : "noise";
  const text = kind === "speech" ? String(out.text || "").trim().slice(0, 300) : "";
  return { kind: kind === "speech" && !text ? "vocal" : kind, text, lang: String(out.lang || "").slice(0, 5).toLowerCase() };
}

// OpenAI Whisper (khoá trả phí): nghe rất tốt trong tiếng ồn, có mốc giờ từng câu; prompt = từ vựng gợi ý (tên riêng…)
async function openaiHear(key, { audio, bin = null, lang, prompt }) {
  bin ||= fromB64(audio);
  const fd = new FormData();
  fd.append("file", new Blob([bin], { type: "audio/wav" }), "clip.wav");
  fd.append("model", "whisper-1");
  fd.append("response_format", "verbose_json");
  fd.append("timestamp_granularities[]", "segment");
  fd.append("timestamp_granularities[]", "word"); // mốc giờ từng chữ → căn phụ đề chính xác
  fd.append("temperature", "0");
  if (lang) fd.append("language", lang);
  if (prompt) fd.append("prompt", prompt.slice(0, 800));
  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { authorization: `Bearer ${key}` }, body: fd })
    .catch(() => { throw httpErr(503, "Không kết nối được OpenAI"); });
  const j = await res.json().catch(() => ({}));
  if (res.status === 401) throw httpErr(400, "Khoá API OpenAI không đúng — sửa trong Cài đặt → Phụ đề studio");
  if (j.error?.code === "insufficient_quota") throw Object.assign(httpErr(402, "Tài khoản OpenAI hết tiền — nạp thêm ở platform.openai.com"), { quota: true });
  if (res.status === 429) throw Object.assign(httpErr(429, "OpenAI đang giới hạn lượt — đợi một lúc rồi thử lại"), { quota: true });
  if (!res.ok) throw httpErr(503, `OpenAI không nghe được đoạn này (${res.status})`);
  return { transcription_info: { language: String(j.language || lang || "").slice(0, 12).toLowerCase() },
    segments: (j.segments || []).map((x) => ({ start: x.start, end: x.end, text: x.text, no_speech_prob: x.no_speech_prob, avg_logprob: x.avg_logprob })),
    words: (j.words || []).map((x) => ({ w: String(x.word || ""), s: Number(x.start) || 0, e: Number(x.end) || Number(x.start) || 0 })) };
}
// GPT nghe (gpt-4o-transcribe-diarize, khoá OpenAI): chính xác hơn Whisper, trả từng đoạn kèm giờ bắt đầu / kết thúc.
// Tài khoản chưa dùng được bản diarize → gpt-4o-transcribe (chỉ có chữ, không có giờ) → chia câu theo độ dài chữ trong đoạn
// base64 → byte nhanh (vòng lặp thường; Uint8Array.from + hàm map chậm, đoạn dài dễ vượt giới hạn CPU của Worker)
const fromB64 = (s) => { const t = atob(s), out = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) out[i] = t.charCodeAt(i); return out; };
let noDiarize = false; // tài khoản không dùng được bản diarize → các đoạn sau gọi thẳng bản thường (không tốn 1 lượt thử mỗi đoạn)
async function gptHear(key, { audio, bin = null, lang, prompt = "" }) {
  bin ||= fromB64(audio);
  const dur = Math.max(0.5, (bin.length - 44) / 32000); // WAV 16 kHz, 16-bit, mono
  const call = async (model, format) => {
    const fd = new FormData();
    fd.append("file", new Blob([bin], { type: "audio/wav" }), "clip.wav");
    fd.append("model", model);
    fd.append("response_format", format);
    if (format === "diarized_json") fd.append("chunking_strategy", "auto");
    else if (prompt) fd.append("prompt", prompt.slice(0, 600));
    if (lang) fd.append("language", lang);
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { authorization: `Bearer ${key}` }, body: fd })
      .catch(() => { throw httpErr(503, "Không kết nối được OpenAI"); });
    const j = await res.json().catch(() => ({}));
    if (res.status === 401) throw httpErr(400, "Khoá API OpenAI không đúng — sửa trong Cài đặt → Phụ đề studio");
    if (j.error?.code === "insufficient_quota") throw Object.assign(httpErr(402, "Tài khoản OpenAI hết tiền — nạp thêm ở platform.openai.com"), { quota: true });
    if (res.status === 429) throw Object.assign(httpErr(429, "OpenAI đang giới hạn lượt — đợi một lúc rồi thử lại"), { quota: true });
    if (!res.ok) throw Object.assign(httpErr(503, `GPT không nghe được đoạn này (${res.status}${j.error?.message ? ": " + String(j.error.message).slice(0, 80) : ""})`),
      { soft: res.status === 404 || (res.status === 400 && /model|diariz|response_format/i.test(String(j.error?.message || ""))) });
    return j;
  };
  // Đoạn dài (> 8 giây, nhiều câu): bản diarize có giờ từng câu; đoạn ngắn: gpt-4o-transcribe (nghe chính xác hơn, ít bỏ sót câu ngắn, nhận gợi ý tên riêng)
  if (dur > 8 && !noDiarize) try {
    const j = await call("gpt-4o-transcribe-diarize", "diarized_json");
    const segs = (j.segments || []).map((x) => ({ start: Number(x.start) || 0, end: Number(x.end) || Number(x.start) || 0, text: String(x.text || "") }));
    return { transcription_info: { language: lang || "" }, segments: segs };
  } catch (e) {
    if (e.quota || e.status === 400) throw e;
    if (e.soft) noDiarize = true; // tài khoản không có bản diarize → từ giờ gọi thẳng bản thường
  }
  // Chỉ có chữ: tách câu, chia thời gian của đoạn theo số ký tự mỗi câu
  const j = await call("gpt-4o-transcribe", "json");
  const parts = String(j.text || "").split(/(?<=[.!?。！？…])\s*/).map((x) => x.trim()).filter(Boolean);
  const total = parts.reduce((n, x) => n + x.length, 0) || 1;
  let at = 0;
  return { transcription_info: { language: lang || "" }, segments: parts.map((text) => { const d = (dur * text.length) / total, seg = { start: at, end: at + d, text }; at += d; return seg; }) };
}
const LANG_CODE = { english: "en", vietnamese: "vi", korean: "ko", japanese: "ja", chinese: "zh", thai: "th", french: "fr", spanish: "es", german: "de",
  indonesian: "id", malay: "ms", russian: "ru", italian: "it", portuguese: "pt", hindi: "hi", tagalog: "tl", filipino: "tl", cantonese: "zh", arabic: "ar",
  turkish: "tr", dutch: "nl", polish: "pl", ukrainian: "uk", swedish: "sv", khmer: "km", lao: "lo", burmese: "my" };

// deep: nghe chuyên sâu — Whisper không lọc VAD (giữ câu hét lẫn trong nhạc / tiếng nổ)
// hear: "openai" | "gemini" | null (Workers AI); hint: từ vựng gợi ý (tên nhân vật, tên dạng biến hình…) để AI nghe đúng tên riêng
// strict: đã chọn đích danh GPT / OpenAI / Gemini → lỗi thì báo lỗi, không lặng lẽ nghe bằng Workers AI (model đã nghe sai từ đầu)
// bin: WAV gửi thẳng dạng nhị phân (chỉ cho GPT / OpenAI) — máy chủ chuyển nguyên cho OpenAI, không phải giải mã base64
export async function transcribeChunk(env, { audio, bin = null, start = 0, lang, title, context, glossary, translate: doTranslate = true, hearWith = null, deep = false, hear = null, hint = "", openaiKey = "", strict = false }) {
  if (bin) {
    if (bin.length < 1000) throw httpErr(400, "Thiếu dữ liệu âm thanh");
    if (bin.length > 6_000_000) throw httpErr(413, "Đoạn âm thanh quá dài");
    if (!["gpt", "openai"].includes(hear)) throw httpErr(400, "Gửi tiếng dạng nhị phân chỉ dùng cho GPT / OpenAI");
    strict = true;
  } else {
    if (typeof audio !== "string" || audio.length < 1000) throw httpErr(400, "Thiếu dữ liệu âm thanh");
    if (audio.length > 4_000_000) throw httpErr(413, "Đoạn âm thanh quá dài");
  }
  // Lời thoại ngay trước làm "gợi ý" cho Whisper → tên riêng, cách viết giữ nhất quán giữa các đoạn
  const prompt = [hint ? `Names: ${hint}.` : "", !doTranslate && context?.length ? context.join(" ").slice(-220) : ""].filter(Boolean).join(" ").slice(-400);
  // Whisper (Workers AI) trước — mốc giờ chuẩn nhất; hết lượt / chưa bật Workers AI mà có khoá Gemini thì Gemini nghe thay
  let r;
  if ((hear === "openai" || hear === "gpt") && strict && !openaiKey) throw httpErr(400, "Chưa có khoá API OpenAI — thêm trong Cài đặt → Phụ đề studio");
  // Không chọn đích danh (strict): model nghe lỗi / hết lượt → tự nghe bằng model khác (Workers AI → Gemini → OpenAI), không dừng cả phim
  if (hear === "openai" && openaiKey) r = await openaiHear(openaiKey, { audio, bin, lang, prompt }).catch((e) => { if (strict) throw e; return null; });
  if (hear === "gpt" && openaiKey) r = await gptHear(openaiKey, { audio, bin, lang, prompt }).catch((e) => { if (strict) throw e; return null; });
  // Chọn đích danh Gemini mà hết lượt → báo hết lượt (không lặng lẽ nghe bằng model khác)
  if (hear === "gemini" && strict && !hearWith?.gemini) throw httpErr(400, "Chưa có khoá Gemini — thêm trong Cài đặt → Phụ đề studio");
  if (hear === "gemini" && hearWith?.gemini) r = await geminiHear(env, hearWith, { audio, lang, context, deep: true, hint }).catch((e) => { if (strict) throw e; return null; });
  if (!r) try {
    needAi(env);
    r = await env.AI.run(WHISPER, { audio, task: "transcribe", vad_filter: !deep, ...(lang ? { language: lang } : {}), ...(prompt ? { initial_prompt: prompt } : {}) })
      .catch((e) => { throw isQuota(e) ? quotaErr() : httpErr(503, "Không nhận diện được giọng nói lúc này: " + (e?.message || "").slice(0, 80)); });
  } catch (e) {
    if (!(e.quota || e.status === 503)) throw e;
    // Workers AI hết lượt → Gemini nghe thay; Gemini cũng hết lượt / không có khoá → OpenAI Whisper (khoá trả phí) nếu có
    if (hearWith?.gemini) r = await geminiHear(env, hearWith, { audio, lang, context }).catch((g) => { if (!openaiKey || !(g.quota || g.status === 503)) throw g; return null; });
    else if (!openaiKey) throw e;
    if (!r) r = await openaiHear(openaiKey, { audio, bin, lang, prompt });
  }
  const detected0 = r?.transcription_info?.language || lang || "", detected = LANG_CODE[detected0] || detected0;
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
  // Phụ đề studio: chỉ chép lời ở bước này, dịch sau khi đã hiểu cả phim
  // Mốc giờ từng chữ (OpenAI) → gửi kèm để căn phụ đề theo chữ thật
  const words = Array.isArray(r?.words) && r.words.length ? r.words.map((x) => ({ w: x.w, s: +(start + x.s).toFixed(3), e: +(start + x.e).toFixed(3) })) : undefined;
  if (!doTranslate) { cues.forEach((c) => { c.src = c.t; }); return { lang: detected, cues, words }; }
  if (!vi && cues.length) {
    const tr = await translateLines(env, cues.map((c) => c.t), { from: detected, title, context, glossary });
    cues.forEach((c, i) => { c.src = c.t; c.t = tr.lines[i] || c.t; });
    glossary = tr.glossary;
  }
  return { lang: detected, cues, glossary: glossary || "" };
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
// eng: model đã chọn (Claude / ChatGPT / Gemini, có khoá) — xem ảnh bằng model đó; không chọn → các model nhìn ảnh của Workers AI
async function vision(env, prompt, image, max = 400, eng = null) {
  if (eng?.claude || eng?.openai || eng?.gemini) {
    const ask = "Ảnh lưới khung hình ở trên. Chỉ trả lời đúng JSON theo yêu cầu.";
    let out;
    if (eng.claude) out = await claudeText(env, { ...eng, effort: "low" }, [{ role: "system", content: prompt },
      { role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } }, { type: "text", text: ask }] }], max);
    else if (eng.openai) out = await openaiText(eng, [{ role: "system", content: prompt },
      { role: "user", content: [{ type: "input_image", image_url: "data:image/jpeg;base64," + image }, { type: "input_text", text: ask }] }], max);
    else {
      const res = await geminiFetch(env, `https://generativelanguage.googleapis.com/v1beta/models/${eng.gemini}:generateContent`, {
        method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": eng.key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: prompt }] }, contents: [{ role: "user", parts: [{ inlineData: { mimeType: "image/jpeg", data: image } }, { text: ask }] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json", maxOutputTokens: Math.max(2000, max * 4) } }),
      }).catch(() => { throw httpErr(503, "Không kết nối được Gemini, thử lại sau"); });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = j.error?.message || String(res.status);
        throw geminiErr(res.status, msg) || (res.status === 429 ? Object.assign(httpErr(429, "Hết lượt Gemini miễn phí lúc này — đợi một lúc hoặc chọn model khác"), { quota: true })
          : httpErr(503, "Gemini lỗi: " + msg.slice(0, 140)));
      }
      out = (j.candidates?.[0]?.content?.parts || []).map((x) => x.text || "").join("").trim();
    }
    return looseJson(out) || { _raw: String(out || "") };
  }
  needAi(env);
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

export async function adScan(env, { image, count, engine = null }) {
  checkImage(image);
  const n = Math.max(1, Math.min(9, Math.round(Number(count) || 9)));
  const j = await vision(env, AD_PROMPT(n), image, 400, engine);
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
export async function adVerify(env, { image, engine = null }) {
  checkImage(image);
  const j = await vision(env, VERIFY_PROMPT, image, 200, engine);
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

// ---------- Từ điển khi học qua phim ----------
// Tiếng Anh: lấy phiên âm UK/US + file đọc + định nghĩa gốc từ Free Dictionary API (Wiktionary) làm "xương sống",
// AI soạn mục từ tiếng Việt theo chuẩn từ điển học thuật (CEFR, collocation, từ đồng nghĩa để paraphrase IELTS, word family).
async function freeDict(word) {
  try {
    const r = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, { signal: AbortSignal.timeout(4000), cf: { cacheTtl: 86400 } });
    if (!r.ok) return null;
    const list = await r.json();
    if (!Array.isArray(list) || !list.length) return null;
    const ph = list.flatMap((e) => e.phonetics || []);
    const pick = (re) => ph.find((p) => p.audio && re.test(p.audio)) || null;
    const uk = pick(/-uk\.mp3$/), us = pick(/-us\.mp3$/);
    const anyText = ph.find((p) => p.text)?.text || list[0].phonetic || "";
    return {
      ipa: { uk: uk?.text || anyText, us: us?.text || anyText },
      audio: { uk: uk?.audio || null, us: us?.audio || pick(/\.mp3$/)?.audio || null },
      senses: list.flatMap((e) => e.meanings || []).slice(0, 5).map((m) => ({ pos: m.partOfSpeech,
        defs: (m.definitions || []).slice(0, 3).map((d) => d.definition + (d.example ? ` (e.g. ${d.example})` : "")) })),
    };
  } catch { return null; }
}
const DICT_SYS = `Bạn là biên soạn viên từ điển Anh–Việt / ngoại ngữ–Việt chuẩn học thuật (theo phong cách Oxford Learner's, Cambridge), chuyên luyện thi IELTS.
Soạn mục từ cho người Việt. Nghĩa tiếng Việt phải CHÍNH XÁC, sát nghĩa, đúng loại từ; ví dụ phải tự nhiên, đúng ngữ pháp. Không bịa nghĩa hiếm.
Chỉ trả về JSON:
{"lemma":"<dạng từ điển, vd running→run>","ipa":"<IPA nếu là tiếng Anh, chuẩn Anh-Anh>","reading":"<cách đọc nếu là tiếng Hàn/Nhật/Trung/Thái (romaja/romaji+kana/pinyin…)>",
"level":"<tiếng Anh: CEFR A1–C2; tiếng Hàn: TOPIK 1–6; Nhật: JLPT N5–N1; Trung: HSK 1–6; không rõ thì để trống>",
"senses":[{"pos":"<noun/verb/adj/adv/phrase…>","vi":"<nghĩa tiếng Việt ngắn gọn, chính xác>","en":"<định nghĩa tiếng Anh đơn giản>","ex":"<câu ví dụ>","exVi":"<dịch ví dụ>"}] (1–4 nghĩa phổ biến nhất),
"collocations":["<cụm từ hay đi kèm, vd make a decision>"] (tối đa 5),"synonyms":["<từ đồng nghĩa dùng để paraphrase>"] (tối đa 5),"antonyms":[] (tối đa 3),
"family":["<word family: noun/verb/adj/adv cùng gốc, vd decide (v) – decision (n) – decisive (adj)>"],
"ielts":"<1–2 câu: dùng trong chủ đề IELTS nào, Speaking hay Writing, trang trọng hay thân mật, lỗi người Việt hay mắc; không phải tiếng Anh thì mẹo ghi nhớ>",
"context":{"sense":<số thứ tự nghĩa (bắt đầu 1) đúng trong câu thoại>,"vi":"<nghĩa CHÍNH XÁC của từ trong câu thoại này>","note":"<vì sao, sắc thái / ngữ pháp trong câu; ngắn>"}}`;
const CTX_SYS = `Bạn là giáo viên ngoại ngữ cho người Việt. Cho một từ và câu thoại chứa nó, cùng các nghĩa trong từ điển.
Chỉ trả về JSON: {"sense":<số thứ tự nghĩa đúng nhất (bắt đầu 1), 0 nếu không nghĩa nào hợp>,"vi":"<nghĩa CHÍNH XÁC của từ trong câu này>","note":"<sắc thái / ngữ pháp trong câu; ngắn>"}`;
const clip = (x, n) => String(x ?? "").trim().slice(0, n);
const strs = (a, k, n) => (Array.isArray(a) ? a : []).map((x) => clip(typeof x === "object" ? Object.values(x || {}).join(" ") : x, n)).filter(Boolean).slice(0, k);
const ctxOf = (c) => (c && typeof c === "object" ? { sense: Math.max(0, Math.round(Number(c.sense) || 0)), vi: clip(c.vi, 200), note: clip(c.note, 300) } : null);
// base: mục từ đã có trong kho (không tốn AI soạn lại) → chỉ hỏi nghĩa trong câu
export async function lookupWord(env, { word, lang, sentence, base }) {
  needAi(env);
  const en = !lang || /^en/.test(lang);
  if (base) {
    if (!sentence) return { base, context: null };
    const list = base.senses.map((s, i) => `${i + 1}. (${s.pos}) ${s.vi} — ${s.en}`).join("\n");
    const out = await llm(env, [{ role: "system", content: CTX_SYS }, { role: "user", content: `Từ: ${word}\nCâu thoại: ${sentence}\nCác nghĩa:\n${list}` }], { max: 300, json: true });
    return { base, context: ctxOf(looseJson(out)) };
  }
  const fd = en ? await freeDict(word) : null;
  const ref = fd?.senses?.length ? `\nĐịnh nghĩa tham khảo (Wiktionary):\n${fd.senses.map((s) => `[${s.pos}] ${s.defs.join(" | ")}`).join("\n").slice(0, 2500)}` : "";
  const out = await llm(env, [{ role: "system", content: DICT_SYS },
    { role: "user", content: `Ngôn ngữ: ${lang || "en"}\nTừ: ${word}${sentence ? `\nCâu thoại trong phim: ${sentence}` : ""}${ref}` }], { max: 1100, json: true });
  const j = looseJson(out) || {};
  const senses = (Array.isArray(j.senses) ? j.senses : []).slice(0, 4).map((x) => ({ pos: clip(x?.pos, 30), vi: clip(x?.vi, 200), en: clip(x?.en, 240), ex: clip(x?.ex, 240), exVi: clip(x?.exVi, 240) })).filter((x) => x.vi);
  if (!senses.length) throw httpErr(404, "Không tra được từ này");
  const base2 = {
    word, lemma: clip(j.lemma || word, 60), lang: lang || "en", level: clip(j.level, 12), reading: clip(j.reading, 120),
    ipa: { uk: clip(fd?.ipa?.uk || j.ipa, 80), us: clip(fd?.ipa?.us || j.ipa, 80) }, audio: fd?.audio || { uk: null, us: null },
    senses, collocations: strs(j.collocations, 5, 80), synonyms: strs(j.synonyms, 5, 40), antonyms: strs(j.antonyms, 3, 40), family: strs(j.family, 5, 80),
    ielts: clip(j.ielts, 400), source: fd ? "Wiktionary + AI" : "AI",
  };
  return { base: base2, context: sentence ? ctxOf(j.context) : null };
}

// Nói theo: nhận diện câu người học vừa đọc (không gợi ý câu gốc cho AI — để chấm đúng thực lực)
export async function hearSpeech(env, { audio, lang }) {
  needAi(env);
  if (typeof audio !== "string" || audio.length < 1000) throw httpErr(400, "Không nghe thấy tiếng — thử nói lại nhé");
  if (audio.length > 2_000_000) throw httpErr(413, "Đoạn ghi âm quá dài");
  const r = await env.AI.run(WHISPER, { audio, task: "transcribe", ...(lang ? { language: lang } : {}) })
    .catch((e) => { throw isQuota(e) ? quotaErr() : httpErr(503, "Không nhận diện được giọng nói lúc này: " + (e?.message || "").slice(0, 80)); });
  const text = String(r?.text || (r?.segments || []).map((x) => x.text).join(" ") || "").replace(/\s+/g, " ").trim();
  return { text: JUNK.test(text) ? "" : text.slice(0, 400) };
}


// ---------- Phụ đề studio: dịch như người làm phụ đề chuyên nghiệp, không phải "máy dịch" ----------
// Bước 1 — "Hồ sơ phim": đọc toàn bộ lời thoại một lần → nhân vật, quan hệ, cách xưng hô, giọng điệu, thuật ngữ.
export async function subtitleBible(env, { title, description, lines, from, engine }) {
  if (!keyed(engine)) needAi(env);
  let text = lines.map((l, i) => `${i + 1}. ${l}`).join("\n");
  if (text.length > 60_000) { const step = Math.ceil(text.length / 60_000); text = lines.filter((_, i) => i % step === 0).map((l) => `- ${l}`).join("\n"); }
  const sys = `Bạn là trưởng nhóm biên dịch phụ đề phim chuyên nghiệp người Việt (kiểu các nhóm sub lâu năm). Đọc TOÀN BỘ lời thoại gốc (${from || "tiếng nước ngoài"}) và lập "hồ sơ dịch" cho cả nhóm dùng chung.
${VI_GUIDE}
Chỉ trả về JSON:
{"summary":"<2–3 câu: phim nói về gì, bối cảnh, thời đại>",
"style":"<chọn MỘT kiểu trong cẩm nang: Hàn hiện đại / Trung cổ trang / Trung hiện đại / Nhật – anime / Thái / Âu Mỹ / khác (ghi rõ)>",
"tone":"<giọng điệu: hài / lãng mạn / hình sự / học đường… và văn phong tiếng Việt nên dùng>",
"characters":[{"name":"<tên như trong lời thoại>","vi":"<tên dùng trong phụ đề tiếng Việt (giữ nguyên tên riêng; tên Hán Việt nếu là phim cổ trang Trung Quốc)>","note":"<giới tính, tuổi tương đối, vai trò, quan hệ>"}],
"address":["<MỖI CẶP NHÂN VẬT nói chuyện với nhau: 'A → B: A xưng … / gọi B là …' (vd: Minho → Jiwoo: anh / em; Jiwoo → Minho: em / anh; Sếp Park → Minho: tôi / cậu). Chọn theo tuổi, vai vế, độ thân, và đổi khi quan hệ đổi thì ghi rõ>"],
"terms":[{"src":"<thuật ngữ / biệt danh / câu cửa miệng / tên tổ chức>","vi":"<cách dịch thống nhất>"}]}
Tối đa 15 nhân vật, 20 cặp xưng hô, 25 thuật ngữ. Chỉ dựa vào lời thoại, không bịa.`;
  const out = await llm(env, [{ role: "system", content: sys }, { role: "user", content: `Phim: ${title || "?"}${description ? `\nGiới thiệu: ${description.slice(0, 500)}` : ""}\n\nLời thoại:\n${text}` }],
    { max: 2600, json: true, models: [GPT_OSS, LLMS[0], LLMS[1]], engine });
  const j = looseJson(out) || {};
  const list = (a, n, f) => (Array.isArray(a) ? a : []).slice(0, n).map(f).filter(Boolean);
  const chars = list(j.characters, 15, (c) => c?.name && `${c.name}${c.vi && c.vi !== c.name ? ` (phụ đề: ${c.vi})` : ""}${c.note ? ` — ${c.note}` : ""}`);
  const address = list(j.address, 20, (x) => (typeof x === "string" ? x : null));
  const terms = list(j.terms, 25, (t) => t?.src && t?.vi && `${t.src} = ${t.vi}`);
  const parts = [
    j.summary && `Nội dung: ${String(j.summary).slice(0, 400)}`,
    j.style && `Kiểu phim (theo cẩm nang): ${String(j.style).slice(0, 80)}`,
    j.tone && `Giọng điệu: ${String(j.tone).slice(0, 200)}`,
    chars.length && `Nhân vật: ${chars.join("; ")}`,
    address.length && `Xưng hô (BẮT BUỘC theo đúng): ${address.join("; ")}`,
    terms.length && `Thuật ngữ: ${terms.join("; ")}`,
  ].filter(Boolean);
  return { bible: parts.join("\n").slice(0, 4500) };
}

// Cẩm nang phụ đề tiếng Việt theo từng kiểu phim — cách các nhóm sub người Việt lâu năm vẫn làm
const VI_GUIDE = `CẨM NANG PHỤ ĐỀ TIẾNG VIỆT (người Việt xem phải thấy tự nhiên như phim lồng tiếng / sub của nhóm dịch giỏi):
• XƯNG HÔ là linh hồn của phụ đề Việt — chọn theo tuổi, vai vế, độ thân, cảm xúc lúc nói; giữ nhất quán từng cặp, chỉ đổi khi quan hệ đổi (giận nhau, yêu nhau, trở mặt).
  - Hàn hiện đại: oppa / hyung → "anh"; noona / unnie → "chị"; người yêu: anh – em; bạn thân cùng tuổi: nam "tao – mày" hoặc "tớ – cậu", nữ "tớ – cậu";
    cấp trên – cấp dưới: "tôi – cậu / cô", cấp dưới gọi "giám đốc, trưởng phòng, tiền bối"; sunbae → "tiền bối"; bố mẹ – con: "bố/mẹ – con"; kính ngữ → thêm "ạ", "dạ".
  - Trung cổ trang / tiên hiệp / cung đấu: văn phong Hán Việt — ta / ngươi, huynh / đệ / tỷ / muội, sư phụ / đồ nhi, công tử / cô nương, bệ hạ / trẫm / thần / thần thiếp,
    bổn cung, nương nương, điện hạ, tại hạ, các hạ, lão phu, vãn bối; tên người, địa danh, chiêu thức đọc Hán Việt (Lý Thừa Ân, Thanh Khâu, Cửu Âm Chân Kinh). Không dùng "ok", "anh yêu".
  - Trung hiện đại: anh – em, tôi – cậu, chị – em; tên giữ Hán Việt nếu quen (Tiêu Chiến) hoặc pinyin theo hồ sơ.
  - Nhật / anime: senpai → "tiền bối / đàn anh", -san thường bỏ hoặc "anh / chị", -chan thân mật (bé, cô bé), onii-chan → "anh hai", sensei → "thầy / cô"; giữ tên Nhật, giữ câu thoại nhân vật có chất riêng.
  - Thái: P' → "anh / chị", N' → "em"; Âu Mỹ: người lạ lịch sự "tôi – anh / cô / ông / bà", bạn bè "tớ – cậu" hoặc "tao – mày" (đám bạn nam suồng sã),
    người yêu "anh – em", "Sir / Ma'am" → "thưa ngài / thưa bà", "Dad / Mom" → "bố / mẹ".
• TRÁNH GIỌNG MÁY DỊCH: không "Bạn" với người quen; không lặp chủ ngữ thừa; không "của tôi" thừa ("Oh my god" → "Trời ơi"); không dịch "I mean" thành "Ý tôi là" khi chỉ là đệm.
  Ví dụ — máy: "Bạn có ổn không?" → người: "Cậu không sao chứ?" / "Anh ổn chứ?"; máy: "Tôi đã nói với bạn rồi!" → người: "Tao nói mày rồi mà!" / "Em đã bảo anh rồi!";
  máy: "Đi nào, chúng ta sẽ muộn." → người: "Đi thôi, muộn bây giờ."; máy: "Đó là điều tốt." → người: "Thế thì tốt quá."; máy: "Bạn đang đùa tôi à?" → người: "Đùa à?" / "Giỡn hả?".
• TIỂU TỪ & KHẨU NGỮ: dùng đúng lúc "à, ạ, nhé, nhỉ, đấy, cơ, chứ, mà, thôi, hả, cơ mà, đâu"; câu ngắn, nhịp nói thật. Miền Bắc chuẩn phổ thông (không dùng phương ngữ trừ khi phim cố ý).
• CẢM THÁN & CHỬI: "Shit / Damn" → "Chết tiệt / Khỉ thật / Mẹ nó"; "Fuck" → "Mẹ kiếp / Đ*t" tuỳ mức gay gắt của cảnh, không làm nhẹ cũng không tục hơn bản gốc; "Aigoo" → "Trời đất / Ôi trời"; "Ya!" → "Này!"; "Daebak" → "Đỉnh thật!".
• THÀNH NGỮ / CHƠI CHỮ: đổi sang cách nói Việt cùng sắc thái ("piece of cake" → "dễ như ăn kẹo", "break a leg" → "chúc may mắn nhé", "spill the tea" → "kể nghe coi"); chơi chữ không dịch được thì giữ ý cười.
• SỐ & ĐƠN VỊ: tiền giữ đơn vị gốc nói tự nhiên ("50 đô", "1 triệu won", "100 tệ"); không đổi mile, feet nếu không cần — chỉ khi người xem khó hình dung.
• ĐỘ DÀI: phụ đề phải đọc kịp — gọn nhất có thể mà đủ ý; ưu tiên ý chính, bỏ từ đệm.`;

const STUDIO_RULES = `${VI_GUIDE}
QUY TẮC PHỤ ĐỀ CHUẨN RẠP (bắt buộc):
1. SÁT NGHĨA: đủ ý, đúng phủ định, thì, số lượng, câu hỏi / cảm thán, đúng người nói với ai. Không thêm thắt, không bỏ ý, không làm nhẹ câu chửi / gắt.
2. KHÔNG GIỌNG MÁY DỊCH: viết như người Việt nói thật trong hoàn cảnh đó. Dùng tiểu từ tự nhiên (à, ạ, nhé, đấy, mà, chứ, cơ, hả, thôi) đúng lúc.
   Tránh: lạm dụng "Tôi" / "Bạn" khi đã có cặp xưng hô; "Oh my god" → "Trời ơi / Chúa ơi" (không "Ôi chúa ơi của tôi"); "Are you okay?" → "Không sao chứ?";
   "I'm sorry" → "Xin lỗi / Tôi xin lỗi / Tiếc quá" tuỳ cảnh; "Let's go" → "Đi thôi"; "What?" → "Gì cơ? / Hả?"; bỏ chủ ngữ khi tiếng Việt không cần.
3. THÀNH NGỮ, TIẾNG LÓNG, CHƠI CHỮ → cách nói tương đương của người Việt (giữ sắc thái), không dịch từng chữ.
4. XƯNG HÔ & TÊN theo đúng "Hồ sơ dịch"; nhất quán suốt phim. Kính ngữ Hàn / Nhật (oppa, sunbae, -san, -sama…) chuyển thành xưng hô Việt phù hợp.
5. GỌN ĐỂ ĐỌC KỊP: mỗi dòng phụ đề tối đa ~80 ký tự; câu dài thì rút gọn ý phụ, giữ ý chính. Không chú thích, không ngoặc giải thích.
6. Một câu bị ngắt sang dòng sau: dịch sao cho đọc nối liền mạch, mỗi dòng ứng đúng phần lời của nó. Dòng chỉ có tiếng kêu / cảm thán → dịch ngắn ("Á!", "Hừ.", "Ừm…").`;

// Bước 2 — dịch nháp theo lô, có ngữ cảnh trước / sau và hồ sơ phim
export async function studioDraft(env, { lines, before, after, bible, title, from, engine }) {
  if (!keyed(engine)) needAi(env);
  const n = lines.length;
  const sys = `Bạn là biên dịch viên phụ đề phim hàng đầu Việt Nam. Dịch ${n} dòng thoại được đánh số sang tiếng Việt.\n${STUDIO_RULES}
Chỉ trả về JSON: {"lines":["<dòng 1>", …]} — ĐÚNG ${n} phần tử, cùng thứ tự.`;
  const user = `Phim: ${title || "?"} · ngôn ngữ gốc: ${from || "?"}\nHỒ SƠ DỊCH:\n${bible || "(chưa có)"}\n
${before?.length ? `Lời thoại NGAY TRƯỚC (đã dịch xong, chỉ để hiểu mạch, không dịch lại):\n${before.join("\n")}\n` : ""}${after?.length ? `Lời thoại NGAY SAU (chỉ để hiểu mạch):\n${after.join("\n")}\n` : ""}
Dịch ${n} dòng:\n${lines.map((l, i) => `${i + 1}. ${l}`).join("\n")}`;
  return countLines(env, [{ role: "system", content: sys }, { role: "user", content: user }], n, lines, engine);
}

// Bước 3 — biên tập viên soát lại: so bản gốc với bản nháp, sửa sai nghĩa, câu cứng, xưng hô lệch, dòng quá dài
export async function studioPolish(env, { lines, draft, before, bible, title, from, engine }) {
  if (!keyed(engine)) needAi(env);
  const n = lines.length;
  const sys = `Bạn là biên tập viên phụ đề (QC) khó tính nhất của một hãng phát hành phim Việt Nam. Bạn nhận bản gốc và bản dịch nháp của ${n} dòng.
Nhiệm vụ: sửa từng dòng để đạt chất lượng phụ đề rạp — sửa chỗ sai / thiếu nghĩa, câu cứng như máy dịch, xưng hô sai hồ sơ, tên không thống nhất, dòng quá dài.
Dòng nào đã tốt thì GIỮ NGUYÊN. Không thêm chú thích.\n${STUDIO_RULES}
Chỉ trả về JSON: {"lines":["<bản cuối dòng 1>", …]} — ĐÚNG ${n} phần tử, cùng thứ tự.`;
  const user = `Phim: ${title || "?"} · ngôn ngữ gốc: ${from || "?"}\nHỒ SƠ DỊCH:\n${bible || "(chưa có)"}\n
${before?.length ? `Bản dịch cuối của các dòng ngay trước (để giữ mạch & xưng hô):\n${before.join("\n")}\n` : ""}
${lines.map((l, i) => `${i + 1}. GỐC: ${l}\n   NHÁP: ${draft[i] || ""}`).join("\n")}`;
  return countLines(env, [{ role: "system", content: sys }, { role: "user", content: user }], n, draft, engine);
}

// Gọi AI, đòi đúng số dòng; lệch số dòng → thử mô hình còn lại; vẫn lệch → giữ bản dự phòng
async function countLines(env, msgs, n, fallback, engine) {
  const chars = msgs.map((m) => m.content).join("").length;
  // Claude: thử tối đa 2 lần cùng model; Workers AI: lần lượt từng model theo thứ tự đã chọn
  const tries = keyed(engine) ? [engine, engine] : (engine?.models || TRANSLATORS).map((m) => ({ models: [m] }));
  for (const eng of tries) {
    try {
      const out = await llm(env, msgs, { max: Math.min(4000, 400 + Math.round(chars * 0.9)), json: true, engine: eng });
      const j = looseJson(out) || {};
      const arr = (Array.isArray(j) ? j : j.lines || []).map((x) => String(typeof x === "object" ? x?.text ?? x?.t ?? "" : x).replace(/^\s*\d+[.)]\s*/, "").replace(/^(GỐC|NHÁP|VIỆT):\s*/i, "").trim());
      if (arr.length === n && arr.every(Boolean)) return { lines: arr };
    } catch (e) { if (e.quota || (keyed(engine) && e.status && e.status !== 503)) throw e; console.warn("studio", e?.message); }
  }
  return { lines: fallback.map((x) => String(x || "")), fallback: true };
}

// Nâng cấp phụ đề tiếng Việt có sẵn (vd file .srt dịch máy, không có lời gốc): biên tập lại cho tự nhiên, đúng xưng hô, giữ nguyên ý
export async function studioUpgrade(env, { lines, before, after, bible, title, engine }) {
  if (!keyed(engine)) needAi(env);
  const n = lines.length;
  const sys = `Bạn là biên tập viên phụ đề tiếng Việt hàng đầu. Bạn nhận ${n} dòng phụ đề tiếng Việt CÓ SẴN của một bộ phim — thường là bản dịch máy:
câu cứng, sai ngữ pháp, xưng hô lộn xộn, dịch từng chữ. Hãy biên tập lại từng dòng thành phụ đề chuẩn rạp.
- GIỮ NGUYÊN Ý của từng dòng (không có bản gốc để đối chiếu nên tuyệt đối không bịa thêm, không đổi nội dung, không bỏ ý).
- Sửa: lỗi chính tả / ngữ pháp, câu dịch máy ("Tôi"/"Bạn" khắp nơi, trật tự từ kiểu tiếng Anh), xưng hô theo "Hồ sơ dịch", tên riêng thống nhất,
  thành ngữ dịch sai nghĩa đen → cách nói Việt tương đương, dòng quá dài → gọn lại (≤ ~80 ký tự).
- Dòng đã tốt thì giữ nguyên. Không chú thích.
${VI_GUIDE}
Chỉ trả về JSON: {"lines":["<dòng 1 đã biên tập>", …]} — ĐÚNG ${n} phần tử, cùng thứ tự.`;
  const user = `Phim: ${title || "?"}\nHỒ SƠ DỊCH:\n${bible || "(chưa có)"}\n
${before?.length ? `Các dòng ngay trước (đã biên tập):\n${before.join("\n")}\n` : ""}${after?.length ? `Các dòng ngay sau (để hiểu mạch):\n${after.join("\n")}\n` : ""}
Biên tập ${n} dòng:\n${lines.map((l, i) => `${i + 1}. ${l}`).join("\n")}`;
  return countLines(env, [{ role: "system", content: sys }, { role: "user", content: user }], n, lines, engine);
}


// Bước cuối — "đọc lại cả phim": tổng biên tập đọc liền một đoạn dài (~40 câu) bản Việt đã xong, đối chiếu bản gốc,
// sửa chỗ lệch giữa các lô dịch: xưng hô đổi giữa chừng, tên gọi khác nhau, giọng nhân vật không đều, câu nối không mượt.
export async function studioReview(env, { lines, vi, before, bible, title, from, engine }) {
  if (!keyed(engine)) needAi(env);
  const n = vi.length;
  const sys = `Bạn là TỔNG BIÊN TẬP phụ đề, đọc lại bản phụ đề tiếng Việt đã dịch xong của một đoạn phim dài ${n} câu (do nhiều người dịch từng lô ghép lại).
Việc của bạn là làm cho cả đoạn đọc liền mạch như MỘT người dịch: thống nhất xưng hô từng cặp nhân vật theo "Hồ sơ dịch", thống nhất tên riêng / biệt danh / thuật ngữ,
giữ giọng riêng của từng nhân vật, sửa câu nối giữa các câu cho tự nhiên, sửa chỗ còn giọng máy dịch hoặc sai nghĩa so với bản gốc.
Câu nào đã ổn thì GIỮ NGUYÊN từng chữ — chỉ sửa khi thật cần. Không thêm chú thích.
${VI_GUIDE}
Chỉ trả về JSON: {"lines":["<câu 1>", …]} — ĐÚNG ${n} phần tử, cùng thứ tự.`;
  const user = `Phim: ${title || "?"} · ngôn ngữ gốc: ${from || "?"}\nHỒ SƠ DỊCH:\n${bible || "(chưa có)"}\n
${before?.length ? `Các câu ngay trước (đã chốt):\n${before.join("\n")}\n` : ""}
${vi.map((t, i) => `${i + 1}. ${lines[i] ? `GỐC: ${lines[i]}\n   VIỆT: ` : ""}${t}`).join("\n")}`;
  return countLines(env, [{ role: "system", content: sys }, { role: "user", content: user }], n, vi, engine);
}

// Rút gọn câu phụ đề đọc không kịp: giữ ý chính, đúng xưng hô / tên riêng, mỗi câu không quá số ký tự cho phép
export async function studioShorten(env, { lines, max, title, engine }) {
  if (!keyed(engine)) needAi(env);
  const n = lines.length;
  const sys = `Bạn là biên tập viên phụ đề tiếng Việt. Mỗi câu dưới đây hiện quá ngắn so với độ dài chữ nên người xem đọc không kịp.
Viết lại từng câu NGẮN GỌN hơn, không vượt quá số ký tự cho phép ghi trong [tối đa N]: giữ ý chính, giữ xưng hô, tên riêng, sắc thái; bỏ từ thừa, từ đệm, lặp ý.
Không đổi nghĩa, không thêm ý. Câu đã đủ ngắn thì giữ nguyên.
Chỉ trả về JSON: {"lines":["<câu 1>", …]} — ĐÚNG ${n} phần tử, cùng thứ tự.`;
  const user = `Phim: ${title || "?"}\n${lines.map((t, i) => `${i + 1}. [tối đa ${max[i] || 42}] ${String(t).replace(/\n/g, " ")}`).join("\n")}`;
  return countLines(env, [{ role: "system", content: sys }, { role: "user", content: user }], n, lines, engine);
}

// AI tự chấm bản dịch: điểm 0–10 cho đoạn này + danh sách câu nghi lỗi (kèm lý do, câu sửa đề xuất). Không sửa bản dịch.
export const GRADE_KINDS = ["meaning", "missing", "pronoun", "name", "grammar", "unnatural", "untranslated"];
export async function studioGrade(env, { lines, vi, before, bible, title, from, engine }) {
  if (!keyed(engine)) needAi(env);
  const n = vi.length, hasSrc = lines.some(Boolean);
  const sys = `Bạn là GIÁM KHẢO chấm phụ đề tiếng Việt khó tính nhưng công bằng. Đọc ${n} câu phụ đề${hasSrc ? " (kèm lời GỐC)" : ""} và:
1) Chấm điểm cả đoạn từ 0 đến 10 (số thập phân 1 chữ số): 9–10 = như nhóm dịch chuyên nghiệp; 7–8 = tốt, vài chỗ cứng; 5–6 = hiểu được nhưng nhiều câu sai / máy dịch; dưới 5 = sai nghĩa nhiều.
2) Liệt kê CHỈ những câu thật sự có lỗi (chắc chắn từ 70% trở lên), mỗi câu một mục. Loại lỗi (kind):
- "meaning": sai nghĩa so với lời gốc (phủ định, thì, số lượng, ai làm gì…)
- "missing": bỏ sót ý quan trọng / thêm ý không có
- "pronoun": xưng hô sai quan hệ nhân vật hoặc không nhất quán
- "name": tên riêng / thuật ngữ sai hoặc không thống nhất
- "grammar": sai chính tả, ngữ pháp, thiếu dấu
- "unnatural": câu cứng kiểu máy dịch, người Việt không nói vậy
- "untranslated": còn để nguyên tiếng nước ngoài (trừ tên riêng)
Câu ổn thì KHÔNG liệt kê. Không bắt bẻ khác biệt văn phong nhỏ. "fix" là CẢ câu đã sửa hoàn chỉnh (không phải giải thích).
${VI_GUIDE}
Chỉ trả về JSON: {"score": 8.5, "issues": [{"i": <số thứ tự câu>, "kind": "<loại>", "note": "<lý do ngắn, tiếng Việt, ≤ 100 ký tự>", "fix": "<câu sửa>"}]}`;
  const user = `Phim: ${title || "?"}${from ? ` · ngôn ngữ gốc: ${from}` : ""}\n${bible ? `HỒ SƠ DỊCH:\n${bible}\n` : ""}
${before?.length ? `Các câu ngay trước (chỉ để hiểu mạch, không chấm):\n${before.join("\n")}\n` : ""}
${vi.map((t, i) => `${i + 1}. ${lines[i] ? `GỐC: ${lines[i]}\n   VIỆT: ` : ""}${t}`).join("\n")}`;
  const chars = sys.length + user.length;
  const tries = keyed(engine) ? [engine, engine] : (engine?.models || TRANSLATORS).map((m) => ({ models: [m] }));
  for (const eng of tries) {
    try {
      const j = looseJson(await llm(env, [{ role: "system", content: sys }, { role: "user", content: user }], { max: Math.min(4000, 600 + Math.round(chars * 0.4)), json: true, engine: eng }));
      const score = Number(j?.score);
      if (!j || !Number.isFinite(score) || score < 0 || score > 10) continue;
      const seen = new Set();
      const issues = (Array.isArray(j.issues) ? j.issues : []).map((x) => ({
        i: Math.round(Number(x?.i)) - 1, kind: GRADE_KINDS.includes(x?.kind) ? x.kind : "unnatural",
        note: String(x?.note || "").trim().slice(0, 160), fix: String(x?.fix || "").replace(/^\s*\d+[.)]\s*/, "").replace(/^VIỆT:\s*/i, "").trim().slice(0, 300),
      })).filter((x) => x.i >= 0 && x.i < n && !seen.has(x.i) && seen.add(x.i) && (x.note || x.fix) && x.fix !== vi[x.i]);
      return { score: Math.round(score * 10) / 10, issues };
    } catch (e) { if (e.quota || (keyed(engine) && e.status && e.status !== 503)) throw e; console.warn("grade", e?.message); }
  }
  throw httpErr(503, "AI không chấm được đoạn này");
}

// ---------- Tra thông tin phim 18+ theo mã bằng AI có tìm kiếm web (khi không có khoá FANZA) ----------
// Gemini + Google Search (miễn phí với khoá AI Studio); lỗi / không có khoá → ChatGPT + web search. Trả null nếu không tìm thấy.
const ADULT_LOOKUP_PROMPT = (code) => `Tra cứu phim người lớn Nhật Bản (JAV) có mã sản phẩm "${code}". Hãy dùng tìm kiếm web, ưu tiên trang chính thức của hãng / FANZA / DMM.
Chỉ trả về MỘT đối tượng JSON (không giải thích, không markdown) dạng:
{"found": true, "code": "${code}", "title_ja": "tên gốc tiếng Nhật", "title_vi": "tên dịch tiếng Việt tự nhiên, ngắn gọn",
 "actresses": ["tên diễn viên (romaji)"], "genres_vi": ["thể loại bằng tiếng Việt, tối đa 8"], "studio": "hãng", "label": "nhãn",
 "series": "loạt phim hoặc null", "director": "đạo diễn hoặc null", "release_date": "YYYY-MM-DD", "minutes": 120,
 "summary_vi": "1–2 câu giới thiệu trung tính bằng tiếng Việt, không miêu tả chi tiết tình dục"}
Chỉ điền thông tin tìm thấy chắc chắn cho ĐÚNG mã ${code}; trường nào không chắc thì để null. Không tìm thấy đúng mã thì trả {"found": false}.`;
const firstJson = (text) => { const m = String(text || "").match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } };
function cleanAdultInfo(j, code) {
  if (!j?.found) return null;
  const s = (x, n) => (typeof x === "string" ? x.trim().slice(0, n) : "") || null;
  const list = (x, n, m) => (Array.isArray(x) ? x : []).map((y) => s(y, m)).filter(Boolean).slice(0, n);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(j.release_date || "")) ? j.release_date : null;
  return {
    code, title: s(j.title_ja, 200) || "", cast: list(j.actresses, 20, 40), genres: [], maker: s(j.studio, 60), label: s(j.label, 60),
    series: s(j.series, 100), director: s(j.director, 60), date, year: date ? Number(date.slice(0, 4)) : null,
    minutes: Number(j.minutes) > 0 && Number(j.minutes) < 2000 ? Math.round(Number(j.minutes)) : null,
    vi: { title: s(j.title_vi, 200), genres: list(j.genres_vi, 8, 30), summary: s(j.summary_vi, 600) },
  };
}
export async function adultWebLookup(env, code, { geminiKey, openaiKey } = {}) {
  const prompt = ADULT_LOOKUP_PROMPT(code);
  let lastErr = null;
  if (geminiKey) {
    try {
      const safetySettings = ["HARM_CATEGORY_HARASSMENT", "HARM_CATEGORY_HATE_SPEECH", "HARM_CATEGORY_SEXUALLY_EXPLICIT", "HARM_CATEGORY_DANGEROUS_CONTENT"]
        .map((category) => ({ category, threshold: "BLOCK_ONLY_HIGH" }));
      const res = await geminiFetch(env, `https://generativelanguage.googleapis.com/v1beta/models/${ENGINES["gemini-flash"].gemini}:generateContent`, {
        method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": geminiKey },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], tools: [{ google_search: {} }], safetySettings,
          generationConfig: { temperature: 0.2, maxOutputTokens: 4000 } }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw httpErr(res.status === 429 ? 429 : 503, res.status === 429 ? "Hết lượt Gemini lúc này" : "Gemini lỗi: " + String(j.error?.message || res.status).slice(0, 120));
      const text = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
      return { info: cleanAdultInfo(firstJson(text), code), via: "Gemini + Google Search" };
    } catch (e) { lastErr = e; }
  }
  if (openaiKey) {
    for (const model of ENGINES["gpt-sol"].openai) {
      const res = await fetch("https://api.openai.com/v1/responses", {
        method: "POST", headers: { authorization: `Bearer ${openaiKey}`, "content-type": "application/json" },
        body: JSON.stringify({ model, input: prompt, tools: [{ type: "web_search" }], max_output_tokens: 4000, store: false }),
      }).catch(() => null);
      const j = await res?.json().catch(() => ({}));
      if (res?.ok) {
        const text = (j.output || []).filter((o) => o?.type === "message").flatMap((o) => o.content || []).map((c) => c?.text || "").join("");
        return { info: cleanAdultInfo(firstJson(text), code), via: "ChatGPT + tìm kiếm web" };
      }
      lastErr = httpErr(res?.status || 503, "ChatGPT lỗi: " + String(j?.error?.message || res?.status || "mạng").slice(0, 120));
      if (res?.status !== 404) break;
    }
  }
  if (lastErr) throw lastErr;
  return null; // chưa có khoá Gemini / OpenAI
}
