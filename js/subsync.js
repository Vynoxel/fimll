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
    const energy = new Float32Array(Math.ceil(total * FPS) + FPS), full = new Float32Array(energy.length);
    // Lọc dải tiếng nói (~250–3500 Hz) bằng 2 bộ lọc một cực, cộng năng lượng theo khung
    let lp1 = 0, lp2 = 0, t0 = Date.now();
    for await (const { buffer, timestamp } of new MB.AudioBufferSink(track).buffers()) {
      if (signal?.aborted) throw Object.assign(new Error("Đã huỷ"), { cancelled: true });
      const sr = buffer.sampleRate, ch = buffer.numberOfChannels, n = buffer.length;
      const aHi = Math.exp((-2 * Math.PI * 3500) / sr), aLo = Math.exp((-2 * Math.PI * 250) / sr);
      const data = [...Array(ch)].map((_, c) => buffer.getChannelData(c));
      // Phim 5.1: lời thoại nằm ở kênh giữa (C) → ưu tiên kênh đó, bớt nhạc / hiệu ứng ở các kênh khác
      const wt = ch >= 6 ? [0.25, 0.25, 1.5, 0, 0.1, 0.1] : Array(ch).fill(1), wsum = wt.reduce((a, b) => a + b, 0);
      const per = sr / FPS;
      for (let i = 0; i < n; i++) {
        let x = 0;
        for (let c = 0; c < ch; c++) if (wt[c]) x += data[c][i] * (wt[c] ?? 0.1);
        x /= wsum;
        lp1 = aHi * lp1 + (1 - aHi) * x;     // bỏ tiếng rít cao
        lp2 = aLo * lp2 + (1 - aLo) * lp1;   // phần trầm (tiếng bass, tiếng động)
        const v = lp1 - lp2;                 // còn lại dải tiếng nói
        const f = Math.floor((timestamp + i / sr) * FPS);
        if (f >= 0 && f < energy.length) { energy[f] += (v * v) / per; full[f] += (x * x) / per; }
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
    // Phân biệt giọng người với nhạc / tiếng ồn: giọng tập trung ở dải lời (tỷ lệ cao) và lên xuống theo nhịp âm tiết (dao động mạnh trong ~0,5 giây);
    // nhạc nền, tiếng máy đều đều → bỏ
    for (let i = 0; i < out.length; i++) {
      if (!out[i]) continue;
      const ratio = energy[i] / (full[i] + 1e-10);
      let m = 0, m2 = 0, k = 0;
      for (let j = Math.max(0, i - 5); j <= Math.min(db.length - 1, i + 5); j++) { m += db[j]; m2 += db[j] * db[j]; k++; }
      const sd = Math.sqrt(Math.max(0, m2 / k - (m / k) ** 2)); // độ dao động (dB)
      if (ratio < 0.25 && sd < 4) out[i] = 0;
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

// Căn chuyên sâu bằng AI: segs = câu AI nghe được (mốc giờ thật, có chữ gốc). Kéo đầu / cuối từng câu phụ đề về mốc gần nhất;
// có lời gốc (srcOf) thì ưu tiên đoạn AI có chữ giống nhất. Trả { cues, moved, matched }
const words = (t) => new Set(String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9' ]+/g, " ").split(" ").filter((w) => w.length > 1));
const similar = (a, b) => { const A = words(a), B = words(b); if (!A.size || !B.size) return 0; let k = 0; for (const w of A) if (B.has(w)) k++; return k / Math.min(A.size, B.size); };
// Căn theo từng chữ: dòng lời AI nghe được → danh sách chữ có mốc giờ (chia thời gian đoạn theo độ dài chữ);
// chữ của câu (lời gốc) được dò đúng vào dòng đó (±8 giây quanh giờ cũ) → đầu câu = chữ khớp đầu tiên, cuối câu = chữ khớp cuối cùng
function wordStream(segs) {
  const out = [];
  for (const x of segs) {
    const ws = String(x.t || "").split(/\s+/).filter(Boolean), total = ws.reduce((n, w) => n + w.length + 1, 0) || 1;
    let at = x.s;
    for (const w of ws) { const d = ((x.e - x.s) * (w.length + 1)) / total; out.push({ w: norm(w), s: at, e: at + d }); at += d; }
  }
  return out.filter((x) => x.w);
}
const norm = (w) => String(w).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9']/g, "");
function matchWords(src, stream, near) {
  const ws = String(src || "").split(/\s+/).map(norm).filter((w) => w.length > 1);
  if (ws.length < 1) return null;
  const pool = stream.filter((x) => Math.abs(x.s - near) < 8);
  let best = null;
  for (let i = 0; i < pool.length; i++) {
    if (pool[i].w !== ws[0] && pool[i].w !== ws[1]) continue;
    // từ vị trí i, dò tuần tự các chữ của câu (bỏ qua tối đa 2 chữ thừa giữa chừng)
    let j = i, hit = 0, last = i;
    for (const w of ws) { for (let k = j; k < Math.min(pool.length, j + 3); k++) if (pool[k].w === w) { hit++; last = k; j = k + 1; break; } }
    const score = hit / ws.length - Math.abs(pool[i].s - near) * 0.02;
    if (hit >= Math.max(1, Math.ceil(ws.length * 0.5)) && (!best || score > best.score)) best = { score, s: pool[i].s, e: pool[last].e };
  }
  return best;
}
export function alignToSegments(cues, segs, { srcOf = () => "", words = null } = {}) {
  // Có mốc giờ từng chữ thật (OpenAI) → dùng luôn; không thì ước tính từ đoạn
  const stream = words?.length ? words.map((x) => ({ w: norm(x.w), s: x.s, e: x.e })).filter((x) => x.w) : wordStream(segs);
  const S = segs.filter((x) => x.e > x.s).sort((a, b) => a.s - b.s);
  // Độ lệch chung: trung vị khoảng cách từ đầu mỗi câu tới đầu đoạn AI gần nhất (trong 4 giây)
  const near = (t, w) => { let best = null; for (const x of S) { if (x.s < t - w) continue; if (x.s > t + w) break; if (!best || Math.abs(x.s - t) < Math.abs(best.s - t)) best = x; } return best; };
  const diffs = cues.map((c) => near(c.s, 4)).map((x, i) => (x ? x.s - cues[i].s : null)).filter((d) => d != null).sort((a, b) => a - b);
  const shift = diffs.length >= Math.max(5, cues.length * 0.2) ? diffs[Math.floor(diffs.length / 2)] : 0;
  let moved = 0, matched = 0;
  const sh = Math.abs(shift) > 0.15 ? shift : 0; // lệch nhỏ thì không dời — giới hạn câu sau cũng dùng đúng độ dời này
  const out = cues.map((c) => ({ ...c, s: c.s + sh, e: c.e + sh }));
  out.forEach((c, i) => {
    const prevEnd = i ? out[i - 1].e : 0, nextS = cues[i + 1] ? cues[i + 1].s + sh : Infinity;
    const src = srcOf(cues[i], i);
    // Ưu tiên khớp từng chữ (chính xác cả với câu đã chia nhỏ); không khớp được thì khớp theo đoạn như cũ
    const wm = src ? matchWords(src, stream, c.s) : null;
    if (wm && wm.e - wm.s >= 0.2) {
      matched++;
      const s = Math.max(prevEnd, wm.s - 0.08), len = String(c.t || "").replace(/<[^>]+>/g, "").length;
      let e = Math.max(wm.e + 0.25, s + Math.min(6, 0.7 + len * 0.05));
      e = Math.min(e, nextS - 0.05, s + 8);
      if (Math.abs(s - c.s) > 0.08 || Math.abs(e - c.e) > 0.08) moved++;
      c.s = +s.toFixed(3); c.e = +Math.max(e, s + 0.5).toFixed(3);
      return;
    }
    // Ứng viên: đoạn AI chồng lên câu (±1,5 giây); điểm = trùng giờ + giống chữ
    let best = null, bestScore = 0;
    for (const x of S) {
      if (x.e < c.s - 1.5) continue;
      if (x.s > c.e + 1.5) break;
      const ov = Math.max(0, Math.min(x.e, c.e) - Math.max(x.s, c.s)) / Math.max(0.3, Math.min(x.e - x.s, c.e - c.s));
      const score = ov + (src ? similar(src, x.t) * 1.5 : 0) - Math.abs(x.s - c.s) * 0.15;
      if (score > bestScore) { bestScore = score; best = x; }
    }
    if (!best || bestScore < 0.25) return;
    matched++;
    // Một đoạn AI chứa nhiều câu (câu đã chia nhỏ) → chỉ kéo đầu câu đầu tiên / cuối câu cuối cùng của đoạn
    const sameStart = i > 0 && out[i - 1]._seg === best, sameEnd = cues[i + 1] && Math.abs((cues[i + 1].s + sh) - c.s) < best.e - best.s && best.e > cues[i + 1].s + sh + 0.3;
    let s = sameStart ? c.s : Math.max(prevEnd, best.s - 0.05);
    let e = sameEnd ? c.e : best.e + 0.2;
    e = Math.min(Math.max(e, s + 0.7), nextS - 0.05, s + 8);
    if (Math.abs(s - c.s) > 0.08 || Math.abs(e - c.e) > 0.08) moved++;
    c.s = +s.toFixed(3); c.e = +Math.max(e, s + 0.5).toFixed(3); c._seg = best;
  });
  out.forEach((c) => delete c._seg);
  return { cues: out, moved, matched, offset: +shift.toFixed(2) };
}
