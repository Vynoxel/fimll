// Nén phim ngay trong trình duyệt (WebCodecs — dùng chip đồ hoạ của máy nếu có), không cần ffmpeg / máy chủ.
// Thư viện Mediabunny (MPL-2.0) chỉ tải về khi thật sự nén. Bản nén ghi thẳng ra ổ đĩa riêng của trang (OPFS)
// nên phim vài GB cũng không làm đầy bộ nhớ RAM.
const LIB = new URL("./vendor/mediabunny-1.60.0.min.mjs", import.meta.url).href;

// Bitrate hình (bit/giây) cho từng mức — H.264, đủ nét khi xem trên TV / máy tính ở mức tương ứng
export const PRESETS = {
  1080: { height: 1080, video: 2_500_000, label: "1080p" },
  720: { height: 720, video: 1_300_000, label: "720p" },
  480: { height: 480, video: 700_000, label: "480p" },
  // Bản 720p phụ (Switch + tiết kiệm dữ liệu 4G): xem trên màn nhỏ nên bitrate thấp hơn, tiếng 96 kbps — nhẹ hơn ~25% so với 720p thường
  lite: { height: 720, video: 1_000_000, audio: 96_000, label: "720p nhẹ" },
};
const AUDIO = 128_000;

export const supported = () => typeof VideoEncoder === "function" && typeof VideoDecoder === "function" && typeof AudioEncoder === "function";

// Ước lượng dung lượng bản nén (byte) theo độ dài phim
export const estimate = (seconds, preset) => Math.round(((PRESETS[preset].video + (PRESETS[preset].audio || AUDIO)) / 8) * seconds * 1.03);

export const opfs = async () => {
  try {
    const root = await navigator.storage?.getDirectory?.();
    if (!root) return null;
    const probe = await root.getFileHandle("nen-probe.tmp", { create: true });
    const ok = typeof probe.createWritable === "function"; // Safari cũ: không ghi được kiểu này
    await root.removeEntry("nen-probe.tmp").catch(() => {});
    return ok ? root : null;
  } catch { return null; }
};

// Dọn bản nén còn sót (tải xong / đóng trang giữa chừng). keep: tên file đang dùng.
export async function cleanup(keep = new Set()) {
  try {
    const root = await navigator.storage?.getDirectory?.();
    if (!root?.entries) return;
    for await (const [name] of root.entries()) if (name.startsWith("nen-") && !keep.has(name)) await root.removeEntry(name).catch(() => {});
  } catch {}
}

const why = {
  undecodable_source_codec: "trình duyệt không giải mã được định dạng này",
  unknown_source_codec: "không nhận ra định dạng",
  no_encodable_target_codec: "trình duyệt không nén được (thiếu bộ mã hoá H.264 / AAC)",
};

// MP4 ghi thẳng ra đĩa có mục lục (moov) ở CUỐI file → chép sang file mới với moov lên ĐẦU (như qt-faststart), sửa vị trí dữ liệu
// trong stco / co64. Trình phát đọc theo luồng (trình duyệt Nintendo Switch, TV đời cũ) cần moov ở đầu mới mở được phim.
// Trả tên file mới (đã xoá file cũ) hoặc null nếu không cần / không làm được (giữ nguyên file cũ).
async function faststart(root, name) {
  const file = await (await root.getFileHandle(name)).getFile();
  const tag = (dv, p) => String.fromCharCode(dv.getUint8(p), dv.getUint8(p + 1), dv.getUint8(p + 2), dv.getUint8(p + 3));
  const boxes = [];
  for (let pos = 0; pos + 8 <= file.size;) {
    const dv = new DataView(await file.slice(pos, pos + 16).arrayBuffer());
    let size = dv.getUint32(0);
    if (size === 1) size = Number(dv.getBigUint64(8)); else if (size === 0) size = file.size - pos;
    if (size < 8) return null;
    boxes.push({ type: tag(dv, 4), pos, size });
    pos += size;
  }
  const moov = boxes.find((b) => b.type === "moov"), mdat = boxes.find((b) => b.type === "mdat");
  if (!moov || !mdat || moov.pos < mdat.pos || moov.size > 256 * 1024 * 1024) return null;
  const m = new Uint8Array(await file.slice(moov.pos, moov.pos + moov.size).arrayBuffer());
  const dv = new DataView(m.buffer);
  const shift = moov.size, CONT = new Set(["moov", "trak", "mdia", "minf", "stbl", "edts", "dinf"]);
  let ok = true;
  const walk = (start, end) => {
    for (let p = start; p + 8 <= end;) {
      let size = dv.getUint32(p), hdr = 8;
      if (size === 1) { size = Number(dv.getBigUint64(p + 8)); hdr = 16; } else if (size === 0) size = end - p;
      if (size < 8) { ok = false; return; }
      const t = tag(dv, p + 4);
      if (CONT.has(t)) walk(p + hdr, p + size);
      else if (t === "stco") {
        for (let i = 0, n = dv.getUint32(p + 12); i < n; i++) {
          const o = dv.getUint32(p + 16 + 4 * i) + shift;
          if (o > 0xffffffff) { ok = false; return; }               // vượt 4 GB → giữ nguyên file cũ
          dv.setUint32(p + 16 + 4 * i, o);
        }
      } else if (t === "co64") {
        for (let i = 0, n = dv.getUint32(p + 12); i < n; i++) dv.setBigUint64(p + 16 + 8 * i, dv.getBigUint64(p + 16 + 8 * i) + BigInt(shift));
      }
      p += size;
    }
  };
  walk(8, m.length);
  if (!ok) return null;
  const outName = name.replace(/\.mp4$/, "") + "-fs.mp4";
  const w = await (await root.getFileHandle(outName, { create: true })).createWritable();
  try {
    for (const b of boxes) {
      if (b.type === "moov") continue;
      if (b === mdat) await w.write(m);
      for (let p = b.pos; p < b.pos + b.size; p += 8 * 1024 * 1024) await w.write(file.slice(p, Math.min(p + 8 * 1024 * 1024, b.pos + b.size)));
    }
    await w.close();
  } catch {
    await w.abort?.().catch(() => {});
    await root.removeEntry(outName).catch(() => {});
    return null;
  }
  await root.removeEntry(name).catch(() => {});
  return outName;
}

