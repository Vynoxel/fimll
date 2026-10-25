// Dò & cắt quảng cáo (cờ bạc, nhà cái…) bị chèn vào phim.
// Dò: lấy khung hình mẫu khắp phim (dày hơn ở đầu / cuối phim — chỗ hay chèn quảng cáo), ghép 9 khung thành 1 ảnh lưới
// cho AI nhìn (Workers AI), rồi tìm đúng chỗ chuyển cảnh ở hai đầu mỗi đoạn quảng cáo.
// Cắt: ghép lại phim KHÔNG nén lại (chép nguyên gói dữ liệu, bỏ đoạn quảng cáo) → nhanh, giữ nguyên chất lượng.
import { opfs } from "./compress.js";
const LIB = new URL("./vendor/mediabunny-1.60.0.min.mjs", import.meta.url).href;
const TW = 256, TH = 144, GRID = 3; // ô 256×144, lưới 3×3
const COARSE = 8, DENSE = 2, EDGE = 240; // mẫu mỗi 8 giây; 4 phút đầu / cuối: mỗi 2 giây
const PARALLEL = 3;

const cancelled = () => Object.assign(new Error("Đã huỷ"), { cancelled: true });
const fmt = (t) => { t = Math.max(0, Math.round(t)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0"); };

// Vân tay khung hình (dHash 8×8) để so khác biệt giữa hai khung → tìm chỗ chuyển cảnh
const tiny = Object.assign(document.createElement("canvas"), { width: 9, height: 8 });
const tctx = tiny.getContext("2d", { willReadFrequently: true });
function dhash(canvas) {
  tctx.drawImage(canvas, 0, 0, 9, 8);
  const d = tctx.getImageData(0, 0, 9, 8).data, g = [];
  for (let i = 0; i < d.length; i += 4) g.push(d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11);
  const bits = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits.push(g[y * 9 + x] > g[y * 9 + x + 1] ? 1 : 0);
  return bits;
}
const dist = (a, b) => a.reduce((n, v, i) => n + (v !== b[i]), 0);
const copyCanvas = (c) => { const o = Object.assign(document.createElement("canvas"), { width: TW, height: TH }); o.getContext("2d").drawImage(c, 0, 0, TW, TH); return o; };

// Mốc lấy mẫu → khung chính (keyframe) gần nhất: giải mã khung chính rất nhanh, không phải đọc cả phim
async function sampleTimes(packets, total, signal) {
  const keys = [];
  for (let t = 0; t < total; t += (t < EDGE || t > total - EDGE ? DENSE : COARSE)) {
    if (signal?.aborted) throw cancelled();
    const k = await packets.getKeyPacket(t, { metadataOnly: true }).catch(() => null);
    if (k && (!keys.length || k.timestamp - keys[keys.length - 1] >= DENSE * 0.75)) keys.push(k.timestamp);
  }
  if (!keys.length) keys.push(0);
  return keys;
}
// Mép đoạn: khung chuyển cảnh lớn nhất trong [from, to] (mỗi 0,5 giây)
async function sceneEdge(sink, from, to, fallback, signal, step = 0.5) {
  if (to - from < step * 2) return fallback;
  const ts = []; for (let t = from; t <= to + 1e-6; t += step) ts.push(t);
  let prev = null, best = fallback, max = 10;
  for await (const wc of sink.canvasesAtTimestamps(ts)) {
    if (signal?.aborted) throw cancelled();
    if (!wc) continue;
    const h = dhash(wc.canvas);
    if (prev) { const d = dist(prev, h); if (d > max) { max = d; best = wc.timestamp; } }
    prev = h;
  }
  return best;
}

// Đọc phim qua mạng (4 luồng song song). Lỗi 416 (xin đọc quá cuối file — luồng đọc trước chạy vượt cuối file, hoặc Google Drive báo
// thoáng qua) trước đây làm hỏng cả lượt dò ("Error fetching …: 416"): giờ thử lại 1 lần, vẫn 416 thì trả "rỗng" = đã tới cuối file
async function fetch416(input, init) {
  let res = await fetch(input, init);
  if (res.status !== 416) return res;
  await new Promise((r) => setTimeout(r, 800));
  res = await fetch(input, init);
  if (res.status !== 416) return res;
  const start = Number(/bytes=(\d+)-/.exec(new Headers(init?.headers).get("range") || "")?.[1]);
  const total = Number(/\/(\d+)/.exec(res.headers.get("content-range") || "")?.[1]);
  const k = `${input}|${start}`;
  fetch416.seen.set(k, (fetch416.seen.get(k) || 0) + 1);
  if (!Number.isFinite(start) || fetch416.seen.get(k) > 3) return res; // lặp lại mãi ở cùng chỗ → để báo lỗi thật
  return new Response(new Uint8Array(0), { status: 206, headers: { "content-length": "0",
    ...(Number.isFinite(total) ? { "content-range": `bytes ${start}-${start}/${total}` } : {}) } });
}
fetch416.seen = new Map();
async function openInput(MB, url) {
  return new MB.Input({ source: new MB.UrlSource(url, { requestInit: { credentials: "same-origin", headers: { "x-fimll-tool": "1" } }, parallelism: 4, fetchFn: fetch416 }), formats: MB.ALL_FORMATS });
}

// check(image, count) → { ads: [{ tile, kind: "gambling" | "ad" | "overlay", text }] } (máy chủ gọi AI xem ảnh)
// verify(image) → { ad, kind, text, confidence }: AI xem lại riêng từng đoạn nghi ngờ (khung to hơn) để loại nhận nhầm
export async function scan({ url, check, verify, onProgress, signal }) {
  const MB = await import(LIB);
  const input = await openInput(MB, url);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error("File không có hình");
    if (!(await track.canDecode())) throw new Error("Trình duyệt không đọc được hình của phim này (thử Chrome / Edge bản mới)");
    const total = await input.computeDuration();
    const packets = new MB.EncodedPacketSink(track);
    const keys = await sampleTimes(packets, total, signal);
    const sink = new MB.CanvasSink(track, { width: TW, height: TH, fit: "fill", poolSize: 0 });
    const bigSink = new MB.CanvasSink(track, { width: 480, height: 270, fit: "fill", poolSize: 0 });
    const frames = []; // { t, canvas, hash, flag }
    const pending = new Set();
    let checked = 0, err = null;
    const t0 = Date.now();
    // Tiến độ chung: đọc khung hình 30% + AI xem 60% + tìm mép đoạn 10% — không bao giờ đi lùi
    let best = 0;
    const report = (pct) => {
      best = Math.max(best, Math.min(99.5, pct));
      const spent = (Date.now() - t0) / 1000;
      onProgress?.({ pct: best, left: best > 3 ? (spent / best) * (100 - best) : null });
    };
    const work = () => (frames.length / keys.length) * 30 + (checked / keys.length) * 60;
    const sendBatch = async (batch) => {
      while (pending.size >= PARALLEL) await Promise.race(pending);
      if (err) throw err;
      const grid = Object.assign(document.createElement("canvas"), { width: TW * GRID, height: TH * GRID });
      const g = grid.getContext("2d");
      g.fillStyle = "#000"; g.fillRect(0, 0, grid.width, grid.height);
      batch.forEach((f, i) => {
        const x = (i % GRID) * TW, y = Math.floor(i / GRID) * TH;
        g.drawImage(f.canvas, x, y, TW, TH);
        g.fillStyle = "rgba(0,0,0,.75)"; g.fillRect(x, y, 30, 24);
        g.fillStyle = "#ff0"; g.font = "bold 18px sans-serif"; g.fillText(String(i + 1), x + 8, y + 18);
        g.strokeStyle = "#000"; g.lineWidth = 3; g.strokeRect(x, y, TW, TH);
      });
      const image = grid.toDataURL("image/jpeg", 0.8).split(",")[1];
      // AI bận / lỗi tạm thời → thử lại tối đa 3 lần (chờ 4, 8 giây) trước khi báo lỗi
      const ask = async () => {
        for (let attempt = 0; ; attempt++) {
          try { return await check(image, batch.length); } catch (e) {
            if (attempt >= 2 || e.status === 400 || e.status === 401 || e.status === 403 || signal?.aborted) throw e;
            await new Promise((res) => setTimeout(res, 4000 * (attempt + 1)));
          }
        }
      };
      const p = ask().then((r) => {
        for (const a of r.ads || []) { const f = batch[a.tile - 1]; if (f) { f.flag = a.kind || "ad"; f.text = a.text || ""; f.conf = a.confidence ?? 0.5; } }
      }, (e) => { err ||= e; }).finally(() => { pending.delete(p); checked += batch.length; report(work()); });
      pending.add(p);
    };
    let batch = [];
    for await (const wc of sink.canvasesAtTimestamps(keys)) {
      if (signal?.aborted) throw cancelled();
      if (err) throw err;
      if (!wc) continue;
      const c = copyCanvas(wc.canvas);
      const f = { t: wc.timestamp, canvas: c, hash: dhash(c), flag: null };
      frames.push(f); batch.push(f);
      if (batch.length === GRID * GRID) { await sendBatch(batch); batch = []; }
      if (frames.length % 10 === 0) report(work());
    }
    if (batch.length) await sendBatch(batch);
    await Promise.all(pending);
    if (err) throw err;

    // Gom các khung bị đánh dấu liền nhau thành đoạn (bỏ "overlay": quảng cáo đè lên phim — không cắt được, chỉ báo)
    const isCut = (f) => f.flag && f.flag !== "overlay";
    const overlay = frames.filter((f) => f.flag === "overlay").length;
    const groups = [];
    frames.forEach((f, i) => {
      if (!isCut(f)) return;
      const last = groups[groups.length - 1];
      if (last && i - last.end <= 2) last.end = i; else groups.push({ start: i, end: i });
    });
    // Mép đoạn: tìm khung chuyển cảnh lớn nhất giữa khung phim cuối và khung quảng cáo đầu (mỗi 0,5 giây)
    const edge = (from, to, fallback) => sceneEdge(sink, from, to, fallback, signal);
    const segs = [];
    for (const [gi, gr] of groups.entries()) {
      report(90 + (gi / Math.max(1, groups.length)) * 9);
      const first = frames[gr.start], last = frames[gr.end];
      const before = frames[gr.start - 1], after = frames[gr.end + 1];
      const a = before ? await edge(before.t, first.t, first.t) : 0;
      const b = after ? await edge(last.t, after.t, after.t) : total;
      const mid = frames[Math.floor((gr.start + gr.end) / 2)];
      const span = frames.slice(gr.start, gr.end + 1);
      const texts = [...new Set(span.map((f) => f.text).filter(Boolean))].slice(0, 3);
      const seg = {
        a: Math.max(0, a), b: Math.min(total, b), kind: span.some((f) => f.flag === "gambling") ? "gambling" : "ad",
        text: texts.join(" · "), thumb: mid.canvas.toDataURL("image/jpeg", 0.7),
        confidence: span.reduce((n, f) => n + (f.conf ?? 0.5), 0) / span.length, hits: span.length,
      };
      // Kiểm tra lần 2: 4 khung trong đoạn, ảnh to gấp đôi → AI xác nhận; không xác nhận được thì bỏ đoạn
      if (verify) {
        const ts = [0.15, 0.4, 0.65, 0.9].map((k) => seg.a + (seg.b - seg.a) * k);
        const big = Object.assign(document.createElement("canvas"), { width: 960, height: 540 }), g2 = big.getContext("2d");
        let i = 0;
        for await (const wc of bigSink.canvasesAtTimestamps(ts)) {
          if (signal?.aborted) throw cancelled();
          if (wc) g2.drawImage(wc.canvas, (i % 2) * 480, Math.floor(i / 2) * 270, 480, 270);
          i++;
        }
        const v = await verify(big.toDataURL("image/jpeg", 0.82).split(",")[1]).catch(() => null);
        if (v && !v.ad) continue; // AI xem kỹ thì không phải quảng cáo
        if (v) { seg.text = v.text || seg.text; seg.confidence = Math.min(1, (seg.confidence + v.confidence) / 2 + 0.1); if (v.kind === "gambling") seg.kind = "gambling"; }
        seg.verified = !!v;
      }
      // Chắc chắn: AI xác nhận lần 2 + độ tin cậy cao (hoặc nhiều khung liền nhau cùng bị đánh dấu) → tick sẵn; còn lại để người xem quyết
      seg.sure = seg.verified !== false && seg.confidence >= 0.7 && (seg.verified || seg.hits >= 2);
      segs.push(seg);
    }
    onProgress?.({ pct: 100, left: 0 });
    return { total, segments: segs.filter((s) => s.b - s.a >= 1), overlay, frames: frames.length };
  } finally {
    input.dispose?.();
  }
}

// Cắt các đoạn [a, b] (giây) khỏi phim, không nén lại. Đoạn sau mỗi chỗ cắt bắt đầu ở khung chính (keyframe) gần nhất sau b.
// → { file, cuts: [[a, b']] (b' = chỗ nối thật), duration, cleanup }
// Cắt đúng [a, b] mà không nén lại: hình chỉ nối được ở khung chính, nên các khung từ khung chính gần nhất trước b tới b
// (cần để giải mã phim ngay sau quảng cáo) vẫn giữ trong file nhưng dồn vào vài phần nghìn giây ngay trước chỗ nối — mắt không
// thấy kịp. Nhờ vậy không mất giây phim nào, và mọi bản (thường / chất lượng cao / Switch) bớt đúng cùng một khoảng → khớp giờ.
export async function cut({ url, ranges, name = "phim", onProgress, signal }) {
  const MB = await import(LIB);
  const input = await openInput(MB, url);
  let root = null, fileName = null, writable = null;
  const drop = async () => { if (root && fileName) await root.removeEntry(fileName).catch(() => {}); };
  try {
    const vt = await input.getPrimaryVideoTrack(), at = await input.getPrimaryAudioTrack();
    if (!vt) throw new Error("File không có hình");
    const total = await input.computeDuration();
    const vSink = new MB.EncodedPacketSink(vt), aSink = at ? new MB.EncodedPacketSink(at) : null;
    // Định dạng ra: MP4 nếu chứa được hình + tiếng gốc, không thì MKV
    let format = new MB.Mp4OutputFormat({ fastStart: false }), ext = "mp4";
    if (!format.getSupportedVideoCodecs().includes(vt.codec) || (at && !format.getSupportedAudioCodecs().includes(at.codec))) { format = new MB.MkvOutputFormat(); ext = "mkv"; }
    // Khoảng cách giữa các khung bị dồn: MP4 chia giờ theo 1/57600 giây → 4 nấc (~0,07 ms; 120 khung < 1 lần làm tươi màn hình); MKV chỉ tới 1 ms
    const STEP = ext === "mp4" ? 4 / 57600 : 0.001;
    // Gộp các đoạn chồng nhau
    const want = [];
    for (const [a, b] of [...ranges].map(([x, y]) => [Math.max(0, x), Math.min(total, y)]).filter(([x, y]) => y > x).sort((x, y) => x[0] - y[0])) {
      const l = want[want.length - 1];
      if (l && a <= l[1]) l[1] = Math.max(l[1], b); else want.push([a, b]);
    }
    // Mỗi đoạn: từ hs tới b là các khung giữ lại để giải mã (bị dồn), resume = giờ gốc phim chạy tiếp, hid = giờ các khung bị dồn
    const plan = [];
    for (const [a, b] of want) {
      const kb = await vSink.getKeyPacket(b, { metadataOnly: true }); // khung chính ≤ b
      const p = { a, b, hs: b, resume: b, hid: [] };
      if (kb && kb.timestamp < b - 0.04) {
        p.hs = Math.max(a, kb.timestamp);
        for (let k = kb, n = 0; k && n < 2000; n++) { // theo thứ tự giải mã (có khung B thì giờ hiển thị không theo thứ tự)
          if (k.timestamp >= p.hs - 1e-4 && k.timestamp < b - 1e-4) p.hid.push(k.timestamp);
          if (k.timestamp > b + 2) break;
          k = await vSink.getNextPacket(k, { metadataOnly: true });
        }
        p.hid.sort((x, y) => x - y);
        if (p.hid.length > 400) { // nhóm khung quá dài (hiếm) → nối ở khung chính sau b như cách cũ
          const kn = await vSink.getNextKeyPacket(kb, { metadataOnly: true });
          Object.assign(p, { hs: b, resume: kn ? kn.timestamp : total, hid: [] });
        }
      } else if (!kb) { // b trước cả khung chính đầu tiên
        const kf = await vSink.getFirstKeyPacket({ metadataOnly: true });
        Object.assign(p, { resume: kf && kf.timestamp > b ? kf.timestamp : b });
      }
      p.gone = p.resume - a - p.hid.length * STEP; // thời lượng thực sự bớt đi
      plan.push(p);
    }
    let acc = 0;
    for (const p of plan) { p.before = acc; acc += p.gone; p.rank = new Map(p.hid.map((t, i) => [Math.round(t * 1e6), i])); }
    // Giờ mới của một gói (null = bỏ). Khung bị dồn → ngay chỗ nối, cách nhau STEP; tiếng trong đoạn bỏ hết
    const mapT = (t, video) => {
      let gone = 0;
      for (const p of plan) {
        if (t >= p.resume - 1e-4) { gone = p.before + p.gone; continue; }
        if (t >= p.a - 1e-4) {
          if (video && t >= p.hs - 1e-4 && t < p.b - 1e-4) { const i = p.rank.get(Math.round(t * 1e6)); return i == null ? null : p.a - p.before + i * STEP; }
          return null;
        }
        break;
      }
      return Math.max(0, t - gone);
    };
    // Đoạn đã bớt (giờ bản gốc) để máy chủ dời giờ phụ đề / mốc: [a + phần dồn, resume]
    const cuts = plan.filter((p) => p.gone > 0.01).map((p) => [p.a + p.hid.length * STEP, p.resume]);
    root = await opfs();
    let target;
    if (root) {
      fileName = `nen-cut-${Date.now().toString(36)}.${ext}`;
      writable = await (await root.getFileHandle(fileName, { create: true })).createWritable();
      target = new MB.StreamTarget(writable, { chunked: true });
    } else {
      target = new MB.BufferTarget();
      if (ext === "mp4") format = new MB.Mp4OutputFormat({ fastStart: "in-memory" });
    }
    const output = new MB.Output({ format, target });
    const vSrc = new MB.EncodedVideoPacketSource(vt.codec);
    output.addVideoTrack(vSrc, { rotation: vt.rotation });
    const aSrc = at ? new MB.EncodedAudioPacketSource(at.codec) : null;
    if (aSrc) output.addAudioTrack(aSrc);
    await output.start();
    const vCfg = await vt.getDecoderConfig(), aCfg = at ? await at.getDecoderConfig() : null;
    // Đọc song song hình + tiếng theo thứ tự thời gian (để bộ ghép không phải giữ cả phim trong bộ nhớ)
    const vIt = vSink.packets()[Symbol.asyncIterator](), aIt = aSink?.packets()[Symbol.asyncIterator]();
    let v = await vIt.next(), a = aIt ? await aIt.next() : { done: true };
    let vFirst = true, aFirst = true, n = 0;
    while (!v.done || !a.done) {
      if (signal?.aborted) throw cancelled();
      const takeV = !v.done && (a.done || v.value.timestamp <= a.value.timestamp);
      const p = takeV ? v.value : a.value;
      const nt = mapT(p.timestamp, takeV);
      if (nt != null) {
        const q = p.clone({ timestamp: nt });
        if (takeV) { await vSrc.add(q, vFirst ? { decoderConfig: vCfg } : undefined); vFirst = false; }
        else { await aSrc.add(q, aFirst ? { decoderConfig: aCfg } : undefined); aFirst = false; }
      }
      if (takeV) v = await vIt.next(); else a = await aIt.next();
      if (++n % 300 === 0) onProgress?.({ pct: Math.min(99, (p.timestamp / total) * 100) });
    }
    await output.finalize();
    const out = root ? await (await root.getFileHandle(fileName)).getFile() : new Blob([target.buffer]);
    const type = ext === "mp4" ? "video/mp4" : "video/x-matroska";
    onProgress?.({ pct: 100 });
    return {
      file: new File([out], name.replace(/\.[a-z0-9]{1,5}$/i, "") + "." + ext, { type }),
      cuts, duration: total - plan.reduce((n2, p) => n2 + p.gone, 0), opfsName: fileName, cleanup: drop,
    };
  } catch (e) {
    try { await writable?.abort?.(); } catch {}
    await drop();
    if (signal?.aborted) throw cancelled();
    throw e;
  } finally {
    input.dispose?.();
  }
}

export { fmt as fmtClock };

// ---------- Dò theo từ khoá: đọc chữ trên khung hình ngay trên máy (Tesseract) — không tốn lượt AI ----------
// Người dùng nhập từ khoá có trên quảng cáo (vd 9922.com); khung nào đọc ra chữ khớp từ khoá → đoạn quảng cáo.
const OCR = new URL("./vendor/tesseract-6.0.1/", import.meta.url).href;
const OW = 800, OH = 450; // khung đọc chữ (chữ quảng cáo thường to — đủ đọc mà vẫn nhanh)
const LONG = 240; // đoạn có từ khoá dài hơn 4 phút → chữ đè lên phim (logo / băng rôn), không phải đoạn chèn → không cắt
// Chữ hay bị đọc nhầm quy về một dạng (áp dụng cho cả từ khoá và chữ đọc được): o/0, i/l/1, s/5, z/2, b/8
const FOLD = { o: "0", i: "1", l: "1", "|": "1", "!": "1", s: "5", z: "2", b: "8" };
export const foldText = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d")
  .replace(/[oil|!szb]/g, (c) => FOLD[c]).replace(/[^a-z0-9]/g, "");
// Số lỗi nhỏ nhất khi khớp p với một đoạn bất kỳ trong t (khớp gần đúng — chữ đọc từ hình hay sai 1–2 ký tự)
function near(p, t) {
  let prev = Array.from({ length: p.length + 1 }, (_, i) => i), best = prev[p.length];
  for (let j = 1; j <= t.length; j++) {
    const cur = [0];
    for (let i = 1; i <= p.length; i++) cur[i] = Math.min(prev[i] + 1, cur[i - 1] + 1, prev[i - 1] + (p[i - 1] === t[j - 1] ? 0 : 1));
    if (cur[p.length] < best) best = cur[p.length];
    prev = cur;
  }
  return best;
}
const slack = (n) => (n >= 9 ? 2 : n >= 5 ? 1 : 0);
export function matchKeywords(text, keys) {
  const t = foldText(text);
  return keys.filter((k) => k.f && (t.includes(k.f) || (slack(k.f.length) && near(k.f, t) <= slack(k.f.length))));
}
// Từ khoá cờ bạc có sẵn — tổng hợp tên nhà cái / cổng game hay chèn vào phim trên các web phim (tên đủ dài để ít nhầm).
// brands: thấy là quảng cáo; words: cụm từ chung (có thể gặp trong phim) → chỉ báo để duyệt, không tự cắt.
export const GAMBLING = {
  brands: ["9922.com", "New88", "Jun88", "Hi88", "F8bet", "Shbet", "789bet", "MB66", "Kubet", "8xbet", "Fb88", "Fun88", "Fi88", "Sv88", "Qq88",
    "Mu88", "Vn88", "Bk8", "188bet", "Dafabet", "Thabet", "Five88", "Bong88", "Typhu88", "Lucky88", "Debet", "Sodo66", "Vin777", "Gk88",
    "Hb88", "Tf88", "Yo88", "Xin88", "8kbet", "33win", "98win", "23win", "69vn", "Ok9", "Ae888", "Ae88", "Nohu90", "Abc8", "79king", "Twin68",
    "Go88", "Sunwin", "Hitclub", "Rikvip", "B52club", "Iwin", "Zowin", "Man88", "Win79", "Nhatvip", "Gemwin", "Okvip", "Ole777",
    "12bet", "Cmd368", "1xbet", "22bet", "Bet365", "Nbet", "Ku11"],
  words: ["nhà cái", "cá cược", "cá độ", "casino", "nạp đầu", "tặng 100%", "khuyến mãi nạp", "hoàn trả", "nổ hũ", "bắn cá", "tài xỉu",
    "xóc đĩa", "đá gà", "game bài", "lô đề", "thể thao ảo", "link vào", "uy tín số 1", "đăng ký nhận", "rút tiền nhanh", "slot game"],
};
// Tên miền lạ (…88.com, abc.vip, xyz.bet…) — bắt cả quảng cáo chưa có trong danh sách từ khoá (cần người xem duyệt)
const DOMAIN = /\b([a-z0-9][a-z0-9-]{1,30})\s?[.,·]\s?(com|net|vip|bet|cc|club|xyz|win|io|me|tv|top|live|fun|app|asia|info|vn|co)\b/gi;
export const findDomains = (text) => [...String(text || "").matchAll(DOMAIN)].map((m) => `${m[1]}.${m[2]}`.toLowerCase()).filter((d) => /[a-z]/i.test(d.split(".")[0]) || /\d{2}/.test(d));

// Dùng chung bộ đọc chữ giữa các tập trong hàng chờ; rảnh 1 phút thì tắt cho nhẹ máy
let shared = null, idle = null;
function ocrShared() {
  clearTimeout(idle);
  shared ||= ocrPool(Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1))).catch((e) => { shared = null; throw e; });
  return shared;
}
function ocrRelease() {
  clearTimeout(idle);
  idle = setTimeout(() => { const p = shared; shared = null; p?.then((x) => x.end(), () => {}); }, 60000);
}
async function ocrPool(n) {
  const T = (await import(OCR + "tesseract.esm.min.js")).default;
  const opts = { workerPath: OCR + "worker.min.js", corePath: OCR, langPath: OCR, gzip: true };
  const workers = await Promise.all(Array.from({ length: n }, async () => {
    const w = await T.createWorker("eng", T.OEM.LSTM_ONLY, opts);
    await w.setParameters({ tessedit_pageseg_mode: T.PSM.SPARSE_TEXT, user_defined_dpi: "96" }); // chữ rải rác trên hình
    return w;
  }));
  const free = workers.slice(), wait = [];
  return {
    async read(canvas) {
      const w = free.pop() || (await new Promise((res) => wait.push(res)));
      try { return (await w.recognize(canvas)).data.text || ""; }
      finally { const next = wait.shift(); if (next) next(w); else free.push(w); }
    },
    end: () => Promise.all(workers.map((w) => w.terminate().catch(() => {}))),
  };
}

