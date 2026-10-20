// Nâng cấp hình ảnh ngay trên máy người xem (GPU qua WebGL): phóng to bicubic (Catmull-Rom) lên đúng độ phân giải màn hình
// rồi làm nét thích ứng (CAS — kiểu AMD FidelityFX: chỗ mờ nét lên, chỗ đã nét không bị gắt / viền trắng).
// Vẽ lên canvas đặt NGAY TRƯỚC thẻ <video> (video để trong suốt) → phụ đề, nút điều khiển, PiP, tua… giữ nguyên.
// Máy yếu (vẽ không kịp) hoặc lỗi WebGL → tự tắt, trả lại video thường.

const VS = `#version 300 es
in vec2 p; out vec2 uv;
uniform vec4 src; // vùng ảnh nguồn (u0, v0, u1, v1)
void main() { uv = mix(src.xy, src.zw, p * .5 + .5); uv.y = 1. - uv.y; gl_Position = vec4(p, 0., 1.); }`;

// Bước 1: phóng to Catmull-Rom 9 lần lấy mẫu (dùng lọc tuyến tính của GPU) — nét hơn hẳn phóng to thường của trình duyệt
const FS_UP = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D t; uniform vec2 size;
void main() {
  vec2 sp = uv * size, tc = floor(sp - .5) + .5, f = sp - tc;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f);
  vec2 w12 = w1 + w2, t0 = (tc - 1.) / size, t3 = (tc + 2.) / size, t12 = (tc + w2 / w12) / size;
  vec3 c = texture(t, vec2(t0.x, t0.y)).rgb * w0.x * w0.y + texture(t, vec2(t12.x, t0.y)).rgb * w12.x * w0.y + texture(t, vec2(t3.x, t0.y)).rgb * w3.x * w0.y
         + texture(t, vec2(t0.x, t12.y)).rgb * w0.x * w12.y + texture(t, vec2(t12.x, t12.y)).rgb * w12.x * w12.y + texture(t, vec2(t3.x, t12.y)).rgb * w3.x * w12.y
         + texture(t, vec2(t0.x, t3.y)).rgb * w0.x * w3.y + texture(t, vec2(t12.x, t3.y)).rgb * w12.x * w3.y + texture(t, vec2(t3.x, t3.y)).rgb * w3.x * w3.y;
  o = vec4(clamp(c, 0., 1.), 1.);
}`;

// Bước 2: làm nét thích ứng độ tương phản (CAS)
const FS_CAS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D t; uniform vec2 size; uniform float sharp;
void main() {
  vec2 d = 1. / size; vec2 q = vec2(uv.x, 1. - uv.y); // khung đệm không lật
  vec3 a = texture(t, q + vec2(0., -d.y)).rgb, b = texture(t, q + vec2(-d.x, 0.)).rgb, c = texture(t, q).rgb,
       e = texture(t, q + vec2(d.x, 0.)).rgb, g = texture(t, q + vec2(0., d.y)).rgb;
  vec3 mn = min(min(min(a, b), min(c, e)), g), mx = max(max(max(a, b), max(c, e)), g);
  vec3 amp = sqrt(clamp(min(mn, 1. - mx) / max(mx, 1e-4), 0., 1.));
  vec3 w = -amp / mix(8., 5., sharp);
  vec3 r = (c + (a + b + e + g) * w) / (1. + 4. * w);
  o = vec4(clamp(r, 0., 1.), 1.);
}`;

export const supported = () => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } };

export function attachUpscaler(video, { strength = 0.6, onFail } = {}) {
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
  let up, cas;
  try { up = prog(FS_UP); cas = prog(FS_CAS); } catch (e) { onFail?.("Không khởi tạo được bộ nâng cấp (" + String(e.message).slice(0, 60) + ")"); return null; }
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const tex = (filter) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t; };
  const vidTex = tex(gl.LINEAR), midTex = tex(gl.NEAREST), fbo = gl.createFramebuffer();
  let midW = 0, midH = 0, sharp = strength, dead = false, rvfc = 0, raf = 0;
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
  const draw = () => {
    if (dead || video.readyState < 2 || !video.videoWidth) return;
    const t0 = performance.now();
    resize();
    const g = geom();
    if (midW !== g.w || midH !== g.h) {
      midW = g.w; midH = g.h;
      gl.bindTexture(gl.TEXTURE_2D, midTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, midW, midH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, midTex, 0);
    }
    gl.bindTexture(gl.TEXTURE_2D, vidTex);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video); } catch (e) { return fail("Không đọc được khung hình phim"); }
    const run = (p, uniforms) => {
      gl.useProgram(p);
      const loc = gl.getAttribLocation(p, "p");
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const [n, v] of Object.entries(uniforms)) {
        const u = gl.getUniformLocation(p, n);
        if (v.length === 4) gl.uniform4fv(u, v); else if (v.length === 2) gl.uniform2fv(u, v); else if (n === "t") gl.uniform1i(u, v[0]); else gl.uniform1f(u, v[0]);
      }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    // 1) phóng to vào khung đệm đúng kích thước vùng hình
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, midW, midH);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, vidTex);
    run(up, { t: [0], size: [video.videoWidth, video.videoHeight], src: g.src });
    // 2) làm nét ra màn hình (viền đen ngoài vùng hình)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.viewport(g.x, canvas.height - g.y - g.h, g.w, g.h);
    gl.bindTexture(gl.TEXTURE_2D, midTex);
    run(cas, { t: [0], size: [midW, midH], sharp: [sharp], src: [0, 0, 1, 1] });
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
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => { midW = 0; draw(); }) : null;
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
    set(s) { sharp = s; redraw(); },
    refit() { midW = 0; redraw(); },
    // Đang nâng từ độ phân giải nào lên độ phân giải nào (để hiện trên menu)
    info: () => { if (!video.videoWidth) return { from: 0, to: 0 }; resize(); return { from: video.videoHeight, to: geom().h }; },
    destroy,
  };
}
