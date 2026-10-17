// Tự tìm thông tin phim qua API chính thức của TMDB (themoviedb.org), ưu tiên tiếng Việt.
// Khoá API do người dùng tự đăng ký (miễn phí) và lưu trong Cài đặt. Dữ liệu và ảnh thuộc TMDB — trang có ghi nguồn.

const MOVIE_AGE = { G: "P", PG: "K", "PG-13": "T13", R: "T18", "NC-17": "T18", P: "P", K: "K", T13: "T13", T16: "T16", T18: "T18", C18: "T18", C16: "T16", C13: "T13" };
const TV_AGE = { "TV-Y": "P", "TV-Y7": "P", "TV-G": "P", "TV-PG": "K", "TV-14": "T16", "TV-MA": "T18", ALL: "P", All: "P", "7": "K", "12": "T13", "13": "T13", "15": "T16", "16": "T16", "18": "T18", "19": "T18" };

// Mã quốc gia → tên tiếng Việt (thiếu thì dùng Intl, cuối cùng là tên tiếng Anh của TMDB).
const COUNTRY_VI = { KR: "Hàn Quốc", KP: "Triều Tiên", CN: "Trung Quốc", JP: "Nhật Bản", US: "Mỹ", GB: "Anh", VN: "Việt Nam",
  TH: "Thái Lan", TW: "Đài Loan", HK: "Hồng Kông", IN: "Ấn Độ", FR: "Pháp", DE: "Đức", ES: "Tây Ban Nha", IT: "Ý", CA: "Canada",
  AU: "Úc", RU: "Nga", PH: "Philippines", ID: "Indonesia", MY: "Malaysia", SG: "Singapore", MX: "Mexico", BR: "Brazil",
  TR: "Thổ Nhĩ Kỳ", SE: "Thụy Điển", DK: "Đan Mạch", NO: "Na Uy", NL: "Hà Lan", BE: "Bỉ", IE: "Ireland", NZ: "New Zealand",
  AR: "Argentina", PL: "Ba Lan", FI: "Phần Lan", AT: "Áo", CH: "Thụy Sĩ", PT: "Bồ Đào Nha", IR: "Iran", EG: "Ai Cập", ZA: "Nam Phi" };
export function countryName(code, fallback) {
  if (COUNTRY_VI[code]) return COUNTRY_VI[code];
  try { const n = new Intl.DisplayNames(["vi"], { type: "region" }).of(code); if (n && n !== code) return n; } catch {}
  return fallback || code;
}
const countriesOf = (d) => {
  const prod = Object.fromEntries((d.production_countries || []).map((c) => [c.iso_3166_1, c.name]));
  const codes = d.origin_country?.length ? d.origin_country : Object.keys(prod);
  return [...new Set(codes.map((c) => countryName(c, prod[c])))].slice(0, 4);
};