// Ảnh trắng đen theo độ sáng (chữ sáng → đen trên nền trắng): chữ quảng cáo vàng / trắng trên nền nhiều màu đọc chuẩn hơn hẳn
function binarize(src, w, h, cut = 150) {
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(src, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const y = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2] > cut ? 0 : 255; p[i] = p[i + 1] = p[i + 2] = y; }
  g.putImageData(d, 0, 0);
  return c;
}
// Đọc chữ nhiều cách (ảnh gốc + trắng đen; kỹ: thêm cỡ nhỏ) rồi gộp lại
// Góc trên trái / phải phóng to ×2,5 (logo nhà cái nhỏ ở góc, vd "9922.com", hay hiện suốt cả quảng cáo nhưng quá nhỏ để đọc ở cỡ thường)
function corner(src, right) {
  const cw = OW * 0.32, ch = OH * 0.2, c = Object.assign(document.createElement("canvas"), { width: cw * 2.5, height: ch * 2.5 });
  c.getContext("2d").drawImage(src, right ? OW - cw : 0, 0, cw, ch, 0, 0, c.width, c.height);
  return binarize(c, c.width, c.height);
}
// deep: "edge" = nhẹ (ảnh gốc + trắng đen + 2 góc: đủ cho chữ to và logo góc, dùng khi soát mép); true = đủ 6 kiểu
async function readAll(pool, src, deep) {
  const list = [src, binarize(src, OW, OH)];
  if (deep === "edge") list.push(corner(src, true), corner(src, false));
  else if (deep) list.push(binarize(src, OW / 2, OH / 2), binarize(src, OW, OH, 200), corner(src, true), corner(src, false));
  return (await Promise.all(list.map((c) => pool.read(c)))).join("\n");
}
// keywords: ["9922.com", …]; domains: bắt cả tên miền lạ. → { total, segments, overlay, frames }
const DENSE_WIN = 45, GAP_S = 6; // soát kỹ ±45 giây quanh chỗ thấy chữ; chữ cách nhau ≤ 6 giây coi là cùng một đoạn
// Mẫu hình ảnh quảng cáo (theo từ khoá): vân tay mỗi 0,5 giây — lưu trên máy quản trị viên, dùng cho mọi tập sau
const TPL_KEY = "fimll:adtpl";
function loadTpl() { try { return JSON.parse(localStorage.getItem(TPL_KEY) || "{}") || {}; } catch { return {}; } }
function saveTpl(t) {
  const keys = Object.keys(t);
  if (keys.length > 60) for (const k of keys.sort((x, y) => (t[x].at || 0) - (t[y].at || 0)).slice(0, keys.length - 60)) delete t[k];
  try { localStorage.setItem(TPL_KEY, JSON.stringify(t)); } catch {}
}
// Quản lý mẫu từ trang quản trị: danh sách, xoá, gộp với mẫu trên máy chủ (dùng chung mọi máy)
export const adTemplates = {
  all: loadTpl,
  list: () => Object.entries(loadTpl()).map(([k, t]) => ({ key: k, raw: t.raw || k, len: t.len, at: t.at || 0, ok: !!t.ok })).sort((x, y) => (y.at || 0) - (x.at || 0)),
  remove(key) { const t = loadTpl(); delete t[key]; saveTpl(t); return t; },
  // Gộp: mẫu đã được duyệt (ok) thắng mẫu tự học; cùng loại thì giữ mẫu dài hơn. remote._del: mẫu đã bị xoá ở máy khác
  merge(remote) {
    const t = loadTpl(); let changed = false;
    for (const [k, at] of Object.entries(remote?._del || {})) if (t[k] && (t[k].at || 0) <= at) { delete t[k]; changed = true; }
    for (const [k, v] of Object.entries(remote || {})) if (k !== "_del" && v?.h?.length && better(v, t[k])) { t[k] = v; changed = true; }
    if (changed) saveTpl(t);
    return changed;
  },
};
const better = (v, cur) => !cur || (v.ok && !cur.ok) || (!!v.ok === !!cur.ok && v.len > cur.len + 0.5);
// Khoá mẫu cho đoạn không có từ khoá (tự chọn, tên miền lạ, AI tìm): "m" + mã rút từ hình ảnh của đoạn
const picKey = (h) => { let x = 5381; for (const c of h.filter(Boolean).join("")) x = (x * 33 + c.charCodeAt(0)) >>> 0; return "m" + x.toString(36); };
// Học mẫu từ đoạn quản trị viên đã duyệt (bấm Cắt / Bỏ qua khi phát): giờ đầu / cuối đã được người xem chỉnh đúng
// → mẫu chuẩn hơn mẫu tự học. ranges: [{ a, b, word, label }] (word: từ khoá / tên miền có trên quảng cáo, nếu có)
export async function learnAds({ url, ranges, signal }) {
  const ok = ranges.filter((r) => r.b - r.a >= 8 && r.b - r.a <= 180);
  if (!ok.length) return [];
  const MB = await import(LIB);
  const input = await openInput(MB, url);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) return [];
    const small = new MB.CanvasSink(track, { width: TW, height: TH, fit: "fill", poolSize: 0 });
    const t = loadTpl(), learned = [];
    for (const r of ok) {
      const h = await tplHashes(small, r.a, r.b, signal);
      if (h.filter(Boolean).length < 8) continue;
      const f = r.word ? foldText(r.word) : "";
      const key = f.length >= 3 ? f.slice(0, 60) : picKey(h);
      const v = { len: r.b - r.a, h, raw: String(r.word || r.label || "Quảng cáo không chữ").slice(0, 80), at: Date.now(), ok: true };
      if (t[key]?.ok && Math.abs(t[key].len - v.len) < 1) continue; // đã có mẫu duyệt gần như y hệt
      t[key] = v; learned.push(v.raw);
    }
    if (learned.length) saveTpl(t);
    return learned;
  } finally { input.dispose?.(); }
}
async function tplHashes(small, a, b, signal) {
  const ts = []; for (let t = a; t < b; t += 0.5) ts.push(t);
  const out = [];
  for await (const wc of small.canvasesAtTimestamps(ts)) {
    if (signal?.aborted) throw cancelled();
    out.push(wc ? dhash(wc.canvas).join("") : null);
  }
  return out;
}
// Mối nối quảng cáo: quanh đoạn có chữ [a0, b0], tìm cặp chuyển cảnh mạnh (đầu ≤ a0, cuối ≥ b0) mà khung phim ngay trước đầu
// giống khung ngay sau cuối — vì quảng cáo bị cắt chèn vào giữa một cảnh phim đang liền mạch. → { a, b } (chính xác tới ~0,1 giây) hoặc null
// So bằng ảnh thu nhỏ 16×9 (trung bình từng ô, độ sáng 0–255): vân tay 8×8 bị nhiễu khi cảnh phim lia chậm → mối nối thật bị lẫn
// (đo trên phim thử: chuyển cảnh ≥ 30, hai khung liền nhau của phim ~4, mối nối ~8, hai khung bất kỳ ~80)
// MAX_EXT: mép chỉ được nới tối đa 12 giây ra ngoài vùng có chữ / đoạn đã cắt — cảnh phim chen ngang (A → B → A) trông y hệt một đoạn
// bị chèn vào, nên mối nối xa vùng có chữ dễ là mối nối giả (đã gặp: nới 15–17 giây sang phim)
const SPLICE_WIN = 60, CUT_MIN = 20, CONT_MAX = 12, MAX_EXT = 12;
const lumaCv = Object.assign(document.createElement("canvas"), { width: TW, height: TH });
const lumaCtx = lumaCv.getContext("2d", { willReadFrequently: true });
function lumaGrid(canvas) {
  lumaCtx.drawImage(canvas, 0, 0, TW, TH);
  const d = lumaCtx.getImageData(0, 0, TW, TH).data, out = new Float32Array(144), bw = TW / 16, bh = TH / 9;
  for (let by = 0; by < 9; by++) for (let bx = 0; bx < 16; bx++) {
    let sum = 0, n = 0;
    for (let y = by * bh; y < (by + 1) * bh; y += 2) for (let x = bx * bw; x < (bx + 1) * bw; x += 2) {
      const i = (y * TW + x) * 4; sum += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; n++;
    }
    out[by * 16 + bx] = sum / n;
  }
  return out;
}
const gridDiff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
// startMax / endMin: đầu phải ≤ startMax, cuối phải ≥ endMin (mặc định: chứa trọn đoạn có chữ)
async function findSplice(small, a0, b0, total, signal, { startMax = a0 + 0.5, endMin = b0 + 0.01, tick } = {}) {
  const lo = Math.max(0, a0 - SPLICE_WIN), hi = Math.min(total, b0 + SPLICE_WIN);
  const ts = []; for (let t = lo; t <= hi; t += 0.5) ts.push(t);
  const fr = [];
  for await (const wc of small.canvasesAtTimestamps(ts)) {
    tick?.(fr.length / ts.length);
    if (signal?.aborted) throw cancelled();
    if (wc) fr.push({ t: wc.timestamp, g: lumaGrid(wc.canvas) });
  }
  const cut = fr.map((f, i) => (i ? gridDiff(fr[i - 1].g, f.g) : 0));
  const starts = [], ends = [];
  fr.forEach((f, i) => { if (i && cut[i] >= CUT_MIN) { if (f.t <= startMax) starts.push(i); if (f.t >= endMin) ends.push(i); } });
  // Khung có "bản sao" ở phần phim xung quanh (cảnh quay đi quay lại) → là phim. Hình quảng cáo không lặp lại ngoài quảng cáo.
  // Đoạn định cắt mà nhiều khung là phim → mối nối giả (vd cảnh A → cảnh B → quảng cáo → cảnh A: A trước ≈ A sau nhưng B là phim)
  const SAME = 14, twins = fr.map(() => null);
  const twinOf = (k) => (twins[k] ??= fr.map((_, m) => m).filter((m) => Math.abs(m - k) > 2 && gridDiff(fr[k].g, fr[m].g) <= SAME));
  const filmy = (i, j) => { // tỉ lệ khung trong [i, j) có bản sao nằm ngoài đoạn
    let n = 0, c = 0;
    for (let k = i; k < j; k += 2) { n++; if (twinOf(k).some((m) => m < i - 1 || m > j)) c++; }
    return n ? c / n : 0;
  };
  let best = null;
  for (const i of starts) for (const j of ends) {
    const len = fr[j].t - fr[i].t;
    if (len < 5 || len > 180) continue;
    const cont = gridDiff(fr[i - 1].g, fr[j].g);
    if (cont > CONT_MAX || cont * 2.5 >= Math.min(cut[i], cut[j])) continue;
    // Mối nối giống nhất, mép rõ nhất; càng nới xa khỏi đoạn có chữ / đoạn đã cắt càng bị trừ điểm (ưu tiên mối nối sát nhất)
    if (a0 - fr[i].t > MAX_EXT || fr[j].t - b0 > MAX_EXT) continue;
    const mid = (a0 + b0) / 2;
    if (fr[i].t > mid || fr[j].t < mid) continue; // phải chứa điểm giữa vùng có chữ / đoạn cũ (không nhảy sang một đoạn khác)
    const ext = Math.max(0, a0 - fr[i].t) + Math.max(0, fr[j].t - b0), shrink = Math.max(0, fr[i].t - a0) + Math.max(0, b0 - fr[j].t);
    const score = cont - 0.05 * (cut[i] + cut[j]) + 0.25 * ext + 0.1 * shrink;
    if (best && score >= best.score) continue;
    if (filmy(i, j) > 0.2) continue;
    best = { i, j, score };
  }
  if (!best) return guessEdges(small, fr, cut, a0, b0, signal);
  // Tinh chỉnh từng 0,1 giây trong khoảng nửa giây chứa mép
  const a = await sceneEdge(small, fr[best.i - 1].t, fr[best.i].t, fr[best.i].t, signal, 0.1);
  const b = await sceneEdge(small, fr[best.j - 1].t, fr[best.j].t, fr[best.j].t, signal, 0.1);
  return { a, b };
}
// Độ rực màu của khung (độ bão hoà × độ sáng, 0–1): quảng cáo cờ bạc vàng / đỏ / neon rực gấp nhiều lần phim
// (đo trên phim thật: quảng cáo 9922 ~0,17–0,40, phim truyền hình ~0,02–0,08)
function vivid(canvas) {
  lumaCtx.drawImage(canvas, 0, 0, TW, TH);
  const d = lumaCtx.getImageData(0, 0, TW, TH).data;
  let sum = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) {
    const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    sum += mx ? ((mx - mn) / mx) * (mx / 255) : 0; n++;
  }
  return sum / n;
}
// Mép theo độ rực, từng mép riêng: quanh mép tham chiếu ra (mép đoạn cũ khi soát / mép vùng có chữ khi dò), tìm chỗ khung chuyển từ
// rực (quảng cáo) sang nhạt đúng mức phim. Chỉ nhận mép lệch ≤ 6 giây so với tham chiếu (cảnh phim rực màu ngay cạnh quảng cáo
// không bị nuốt), phía ngoài phải nhạt hẳn ≥ 2 khung. Phim rực sẵn / quảng cáo không rực hơn phim → null.
// → { a, b } (mép nào không chắc thì null)
const COLOR_EXT = 6;
async function colorEdges(small, a0, b0, total, signal, tick) {
  const lo = Math.max(0, a0 - 25), hi = Math.min(total, b0 + 25);
  const ts = []; for (let t = lo; t <= hi; t += 0.5) ts.push(t);
  const fr = [];
  for await (const wc of small.canvasesAtTimestamps(ts)) {
    tick?.(fr.length / ts.length);
    if (signal?.aborted) throw cancelled();
    if (wc) fr.push({ t: wc.timestamp, v: vivid(wc.canvas) });
  }
  const med = (xs) => { const y = xs.slice().sort((p, q) => p - q); return y.length ? y[Math.floor(y.length / 2)] : 0; };
  const outside = fr.filter((f) => f.t < a0 - 15 || f.t > b0 + 15).map((f) => f.v), inside = fr.filter((f) => f.t >= a0 && f.t <= b0).map((f) => f.v);
  if (outside.length < 8 || inside.length < 4) return null;
  const base = med(outside), core = med(inside);
  if (base > 0.12 || core < Math.max(0.15, base * 3)) return null; // phim rực sẵn / quảng cáo không rực hơn phim → không dùng được
  const hot = Math.max(0.1, base * 2.5), film = Math.max(base * 1.8, base + 0.03); // rực = quảng cáo; ≤ film = chắc chắn là phim
  const isAd = (k) => fr[k].v >= hot, isFilm = (k) => fr[k] && fr[k].v <= film;
  // Dò từ giữa đoạn ra ngoài, dừng ở chỗ ĐẦU TIÊN có 2 khung liền nhạt đúng mức phim (1 khung tối thoáng qua trong quảng cáo không tính).
  // (Dò từ ngoài vào thì một khung phim hơi rực ngay sau quảng cáo bị tính nhầm là quảng cáo → lố ~1 giây)
  const mid = fr.findIndex((f) => f.t >= (a0 + b0) / 2);
  if (mid < 2 || !isAd(mid) && !isAd(mid - 1) && !isAd(mid + 1)) return null;
  let a = null, b = null;
  for (let k = mid; k >= 2; k--) {
    if (isFilm(k - 1) && isFilm(k - 2)) { // k là khung quảng cáo đầu tiên
      while (k < mid && !isAd(k)) k++;
      if (isAd(k) && Math.abs(fr[k].t - a0) <= COLOR_EXT) a = await sceneEdge(small, fr[k - 1].t, fr[k].t, fr[k].t, signal, 0.1);
      break;
    }
  }
  for (let k = mid; k < fr.length - 2; k++) {
    if (isFilm(k + 1) && isFilm(k + 2)) { // k là khung quảng cáo cuối cùng
      while (k > mid && !isAd(k)) k--;
      if (isAd(k) && Math.abs(fr[k + 1].t - b0) <= COLOR_EXT) b = await sceneEdge(small, fr[k].t, fr[k + 1].t, fr[k + 1].t, signal, 0.1);
      break;
    }
  }
  return a == null && b == null ? null : { a, b, color: true };
}
// Không có mối nối liền mạch (quảng cáo chèn đúng chỗ chuyển cảnh): đoán mép — nới từ đoạn có chữ ra từng chỗ chuyển cảnh, dừng ở chỗ
// mà phía bên kia chắc chắn là phim (cảnh có bản sao ở cảnh khác quanh đó: phim quay đi quay lại, quảng cáo thì không).
// Chỉ là đoán (cảnh phim chỉ xuất hiện một lần thì không chứng minh được) → { a, b, guess: true }: để người xem duyệt, không tự cắt
async function guessEdges(small, fr, cut, a0, b0, signal) {
  const shot = []; let sid = 0;
  fr.forEach((f, i) => { if (i && cut[i] >= CUT_MIN) sid++; shot.push(sid); });
  // Điểm xuất phát lùi vào trong đoạn 0,6 giây: khung đúng ở mép (vd mép của đoạn đã cắt) có thể đã là phim
  let ia = fr.findIndex((f) => f.t >= a0 + 0.6), ib = fr.findLastIndex((f) => f.t <= b0 - 0.6);
  if (ia < 0 || ib < ia) { ia = fr.findIndex((f) => f.t >= a0 - 0.01); ib = fr.findLastIndex((f) => f.t <= b0 + 0.01); }
  if (ia < 1 || ib < ia || ib >= fr.length - 1) return null;
  // Khung k là phim chắc chắn: giống một khung ở cảnh khác, nằm ngoài [lo, hi]
  const film = (k, lo, hi) => fr.some((f, m) => (m < lo || m > hi) && shot[m] !== shot[k] && gridDiff(fr[k].g, f.g) <= 14);
  // Gọt hai đầu: khung ở mép đoạn đã là phim (đoạn cắt cũ lố sang phim) → bỏ ra trước khi đoán
  const lo0 = ia, hi0 = ib;
  while (ia <= ib && film(ia, lo0, hi0)) ia++;
  while (ib >= ia && film(ib, lo0, hi0)) ib--;
  if (ia < 1 || ib < ia) return null;
  const proven = (from, to, lo, hi) => { let n = 0, c = 0; for (let k = from; k < to; k++) { n++; if (film(k, lo, hi)) c++; } return n >= 3 && c / n >= 0.5; };
  const MAXEXT = MAX_EXT;
  let si = null, ej = null;
  for (let i = ia; i >= 1 && fr[ia].t - fr[i].t <= MAXEXT; i--) {
    if (cut[i] < CUT_MIN) continue;
    if (proven(Math.max(0, i - 6), i, i, ib)) { si = i; break; } // phía trước chỗ chuyển cảnh là phim → đây là đầu quảng cáo
    if (proven(i, Math.min(ia, i + 6), i - 1, i - 1)) break; // phía sau đã là phim → không nới tiếp
  }
  for (let j = ib + 1; j < fr.length && fr[j].t - fr[ib].t <= MAXEXT; j++) {
    if (cut[j] < CUT_MIN) continue;
    if (proven(j, Math.min(fr.length, j + 6), ia, j - 1)) { ej = j; break; }
    if (proven(Math.max(ib + 1, j - 6), j, j, j)) break;
  }
  if (si == null || ej == null) return null;
  const a = await sceneEdge(small, fr[si - 1].t, fr[si].t, fr[si].t, signal, 0.1);
  const b = await sceneEdge(small, fr[ej - 1].t, fr[ej].t, fr[ej].t, signal, 0.1);
  return { a, b, guess: true };
}
// Soát lại mép các đoạn đã cắt (trên bản gốc): tìm mối nối quanh mỗi đoạn — đoạn cắt thiếu (còn sót quảng cáo) hoặc lẹm vào phim
// → đề xuất mép chuẩn. cuts: [[a, b]…] → [{ a, b, na, nb }] (na / nb null: không thấy mối nối, giữ nguyên)
// Soát mép một đoạn [a, b] (dùng chung cho Soát lại mép và bước cuối của Dò quảng cáo): độ rực màu, đối chiếu chữ quảng cáo
// đọc được (cả logo nhỏ ở góc), mối nối sát chữ. → { a, b, na, nb, sure, noText }
function makeRefiner({ small, big, total, keywords = [], signal, needPool }) {
  // Chữ quảng cáo dùng để neo mép: từ khoá riêng + tên nhà cái có sẵn + tên miền lạ (cụm từ chung bỏ qua — dễ gặp trong phim)
  // Tên nhà cái có sẵn phải khớp đúng từng ký tự (khớp gần đúng thì phụ đề / chữ trong phim dễ bị đọc thành "Thabet", "Fi88"…);
  // từ khoá người dùng tự nhập được sai 1–2 ký tự như khi dò; tên miền lạ phải có chữ số (9922.com, new88.vip…)
  const mine = [], seen = new Set(), brands = [];
  for (const raw of keywords) { const f = foldText(raw); if (f.length >= 3 && !seen.has(f)) { seen.add(f); mine.push({ raw, f }); } }
  for (const raw of GAMBLING.brands) { const f = foldText(raw); if (f.length >= 4 && !seen.has(f)) { seen.add(f); brands.push(f); } }
  const isAd = (x) => { const t = foldText(x); return matchKeywords(x, mine).length > 0 || brands.some((f) => t.includes(f)) || findDomains(x).some((d) => /\d/.test(d)); };
  // Đọc chữ (kỹ, cả logo ở góc) ở các giây trong [from, to] → các giây có chữ quảng cáo
  // Đọc mỗi giây trong ±8 giây quanh hai mép (ea, eb), chỗ khác 2 giây / khung — mép là chỗ cần chính xác
  let onText = null; // báo tiến độ đọc chữ: (đã đọc, tổng)
  const textAt = async (from, to, ea = -1e9, eb = -1e9) => {
    const ts = []; for (let t = Math.max(0, from); t <= Math.min(total - 0.1, to); t += Math.abs(t - ea) <= 8 || Math.abs(t - eb) <= 8 ? 1 : 2) ts.push(t);
    read.push(...ts);
    const jobs = []; let done = 0;
    for await (const wc of big.canvasesAtTimestamps(ts)) {
      if (signal?.aborted) throw cancelled();
      if (!wc) continue;
      const c = Object.assign(document.createElement("canvas"), { width: OW, height: OH }); c.getContext("2d").drawImage(wc.canvas, 0, 0);
      const t = wc.timestamp;
      jobs.push(needPool().then((p) => readAll(p, c, "edge")).then((x) => { done++; onText?.(done, ts.length); return isAd(x) ? t : null; }));
    }
    return (await Promise.all(jobs)).filter((t) => t != null);
  };
  // Chỉ tính chữ hiện ở ≥ 2 khung đọc liền nhau (chữ đọc nhầm thường chỉ lóe 1 khung); khung đọc cách nhau 1–2 giây
  const steady = (hits) => { const h = [...new Set(hits)].sort((x, y) => x - y); return h.filter((t, i) => (i > 0 && t - h[i - 1] <= 2.5) || (i < h.length - 1 && h[i + 1] - t <= 2.5));
  };
  let read = []; // các giây đã đọc chữ (để tính chữ phủ kín theo đúng số khung đã đọc)
  // step({ p: 0–1, stage }) — tiến độ soát đoạn này: đo độ rực 0–30%, đọc chữ 30–90%, tìm mối nối 90–100%
  const core = async (a, b, step) => {
    read = [];
    const say = (p, stage) => step?.({ p: Math.min(1, p), stage });
    say(0, "Đo độ rực màu");
    // Độ rực tách bạch quảng cáo / phim → mép theo độ rực; luôn đối chiếu với chữ quảng cáo (cảnh phim rực màu sát quảng cáo)
    const ce = await colorEdges(small, a, b, total, signal, (f) => say(0.3 * f, "Đo độ rực màu"));
    // Nhanh: độ rực ra đủ hai mép, chỉ lệch đoạn cũ ≤ 3 giây (trường hợp thường gặp) → không cần đọc chữ đối chiếu
    // (đối chiếu chữ để chặn cảnh phim rực màu bị nuốt — chỉ cần khi mép dời xa)
    if (ce?.a != null && ce?.b != null && Math.abs(ce.a - a) <= 3 && Math.abs(ce.b - b) <= 3) return { a, b, na: ce.a, nb: ce.b, sure: true, sa: true, sb: true, color: true };
    // Đọc cả đoạn và 13 giây ra mỗi bên; chữ còn chạm mép vùng đọc thì đọc tiếp ra ngoài (tới 40 giây)
    say(0.3, "Đọc chữ quảng cáo");
    onText = (d, n) => say(0.3 + 0.6 * (d / n), "Đọc chữ quảng cáo");
    let hits = await textAt(a - 13, b + 13, a, b);
    onText = null;
    for (let lo = a - 13; hits.length && Math.min(...hits) <= lo + 1.5 && lo > a - 40 && lo > 0; lo -= 13) hits.push(...(await textAt(lo - 13, lo - 1)));
    for (let hi = b + 13; hits.length && Math.max(...hits) >= hi - 1.5 && hi < b + 40 && hi < total; hi += 13) hits.push(...(await textAt(hi + 1, hi + 13)));
    hits = steady(hits);
    if (!hits.length) { // không đọc được chữ quảng cáo → không đoán (mép nào đo được bằng độ rực thì vẫn dùng)
      return ce ? { a, b, na: ce.a ?? a, nb: ce.b ?? b, sure: false, sa: ce.a != null, sb: ce.b != null, color: true } : { a, b, na: null, nb: null, noText: true, sa: false, sb: false };
    }
    const ta = Math.min(...hits), tb = Math.max(...hits);
    say(0.9, "Tìm chỗ nối");
    const sp = await findSplice(small, a, b, total, signal, { startMax: b - 5, endMin: a + 5, tick: (f) => say(0.9 + 0.09 * f, "Tìm chỗ nối") });
    // Mép theo mối nối chỉ nhận khi sát chữ quảng cáo (≤ 3 giây trước chữ đầu / sau chữ cuối); không thì lấy chỗ chuyển cảnh sát chữ.
    // Mối nối giả (cảnh phim chen ngang) nằm xa chữ → bị loại; cắt lố sang phim không có chữ → bị gọt
    let na = sp && !sp.guess && sp.a >= ta - 3.5 && sp.a <= ta + 0.5 ? sp.a : null;
    let nb = sp && !sp.guess && sp.b <= tb + 4 && sp.b >= tb - 0.5 ? sp.b : null;
    // Chữ phủ gần kín quảng cáo (logo hiện suốt) → mép theo chữ đáng tin, được thu hẹp đoạn cũ lố sang phim.
    // Chữ chỉ hiện một phần → không thu hẹp (phần quảng cáo không chữ có thể nằm ở đó), chỉ nới ra
    // "Phủ kín": chữ dày đặc trong [ta, tb] VÀ vùng chữ chiếm phần lớn đoạn cũ (chữ to chỉ hiện giữa quảng cáo thì không tính)
    const dense = new Set(hits.filter((t) => t >= ta && t <= tb).map(Math.round)).size / Math.max(1, new Set(read.filter((t) => t >= ta - 0.01 && t <= tb + 0.01).map(Math.round)).size);
    const tight = dense >= 0.8 && tb - ta >= 0.6 * (b - a);
    if (na == null) { na = await sceneEdge(small, Math.max(0, ta - 3), ta, ta, signal); if (na > a && !(tight && a < ta - 3.5)) na = a; }
    if (nb == null) { nb = await sceneEdge(small, tb, Math.min(total, tb + 3), Math.min(total, tb + 1), signal); if (nb < b && !(tight && b > tb + 4)) nb = b; }
    // Mép nào đo được bằng độ rực thì lấy theo độ rực — trừ khi chữ phủ kín mà mép rực nằm xa chữ > 6,5 giây (cảnh phim rực màu sát quảng cáo)
    if (ce?.a != null && !(tight && ce.a < ta - 6.5)) na = ce.a;
    if (ce?.b != null && !(tight && ce.b > tb + 6.5)) nb = ce.b;
    // sure: mép đã được xác minh (độ rực / chữ phủ kín / cả hai mép theo mối nối sát chữ)
    const sure = tight || (sp && !sp.guess && na === sp.a && nb === sp.b) || (ce?.a != null && ce?.b != null && na === ce.a && nb === ce.b);
    // Từng mép: đã xác minh (để người xem chỉ phải xem mép chưa chắc)
    const sa = tight || (sp && !sp.guess && na === sp.a) || (ce?.a != null && na === ce.a);
    const sb = tight || (sp && !sp.guess && nb === sp.b) || (ce?.b != null && nb === ce.b);
    return { a, b, na, nb, text: true, sure, sa: !!sa, sb: !!sb };
  };
  // Mép chưa chắc → xác minh thêm hai cách, cách nào khớp thì mép chắc chắn:
  // 1. Mẫu quảng cáo đã học (cùng quảng cáo ở tập trước, giờ đầu / cuối đã được duyệt): khớp hình cả đoạn → đúng đầu / cuối của mẫu
  // 2. Mối nối liền cảnh: hai mép đều là chỗ chuyển cảnh, khung phim ngay trước đầu giống khung ngay sau cuối (quảng cáo chèn giữa một cảnh)
  const tpls = Object.values(loadTpl()).filter((t) => t?.h?.length).sort((x, y) => !!y.ok - !!x.ok);
  const confirm = async (r, step) => {
    if (r.sure) return r;
    const a = r.na ?? r.a, b = r.nb ?? r.b;
    step?.({ p: 0.99, stage: "Đối chiếu mẫu & mối nối" });
    const cand = tpls.filter((t) => Math.abs(t.len - (b - a)) <= 15);
    if (cand.length) {
      const ts = []; for (let t = Math.max(0, a - 12); t <= Math.min(total - 0.1, b + 12); t += 0.5) ts.push(t);
      const dense = [];
      for await (const wc of small.canvasesAtTimestamps(ts)) {
        if (signal?.aborted) throw cancelled();
        if (wc) dense.push({ t: wc.timestamp, hash: dhash(wc.canvas) });
      }
      for (const t of cand) {
        const m = alignTpl(t, dense, a, b);
        if (!m || Math.abs(m.a - a) > MAX_EXT || Math.abs(m.b - b) > MAX_EXT) continue;
        if (!t.ok && (Math.abs(m.a - a) > 1 || Math.abs(m.b - b) > 1)) continue; // mẫu tự học (chưa duyệt) chỉ dùng để xác nhận, không dời mép
        const na = await sceneEdge(small, Math.max(0, m.a - 1), m.a + 1, m.a, signal, 0.1);
        const nb = await sceneEdge(small, m.b - 1, Math.min(total, m.b + 1), m.b, signal, 0.1);
        return { ...r, na, nb, sure: true, sa: true, sb: true, tpl: t.raw || true };
      }
    }
    // Dò chỗ chuyển cảnh từng 0,1 giây quanh hai mép (mép cũ có thể sót / lố 1–3 giây) rồi tìm cặp đầu–cuối liền cảnh
    const shots = async (from, to) => {
      const ts = []; for (let t = Math.max(0, from); t <= Math.min(total - 0.05, to); t += 0.1) ts.push(t);
      const out = []; let prev = null;
      for await (const wc of small.canvasesAtTimestamps(ts)) {
        if (signal?.aborted) throw cancelled();
        if (!wc) continue;
        const g = lumaGrid(wc.canvas);
        if (prev && gridDiff(prev.g, g) >= CUT_MIN) out.push({ t: wc.timestamp, t0: prev.t, pre: prev.g, post: g, d: gridDiff(prev.g, g) });
        prev = { g, t: wc.timestamp };
      }
      return out;
    };
    const SA = await shots(a - 3, a + 2.5), SB = await shots(b - 2.5, b + 3);
    let best = null;
    for (const x of SA) for (const y of SB) {
      if (y.t - x.t < 5) continue;
      const cont = gridDiff(x.pre, y.post);
      if (cont > CONT_MAX || cont * 2.5 >= Math.min(x.d, y.d)) continue;
      const score = cont + 0.3 * (Math.abs(x.t - a) + Math.abs(y.t - b)); // ưu tiên mối nối giống nhất, sát mép cũ nhất
      if (!best || score < best.score) best = { score, x, y };
    }
    if (!best) return r;
    // Lấy đúng khung đầu tiên của cảnh mới (mẫu 0,1 giây có thể trễ 1–2 khung)
    const exact = async (x) => {
      const ts = []; for (let t = x.t0 + 0.02; t < x.t; t += 0.02) ts.push(t);
      for await (const wc of small.canvasesAtTimestamps(ts)) if (wc && gridDiff(x.pre, lumaGrid(wc.canvas)) >= CUT_MIN) return wc.timestamp;
      return x.t;
    };
    return { ...r, na: await exact(best.x), nb: await exact(best.y), sure: true, sa: true, sb: true, join: true };
    return r;
  };
  return async (a, b, step) => confirm(await core(a, b, step), step);
}
// Kiểm tra sau khi cắt: quanh mỗi chỗ nối của file mới, còn sót quảng cáo không (khung rực màu liền ngay sau / trước chỗ nối,
// hoặc chữ quảng cáo hiện liền ≥ 2 giây sát chỗ nối). joins: giờ chỗ nối trong file mới → [{ j, after, before }] (giây sót, ước lượng)
export async function checkJoins({ url, joins, keywords = [], signal }) {
  const MB = await import(LIB);
  const input = await openInput(MB, url);
  let pool = null;
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) return [];
    const total = await input.computeDuration();
    const small = new MB.CanvasSink(track, { width: TW, height: TH, fit: "fill", poolSize: 0 });
    const big = new MB.CanvasSink(track, { width: OW, height: OH, fit: "fill", poolSize: 0 });
    const mine = [], brands = [];
    for (const raw of keywords) { const f = foldText(raw); if (f.length >= 3) mine.push({ raw, f }); }
    for (const raw of GAMBLING.brands) { const f = foldText(raw); if (f.length >= 4) brands.push(f); }
    const isAd = (x) => { const t = foldText(x); return matchKeywords(x, mine).length > 0 || brands.some((f) => t.includes(f)) || findDomains(x).some((d) => /\d/.test(d)); };
    const out = [];
    for (const j of joins) {
      if (signal?.aborted) throw cancelled();
      const lo = Math.max(0, j - 40), hi = Math.min(total, j + 40);
      const ts = []; for (let t = lo; t <= hi; t += 0.5) ts.push(t);
      const fr = [];
      for await (const wc of small.canvasesAtTimestamps(ts)) { if (wc) fr.push({ t: wc.timestamp, v: vivid(wc.canvas) }); }
      const med = (xs) => { const y = xs.slice().sort((p, q) => p - q); return y.length ? y[Math.floor(y.length / 2)] : 0; };
      const base = med(fr.filter((f) => Math.abs(f.t - j) > 15).map((f) => f.v)), hot = Math.max(0.1, base * 2.5);
      // Khung rực liền từ chỗ nối ra mỗi phía (lẫn ≤ 1 khung nhạt)
      const run = (dir) => { let n = 0, miss = 0, len = 0;
        for (const f of (dir > 0 ? fr.filter((x) => x.t >= j + 0.2) : fr.filter((x) => x.t <= j - 0.2).reverse())) {
          if (f.v >= hot) { len = Math.abs(f.t - j) + 0.5; miss = 0; } else if (++miss > 1) break;
          if (++n > 80) break;
        }
        return base <= 0.12 ? len : 0; };
      let after = run(1), before = run(-1);
      // Chữ quảng cáo sát chỗ nối (đọc 1 giây / khung trong ±12 giây)
      const tts = []; for (let t = Math.max(0, j - 12); t <= Math.min(total - 0.1, j + 12); t += 1) tts.push(t);
      const jobs = [];
      for await (const wc of big.canvasesAtTimestamps(tts)) {
        if (!wc) continue;
        const c = Object.assign(document.createElement("canvas"), { width: OW, height: OH }); c.getContext("2d").drawImage(wc.canvas, 0, 0);
        const t = wc.timestamp;
        jobs.push((pool ||= ocrShared()).then((p) => readAll(p, c, "edge")).then((x) => (isAd(x) ? t : null)));
      }
      const hits = (await Promise.all(jobs)).filter((t) => t != null).sort((x, y) => x - y);
      const steady = hits.filter((t, i) => (i > 0 && t - hits[i - 1] <= 1.5) || (i < hits.length - 1 && hits[i + 1] - t <= 1.5));
      const aft = steady.filter((t) => t > j), bef = steady.filter((t) => t < j);
      if (aft.length && aft[0] - j <= 3) after = Math.max(after, aft[aft.length - 1] - j + 1);
      if (bef.length && j - bef[bef.length - 1] <= 3) before = Math.max(before, j - bef[0] + 1);
      out.push({ j, after: after >= 1.5 ? after : 0, before: before >= 1.5 ? before : 0 });
    }
    return out;
  } finally { if (pool) ocrRelease(); input.dispose?.(); }
}
export async function refineCuts({ url, cuts, keywords = [], signal, onProgress }) {
  const MB = await import(LIB);
  const input = await openInput(MB, url);
  let pool = null;
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw new Error("Trình duyệt không đọc được hình của phim này");
    const total = await input.computeDuration();
    const small = new MB.CanvasSink(track, { width: TW, height: TH, fit: "fill", poolSize: 0 });
    const big = new MB.CanvasSink(track, { width: OW, height: OH, fit: "fill", poolSize: 0 });
    // Bộ đọc chữ chỉ tải khi cần
    const refine = makeRefiner({ small, big, total, keywords, signal, needPool: async () => (pool ||= await ocrShared()) });
    const out = [];
    for (const [k, [a, b]] of cuts.entries()) {
      onProgress?.(k / cuts.length, "Đo độ rực màu");
      out.push(await refine(a, b, ({ p, stage }) => onProgress?.((k + p) / cuts.length, cuts.length > 1 ? `${stage} · đoạn ${k + 1}/${cuts.length}` : stage)));
    }
    onProgress?.(1);
    return out;
  } finally { if (pool) ocrRelease(); input.dispose?.(); }
}
// Tìm vị trí mẫu khớp nhất với các khung đã đọc quanh đoạn → { a, b } hoặc null nếu không giống
function alignTpl(tpl, dense, a, b) {
  const H = tpl.h.map((x) => (x ? x.split("").map(Number) : null)), len = tpl.len;
  let best = null;
  // Mẫu dài hơn đoạn: đoạn nằm trong mẫu; ngắn hơn (đoạn cũ cắt lố): mẫu nằm trong đoạn — dò cả hai phía ±3 giây
  for (let s = Math.max(0, Math.min(a, b - len) - 3); s <= Math.max(a, b - len) + 3; s += 0.5) {
    let sum = 0, n = 0;
    for (const x of dense) {
      if (x.t < s || x.t >= s + len) continue;
      const k = Math.round((x.t - s) / 0.5), h = H[k];
      if (!h) continue;
      sum += dist(h, x.hash); n++;
    }
    if (n >= Math.min(6, len / 2) && (!best || sum / n < best.d)) best = { d: sum / n, s };
  }
  return best && best.d <= 9 ? { a: best.s, b: best.s + len } : null;
}

