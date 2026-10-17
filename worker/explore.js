// Tra cứu phim qua TMDB (themoviedb.org) cho mục Khám phá: danh sách nổi bật, tìm kiếm, chi tiết phim,
// trailer và "Xem ở đâu" tại Việt Nam (dữ liệu nhà cung cấp của TMDB lấy từ JustWatch).
// Chỉ là thông tin — trang không phát những phim này, chỉ dẫn sang dịch vụ đang có phim.
import { countryName } from "./tmdb.js";

const LANG = "vi-VN";
const REGION = "VN";

// Các danh sách có sẵn trên trang Khám phá
export const LISTS = {
  trending: { path: "/trending/all/week", label: "Xu hướng tuần này" },
  now_playing: { path: "/movie/now_playing", type: "movie", label: "Đang chiếu rạp", region: true },
  upcoming: { path: "/movie/upcoming", type: "movie", label: "Sắp chiếu", region: true },
  movie_popular: { path: "/movie/popular", type: "movie", label: "Phim lẻ phổ biến", region: true },
  tv_popular: { path: "/tv/popular", type: "tv", label: "Phim bộ phổ biến" },
  top_movie: { path: "/movie/top_rated", type: "movie", label: "Phim lẻ điểm cao" },
  top_tv: { path: "/tv/top_rated", type: "tv", label: "Phim bộ điểm cao" },
  kr_tv: { discover: "tv", params: { with_origin_country: "KR" }, label: "Phim bộ Hàn Quốc" },
  cn_tv: { discover: "tv", params: { with_origin_country: "CN" }, label: "Phim bộ Trung Quốc" },
  vn_movie: { discover: "movie", params: { with_origin_country: "VN" }, label: "Phim Việt Nam" },
  anime: { discover: "tv", params: { with_genres: "16", with_origin_country: "JP" }, label: "Anime Nhật Bản" },
  th_tv: { discover: "tv", params: { with_origin_country: "TH" }, label: "Phim Thái Lan" },
};

