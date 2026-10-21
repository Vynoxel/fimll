// Đọc định dạng file phim (không cần tải cả file): khung chứa (MP4 / MKV), mã hình (H.264 / HEVC / AV1 / VP9) + profile,
// mã tiếng (AAC / AC-3 / E-AC-3 / DTS / Opus), độ phân giải → biết máy nào phát được:
// - Trình duyệt gốc của Nintendo Switch (nx.html): chỉ MP4 + H.264 8-bit (≤ 1080p) + AAC
// - Android / LineageOS cho Switch (ExoPlayer, giải mã phần cứng Tegra X1): H.264 8-bit, HEVC, VP9; không AV1, không H.264 10-bit
const ascii = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));
// Tìm chuỗi trong mảng byte: nhảy tới byte đầu bằng Uint8Array.indexOf (mã máy, rất nhanh) rồi mới so phần còn lại —
// vòng lặp từng byte bằng JS tốn ~100 ms CPU cho 4 MB, vượt giới hạn CPU của Worker → Cloudflare trả 503
function indexOf(b, s, from = 0) {
  const c = [...s].map((x) => x.charCodeAt(0)), last = b.length - c.length;
  for (let i = b.indexOf(c[0], from); i >= 0 && i <= last; i = b.indexOf(c[0], i + 1)) {
    let k = 1;
    while (k < c.length && b[i + k] === c[k]) k++;
    if (k === c.length) return i;
  }
  return -1;
}
const u32 = (b, i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];

const AVC_PROFILE = { 66: "Baseline", 77: "Main", 88: "Extended", 100: "High", 110: "High 10", 122: "High 4:2:2", 244: "High 4:4:4" };
const HEVC_PROFILE = { 1: "Main", 2: "Main 10", 3: "Main Still", 4: "RExt" };

// Đọc SPS của H.264 (bỏ byte chống giả mã 0x000003): profile, level, chroma, bit sâu, kích thước, xen kẽ (interlaced)
function parseSps(nal) {
  const raw = [];
  for (let i = 1; i < nal.length; i++) {                     // bỏ byte đầu NAL
    if (i >= 3 && nal[i] === 3 && nal[i - 1] === 0 && nal[i - 2] === 0) continue;
    raw.push(nal[i]);
  }
  let bit = 0;
  const u = (n) => { let v = 0; for (let k = 0; k < n; k++) { v = v * 2 + ((raw[bit >> 3] >> (7 - (bit & 7))) & 1); bit++; } return v; };
  const ue = () => { let z = 0; while (bit < raw.length * 8 && u(1) === 0) z++; return z ? (2 ** z - 1) + u(z) : 0; };
  const se = () => { const k = ue(); return k & 1 ? (k + 1) / 2 : -k / 2; };
  try {
    const profile = u(8); u(8); const level = u(8); ue();
    let chroma = 1, depth = 8;
    if ([100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135].includes(profile)) {
      chroma = ue(); if (chroma === 3) u(1);
      depth = ue() + 8; ue(); u(1);
      if (u(1)) for (let i = 0; i < (chroma !== 3 ? 8 : 12); i++) if (u(1)) {
        let last = 8, next = 8;
        for (let j = 0; j < (i < 6 ? 16 : 64); j++) { if (next) next = (last + se() + 256) % 256; last = next || last; }
      }
    }
    ue(); const poc = ue();
    if (poc === 0) ue(); else if (poc === 1) { u(1); se(); se(); const n = ue(); for (let i = 0; i < n; i++) se(); }
    ue(); u(1);
    const w = (ue() + 1) * 16, hUnits = ue() + 1, frameOnly = u(1);
    return { profile, level: level / 10, chroma, depth, interlaced: !frameOnly, spsW: w, spsH: hUnits * 16 * (frameOnly ? 1 : 2) };
  } catch { return null; }
}