export function tmdb(env, key) {
  const base = env.TMDB_API_BASE || "https://api.themoviedb.org/3";
  const img = env.TMDB_IMG_BASE || "https://image.tmdb.org/t/p";
  const bearer = key.length > 60; // khoá "API Read Access Token" (dài) dùng Bearer; khoá v3 (32 ký tự) dùng ?api_key=

  async function get(path, params = {}) {
    const u = new URL(base + path);
    for (const [k, v] of Object.entries(params)) if (v != null && v !== "") u.searchParams.set(k, v);
    if (!bearer) u.searchParams.set("api_key", key);
    const res = await fetch(u, { headers: { accept: "application/json", ...(bearer ? { authorization: "Bearer " + key } : {}) } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(res.status === 401 ? "Khoá TMDB không hợp lệ" : `TMDB báo lỗi: ${data.status_message || res.status}`);
    }
    return data;
  }
  const yearOf = (d) => (d ? Number(String(d).slice(0, 4)) || null : null);
  const isLatin = (n) => /^[\p{Script=Latin}\p{N}\s.'’-]+$/u.test(n);

  // Tên diễn viên Hàn/Trung/Nhật… → thử lấy tên Latin trong "also_known_as" của TMDB (vd 손현주 → Son Hyun-joo).
  async function castList(list, roleOf) {
    const top = (list || []).slice(0, 12);
    return Promise.all(top.map(async (c) => {
      let name = c.name;
      if (!isLatin(name)) {
        try {
          const p = await get(`/person/${c.id}`);
          name = (p.also_known_as || []).find((n) => isLatin(n) && /\s/.test(n)) || name;
        } catch {}
      }
      return { name: name.slice(0, 40), original: name !== c.name ? c.name.slice(0, 40) : null,
        character: (roleOf(c) || "").slice(0, 60) || null, photo: c.profile_path ? imgUrl(c.profile_path, "w185") : null };
    }));
  }
  // Trailer YouTube: ưu tiên tiếng Việt, rồi trailer chính thức, rồi teaser
  const trailerOf = (videos) => {
    const yt = (videos?.results || []).filter((v) => v.site === "YouTube" && /^[A-Za-z0-9_-]{6,20}$/.test(v.key));
    const pick = yt.find((v) => v.iso_639_1 === "vi" && v.type === "Trailer") || yt.find((v) => v.type === "Trailer" && v.official)
      || yt.find((v) => v.type === "Trailer") || yt.find((v) => v.type === "Teaser");
    return pick?.key || null;
  };
  const imgUrl = (p, size) => (p ? `${img}/${size}${p}` : null);

  return {
    async test() {
      await get("/configuration");
      return "Kết nối TMDB thành công";
    },

    async search(q, type, year) {
      const kind = type === "movie" ? "movie" : "tv";
      const data = await get(`/search/${kind}`, {
        query: q, language: "vi-VN", include_adult: "false",
        ...(year ? { [kind === "movie" ? "year" : "first_air_date_year"]: year } : {}),
      });
      return (data.results || []).slice(0, 12).map((r) => ({
        id: r.id, type: kind,
        title: r.title || r.name, originalTitle: r.original_title || r.original_name,
        year: yearOf(r.release_date || r.first_air_date),
        overview: (r.overview || "").slice(0, 300),
        poster: imgUrl(r.poster_path, "w185"),
        rating: r.vote_average ? Math.round(r.vote_average * 10) / 10 : null,
      }));
    },

    // Thông tin đầy đủ (đã chuẩn hoá) của một phim lẻ hoặc một phần của phim bộ.
    async details(type, id, season) {
      if (type === "movie") {
        const d = await get(`/movie/${id}`, { language: "vi-VN", append_to_response: "credits,release_dates,videos,external_ids", include_video_language: "vi,en,null" });
        let overview = d.overview;
        if (!overview) overview = (await get(`/movie/${id}`, { language: "en-US" })).overview;
        const rel = d.release_dates?.results || [];
        const cert = [...(rel.find((r) => r.iso_3166_1 === "VN")?.release_dates || []),
          ...(rel.find((r) => r.iso_3166_1 === "US")?.release_dates || [])].map((x) => x.certification).find(Boolean);
        return {
          type, id, title: d.title, originalTitle: d.original_title !== d.title ? d.original_title : null,
          year: yearOf(d.release_date), overview: overview || "",
          genres: (d.genres || []).map((g) => g.name), rating: d.vote_average ? Math.round(d.vote_average * 10) / 10 : null, votes: d.vote_count || null,
          age: MOVIE_AGE[cert] || null, countries: countriesOf(d),
          castInfo: await castList(d.credits?.cast, (c) => c.character),
          trailer: trailerOf(d.videos),
          imdbId: d.imdb_id || d.external_ids?.imdb_id || null,
          poster: imgUrl(d.poster_path, "w500"), backdrop: imgUrl(d.backdrop_path, "w1280"),
          episodes: [],
        };
      }
      const d = await get(`/tv/${id}`, { language: "vi-VN", append_to_response: "aggregate_credits,content_ratings,videos,external_ids", include_video_language: "vi,en,null" });
      let overview = d.overview;
      if (!overview) overview = (await get(`/tv/${id}`, { language: "en-US" })).overview;
      const seasons = (d.seasons || []).filter((s) => s.season_number > 0);
      const sn = Number(season) || seasons[0]?.season_number || 1;
      let s = null;
      try { s = await get(`/tv/${id}/season/${sn}`, { language: "vi-VN" }); } catch {}
      const ratings = d.content_ratings?.results || [];
      const cert = ["VN", "US", "KR"].map((c) => ratings.find((r) => r.iso_3166_1 === c)?.rating).find(Boolean);
      return {
        type, id, season: sn, title: d.name, originalTitle: d.original_name !== d.name ? d.original_name : null,
        year: yearOf(s?.air_date || d.first_air_date), overview: s?.overview || overview || "",
        genres: (d.genres || []).map((g) => g.name), rating: d.vote_average ? Math.round(d.vote_average * 10) / 10 : null, votes: d.vote_count || null,
        age: TV_AGE[cert] || null, countries: countriesOf(d),
        castInfo: await castList(d.aggregate_credits?.cast, (c) => c.roles?.[0]?.character),
        trailer: trailerOf(d.videos),
        imdbId: d.external_ids?.imdb_id || null,
        totalEpisodes: s?.episodes?.length || seasons.find((x) => x.season_number === sn)?.episode_count || null,
        status: d.status === "Ended" || d.status === "Canceled" || (d.in_production === false && d.status !== "Returning Series") ? "done" : "ongoing",
        poster: imgUrl(s?.poster_path || d.poster_path, "w500"), backdrop: imgUrl(d.backdrop_path, "w1280"),
        episodes: (s?.episodes || []).map((e) => ({
          episode: e.episode_number, name: e.name || null, overview: e.overview || null, still: imgUrl(e.still_path, "w780"),
        })),
      };
    },

    async image(url) {
      if (!url) return null;
      const res = await fetch(url);
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      return buf.byteLength > 0 && buf.byteLength < 1_500_000 ? buf : null;
    },
  };
}
