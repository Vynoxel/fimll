// Đọc định dạng file phim (không cần tải cả file): khung chứa (MP4 / MKV), mã hình (H.264 / HEVC / AV1 / VP9) + profile,
// mã tiếng (AAC / AC-3 / E-AC-3 / DTS / Opus), độ phân giải → biết máy nào phát được:
// - Trình duyệt gốc của Nintendo Switch (nx.html): chỉ MP4 + H.264 8-bit (≤ 1080p) + AAC
// - Android / LineageOS cho Switch (ExoPlayer, giải mã phần cứng Tegra X1): H.264 8-bit, HEVC, VP9; không AV1, không H.264 10-bit
const ascii = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));
function indexOf(b, s, from = 0) {
  const c = [...s].map((x) => x.charCodeAt(0));
  outer: for (let i = from; i <= b.length - c.length; i++) {
    for (let k = 0; k < c.length; k++) if (b[i + k] !== c[k]) continue outer;
    return i;
  }
  return -1;
}
const u32 = (b, i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];

const AVC_PROFILE = { 66: "Baseline", 77: "Main", 88: "Extended", 100: "High", 110: "High 10", 122: "High 4:2:2", 244: "High 4:4:4" };
const HEVC_PROFILE = { 1: "Main", 2: "Main 10", 3: "Main Still", 4: "RExt" };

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
  // Mã hình trong hộp mô tả mẫu (stsd)
  const vids = [["avc1", "h264"], ["avc3", "h264"], ["hvc1", "hevc"], ["hev1", "hevc"], ["av01", "av1"], ["vp09", "vp9"], ["mp4v", "mpeg4"]];
  for (const [fcc, name] of vids) if (indexOf(b, fcc) >= 4 && moov >= 0) { out.vcodec = name; break; }
  const avcC = indexOf(b, "avcC");
  if (avcC >= 0 && avcC + 8 < b.length) { out.profile = AVC_PROFILE[b[avcC + 5]] || `profile ${b[avcC + 5]}`; out.level = b[avcC + 7] / 10; out.tenBit = b[avcC + 5] >= 110; }
  const hvcC = indexOf(b, "hvcC");
  if (hvcC >= 0 && hvcC + 8 < b.length) { const p = b[hvcC + 5] & 31; out.profile = HEVC_PROFILE[p] || `profile ${p}`; out.tenBit = p === 2; }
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
  if (big) sw.push(`${i.width}×${i.height} (tối đa 1080p)`);
  if (a && a !== "aac" && a !== "mp3") sw.push(`tiếng ${NAMES[a] || a} (cần AAC)`);
  // Mục lục (moov) ở cuối file: trình duyệt Switch không mở được, máy chủ tự ghép lại khi phát ("faststart ảo") → chỉ ghi chú
  const swNote = i.container === "mp4" && i.faststart === false ? "mục lục ở cuối file — máy chủ tự sắp lại khi phát trên Switch" : null;
  const lo = [];
  if (v === "av1") lo.push("hình AV1 (Tegra X1 không giải mã được)");
  if (v === "h264" && i.tenBit) lo.push(`H.264 ${i.profile} (chip không giải mã 10-bit H.264)`);
  if (["mpeg2", "vp8"].includes(v)) lo.push(`hình ${NAMES[v]}`);
  const loWarn = ["ac3", "eac3", "dts", "truehd"].includes(a) ? `tiếng ${NAMES[a]}: có thể mất tiếng (trừ khi cắm dock ra loa / TV hỗ trợ)` : null;
  const desc = [i.container && i.container.toUpperCase(), v && (NAMES[v] || v) + (i.profile ? " " + i.profile : "") + (i.level ? "@" + i.level : ""),
    a && (NAMES[a] || a), i.width && `${i.width}×${i.height}`].filter(Boolean).join(" · ");
  return { ...i, desc, switchWeb: { ok: !sw.length, why: sw, note: swNote }, lineage: { ok: !lo.length, why: lo, warn: loWarn } };
}

// ---------- "Faststart ảo": phát MP4 có mục lục (moov) ở cuối cho máy chỉ đọc được moov ở đầu (trình duyệt Switch) ----------
// Không sửa file gốc: máy chủ ghép luồng [đầu file … trước mdat] + [moov đã sửa vị trí] + [mdat …] khi phát.
// Hộp cấp đầu từ đoạn đầu file → vị trí mdat, moov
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
