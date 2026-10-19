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
export async function generate({ url, send, onProgress, signal, lang, startAt = 0, onChunk }) {
  const MB = await import(LIB);
  const input = new MB.Input({ source: new MB.UrlSource(url, { requestInit: { credentials: "same-origin", headers: { "x-fimll-tool": "1" } }, parallelism: 4 }), formats: MB.ALL_FORMATS });
  const stop = () => { if (signal?.aborted) throw Object.assign(new Error("Đã huỷ"), { cancelled: true }); };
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
    const report = () => {
      const pct = total ? Math.min(99, (doneSec / total) * 100) : 0, spent = (Date.now() - t0) / 1000;
      onProgress?.({ pct, left: pct > 2 ? (spent / pct) * (100 - pct) : null });
    };
    const flush = async (samples, start) => {
      // Đoạn quá lặng (nhạc nền nhỏ, im lặng) → bỏ qua, không tốn lượt AI
      let e = 0;
      for (let i = 0; i < samples.length; i += 8) e += samples[i] * samples[i];
      const n = sent++;
      const end = start + samples.length / RATE;
      if (e / (samples.length / 8) < 1e-6) { doneSec += samples.length / RATE; report(); onChunk?.({ n, start, end, cues: [], lang: detected }); return; }
      const ctx = results.slice(-1)[0]?.cues.slice(-3).map((c) => c.src || c.t) || [];
      while (pending.size >= PARALLEL) await Promise.race(pending);
      if (err) throw err;
      stop();
      const p = (async () => {
        for (let attempt = 0; ; attempt++) {
          try {
            const r = await send({ audio: b64(wav(samples)), start, lang: detected, context: ctx, glossary });
            if (!detected && r.lang && r.cues.length) detected = r.lang; // giữ ngôn ngữ nhận được ở đoạn đầu có lời
            if (r.glossary) glossary = r.glossary;
            results[n] = r;
            onChunk?.({ n, start, end, cues: r.cues, lang: r.lang || detected });
            return;
          } catch (e2) {
            if (e2.quota || attempt >= 3 || e2.status === 400 || e2.status === 403 || e2.status === 413) throw e2;
            await new Promise((res) => setTimeout(res, 3000 * (attempt + 1)));
          }
        }
      })().then(() => { doneSec += samples.length / RATE; report(); }, (e2) => { err ||= e2; }).finally(() => pending.delete(p));
      pending.add(p);
    };
    for await (const buf of sink.buffers(startAt > 0 ? startAt : undefined)) {
      stop();
      if (err) throw err;
      const { buffer, timestamp } = buf;
      // Gộp các kênh thành 1 (mono) rồi đổi về 16 kHz
      const ch = buffer.numberOfChannels, len = buffer.length, mono = new Float32Array(len);
      for (let c = 0; c < ch; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < len; i++) mono[i] += d[i] / ch; }
      const part = resample(mono, buffer.sampleRate);
      if (pcmStart == null) pcmStart = Math.max(0, timestamp);
      if (used + part.length > pcm.length) { const big = new Float32Array((used + part.length) * 2); big.set(pcm.subarray(0, used)); pcm = big; }
      pcm.set(part, used); used += part.length;
      while (used >= (CHUNK + LOOK) * RATE) {
        const cut = quietest(pcm, CHUNK * RATE, (CHUNK + LOOK) * RATE);
        await flush(pcm.slice(0, cut), pcmStart);
        pcm.copyWithin(0, cut, used); used -= cut;
        pcmStart += cut / RATE;
      }
    }
    if (used > RATE / 2) await flush(pcm.slice(0, used), pcmStart ?? 0);
    await Promise.all(pending);
    if (err) throw err;
    stop();
    const cues = results.filter(Boolean).flatMap((r) => r.cues).sort((a, b) => a.s - b.s);
    onProgress?.({ pct: 100, left: 0 });
    return { cues, lang: detected };
  } finally {
    input.dispose?.();
  }
}
