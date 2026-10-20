// Nâng cấp hình ảnh ngay trên máy người xem (GPU qua WebGL2), 3 bước:
//  1) khử nhiễu / vỡ khối ở độ phân giải gốc (lọc song phương: làm mịn chỗ phẳng, giữ nguyên đường viền) — cho phim cũ 480p
//  2) phóng to bicubic (Catmull-Rom) lên đúng độ phân giải màn hình, chặn viền trắng (anti-ringing)
//  3) làm nét thích ứng (CAS — kiểu AMD FidelityFX: chỗ mờ nét lên, chỗ đã nét không bị gắt) + rắc hạt rất nhỏ chống sọc màu
// Vẽ lên canvas đặt NGAY TRƯỚC thẻ <video> (video để trong suốt) → phụ đề, nút điều khiển, PiP, tua… giữ nguyên.
// Máy yếu (vẽ không kịp) hoặc lỗi WebGL → tự tắt, trả lại video thường.

const VS = `#version 300 es
in vec2 p; out vec2 uv;
uniform vec4 src; // vùng ảnh nguồn (u0, v0, u1, v1)
void main() { uv = mix(src.xy, src.zw, p * .5 + .5); uv.y = 1. - uv.y; gl_Position = vec4(p, 0., 1.); }`;

// flip = 1: đọc từ khung đệm (lật dọc so với ảnh phim)
const FETCH = `uniform sampler2D t; uniform float flip;
vec3 T(vec2 u) { return texture(t, flip > .5 ? vec2(u.x, 1. - u.y) : u).rgb; }
float L(vec3 c) { return dot(c, vec3(.299, .587, .114)); }`;

// Bước 1: khử nhiễu song phương 5×5 (dn: 0 → 1)
const FS_DN = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform vec2 size; uniform float dn;
${FETCH}
void main() {
  vec3 c = T(uv); float lc = L(c), sr = mix(.025, .11, dn);
  vec3 acc = c; float ws = 1.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    if (x == 0 && y == 0) continue;
    vec3 s = T(uv + vec2(x, y) / size); float d = L(s) - lc;
    float w = exp(-(d * d) / (2. * sr * sr) - float(x * x + y * y) / 4.5);
    acc += s * w; ws += w;
  }
  o = vec4(mix(c, acc / ws, clamp(dn * 1.4, 0., 1.)), 1.);
}`;

// Bước 2: phóng to Catmull-Rom 9 lần lấy mẫu + chặn viền trắng (kẹp trong khoảng 4 điểm ảnh gần nhất)
const FS_UP = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform vec2 size;
${FETCH}
void main() {
  vec2 sp = uv * size, tc = floor(sp - .5) + .5, f = sp - tc;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f);
  vec2 w12 = w1 + w2, t0 = (tc - 1.) / size, t3 = (tc + 2.) / size, t12 = (tc + w2 / w12) / size;
  vec3 c = T(vec2(t0.x, t0.y)) * w0.x * w0.y + T(vec2(t12.x, t0.y)) * w12.x * w0.y + T(vec2(t3.x, t0.y)) * w3.x * w0.y
         + T(vec2(t0.x, t12.y)) * w0.x * w12.y + T(vec2(t12.x, t12.y)) * w12.x * w12.y + T(vec2(t3.x, t12.y)) * w3.x * w12.y
         + T(vec2(t0.x, t3.y)) * w0.x * w3.y + T(vec2(t12.x, t3.y)) * w12.x * w3.y + T(vec2(t3.x, t3.y)) * w3.x * w3.y;
  vec3 a = T(tc / size), b = T((tc + vec2(1., 0.)) / size), d = T((tc + vec2(0., 1.)) / size), e = T((tc + 1.) / size);
  o = vec4(clamp(c, min(min(a, b), min(d, e)), max(max(a, b), max(d, e))), 1.);
}`;