export function explore(env, key) {
  const base = env.TMDB_API_BASE || "https://api.themoviedb.org/3";
  const img = env.TMDB_IMG_BASE || "https://image.tmdb.org/t/p";
  const bearer = key.length > 60;
  const imgUrl = (p, size) => (p ? `${img}/${size}${p}` : null);
  const yearOf = (d) => (d ? Number(String(d).slice(0, 4)) || null : null);
  const round = (x) => (x ? Math.round(x * 10) / 10 : null);

  async function get(path, params = {}) {
    const u = new URL(base + path);
    for (const [k, v] of Object.entries(params)) if (v != null && v !== "") u.searchParams.set(k, v);
    if (!bearer) u.searchParams.set("api_key", key);
    const res = await fetch(u, { headers: { accept: "application/json", ...(bearer ? { authorization: "Bearer " + key } : {}) } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(res.status === 401 ? "Khoá TMDB không hợp lệ" : `TMDB báo lỗi: ${data.status_message || res.status}`),
      { status: res.status === 404 ? 404 : 502 });
    return data;
  }

  // Một phim / bộ phim dạng thẻ
  const item = (r, type) => {
    const t = r.media_type || type;
    if (t !== "movie" && t !== "tv") return null;
    return {
      type: t, id: r.id, title: r.title || r.name || "", original: r.original_title || r.original_name || null,
      year: yearOf(r.release_date || r.first_air_date), overview: (r.overview || "").slice(0, 400),
      poster: imgUrl(r.poster_path, "w342"), backdrop: imgUrl(r.backdrop_path, "w780"),
      rating: round(r.vote_average), votes: r.vote_count || 0, date: r.release_date || r.first_air_date || null,
    };
  };
  const page = (data, type) => ({
    page: data.page || 1, pages: Math.min(data.total_pages || 1, 500),
    results: (data.results || []).map((r) => item(r, type)).filter((x) => x && (x.poster || x.backdrop)),
  });

  const trailerOf = (videos) => {
    const yt = (videos?.results || []).filter((v) => v.site === "YouTube" && /^[A-Za-z0-9_-]{6,20}$/.test(v.key));
    const pick = yt.find((v) => v.iso_639_1 === "vi" && v.type === "Trailer") || yt.find((v) => v.type === "Trailer" && v.official)
      || yt.find((v) => v.type === "Trailer") || yt.find((v) => v.type === "Teaser");
    return pick?.key || null;
  };
  const providersOf = (wp) => {
    const vn = wp?.results?.[REGION];
    if (!vn) return null;
    const list = (arr) => (arr || []).sort((a, b) => (a.display_priority ?? 99) - (b.display_priority ?? 99))
      .map((p) => ({ id: p.provider_id, name: p.provider_name, logo: imgUrl(p.logo_path, "w92") }));
    return { link: vn.link || null, flatrate: list(vn.flatrate), free: list([...(vn.free || []), ...(vn.ads || [])]),
      rent: list(vn.rent), buy: list(vn.buy) };
  };

  return {
    async list(name, p = 1) {
      const l = LISTS[name];
      if (!l) throw Object.assign(new Error("Danh sách không có"), { status: 404 });
      const data = l.discover
        ? await get(`/discover/${l.discover}`, { language: LANG, page: p, sort_by: "popularity.desc", "vote_count.gte": 20, include_adult: "false", ...l.params })
        : await get(l.path, { language: LANG, page: p, ...(l.region ? { region: REGION } : {}) });
      return { name, label: l.label, ...page(data, l.type || l.discover) };
    },

    async discover(type, { genre, country, sort, year, p = 1 }) {
      const t = type === "tv" ? "tv" : "movie";
      const sorts = { popular: "popularity.desc", rating: "vote_average.desc", new: t === "tv" ? "first_air_date.desc" : "primary_release_date.desc" };
      const data = await get(`/discover/${t}`, {
        language: LANG, page: p, include_adult: "false", sort_by: sorts[sort] || sorts.popular,
        "vote_count.gte": sort === "rating" ? 200 : sort === "new" ? 5 : 10,
        with_genres: genre || null, with_origin_country: country || null,
        ...(year ? { [t === "tv" ? "first_air_date_year" : "primary_release_year"]: year } : {}),
        ...(sort === "new" ? { [t === "tv" ? "first_air_date.lte" : "primary_release_date.lte"]: new Date().toISOString().slice(0, 10) } : {}),
      });
      return page(data, t);
    },

    async search(q, p = 1) {
      return page(await get("/search/multi", { query: q, language: LANG, page: p, include_adult: "false" }));
    },

    async genres() {
      const [m, t] = await Promise.all([get("/genre/movie/list", { language: LANG }), get("/genre/tv/list", { language: LANG })]);
      return { movie: m.genres || [], tv: t.genres || [] };
    },

    // Chi tiết đầy đủ: thông tin, diễn viên, trailer, nơi xem tại Việt Nam, phim tương tự
    async title(type, id) {
      const t = type === "tv" ? "tv" : "movie";
      const d = await get(`/${t}/${id}`, {
        language: LANG, include_video_language: "vi,en,null",
        append_to_response: `${t === "tv" ? "aggregate_credits,content_ratings" : "credits,release_dates"},videos,external_ids,watch/providers,recommendations,similar`,
      });
      let overview = d.overview;
      let videos = d.videos;
      if (!overview || !trailerOf(videos)) {
        const en = await get(`/${t}/${id}`, { language: "en-US", append_to_response: "videos" }).catch(() => null);
        overview ||= en?.overview || "";
        if (!trailerOf(videos)) videos = en?.videos;
      }
      const credits = t === "tv" ? d.aggregate_credits : d.credits;
      const prod = Object.fromEntries((d.production_countries || []).map((c) => [c.iso_3166_1, c.name]));
      const codes = d.origin_country?.length ? d.origin_country : Object.keys(prod);
      const recs = [...(d.recommendations?.results || []), ...(d.similar?.results || [])];
      const seen = new Set();
      return {
        type: t, id: d.id, title: d.title || d.name, original: d.original_title || d.original_name || null,
        tagline: d.tagline || null, overview: overview || "",
        year: yearOf(d.release_date || d.first_air_date), date: d.release_date || d.first_air_date || null,
        runtime: d.runtime || d.episode_run_time?.[0] || null,
        seasons: t === "tv" ? d.number_of_seasons || null : null, episodes: t === "tv" ? d.number_of_episodes || null : null,
        status: d.status || null,
        genres: (d.genres || []).map((g) => ({ id: g.id, name: g.name })),
        countries: [...new Set(codes.map((c) => countryName(c, prod[c])))].slice(0, 4),
        countryCodes: codes.slice(0, 4),
        rating: round(d.vote_average), votes: d.vote_count || 0,
        poster: imgUrl(d.poster_path, "w500"), backdrop: imgUrl(d.backdrop_path, "w1280"),
        imdbId: d.imdb_id || d.external_ids?.imdb_id || null,
        trailer: trailerOf(videos),
        cast: (credits?.cast || []).slice(0, 15).map((c) => ({
          name: c.name, character: (c.character || c.roles?.[0]?.character || "").slice(0, 60) || null, photo: imgUrl(c.profile_path, "w185"),
        })),
        providers: providersOf(d["watch/providers"]),
        similar: recs.map((r) => item(r, t)).filter((x) => x && x.backdrop && !seen.has(x.type + x.id) && seen.add(x.type + x.id)).slice(0, 16),
      };
    },
  };
}
