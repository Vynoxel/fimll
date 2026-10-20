// Phụ đề AI: đọc tiếng của phim (thẳng từ nguồn lưu, từng đoạn), đổi về 16 kHz mono, cắt ~30 giây ở chỗ lặng nhất
// rồi gửi máy chủ chép lời + dịch (Workers AI). Chạy trên trang quản trị — chỉ đọc phần tiếng, không cần tải cả phim về máy.
const LIB = new URL("./vendor/mediabunny-1.60.0.min.mjs", import.meta.url).href;
const RATE = 16_000, CHUNK = 30, LOOK = 4; // đoạn 30 giây, tìm chỗ lặng trong 4 giây cuối
const PARALLEL = 3;

function wav(samples) {
  const buf = new ArrayBuffer(44 + samples.length * 2), v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true);
  v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true);
  return new Uint8Array(buf);
}
const b64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

// Đổi tần số mẫu bằng nội suy tuyến tính (tiếng nói 16 kHz là đủ cho nhận diện)
function resample(input, from) {
  if (from === RATE) return input;
  const ratio = from / RATE, out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const x = i * ratio, j = Math.floor(x), f = x - j;
    out[i] = input[j] * (1 - f) + (input[j + 1] ?? input[j]) * f;
  }
  return out;
}
// ---------- Nghe chuyên sâu: làm rõ giọng nói trước khi gửi AI (phim nhiều nhạc, tiếng nổ, tiếng ồn) ----------
// Lọc biquad (RBJ): cắt trầm < 120 Hz (bass, tiếng nổ), cắt cao > 5 kHz (rít), nâng nhẹ 2,5 kHz (độ rõ chữ)
function biquad(x, type, f0, q = 0.707, gainDb = 0) {
  const w = (2 * Math.PI * f0) / RATE, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q), A = Math.pow(10, gainDb / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === "hp") { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === "lp") { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else { b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; }
  const out = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const y = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = y; out[i] = y;
  }
  return out;
}
// Tự cân âm lượng (AGC): câu nói nhỏ bị nhạc lấn được khuếch đại, đoạn quá to được hạ → AI nghe đều tay
function enhance(x) {
  let y = biquad(biquad(biquad(x, "hp", 120), "lp", 5000), "peak", 2500, 1, 4);
  const W = Math.floor(RATE * 0.05), target = 0.1;
  let g = 1;
  for (let i = 0; i < y.length; i += W) {
    let e = 0;
    const end = Math.min(y.length, i + W);
    for (let k = i; k < end; k++) e += y[k] * y[k];
    const rms = Math.sqrt(e / (end - i)) + 1e-6;
    const want = rms < 0.002 ? 1 : Math.max(0.5, Math.min(10, target / rms)); // im lặng thì không kéo ồn lên
    g = g * 0.8 + want * 0.2;
    for (let k = i; k < end; k++) y[k] = Math.max(-1, Math.min(1, y[k] * g));
  }
  return y;
}
// Trộn về 1 kênh: phim 5.1 → ưu tiên kênh giữa (C, nơi chứa lời thoại); stereo → trung bình (giọng thường nằm giữa)
function toMono(buffer, deep) {
  const ch = buffer.numberOfChannels, len = buffer.length, mono = new Float32Array(len);
  const w = deep && ch >= 6 ? [0.3, 0.3, 1.4, 0, 0.15, 0.15] : null;
  let sum = 0;
  for (let c = 0; c < ch; c++) {
    const k = w ? (w[c] ?? 0.1) : 1;
    if (!k) continue;
    sum += k;
    const d = buffer.getChannelData(c);
    for (let i = 0; i < len; i++) mono[i] += d[i] * k;
  }
  if (sum && sum !== 1) for (let i = 0; i < len; i++) mono[i] /= sum;
  return mono;
}

// Vị trí lặng nhất (năng lượng thấp nhất trong cửa sổ 0,2 giây) trong khoảng [a, b)
function quietest(x, a, b) {
  const w = RATE / 5;
  let best = b, min = Infinity;
  for (let i = a; i + w <= b; i += w / 2) {
    let e = 0;
    for (let k = i; k < i + w; k += 4) e += x[k] * x[k];
    if (e < min) { min = e; best = i + w / 2; }
  }
  return Math.floor(best);
}