// Phân tích một đoạn byte (đầu file hoặc cuối file) → các thông tin tìm thấy
export function parseMedia(b) {
  const out = {};
  if (b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) {
    out.container = indexOf(b, "webm") >= 0 && indexOf(b, "webm") < 64 ? "webm" : "mkv";
    const v = [["V_MPEG4/ISO/AVC", "h264"], ["V_MPEGH/ISO/HEVC", "hevc"], ["V_AV1", "av1"], ["V_VP9", "vp9"], ["V_VP8", "vp8"], ["V_MPEG2", "mpeg2"]]
      .find(([id]) => indexOf(b, id) >= 0);
    if (v) out.vcodec = v[1];
    const a = [["A_AAC", "aac"], ["A_EAC3", "eac3"], ["A_AC3", "ac3"], ["A_DTS", "dts"], ["A_OPUS", "opus"], ["A_VORBIS", "vorbis"], ["A_MPEG/L3", "mp3"], ["A_FLAC", "flac"], ["A_TRUEHD", "truehd"]]
      .find(([id]) => indexOf(b, id) >= 0);
    if (a) out.acodec = a[1];
    return out;
  }
  if (b.length >= 12 && ascii(b, 4, 4) === "ftyp") out.container = "mp4";
  const moov = indexOf(b, "moov"), mdat = indexOf(b, "mdat");
  if (moov >= 4) out.moov = true;
  if (out.container === "mp4") out.faststart = moov >= 4 && (mdat < 0 || moov < mdat);
  // Mã hình: theo hộp cấu hình của bộ giải mã (avcC / hvcC / av1C / vpcC) — chắc chắn hơn tìm "avc1" (chữ này còn nằm
  // trong danh sách nhãn ftyp của cả file HEVC). Không thấy hộp cấu hình mới tìm tên mẫu sau hộp stsd.
  const stsd = indexOf(b, "stsd");
  const avcC = indexOf(b, "avcC"), hvcC = indexOf(b, "hvcC");
  if (hvcC >= 0) out.vcodec = "hevc";
  else if (avcC >= 0) out.vcodec = "h264";
  else if (indexOf(b, "av1C") >= 0) out.vcodec = "av1";
  else if (indexOf(b, "vpcC") >= 0) out.vcodec = "vp9";
  else if (stsd >= 0) for (const [fcc, name] of [["avc1", "h264"], ["avc3", "h264"], ["hvc1", "hevc"], ["hev1", "hevc"], ["av01", "av1"], ["vp09", "vp9"], ["mp4v", "mpeg4"]])
    if (indexOf(b, fcc, stsd) >= 0) { out.vcodec = name; break; }
  if (avcC >= 0 && avcC + 8 < b.length) {
    out.profile = AVC_PROFILE[b[avcC + 5]] || `profile ${b[avcC + 5]}`; out.level = b[avcC + 7] / 10; out.tenBit = b[avcC + 5] >= 110;
    const nSps = b[avcC + 9] & 31, len = (b[avcC + 10] << 8) | b[avcC + 11];
    if (nSps && avcC + 12 + len <= b.length) {
      const sps = parseSps(b.subarray(avcC + 12, avcC + 12 + len));
      if (sps) { out.interlaced = sps.interlaced; if (sps.depth > 8) out.tenBit = true; if (sps.chroma > 1) out.chroma = sps.chroma; }
    }
  }
  if (hvcC >= 0 && hvcC + 8 < b.length) { const p = b[hvcC + 5] & 31; out.profile = HEVC_PROFILE[p] || `profile ${p}`; out.tenBit = p === 2; }
  // Số khung hình / giây của rãnh hình: mdhd (timescale) + stts (độ dài khung đầu) trong cùng trak có hdlr "vide"
  let vide = -1;
  for (let i = indexOf(b, "hdlr"); i >= 0; i = indexOf(b, "hdlr", i + 4)) if (ascii(b, i + 12, 4) === "vide") { vide = i; break; }
  if (vide > 0) {
    let mdhd = -1; for (let i = indexOf(b, "mdhd"); i >= 0 && i < vide; i = indexOf(b, "mdhd", i + 4)) mdhd = i;
    const stts = indexOf(b, "stts", vide);
    if (mdhd > 0 && stts > 0 && stts + 20 <= b.length) {
      const scale = u32(b, mdhd + 4 + (b[mdhd + 4] === 1 ? 20 : 12)), delta = u32(b, stts + 16);
      if (scale && delta && u32(b, stts + 8)) out.fps = Math.round((scale / delta) * 100) / 100;
    }
  }
  const auds = [["mp4a", "aac"], ["ec-3", "eac3"], ["ac-3", "ac3"], ["dtsc", "dts"], ["dtsh", "dts"], ["Opus", "opus"], ["fLaC", "flac"], [".mp3", "mp3"]];
  for (const [fcc, name] of auds) if (indexOf(b, fcc) >= 0 && moov >= 0) { out.acodec = name; break; }
  // Độ phân giải: hộp tkhd của rãnh hình (rộng × cao dạng 16.16)
  for (let i = indexOf(b, "tkhd"); i >= 0; i = indexOf(b, "tkhd", i + 4)) {
    const t = i + 4, wOff = t + (b[t] === 1 ? 88 : 76);
    if (wOff + 8 > b.length) break;
    const w = u32(b, wOff) >>> 16, h = u32(b, wOff + 4) >>> 16;
    if (w && h && w * h > (out.width || 0) * (out.height || 0)) { out.width = w; out.height = h; }
  }
  return out;
}