// preset: thêm danh sách cờ bạc có sẵn (GAMBLING)
// visual: chỉ dò bằng hình theo mẫu đã học — không đọc chữ nên nhanh hơn nhiều lần
export async function keywordScan({ url, keywords = [], domains = false, preset = false, visual = false, onProgress, signal }) {
  const keys = [], seen = new Set();
  const add = (list, weak) => { for (const raw of list) { const f = foldText(raw); if (f.length >= 3 && !seen.has(f)) { seen.add(f); keys.push({ raw: String(raw).trim(), f, weak }); } } };
  add(keywords, false);
  if (preset) { add(GAMBLING.brands, false); add(GAMBLING.words, true); }
  if (visual) { keys.length = 0; domains = false; }
  else if (!keys.length && !domains) throw new Error("Nhập ít nhất một từ khoá (vd 9922.com)");
  if (visual && !Object.keys(loadTpl()).length) throw new Error("Chưa có mẫu quảng cáo nào — dò theo từ khoá hoặc cắt tay một quảng cáo trước để máy học");
  const MB = await import(LIB);
  const input = await openInput(MB, url);
  let pool = null;
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error("File không có hình");
    if (!(await track.canDecode())) throw new Error("Trình duyệt không đọc được hình của phim này (thử Chrome / Edge bản mới)");
    const total = await input.computeDuration();
    if (!visual) {
      if (!shared) onProgress?.({ pct: 0, state: "Đang tải bộ đọc chữ (lần đầu ~7 MB)…" });
      pool = await ocrShared();
    }
    const times = await sampleTimes(new MB.EncodedPacketSink(track), total, signal);
    const sink = visual ? new MB.CanvasSink(track, { width: TW, height: TH, fit: "fill", poolSize: 0 }) : new MB.CanvasSink(track, { width: OW, height: OH, fit: "fill", poolSize: 0 });
    const small = new MB.CanvasSink(track, { width: TW, height: TH, fit: "fill", poolSize: 0 });
    const frames = [], jobs = new Set();
    let done = 0, last = null, err = null;
    const t0 = Date.now();
    const report = () => { const pct = Math.min(90, (done / times.length) * 90); onProgress?.({ pct, left: pct > 3 ? ((Date.now() - t0) / 1000 / pct) * (100 - pct) : null }); };
    for await (const wc of sink.canvasesAtTimestamps(times)) {
      if (signal?.aborted) throw cancelled();
      if (err) throw err;
      if (!wc) continue;
      const c = copyCanvas(wc.canvas);
      const f = { t: wc.timestamp, canvas: c, hash: dhash(c), text: null, ref: null };
      frames.push(f);
      if (visual) { f.text = ""; done++; report(); continue; }
      // Không dùng lại kết quả của khung "giống" khung trước: chữ quảng cáo hiện lên trên cảnh tĩnh gần như không đổi vân tay → dễ sót
      while (jobs.size >= 6) await Promise.race(jobs);
      const big = Object.assign(document.createElement("canvas"), { width: OW, height: OH });
      big.getContext("2d").drawImage(wc.canvas, 0, 0);
      const p = readAll(pool, big, false).then((text) => { f.text = text; }, (e) => { err ||= e; })
        .finally(() => { jobs.delete(p); done++; report(); });
      jobs.add(p);
    }
    await Promise.all(jobs);
    if (err) throw err;
    for (const f of frames) {
      const text = f.ref ? f.ref.text : f.text;
      f.hit = matchKeywords(text, keys);
      f.dom = domains && !f.hit.length ? findDomains(text) : [];
    }

    const marked = (f) => f.hit.length || f.dom.length;
    let groups = [];
    frames.forEach((f, i) => {
      if (!marked(f)) return;
      const g = groups[groups.length - 1];
      if (g && i - g.end <= 2) g.end = i; else groups.push({ start: i, end: i });
    });
    // Dò bằng hình: khung giống khung trong mẫu quảng cáo đã học → nghi là quảng cáo dù không đọc được chữ nào
    // (bỏ khung gần như một màu — khung đen / trắng giống nhau ở mọi phim)
    const tpls = loadTpl();
    const informative = (h) => { const n = h.reduce((x, y) => x + y, 0); return n >= 10 && n <= 54; };
    const tplH = Object.entries(tpls).map(([k, t]) => [k, (t.h || []).filter(Boolean).map((x) => x.split("").map(Number)).filter(informative)]).filter(([, H]) => H.length >= 4);
    if (tplH.length) {
      for (const f of frames) { f.vis = null; if (!marked(f)) for (const [k, H] of tplH) if (H.some((h) => dist(h, f.hash) <= 6)) { f.vis = k; break; } }
      const nearKw = (i) => groups.some((g) => i >= g.start - 2 && i <= g.end + 2);
      let cur = null;
      frames.forEach((f, i) => {
        if (!f.vis || nearKw(i)) return;
        if (cur && cur.tpl === f.vis && i - cur.end <= 3) { cur.end = i; cur.n++; } else { cur = { start: i, end: i, tpl: f.vis, n: 1 }; groups.push(cur); }
      });
      groups = groups.filter((g) => !g.tpl || g.n >= 2).sort((x, y) => x.start - y.start);
    }
    // Soát kỹ từng giây quanh mỗi cụm khung có chữ: mẫu thưa (8 giây, theo khung chính) dễ trượt hoặc đọc sót chữ
    // → trước đây có đoạn quảng cáo 30 giây chỉ cắt được 2–5 giây
    const readDense = async (ts) => {
      const out = [];
      let batch = [];
      const flush = async () => { await Promise.all(batch.map(async (x) => { if (x.c) { x.text = visual ? "" : await readAll(pool, x.c, true); x.c = null; } })); out.push(...batch); batch = []; };
      for await (const wc of sink.canvasesAtTimestamps(ts)) {
        if (signal?.aborted) throw cancelled();
        if (!wc) continue;
        const sm = copyCanvas(wc.canvas), h = dhash(sm);
        const x = { t: wc.timestamp, hash: h, sm, text: null, c: null, ref: null };
        if (!visual) { x.c = Object.assign(document.createElement("canvas"), { width: OW, height: OH }); x.c.getContext("2d").drawImage(wc.canvas, 0, 0); }
        batch.push(x);
        if (batch.length >= 6) await flush();
      }
      await flush();
      for (const x of out) {
        const text = x.ref ? x.ref.text : x.text;
        x.hit = matchKeywords(text, keys);
        x.dom = domains && !x.hit.length ? findDomains(text) : [];
      }
      return out;
    };
    const segs = [];
    let overlay = 0;
    for (const [gi, gr] of groups.entries()) {
      onProgress?.({ pct: 90 + (gi / Math.max(1, groups.length)) * 5, state: `${visual ? "Khớp mẫu" : "Soát kỹ"} đoạn ${gi + 1}/${groups.length}…` });
      const first = frames[gr.start], lastF = frames[gr.end];
      if (lastF.t - first.t > LONG) { overlay += gr.end - gr.start + 1; continue; }
      const lo = Math.max(0, first.t - DENSE_WIN), hi = Math.min(total, lastF.t + DENSE_WIN);
      const ts = []; for (let t = lo; t <= hi; t += 1) ts.push(t);
      const dense = await readDense(ts);
      // Cụm khung có chữ (cách nhau ≤ GAP_S giây) chứa các khung tìm thấy lúc đầu
      // Nới theo khung có chữ; đã có tên nhà cái / từ khoá chính thì chỉ nới theo chúng — tên miền lạ / cụm từ chung (vd logo web
      // phim dạng tên miền ngay sau quảng cáo) không được kéo đoạn lố sang phim
      const pool = dense.concat(frames.slice(gr.start, gr.end + 1));
      const strongHit = (x) => x.hit?.some((k) => !k.weak);
      const useStrong = pool.some(strongHit);
      const hits = pool.filter((x) => (useStrong ? strongHit(x) : marked(x))).map((x) => x.t).sort((x, y) => x - y);
      let a0 = first.t, b0 = lastF.t, grew = true;
      if (useStrong) { // điểm xuất phát: các khung có từ khoá chính ở ngay cụm ban đầu
        const near = hits.filter((t) => t >= first.t - GAP_S && t <= lastF.t + GAP_S), seed = near.length ? near : hits;
        a0 = seed[0]; b0 = seed[seed.length - 1];
      }
      while (grew) {
        grew = false;
        for (const t of hits) {
          if (t < a0 && a0 - t <= GAP_S) { a0 = t; grew = true; }
          if (t > b0 && t - b0 <= GAP_S) { b0 = t; grew = true; }
        }
      }
      // Biên: tìm "mối nối" (quảng cáo chèn giữa phim: khung phim ngay trước = khung ngay sau) — ra đủ cả phần quảng cáo không có chữ;
      // không thấy mối nối (quảng cáo ở đầu / cuối phim…) → chỗ chuyển cảnh mạnh nhất ngay trước chữ đầu tiên / sau chữ cuối cùng
      // Độ rực tách bạch quảng cáo / phim → mép theo độ rực; không thì tìm mối nối
      const ce = await colorEdges(small, a0, b0, total, signal);
      const byColor = ce?.a != null && ce?.b != null;
      let sp = byColor ? ce : await findSplice(small, a0, b0, total, signal);
      const guessed = !!sp?.guess && ce?.a == null && ce?.b == null, exact = !!sp && !sp.guess;
      let a = ce?.a ?? (sp ? sp.a : await sceneEdge(small, Math.max(0, a0 - 3), a0, a0, signal));
      let b = ce?.b ?? (sp ? sp.b : await sceneEdge(small, b0, Math.min(total, b0 + 3), Math.min(total, b0 + 1), signal));
      const span = dense.filter((x) => x.t >= a0 - 0.01 && x.t <= b0 + 0.01 && marked(x));
      const kwKeys = [...new Map(span.concat(frames.slice(gr.start, gr.end + 1).filter(marked)).flatMap((x) => x.hit).map((k) => [k.f, k])).values()];
      const kw = kwKeys.map((k) => k.raw), dom = [...new Set(span.flatMap((x) => x.dom))];
      const strong = span.filter((x) => x.hit.some((k) => !k.weak)).length;
      // Quảng cáo đã gặp (cùng từ khoá): khớp hình ảnh với mẫu đã lưu → đúng đầu / cuối cả khi chữ chỉ hiện một phần quảng cáo
      let tplUsed = false, note = "";
      const tk = kwKeys.find((k) => !k.weak && tpls[k.f]) || (gr.tpl ? { f: gr.tpl, raw: tpls[gr.tpl]?.raw || gr.tpl } : null);
      if (tk && !exact) { // có mối nối thì mép đã chính xác tới khung hình — không cần (và không nên) lấy theo mẫu
        const m = alignTpl(tpls[tk.f], dense, a, b);
        if (m) { a = await sceneEdge(small, Math.max(0, m.a - 1.5), m.a + 1.5, m.a, signal); b = await sceneEdge(small, m.b - 1.5, Math.min(total, m.b + 1.5), m.b, signal); tplUsed = true; }
      }
      // Cụm chỉ giống hình (không có chữ) mà không khớp được cả mẫu → bỏ, tránh cắt nhầm cảnh phim
      if (gr.tpl && !tplUsed && !exact && !kwKeys.length) continue;
      if (b - a > LONG) { overlay += span.length; continue; }
      const sk = kwKeys.find((k) => !k.weak);
      // Đoạn đủ chắc (nhiều khung có chữ, dài vừa phải) → lưu làm mẫu cho các tập sau
      if (!tplUsed && !guessed && sk && strong >= 3 && b - a >= 15 && b - a <= 120 && !tpls[sk.f]?.ok && (!tpls[sk.f] || b - a > tpls[sk.f].len + 1)) {
        tpls[sk.f] = { len: b - a, h: await tplHashes(small, a, b, signal), raw: sk.raw, at: Date.now() };
        saveTpl(tpls);
      }
      const len = b - a, typical = sk && tpls[sk.f] ? tpls[sk.f].len : 0;
      if (guessed && !tplUsed) note = "Mép đoán theo hình (quảng cáo chèn đúng chỗ chuyển cảnh, không thấy mối nối) — xem thử trước khi cắt";
      else if (!tplUsed && !exact && (len < 15 || (typical && len < typical * 0.7))) note = `Đoạn ngắn ${Math.round(len)} giây${typical > len + 1 ? ` (quảng cáo này thường ${Math.round(typical)} giây)` : ""} — có thể thiếu, xem thử rồi sửa giờ`;
      const mid = span[Math.floor(span.length / 2)] || dense[Math.floor(dense.length / 2)];
      const byPic = gr.tpl && !kw.length;
      segs.push({
        a: Math.max(0, a), b: Math.min(total, b), kind: kw.length || byPic ? "keyword" : "domain",
        text: byPic ? `Khớp mẫu quảng cáo “${tk.raw}” (nhận ra bằng hình)` : (kw.length ? kw : dom).slice(0, 3).join(" · "), thumb: (mid?.sm || first.canvas).toDataURL("image/jpeg", 0.7), hits: span.length, note,
        confidence: strong ? Math.min(1, 0.6 + strong * 0.08 + (tplUsed || exact ? 0.2 : 0)) : byPic && (tplUsed || exact) ? 0.85 : kw.length ? 0.5 : 0.4,
        // Chắc chắn (được tự cắt): đúng từ khoá / tên nhà cái ở ≥ 2 khung và độ dài hợp lý; còn lại để người xem duyệt
        sure: (strong >= 2 || (byPic && (tplUsed || exact))) && !note,
      });
    }
    // Hai cụm soát kỹ ra cùng một quảng cáo → gộp
    segs.sort((x, y) => x.a - y.a);
    const merged = [];
    for (const g of segs) {
      const l = merged[merged.length - 1];
      if (l && g.a <= l.b + 1) {
        l.b = Math.max(l.b, g.b); l.hits = Math.max(l.hits, g.hits); l.confidence = Math.max(l.confidence, g.confidence); l.sure = l.sure || g.sure;
        if (g.kind === "keyword") l.kind = "keyword";
        l.text = [...new Set((l.text + " · " + g.text).split(" · ").filter(Boolean))].slice(0, 3).join(" · ");
        if (l.sure) l.note = "";
      } else merged.push(g);
    }
    // Bước cuối: soát mép từng đoạn như "Soát lại mép" (độ rực màu, đối chiếu chữ quảng cáo, mối nối sát chữ) → mép chuẩn trước khi
    // hiện ra / tự cắt. Đoạn bị soát dời mép mà không xác minh được → không tự cắt, để duyệt
    if (!visual) {
      const refine = makeRefiner({ small, big: sink, total, keywords, signal, needPool: async () => pool });
      for (const [k, g] of merged.entries()) {
        const r = await refine(g.a, g.b, ({ p, stage }) => onProgress?.({ pct: 95 + 5 * ((k + p) / merged.length), state: `Soát mép đoạn ${k + 1}/${merged.length} · ${stage} · ${Math.round(p * 100)}%` }));
        if (r.na == null) continue;
        const moved = Math.abs(r.na - g.a) >= 0.5 || Math.abs(r.nb - g.b) >= 0.5;
        if (r.nb - r.na < 1) continue;
        g.a = r.na; g.b = r.nb;
        if (moved && !r.sure) { g.sure = false; g.note ||= "Mép đã soát lại nhưng chưa xác minh chắc chắn — xem thử trước khi cắt"; }
        if (r.sure && moved) g.confidence = Math.max(g.confidence || 0, 0.9);
      }
    }
    onProgress?.({ pct: 100, left: 0 });
    return { total, segments: merged.filter((s) => s.b - s.a >= 1), overlay, frames: frames.length };
  } finally {
    if (pool) ocrRelease();
    input.dispose?.();
  }
}