// send(chunk) → { cues, lang }; onProgress({ pct, done, left }) ; trả về { cues, lang }
// startAt: nghe tiếp từ giây này (làm tiếp phần đã lưu khi hết lượt AI); onChunk({ n, start, end, cues, lang }): mỗi đoạn xong (kể cả đoạn lặng)
// deep: nghe chuyên sâu — đoạn 15 giây, làm rõ giọng trước khi gửi, AI không lọc bỏ đoạn "có vẻ không phải tiếng nói"
// hear: "openai" | "gemini" | null — AI nghe cả phim; hint: từ vựng gợi ý (tên riêng). Trả thêm words (mốc giờ từng chữ, nếu AI có)
export async function generate({ url, send, onProgress, signal, lang, startAt = 0, onChunk, deep = false, hear = null, hint = "" }) {
  const CH = deep ? 15 : CHUNK;
  const MB = await import(LIB);
  const input = new MB.Input({ source: new MB.UrlSource(url, { requestInit: { credentials: "same-origin", headers: { "x-fimll-tool": "1" } }, parallelism: 4 }), formats: MB.ALL_FORMATS });
  const stop = () => { if (signal?.aborted) throw Object.assign(new Error("Đã huỷ"), { cancelled: true }); };
  let ticker = null; // nhắc tiến độ mỗi 2 giây (kể cả khi đang chờ AI)
  // Bấm dừng → thôi chờ ngay cả những đoạn đang chờ AI trả lời
  const aborted = new Promise((_, rej) => signal?.addEventListener("abort", () => rej(Object.assign(new Error("Đã huỷ"), { cancelled: true })), { once: true }));
  aborted.catch(() => {});
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error("Phim không có tiếng");
    if (!(await track.canDecode())) throw new Error("Trình duyệt không đọc được tiếng của phim này (thử Chrome / Edge bản mới)");
    const total = await input.computeDuration();
    const sink = new MB.AudioBufferSink(track);
    // Tiếng 16 kHz chưa gửi (bộ đệm cấp sẵn, không cấp phát lại mỗi khối nhỏ), bắt đầu từ giây pcmStart
    let pcm = new Float32Array((CHUNK + LOOK) * RATE * 2), used = 0, pcmStart = null;
    const pending = new Set(), results = [];
    let detected = lang || null, sent = 0, doneSec = startAt, err = null;
    let glossary = ""; // sổ tên riêng / xưng hô do AI ghi lại, gửi kèm đoạn sau để cả phim dịch nhất quán
    const t0 = Date.now();
    let readSec = startAt, lastAsk = 0; // đã đọc (giải mã) tới giây nào; lúc gửi đoạn gần nhất chưa có trả lời
    // pct: phần AI đã nghe xong; read: phần tiếng phim đã đọc; wait: số giây đang chờ AI trả lời (khi chưa có đoạn nào xong)
    const report = () => {
      const pct = total ? Math.min(99, ((doneSec - startAt) / Math.max(1, total - startAt)) * 100) : 0, spent = (Date.now() - t0) / 1000;
      onProgress?.({ pct, left: pct > 2 ? (spent / pct) * (100 - pct) : null, read: total ? Math.min(100, (readSec / total) * 100) : 0,
        sent, waiting: pending.size, wait: pending.size && lastAsk ? Math.round((Date.now() - lastAsk) / 1000) : 0 });
    };
    ticker = setInterval(report, 2000);
    // Ngôn ngữ phim: Whisper tự nhận từng đoạn dễ nhầm ở đoạn ồn / có nhạc (đoạn tiếng Nhật ra tiếng Nga, Bồ Đào Nha…).
    // Chưa biết trước → bỏ phiếu theo các đoạn đầu có lời, đủ phiếu mới chốt; sau đó mọi đoạn nghe đúng ngôn ngữ đã chốt,
    // đoạn đã nghe trước khi chốt mà lệch ngôn ngữ thì nghe lại.
    const votes = {}, early = [];
    const emit = (n, start, end, r) => { results[n] = r; onChunk?.({ n, start, end, cues: r.cues, lang: r.lang || detected }); };
    const fixLang = async (x) => {
      if (!detected || !x.r.cues.length || !x.r.lang || x.r.lang === detected) return x.r;
      try { const r2 = await hearChunk(x.samples, x.start, detected, []); return { ...r2, lang: detected }; }
      catch (e2) { if (e2.cancelled || e2.quota) throw e2; return { ...x.r, cues: [] }; } // nghe lại không được → bỏ câu sai ngôn ngữ
    };
    const settleEarly = async () => {
      const list = early.splice(0);
      for (const x of list) emit(x.n, x.start, x.end, await fixLang(x));
    };
    // Gửi một đoạn cho AI nghe, thử lại khi lỗi mạng / AI bận
    const hearChunk = async (samples, start, lng, ctx) => {
      for (let attempt = 0; ; attempt++) {
        try {
          // Mỗi đoạn tối đa 90 giây: AI không trả lời → thử lại (không treo mãi ở 0%)
          // Quá giờ / bấm dừng → huỷ hẳn yêu cầu đang chờ (không để chạy ngầm tốn thêm lượt AI)
          lastAsk ||= Date.now();
          const ac = new AbortController(), kill = () => ac.abort();
          signal?.addEventListener("abort", kill, { once: true });
          let tm;
          const r = await Promise.race([
            send({ audio: b64(wav(deep ? enhance(samples) : samples)), start, lang: lng || null, context: ctx, glossary, deep,
              ...(hear ? { hear } : {}), ...(hint ? { hint } : {}) }, { signal: ac.signal }),
            new Promise((_, rej) => { tm = setTimeout(() => { kill(); rej(Object.assign(new Error("AI không trả lời sau 90 giây"), { status: 504 })); }, 90_000); }),
            aborted,
          ]).finally(() => { clearTimeout(tm); signal?.removeEventListener("abort", kill); });
          lastAsk = Date.now();
          return r;
        } catch (e2) {
          if (e2.cancelled || e2.quota || attempt >= 3 || e2.status === 400 || e2.status === 403 || e2.status === 413) throw e2;
          await new Promise((res) => setTimeout(res, 3000 * (attempt + 1)));
        }
      }
    };
    const flush = async (samples, start) => {
      // Đoạn quá lặng (nhạc nền nhỏ, im lặng) → bỏ qua, không tốn lượt AI
      let e = 0;
      for (let i = 0; i < samples.length; i += 8) e += samples[i] * samples[i];
      const n = sent++;
      const end = start + samples.length / RATE;
      if (e / (samples.length / 8) < 1e-6) { doneSec += samples.length / RATE; report(); onChunk?.({ n, start, end, cues: [], lang: detected }); return; }
      const ctx = results.slice(-1)[0]?.cues.slice(-3).map((c) => c.src || c.t) || [];
      while (pending.size >= PARALLEL) await Promise.race([...pending, aborted]);
      if (err) throw err;
      stop();
      const p = (async () => {
        const asked = detected;
        let r = await hearChunk(samples, start, asked, ctx);
        if (r.glossary) glossary = r.glossary;
        // Đoạn gửi đi khi chưa chốt ngôn ngữ mà giờ đã chốt (đoạn khác vừa chốt) → lệch thì nghe lại theo ngôn ngữ đã chốt
        if (!asked && detected) { r = await fixLang({ samples, start, r }); return emit(n, start, end, r); }
        if (asked) return emit(n, start, end, r);
        // Chưa chốt: bỏ phiếu (mỗi đoạn có lời một phiếu), giữ tiếng của đoạn để nghe lại nếu lệch; chưa báo đoạn ra ngoài
        const said = r.cues.map((c) => c.src || c.t).join(" ").replace(/[\s\p{P}\d]/gu, "");
        if (r.lang && said.length >= 6) votes[r.lang] = (votes[r.lang] || 0) + 1;
        early.push({ n, start, end, samples, r });
        const tot = Object.values(votes).reduce((a, b) => a + b, 0), [top, k] = Object.entries(votes).sort((a, b) => b[1] - a[1])[0] || [];
        if ((tot >= 3 && k / tot >= 0.6) || tot >= 6) { detected = top; await settleEarly(); }
      })().then(() => { doneSec += samples.length / RATE; report(); }, (e2) => { err ||= e2; }).finally(() => pending.delete(p));
      pending.add(p);
    };
    for await (const buf of sink.buffers(startAt > 0 ? startAt : undefined)) {
      stop();
      if (err) throw err;
      const { buffer, timestamp } = buf;
      readSec = timestamp + buffer.duration;
      // Gộp các kênh thành 1 (mono) rồi đổi về 16 kHz
      const part = resample(toMono(buffer, deep), buffer.sampleRate);
      if (pcmStart == null) pcmStart = Math.max(0, timestamp);
      if (used + part.length > pcm.length) { const big = new Float32Array((used + part.length) * 2); big.set(pcm.subarray(0, used)); pcm = big; }
      pcm.set(part, used); used += part.length;
      while (used >= (CH + LOOK) * RATE) {
        const cut = quietest(pcm, CH * RATE, (CH + LOOK) * RATE);
        await flush(pcm.slice(0, cut), pcmStart);
        pcm.copyWithin(0, cut, used); used -= cut;
        pcmStart += cut / RATE;
      }
    }
    if (used > RATE / 2) await flush(pcm.slice(0, used), pcmStart ?? 0);
    await Promise.race([Promise.all(pending), aborted]);
    if (err) throw err;
    // Phim ngắn / ít lời chưa đủ phiếu: chốt theo ngôn ngữ nhiều phiếu nhất rồi báo nốt các đoạn đang giữ
    if (early.length) {
      detected ||= Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
      await Promise.race([settleEarly(), aborted]);
    }
    stop();
    const cues = results.filter(Boolean).flatMap((r) => r.cues).sort((a, b) => a.s - b.s);
    const words = results.filter(Boolean).flatMap((r) => r.words || []).sort((a, b) => a.s - b.s);
    onProgress?.({ pct: 100, left: 0, read: 100 });
    return { cues, lang: detected, words };
  } finally {
    clearInterval(ticker);
    input.dispose?.();
  }
}