const NAMES = { h264: "H.264", hevc: "HEVC (H.265)", av1: "AV1", vp9: "VP9", vp8: "VP8", mpeg2: "MPEG-2", mpeg4: "MPEG-4",
  aac: "AAC", ac3: "Dolby AC-3", eac3: "Dolby E-AC-3", dts: "DTS", opus: "Opus", vorbis: "Vorbis", mp3: "MP3", flac: "FLAC", truehd: "TrueHD" };

// Kết luận: máy nào phát được + lý do
export function verdict(i) {
  const v = i.vcodec, a = i.acodec, big = i.width > 1920 || i.height > 1088;
  const sw = [];
  if (i.container && i.container !== "mp4") sw.push(`khung ${i.container.toUpperCase()} (cần MP4)`);
  if (v && v !== "h264") sw.push(`hình ${NAMES[v] || v} (cần H.264)`);
  else if (i.tenBit) sw.push(`H.264 ${i.profile} (cần 8-bit)`);
  // Thử thực tế trên Switch (trình duyệt gốc): 480p chạy, 1080p không chạy → coi 720p là giới hạn; quá thì cần "bản Switch 720p"
  if (big || i.height > 736 || i.width > 1300) sw.push(`${i.width}×${i.height} (trình duyệt Switch chỉ phát tới 720p — tạo bản Switch 720p)`);
  // Những kiểu H.264 Switch đọc được khung chứa nhưng không giải mã được hình → chỉ có tiếng
  if (v === "h264" && i.interlaced) sw.push("hình xen kẽ / interlaced (Switch chỉ phát tiếng)");
  if (v === "h264" && i.chroma > 1) sw.push("màu 4:2:2 / 4:4:4 (cần 4:2:0)");
  if (v === "h264" && i.level > 4.2) sw.push(`level ${i.level} (Switch tối đa 4.2)`);
  if (i.fps > 31 && (i.height || 0) > 480) sw.push(`${i.height}p ${Math.round(i.fps)} khung hình/giây (Switch tối đa 720p30)`);
  if (a && a !== "aac" && a !== "mp3") sw.push(`tiếng ${NAMES[a] || a} (cần AAC)`);
  // Mục lục (moov) ở cuối file: trình duyệt Switch không mở được, máy chủ tự ghép lại khi phát ("faststart ảo") → chỉ ghi chú
  const swNote = i.container === "mp4" && i.faststart === false ? "mục lục ở cuối file — máy chủ tự sắp lại khi phát trên Switch" : null;
  const lo = [];
  if (v === "av1") lo.push("hình AV1 (Tegra X1 không giải mã được)");
  if (v === "h264" && i.tenBit) lo.push(`H.264 ${i.profile} (chip không giải mã 10-bit H.264)`);
  if (["mpeg2", "vp8"].includes(v)) lo.push(`hình ${NAMES[v]}`);
  const loWarn = ["ac3", "eac3", "dts", "truehd"].includes(a) ? `tiếng ${NAMES[a]}: có thể mất tiếng (trừ khi cắm dock ra loa / TV hỗ trợ)` : null;
  const desc = [i.container && i.container.toUpperCase(), v && (NAMES[v] || v) + (i.profile ? " " + i.profile : "") + (i.level ? "@" + i.level : ""),
    a && (NAMES[a] || a), i.width && `${i.width}×${i.height}`, i.fps && `${i.fps} fps`, i.interlaced && "xen kẽ"].filter(Boolean).join(" · ");
  return { ...i, desc, switchWeb: { ok: !sw.length, why: sw, note: swNote }, lineage: { ok: !lo.length, why: lo, warn: loWarn } };
}