// Bước 3: làm nét thích ứng độ tương phản (CAS) + hạt chống sọc màu (db, đơn vị 1/255)
const FS_CAS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform vec2 size; uniform float sharp, db, seed;
${FETCH}
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
void main() {
  vec2 d = 1. / size;
  vec3 a = T(uv + vec2(0., -d.y)), b = T(uv + vec2(-d.x, 0.)), c = T(uv), e = T(uv + vec2(d.x, 0.)), g = T(uv + vec2(0., d.y));
  vec3 mn = min(min(min(a, b), min(c, e)), g), mx = max(max(max(a, b), max(c, e)), g);
  vec3 amp = sqrt(clamp(min(mn, 1. - mx) / max(mx, 1e-4), 0., 1.));
  vec3 w = -amp / mix(8., 4.5, sharp);
  vec3 r = (c + (a + b + e + g) * w) / (1. + 4. * w);
  r += (h(gl_FragCoord.xy) - .5) * db / 255.;
  o = vec4(clamp(r, 0., 1.), 1.);
}`;

export const supported = () => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } };

// opts: { strength 0–1 (độ nét), denoise 0–1 (khử nhiễu), deband 0–3 (hạt chống sọc), onFail(msg) }
export function attachUpscaler(video, { strength = 0.6, denoise = 0, deband = 1, onFail } = {}) {
  const canvas = document.createElement("canvas");
  canvas.className = "vp-upscale";
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
  if (!gl) { onFail?.("Trình duyệt / máy này không hỗ trợ WebGL2"); return null; }
  const prog = (fs) => {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  };
  let dnP, upP, casP;
  try { dnP = prog(FS_DN); upP = prog(FS_UP); casP = prog(FS_CAS); } catch (e) { onFail?.("Không khởi tạo được bộ nâng cấp (" + String(e.message).slice(0, 60) + ")"); return null; }
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const tex = (filter) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t; };
  // Khung đệm: pre = ảnh gốc đã khử nhiễu (cỡ phim), mid = ảnh đã phóng to (cỡ vùng hình trên màn hình)
  const target = (filter) => ({ tex: tex(filter), fbo: gl.createFramebuffer(), w: 0, h: 0 });
  const sizeTo = (tg, w, h) => {
    if (tg.w === w && tg.h === h) return;
    tg.w = w; tg.h = h;
    gl.bindTexture(gl.TEXTURE_2D, tg.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, tg.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tg.tex, 0);
  };
  const vidTex = tex(gl.LINEAR), pre = target(gl.LINEAR), mid = target(gl.NEAREST);
  let sharp = strength, dn = denoise, db = deband, dead = false, rvfc = 0, raf = 0, frame = 0;
  const times = [];

  // Vùng vẽ theo cách hiển thị đang chọn (Vừa màn hình / Đầy màn hình / Kéo giãn) — giống object-fit của thẻ video
  const geom = () => {
    const W = canvas.width, H = canvas.height, vw = video.videoWidth, vh = video.videoHeight;
    const fit = getComputedStyle(video).objectFit;
    if (!vw || !vh || fit === "fill") return { x: 0, y: 0, w: W, h: H, src: [0, 0, 1, 1] };
    const s = fit === "cover" ? Math.max(W / vw, H / vh) : Math.min(W / vw, H / vh);
    const w = Math.round(vw * s), h = Math.round(vh * s);
    if (fit === "cover") { const cu = (w - W) / 2 / w, cv = (h - H) / 2 / h; return { x: 0, y: 0, w: W, h: H, src: [cu, cv, 1 - cu, 1 - cv] }; }
    return { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w, h, src: [0, 0, 1, 1] };
  };
  // Độ phân giải vẽ = kích thước khung × mật độ điểm ảnh, tối đa 4K
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 3), cw = video.clientWidth, ch = video.clientHeight;
    let W = Math.round(cw * dpr), H = Math.round(ch * dpr);
    const k = Math.min(1, 3840 / Math.max(W, 1), 2160 / Math.max(H, 1), Math.sqrt((3840 * 2160) / Math.max(W * H, 1)));
    W = Math.max(2, Math.round(W * k)); H = Math.max(2, Math.round(H * k));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  };
  const run = (p, uniforms) => {
    gl.useProgram(p);
    const loc = gl.getAttribLocation(p, "p");
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const [n, v] of Object.entries(uniforms)) {
      const u = gl.getUniformLocation(p, n);
      if (n === "t") gl.uniform1i(u, v); else if (v.length === 4) gl.uniform4fv(u, v); else if (v.length === 2) gl.uniform2fv(u, v); else gl.uniform1f(u, v);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const draw = () => {
    if (dead || video.readyState < 2 || !video.videoWidth) return;
    const t0 = performance.now(), vw = video.videoWidth, vh = video.videoHeight;
    resize();
    const g = geom();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, vidTex);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video); } catch { return fail("Không đọc được khung hình phim"); }
    // 1) khử nhiễu (chỉ khi bật) ở độ phân giải gốc
    let srcTex = vidTex, flip = 0;
    if (dn > 0.01) {
      sizeTo(pre, vw, vh);
      gl.bindFramebuffer(gl.FRAMEBUFFER, pre.fbo); gl.viewport(0, 0, vw, vh);
      run(dnP, { t: 0, flip: 0, size: [vw, vh], dn, src: [0, 0, 1, 1] });
      srcTex = pre.tex; flip = 1;
    }
    // 2) phóng to vào khung đệm đúng kích thước vùng hình
    sizeTo(mid, g.w, g.h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, mid.fbo); gl.viewport(0, 0, g.w, g.h);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    run(upP, { t: 0, flip, size: [vw, vh], src: g.src });
    // 3) làm nét ra màn hình (viền đen ngoài vùng hình)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.viewport(g.x, canvas.height - g.y - g.h, g.w, g.h);
    gl.bindTexture(gl.TEXTURE_2D, mid.tex);
    run(casP, { t: 0, flip: 1, size: [g.w, g.h], sharp, db, seed: (frame++ % 64) * 0.731, src: [0, 0, 1, 1] });
    // Máy không kịp (trung bình > 20 ms / khung trong 90 khung) → tắt để phim không giật
    times.push(performance.now() - t0);
    if (times.length > 90) { times.shift(); if (times.reduce((a, b) => a + b, 0) / times.length > 20) fail("Máy này vẽ không kịp nên đã tắt nâng cấp hình ảnh để phim không giật"); }
  };
  const loop = () => {
    if (dead) return;
    draw();
    if (video.requestVideoFrameCallback) rvfc = video.requestVideoFrameCallback(loop);
    else raf = requestAnimationFrame(loop);
  };
  const redraw = () => { if (video.paused || video.ended) draw(); };
  const evs = ["seeked", "loadeddata", "pause"];
  evs.forEach((e) => video.addEventListener(e, redraw));
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => draw()) : null;
  ro?.observe(video);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); fail("Mất kết nối GPU — đã tắt nâng cấp hình ảnh"); });
  video.before(canvas);
  video.classList.add("vp-upscaled");
  loop();

  function fail(msg) { destroy(); onFail?.(msg); }
  function destroy() {
    if (dead) return;
    dead = true;
    if (rvfc && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(rvfc);
    cancelAnimationFrame(raf);
    evs.forEach((e) => video.removeEventListener(e, redraw));
    ro?.disconnect();
    video.classList.remove("vp-upscaled");
    canvas.remove();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return {
    set(o = {}) { if (o.strength != null) sharp = o.strength; if (o.denoise != null) dn = o.denoise; if (o.deband != null) db = o.deband; redraw(); },
    refit() { redraw(); },
    // Đang nâng từ độ phân giải nào lên độ phân giải nào (để hiện trên menu)
    info: () => { if (!video.videoWidth) return { from: 0, to: 0 }; resize(); return { from: video.videoHeight, to: geom().h }; },
    destroy,
  };
}
