// Điểm IMDb chính thức qua OMDb API (omdbapi.com) — khoá miễn phí 1.000 lượt/ngày.
export function omdb(env, key) {
  const base = env.OMDB_API_BASE || "https://www.omdbapi.com/";
  async function get(params) {
    const u = new URL(base);
    for (const [k, v] of Object.entries({ ...params, apikey: key })) u.searchParams.set(k, v);
    const res = await fetch(u, { headers: { accept: "application/json" } });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || d.Response === "False") {
      throw new Error(/invalid api key/i.test(d.Error || "") || res.status === 401 ? "Khoá OMDb không hợp lệ" : `OMDb: ${d.Error || res.status}`);
    }
    return d;
  }
  return {
    async test() { await get({ i: "tt0111161" }); return "Kết nối OMDb (điểm IMDb) thành công"; },
    // { rating: 8.1, votes: 12345 } hoặc null nếu IMDb chưa có điểm
    async rating(imdbId) {
      const d = await get({ i: imdbId });
      const rating = parseFloat(d.imdbRating);
      const votes = parseInt(String(d.imdbVotes || "").replace(/[^0-9]/g, ""), 10);
      return Number.isFinite(rating) ? { rating, votes: Number.isFinite(votes) ? votes : null } : null;
    },
  };
}
