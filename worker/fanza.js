// Thông tin phim 18+ theo mã sản phẩm (vd JUFD-832) từ API chính thức của FANZA (DMM Affiliate API v3).
// Cần API ID + Affiliate ID (đăng ký miễn phí tại affiliate.dmm.com) — Cài đặt hoặc Secret FANZA_API_ID / FANZA_AFFILIATE_ID.
const API = "https://api.dmm.com/affiliate/v3/ItemList";
// Ảnh của FANZA chỉ lấy từ máy chủ ảnh của DMM (chặn dùng proxy ảnh để tải trang khác)
export const IMG_RE = /^https:\/\/(pics\.dmm\.co\.jp|pics\.dmm\.com|awsimgsrc\.dmm\.co\.jp|awsimgsrc\.dmm\.com)\//;

// "jufd-832.mp4", "[HD] JUFD832", "300MIUM-123" → "JUFD-832" / "300MIUM-123"; không thấy mã → null
export function codeOf(s) {
  const m = String(s || "").toUpperCase().match(/(?:^|[^A-Z0-9])(\d{0,3}[A-Z]{2,6})[-_]?(\d{2,5})(?![0-9])/);
  return m ? `${m[1]}-${m[2]}` : null;
}
// Mã → content_id của FANZA: "JUFD-832" → ["jufd00832", "jufd832"]
const cidsOf = (code) => {
  const [p, n] = code.toLowerCase().split("-");
  return [...new Set([p + n.padStart(5, "0"), p + n])];
};
// content_id của kết quả có đúng mã đang tìm không (bỏ tiền tố số của nhãn, vd "1jufd00832")
const sameCode = (cid, code) => {
  const m = String(cid || "").toLowerCase().match(/^\d*([a-z]+)0*(\d+)[a-z]*$/);
  const [p, n] = code.toLowerCase().split("-");
  return !!m && m[1] === p.replace(/^\d+/, "") && Number(m[2]) === Number(n);
};

const pick = (it, code) => {
  const info = it.iteminfo || {};
  const names = (a) => (Array.isArray(a) ? a.map((x) => x?.name).filter(Boolean) : []);
  const date = String(it.date || "").slice(0, 10);
  return {
    cid: it.content_id, code: sameCode(it.content_id, code) ? code : null, title: String(it.title || ""),
    date: date || null, year: Number(date.slice(0, 4)) || null, minutes: parseInt(it.volume, 10) || null,
    cast: names(info.actress).slice(0, 20), genres: names(info.genre).slice(0, 12),
    maker: names(info.maker)[0] || null, label: names(info.label)[0] || null, series: names(info.series)[0] || null,
    director: names(info.director)[0] || null,
    rating: Number(it.review?.average) ? Math.round(Number(it.review.average) * 20) / 10 : null, // 5 sao → thang 10
    image: it.imageURL?.large || it.imageURL?.small || null, small: it.imageURL?.small || null,
    samples: (it.sampleImageURL?.sample_l?.image || it.sampleImageURL?.sample_s?.image || []).slice(0, 12),
    url: it.affiliateURL || it.URL || null,
  };
};

// Không có khoá API (DMM không cho đăng ký từ ngoài Nhật): ảnh bìa vẫn có đường dẫn cố định theo mã.
// Mã không có ảnh → DMM chuyển sang ảnh "now printing" → coi như không có
export const missingImage = (u) => /now_printing|noimage/.test(String(u || ""));
export async function coverByCode(code) {
  const [p, n] = code.toLowerCase().split("-");
  const urls = [...cidsOf(code).map((c) => `https://pics.dmm.co.jp/digital/video/${c}/${c}pl.jpg`), `https://pics.dmm.co.jp/mono/movie/adult/${p}${n}/${p}${n}pl.jpg`];
  for (const u of urls) {
    const res = await fetch(u, { method: "HEAD", cf: { cacheTtl: 86400, cacheEverything: true } }).catch(() => null);
    if (res?.ok && !missingImage(res.url)) return u;
  }
  return null;
}

export function fanza(apiId, affiliateId) {
  const call = async (params) => {
    const q = new URLSearchParams({ api_id: apiId, affiliate_id: affiliateId, site: "FANZA", hits: "10", output: "json", ...params });
    const res = await fetch(`${API}?${q}`, { cf: { cacheTtl: 21600, cacheEverything: true } });
    const j = await res.json().catch(() => null);
    const st = j?.result?.status;
    if (!res.ok || (st && Number(st) !== 200)) {
      const msg = j?.result?.message || `Lỗi ${res.status}`;
      const badKey = /api_id|affiliate_id/.test(JSON.stringify(j?.result?.errors || ""));
      throw new Error(badKey ? "API ID / Affiliate ID của FANZA không đúng" : "FANZA: " + msg);
    }
    return j?.result?.items || [];
  };
  return {
    async test() { await call({ service: "digital", floor: "videoa", hits: "1", keyword: "a" }); return "Khoá FANZA hợp lệ"; },
    // Tìm theo mã: thử content_id (phim tải về, rồi DVD), sau đó tìm theo từ khoá; kết quả đúng mã xếp trước
    async search(q) {
      const code = codeOf(q);
      const seen = new Set(), out = [];
      const add = (items) => { for (const it of items) if (!seen.has(it.content_id)) { seen.add(it.content_id); out.push(pick(it, code || "")); } };
      if (code) {
        for (const cid of cidsOf(code)) {
          add(await call({ service: "digital", floor: "videoa", cid }).catch(() => []));
          if (out.some((x) => x.code)) break;
        }
        if (!out.some((x) => x.code)) add(await call({ service: "mono", floor: "dvd", keyword: code }).catch(() => []));
      }
      if (!out.some((x) => x.code)) add(await call({ service: "digital", floor: "videoa", keyword: code || String(q).slice(0, 80) }));
      return { code, items: out.sort((a, b) => !!b.code - !!a.code).slice(0, 10) };
    },
  };
}
