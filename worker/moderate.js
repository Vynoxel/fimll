// Kiểm duyệt ảnh đại diện bằng Workers AI (binding AI trong wrangler.jsonc): từ chối ảnh khiêu dâm / khoả thân,
// bạo lực máu me, biểu tượng thù ghét, ma tuý, tự hại… Không kiểm tra được thì từ chối (không cho qua "nhầm").
const MODELS = ["@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/mistralai/mistral-small-3.1-24b-instruct"];

const PROMPT = `You are a strict content moderator for a family movie website. Decide whether this image is acceptable as a user's profile picture (avatar), following common community standards (like Facebook/YouTube).
REJECT if it contains any of: nudity or partial nudity, sexual or sexually suggestive content, underwear/lingerie focus, graphic violence, blood or gore, dead bodies, weapons used threateningly, self-harm, illegal drugs or drug use, hate symbols or extremist imagery (e.g. swastika), obscene gestures, or offensive/harassing text.
ACCEPT normal photos of people, faces, pets, cartoons, movie characters, landscapes, logos and art.
Reply with JSON only: {"safe": true|false, "reason": "<short reason in Vietnamese if unsafe, else empty>"}`;

const toBase64 = (buf) => {
  const b = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};

function parse(res) {
  const out = res?.response ?? res?.result?.response ?? res;
  if (out && typeof out === "object" && typeof out.safe === "boolean") return out;
  const text = String(out ?? "");
  const m = text.match(/\{[\s\S]*\}/);
  if (m) try { const j = JSON.parse(m[0]); if (typeof j.safe === "boolean") return j; } catch {}
  if (/"?safe"?\s*:\s*false/i.test(text)) return { safe: false, reason: "" };
  if (/"?safe"?\s*:\s*true/i.test(text)) return { safe: true };
  return null;
}

// → { ok: true } | { ok: false, reason } ; ném lỗi 503 nếu không kiểm duyệt được
export async function moderateImage(env, buf, type) {
  if (env.AVATAR_MODERATION === "off") return { ok: true }; // chỉ dùng khi chạy thử trên máy
  if (!env.AI?.run) throw Object.assign(new Error("Chưa bật kiểm duyệt ảnh (Workers AI) nên chưa tải ảnh đại diện được"), { status: 503 });
  const url = `data:${type};base64,${toBase64(buf)}`;
  for (const model of MODELS) {
    try {
      const res = await env.AI.run(model, {
        messages: [{ role: "user", content: [{ type: "text", text: PROMPT }, { type: "image_url", image_url: { url } }] }],
        max_tokens: 120, temperature: 0,
      });
      const v = parse(res);
      if (!v) continue;
      return v.safe ? { ok: true } : { ok: false, reason: String(v.reason || "").slice(0, 160) };
    } catch (err) {
      console.warn("moderation", model, err?.message);
    }
  }
  throw Object.assign(new Error("Chưa kiểm tra được ảnh lúc này, hãy thử lại sau"), { status: 503 });
}