// source: File (máy) hoặc { url, size } (phim đã có trên web, đọc từng đoạn). → { file, height, cleanup }
// Ném lỗi { skip: true } khi phim đã đủ nhẹ, nén cũng không nhỏ hơn đáng kể.
// Máy có chip nén H.264 (GPU / Quick Sync / Apple VideoToolbox…) → nén bằng chip, nhanh hơn CPU vài lần
async function hwEncoder(width, height, bitrate) {
  try {
    const r = await VideoEncoder.isConfigSupported({ codec: "avc1.64001f", width, height, bitrate, hardwareAcceleration: "prefer-hardware" });
    return !!r?.supported;
  } catch { return false; }
}

export async function compress(source, opts = {}) {
  // Chip đồ hoạ nhận cấu hình nhưng nén lỗi giữa chừng (driver cũ) → nén lại bằng CPU
  try { return await compressOnce(source, opts, true); }
  catch (e) {
    if (e?.cancelled || e?.skip || !e?.hwTried) throw e;
    return compressOnce(source, opts, false);
  }
}
// Điện thoại / máy tính bảng: chip chạy hết công suất liên tục rất nhanh nóng → mặc định "mát máy"
export const coolDefault = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
async function compressOnce(source, { preset = 720, name = "phim", onProgress, signal, force = false, cool = coolDefault() } = {}, tryHw = true) {
  let hw = false;
  const MB = await import(LIB);
  const P = PRESETS[preset] || PRESETS[720];
  const input = new MB.Input({
    source: source instanceof Blob ? new MB.BlobSource(source) : new MB.UrlSource(source.url, { requestInit: { credentials: "same-origin", headers: { "x-fimll-tool": "1" } }, parallelism: cool ? 3 : 6 }),
    formats: MB.ALL_FORMATS,
  });
  let root = null, fileName = null, writable = null;
  const drop = async () => { if (root && fileName) await root.removeEntry(fileName).catch(() => {}); };
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error("File không có hình");
    const seconds = await input.computeDuration();
    // So theo cạnh ngắn (phim quay dọc cũng đúng); không phóng to phim nhỏ; H.264 cần kích thước chẵn
    const W = track.displayWidth, H = track.displayHeight, short = Math.min(W, H);
    const height = Math.min(P.height, short) & ~1, scale = height / short;
    const dims = { width: Math.max(2, Math.round((W * scale) / 2) * 2), height: Math.max(2, Math.round((H * scale) / 2) * 2), fit: "fill" };
    const size = source instanceof Blob ? source.size : Number(source.size) || 0;
    // Bản gốc đã nhẹ (bitrate thấp hơn hoặc gần bằng mức nén) → bỏ qua, nén chỉ làm xấu hình mà không bớt bao nhiêu
    if (!force && size && seconds && estimate(seconds, preset) > size * 0.8) {
      throw Object.assign(new Error(`Phim đã đủ nhẹ (${((size * 8) / seconds / 1e6).toFixed(1)} Mbps) — nén ${P.label} không bớt được bao nhiêu`), { skip: true });
    }
    let target;
    root = await opfs();
    if (root) {
      fileName = `nen-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.mp4`;
      const fh = await root.getFileHandle(fileName, { create: true });
      writable = await fh.createWritable();
      target = new MB.StreamTarget(writable, { chunked: true });
    } else target = new MB.BufferTarget();
    const output = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: root ? false : "in-memory" }), target });
    // Không có bộ nén H.264 (Chromium tự build, một số máy Linux…) thì không nén được; thiếu AAC (Firefox) → tiếng Opus
    if (!(await MB.canEncodeVideo("avc", { width: dims.width, height: dims.height, bitrate: P.video }))) {
      throw new Error("Trình duyệt này không nén được H.264 — hãy dùng Chrome / Edge / Safari bản mới");
    }
    const audioCodec = (await MB.canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: 48000, bitrate: AUDIO })) ? "aac" : "opus";
    hw = tryHw && await hwEncoder(dims.width, dims.height, P.video);
    // Tiếng gốc đã là AAC stereo / mono → chép thẳng, không giải mã rồi nén lại (đỡ CPU, nhanh hơn)
    const at = await input.getPrimaryAudioTrack().catch(() => null);
    const keepAudio = !P.audio && at?.codec === "aac" && (at.numberOfChannels || 2) <= 2; // bản nhẹ: luôn nén tiếng xuống 96 kbps
    // Phim 50/60 khung hình/giây → 30 (nén nhẹ đi một nửa, Switch / TV cũ cũng chỉ cần 30)
    const fps = await track.computePacketStats(120).then((st) => st.averagePacketRate).catch(() => 0);
    // Mát máy: nén ~1,2 giây thì nghỉ một quãng (rút điện thì nghỉ lâu hơn) — chậm hơn chút nhưng máy không nóng ran
    let restAt = 0, battery = null;
    if (cool) battery = await navigator.getBattery?.().catch(() => null);
    const breathe = async (sample) => {
      const now = performance.now();
      if (!restAt) restAt = now;
      else if (now - restAt > 1200) {
        await new Promise((r) => setTimeout(r, battery && !battery.charging ? 900 : 550));
        restAt = performance.now();
      }
      return sample;
    };
    const conversion = await MB.Conversion.init({
      input, output, tracks: "primary",
      video: {
        ...dims,
        codec: "avc", quality: new MB.Quality({ bitrate: P.video, bitrateMode: "variable" }), forceTranscode: true, keyFrameInterval: 4,
        ...(hw ? { hardwareAcceleration: "prefer-hardware" } : {}),
        ...(fps > 31 ? { frameRate: 30 } : {}),
        ...(cool ? { process: breathe } : {}),
      },
      // (bitrate chỉ dùng khi phải nén lại; ép 2 kênh mới buộc nén lại → chỉ ép khi tiếng gốc nhiều hơn 2 kênh)
      audio: { codec: keepAudio ? "aac" : audioCodec, quality: new MB.Quality({ bitrate: P.audio || AUDIO }), ...(keepAudio ? {} : { numberOfChannels: 2 }), ...(P.audio ? { forceTranscode: true } : {}) },
    });
    const lost = conversion.discardedTracks.filter((t) => t.reason !== "discarded_by_user");
    const lostVideo = lost.find((t) => t.track.type === "video"), lostAudio = lost.find((t) => t.track.type === "audio");
    if (!conversion.isValid || lostVideo) throw new Error("Không nén được hình: " + (why[lostVideo?.reason] || "định dạng không hỗ trợ"));
    // Mất tiếng thì không nhận (phim câm) — để tải bản gốc lên thay vì bản nén lỗi
    if (lostAudio && !conversion.utilizedTracks.some((t) => t.type === "audio")) throw new Error("Không nén được tiếng: " + (why[lostAudio.reason] || "định dạng không hỗ trợ"));
    const t0 = Date.now();
    conversion.onProgress = (p, at) => {
      const spent = (Date.now() - t0) / 1000;
      onProgress?.({ pct: p * 100, speed: spent > 2 ? at / spent : 0, left: p > 0.01 ? (spent / p) * (1 - p) : null, hw, cool });
    };
    const stop = () => conversion.cancel().catch(() => {});
    signal?.addEventListener("abort", stop, { once: true });
    try { await conversion.execute(); } finally { signal?.removeEventListener("abort", stop); }
    if (signal?.aborted) throw Object.assign(new Error("Đã huỷ"), { cancelled: true });
    if (root) fileName = (await faststart(root, fileName)) || fileName;
    const out = root ? await (await root.getFileHandle(fileName)).getFile() : new Blob([target.buffer], { type: "video/mp4" });
    if (out.size < 1024) throw new Error("Bản nén bị rỗng");
    return {
      file: new File([out], name.replace(/\.[a-z0-9]{1,5}$/i, "") + ".mp4", { type: "video/mp4" }),
      height, srcHeight: short, seconds, opfsName: fileName, cleanup: drop, hw,
    };
  } catch (e) {
    try { await writable?.abort?.(); } catch {}
    await drop();
    if (e?.name === "ConversionCanceledError" || signal?.aborted) throw Object.assign(new Error("Đã huỷ"), { cancelled: true });
    if (hw && e && typeof e === "object") e.hwTried = true;
    throw e;
  } finally {
    input.dispose?.();
  }
}