// ---------- "Faststart ảo": phát MP4 có mục lục (moov) ở cuối cho máy chỉ đọc được moov ở đầu (trình duyệt Switch) ----------
// Không sửa file gốc: máy chủ ghép luồng [đầu file … trước mdat] + [moov đã sửa vị trí] + [mdat …] khi phát.
// Hộp cấp đầu từ đoạn đầu file → vị trí mdat, moov
// Mục lục MP4 (moov) rút gọn: đi theo cây hộp, bỏ các bảng chỉ mục khung hình rất lớn (stts, stsz, stco…) — phần đọc định dạng chỉ cần
// stsd / tkhd / mdhd…; moov phim dài có thể vài MB, dò chữ trên cả khối đó vượt giới hạn CPU của Worker
const HEAVY = new Set(["stts", "ctts", "stss", "stsc", "stsz", "stz2", "stco", "co64", "sdtp", "sbgp", "sgpd", "stps", "cslg", "free", "skip", "udta", "meta"]);
const CONTAINERS = new Set(["moov", "trak", "mdia", "minf", "stbl", "edts", "dinf"]);
export function compactMoov(b) {
  let start = b.length >= 8 && ascii(b, 4, 4) === "moov" ? 0 : indexOf(b, "moov") - 4;
  if (start < 0) return b;
  const parts = [];
  const walk = (from, to) => {
    for (let p = from; p + 8 <= to;) {
      let size = u32(b, p), hdr = 8;
      const type = ascii(b, p + 4, 4);
      if (size === 1) { if (p + 16 > to) break; size = u32(b, p + 8) * 4294967296 + u32(b, p + 12); hdr = 16; }
      else if (size === 0) size = to - p;
      if (size < 8) break;
      const end = Math.min(to, p + size);
      if (CONTAINERS.has(type)) { parts.push(b.subarray(p, p + hdr)); walk(p + hdr, end); }
      else if (type === "stts") parts.push(b.subarray(p, Math.min(end, p + 32))); // chỉ cần mục đầu (tính số khung hình / giây)
      else if (!HEAVY.has(type)) parts.push(b.subarray(p, end));
      p += size;
    }
  };
  walk(start, b.length);
  const out = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
  let o = 0;
  for (const x of parts) { out.set(x, o); o += x.length; }
  return out;
}

export function topBoxes(b, total) {
  const out = [];
  for (let p = 0; p + 8 <= b.length;) {
    let size = u32(b, p), hdr = 8;
    const type = ascii(b, p + 4, 4);
    if (size === 1) { if (p + 16 > b.length) break; size = u32(b, p + 8) * 4294967296 + u32(b, p + 12); hdr = 16; }
    else if (size === 0) size = total - p;
    if (size < 8) break;
    out.push({ type, pos: p, size, hdr });
    p += size;
    if (type === "mdat") {                                   // sau mdat (thường là moov) nằm ngoài đoạn đã đọc
      if (p < total) out.push({ type: "?", pos: p, size: 0 });
      break;
    }
  }
  return out;
}
// Cộng shift vào mọi vị trí dữ liệu (stco / co64) trong moov; false nếu vượt 4 GB ở stco
export function patchMoov(m, shift) {
  const dv = new DataView(m.buffer, m.byteOffset, m.byteLength);
  const CONT = new Set(["moov", "trak", "mdia", "minf", "stbl", "edts", "dinf"]);
  let ok = true;
  const walk = (start, end) => {
    for (let p = start; p + 8 <= end && ok;) {
      let size = dv.getUint32(p), hdr = 8;
      if (size === 1) { size = Number(dv.getBigUint64(p + 8)); hdr = 16; } else if (size === 0) size = end - p;
      if (size < 8) { ok = false; return; }
      const t = ascii(m, p + 4, 4);
      if (CONT.has(t)) walk(p + hdr, p + size);
      else if (t === "stco") {
        for (let i = 0, n = dv.getUint32(p + 12); i < n; i++) {
          const o = dv.getUint32(p + 16 + 4 * i) + shift;
          if (o > 0xffffffff) { ok = false; return; }
          dv.setUint32(p + 16 + 4 * i, o);
        }
      } else if (t === "co64") {
        for (let i = 0, n = dv.getUint32(p + 12); i < n; i++) dv.setBigUint64(p + 16 + 8 * i, dv.getBigUint64(p + 16 + 8 * i) + BigInt(shift));
      }
      p += size;
    }
  };
  walk(8, m.length);
  return ok;
}