// Nghe lại riêng từng khoảng (chỗ có tiếng người mà chưa có phụ đề): ranges [{ s, e }] → cues (mốc giờ trong phim)
// "Bằng mọi giá": mỗi khoảng thử lần lượt các cách nghe (order) tới khi nghe ra: OpenAI → Gemini → Workers AI (giọng đã làm rõ)
// → Workers AI (âm thanh gốc, khung rộng thêm 1,5 giây mỗi bên). Khoảng nào vẫn không ra → trả trong `unheard`.
// shouldStop(): dừng "mềm" — nghe xong khoảng đang nghe (đã trả tiền) rồi mới dừng, không huỷ ngang yêu cầu
export async function transcribeRanges({ url, ranges, send, lang, signal, onProgress, order = ["gemini", "whisper", "raw"], hint = "", shouldStop = null, strict = false, pad = 0.4, sendBin = null }) {
  const MB = await import(LIB);
  const input = new MB.Input({ source: new MB.UrlSource(url, { requestInit: { credentials: "same-origin", headers: { "x-fimll-tool": "1" } }, parallelism: 4 }), formats: MB.ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) return [];
    const sink = new MB.AudioBufferSink(track), out = [], unheard = [];
    const clip = async (s, e, deep) => {
      const parts = [];
      let first = null;
      for await (const { buffer, timestamp } of sink.buffers(Math.max(0, s), e)) {
        if (first == null) first = timestamp;
        parts.push(resample(toMono(buffer, deep), buffer.sampleRate));
      }
      if (!parts.length) return null;
      const len = parts.reduce((n, x) => n + x.length, 0), pcm = new Float32Array(len);
      let at = 0; for (const x of parts) { pcm.set(x, at); at += x.length; }
      const from = Math.max(0, Math.round((Math.max(0, s) - first) * RATE)), to = Math.min(len, Math.round((e - first) * RATE));
      return to - from < RATE / 2 ? null : pcm.slice(from, to);
    };
    const inside = (c, r) => c.e > r.s - 0.3 && c.s < r.e + 0.3; // chỉ nhận câu nằm trong khoảng đang nghe
    // Hết lượt / hết credit ở một cách nghe → bỏ cách đó cho các khoảng sau; mọi cách đều hết → dừng hẳn, báo kèm phần đã nghe được
    // (err.partial: câu đã nghe, err.doneRanges: số khoảng đã xong) để lưu lại và làm tiếp sau
    const dead = new Set(), kindOf = (how) => (how === "raw" || how === "whisper" ? "wai" : how);
    // Model trả phí (GPT, OpenAI Whisper): một khoảng đã có model trả lời (kể cả không ra lời) thì không gọi thêm model trả phí khác
    // — đoạn nhạc / tiếng ồn không tốn tiền 2 lần; chỉ thử tiếp cách nghe miễn phí (Gemini, Workers AI)
    const PAID = new Set(["gpt", "openai"]);
    // failed: khoảng mà mọi cách nghe đều lỗi (không phải "không có lời") → làm tiếp sẽ nghe lại; lỗi 3 khoảng liền → dừng, báo đúng lỗi
    const failed = new Set();
    let errStreak = 0;
    const stopped = (k) => Object.assign(new Error("Đã huỷ"), { cancelled: true, partial: out, doneRanges: k, failed });
    for (let k = 0; k < ranges.length; k++) {
      if (signal?.aborted || shouldStop?.()) throw stopped(k);
      const r0 = ranges[k];
      let got = [], quota = null, tried = 0, answered = false, lastErr = null;
      for (const how of order) {
        if (dead.has(kindOf(how))) continue;
        if (answered && PAID.has(how)) continue;
        // Model đám mây (GPT, OpenAI, Gemini): gửi tiếng gốc, nới 0,4 giây mỗi bên (mốc giờ cũ do Whisper đặt có thể lệch);
        // bộ lọc "làm rõ giọng" chỉ dành cho Whisper Workers AI (với model mới nó làm méo tiếng, kéo tiếng ồn lên)
        const cloud = ["gpt", "openai", "gemini"].includes(how);
        const wide = how === "raw" ? 1.5 : cloud ? pad : 0, s = Math.max(0, r0.s - wide), e = r0.e + wide;
        const pcm = await clip(s, e, how !== "raw" && !cloud);
        if (!pcm) { tried++; break; }
        try {
          let tm; // tối đa 60 giây mỗi lần nghe — không trả lời thì huỷ yêu cầu, thử cách nghe kế tiếp
          const ac = new AbortController(), kill = () => ac.abort();
          signal?.addEventListener("abort", kill, { once: true });
          // GPT / OpenAI: gửi thẳng WAV nhị phân (sendBin) — nhẹ cho máy chủ; máy chủ quá tải (502/503/504) → thử lại 1 lần sau 2 giây
          const bytes = wav(how === "raw" || cloud ? pcm : enhance(pcm));
          const once = () => (sendBin && (how === "gpt" || how === "openai")
            ? sendBin(bytes, { start: s, lang, hear: how, hint }, { signal: ac.signal })
            : send({ audio: b64(bytes), start: s, lang, deep: true, hint, hear: ["openai", "gemini", "gpt"].includes(how) ? how : null, ...(strict ? { strict: true } : {}) }, { signal: ac.signal }));
          const r = await Promise.race([once().catch(async (e) => {
              if (![502, 503, 504].includes(e?.status) || signal?.aborted) throw e;
              await new Promise((res) => setTimeout(res, 2000));
              return once();
            }),
            new Promise((_, rej) => { tm = setTimeout(() => { ac.abort(); rej(new Error("AI không trả lời")); }, 90_000); })])
            .finally(() => { clearTimeout(tm); signal?.removeEventListener("abort", kill); });
          tried++; answered = true;
          got = (r.cues || []).filter((c) => String(c.src || c.t || "").trim() && inside(c, r0));
        } catch (err) {
          if (err.cancelled || signal?.aborted) throw stopped(k);
          if (err.quota) { quota ||= err; dead.add(kindOf(how)); } else { tried++; lastErr = err; }
        }
        if (got.length) break;
      }
      if (!got.length && quota && !tried) throw Object.assign(quota, { partial: out, doneRanges: k, failed });
      if (!answered && lastErr) {
        failed.add(k);
        if (++errStreak >= 3) throw Object.assign(lastErr, { partial: out, doneRanges: k + 1, failed, hearFail: true });
      } else errStreak = 0;
      if (got.length) out.push(...got); else if (!failed.has(k)) unheard.push(r0);
      onProgress?.(((k + 1) / ranges.length) * 100);
    }
    out.unheard = unheard;
    out.failed = failed;
    return out;
  } finally {
    input.dispose?.();
  }
}
