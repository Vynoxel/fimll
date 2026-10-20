// Căn phụ đề khớp tiếng: đọc tiếng phim (thẳng từ nguồn lưu, ngay trên máy), tìm chỗ có người nói (năng lượng dải tiếng nói),
// rồi (1) tìm độ lệch chung của cả bộ phụ đề, (2) kéo đầu / cuối từng câu về đúng chỗ bắt đầu / ngừng nói gần nhất.
// Không tốn lượt AI. Nhạc nền to có thể làm lệch vài câu — luôn xem thử trước khi duyệt.
const LIB = new URL("./vendor/mediabunny-1.60.0.min.mjs", import.meta.url).href;
const FPS = 20; // 1 khung = 50 ms

// Bản đồ tiếng nói: Uint8Array mỗi khung 50 ms (1 = có người nói)
export async function speechMap(url, { onProgress, signal } = {}) {
  const MB = await import(LIB);
  const input = new MB.Input({ source: new MB.UrlSource(url, { requestInit: { credentials: "same-origin", headers: { "x-fimll-tool": "1" } }, parallelism: 4 }), formats: MB.ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error("Phim không có tiếng");
    if (!(await track.canDecode())) throw new Error("Trình duyệt không đọc được tiếng của phim này (thử Chrome / Edge bản mới)");
    const total = await input.computeDuration();
    const energy = new Float32Array(Math.ceil(total * FPS) + FPS);
    // Lọc dải tiếng nói (~250–3500 Hz) bằng 2 bộ lọc một cực, cộng năng lượng theo khung
    let lp1 = 0, lp2 = 0, t0 = Date.now();
    for await (const { buffer, timestamp } of new MB.AudioBufferSink(track).buffers()) {
      if (signal?.aborted) throw Object.assign(new Error("Đã huỷ"), { cancelled: true });
      const sr = buffer.sampleRate, ch = buffer.numberOfChannels, n = buffer.length;
      const aHi = Math.exp((-2 * Math.PI * 3500) / sr), aLo = Math.exp((-2 * Math.PI * 250) / sr);
      const data = [...Array(ch)].map((_, c) => buffer.getChannelData(c));
      const per = sr / FPS;
      for (let i = 0; i < n; i++) {
        let x = 0;
        for (let c = 0; c < ch; c++) x += data[c][i];
        x /= ch;
        lp1 = aHi * lp1 + (1 - aHi) * x;     // bỏ tiếng rít cao
        lp2 = aLo * lp2 + (1 - aLo) * lp1;   // phần trầm (tiếng bass, tiếng động)
        const v = lp1 - lp2;                 // còn lại dải tiếng nói
        const f = Math.floor((timestamp + i / sr) * FPS);
        if (f >= 0 && f < energy.length) energy[f] += (v * v) / per;
      }
      if (Date.now() - t0 > 400) { t0 = Date.now(); onProgress?.(Math.min(99, (timestamp / total) * 100)); }
    }
    // Ngưỡng thích nghi: so với nền ồn xung quanh (phân vị 20% trong 6 giây) — nhạc nền đều không bị coi là lời
    const db = energy.map((e) => 10 * Math.log10(e + 1e-10));
    const W = 6 * FPS, out = new Uint8Array(db.length);
    for (let i = 0; i < db.length; i += FPS / 2) {
      const win = Array.from(db.subarray(Math.max(0, i - W / 2), Math.min(db.length, i + W / 2))).sort((a, b) => a - b);
      const floor = win[Math.floor(win.length * 0.2)], peak = win[Math.floor(win.length * 0.95)];
      const thr = Math.max(floor + 6, floor + (peak - floor) * 0.35, -70);
      for (let k = i; k < Math.min(db.length, i + FPS / 2); k++) out[k] = db[k] > thr ? 1 : 0;
    }
    // Lấp lỗ ngắn (< 0,25 s giữa các tiếng), bỏ tiếng động lẻ (< 0,15 s)
    const fill = (val, maxLen) => { for (let i = 0; i < out.length;) { if (out[i] === val) { i++; continue; } let j = i; while (j < out.length && out[j] !== val) j++; if (j - i <= maxLen && i > 0 && j < out.length) out.fill(val, i, j); i = j; } };
    fill(1, 5); fill(0, 3);
    onProgress?.(100);
    return { map: out, fps: FPS, total };
  } finally {
    input.dispose?.();
  }
}

// cues: [{ s, e, t }] → { cues, offset (giây, lệch chung đã sửa), moved (số câu chỉnh đầu / cuối) }
export function align(cues, { map, fps }) {
  const on = (t) => map[Math.round(t * fps)] === 1;
  const cover = (s, e) => { let k = 0, n = 0; for (let t = s; t < e; t += 1 / fps) { n++; if (on(t)) k++; } return n ? k / n : 0; };
  // (1) Độ lệch chung: thử dời cả bộ phụ đề −8 … +8 giây, chọn chỗ câu trùng tiếng nói nhiều nhất
  const sample = cues.filter((_, i) => i % Math.max(1, Math.floor(cues.length / 150)) === 0);
  const score = (d) => sample.reduce((a, c) => a + cover(c.s + d, c.e + d), 0);
  let best = 0, bestScore = score(0);
  for (let d = -8; d <= 8.001; d += 0.1) { const sc = score(d); if (sc > bestScore * 1.03 + 0.5) { bestScore = sc; best = +d.toFixed(2); } }
  // (2) Từng câu: đầu câu về chỗ bắt đầu nói gần nhất (±1 giây), cuối câu về chỗ ngừng nói gần nhất
  const onset = (t, w) => { let pick = null; for (let x = t - w; x <= t + w; x += 1 / fps) if (on(x) && !on(x - 1 / fps) && (pick == null || Math.abs(x - t) < Math.abs(pick - t))) pick = x; return pick; };
  const offset = (t, w) => { let pick = null; for (let x = t - w; x <= t + w; x += 1 / fps) if (!on(x) && on(x - 1 / fps) && (pick == null || Math.abs(x - t) < Math.abs(pick - t))) pick = x; return pick; };
  let moved = 0;
  const out = cues.map((c) => ({ ...c, s: Math.max(0, c.s + best), e: Math.max(0.3, c.e + best) }));
  out.forEach((c, i) => {
    const prevEnd = i ? out[i - 1].e : 0, nextS = out[i + 1]?.s ?? Infinity;
    const len = String(c.t || "").replace(/\n/g, " ").length, need = Math.min(6, 0.8 + len * 0.05);
    let s = c.s, e = c.e;
    const o = onset(c.s, 1);
    if (o != null && o >= prevEnd - 0.05) s = Math.max(prevEnd, o - 0.05);
    const f = offset(Math.max(s + need * 0.6, c.e + (s - c.s)), 1.2);
    if (f != null && f > s + 0.6) e = f + 0.25;
    else e = Math.max(c.e + (s - c.s), s + need * 0.7);
    e = Math.min(Math.max(e, s + Math.min(need, 1.2)), nextS - 0.05, s + 8);
    if (Math.abs(s - c.s) > 0.08 || Math.abs(e - c.e) > 0.08) moved++;
    c.s = +s.toFixed(3); c.e = +Math.max(e, s + 0.4).toFixed(3);
  });
  return { cues: out, offset: best, moved };
}
