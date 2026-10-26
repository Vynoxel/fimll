package app.netchill

import org.json.JSONArray
import org.json.JSONObject

private fun JSONObject.str(k: String): String? = if (isNull(k)) null else optString(k).ifEmpty { null }
private fun JSONArray?.strings(): List<String> = if (this == null) emptyList() else (0 until length()).mapNotNull { optString(it).ifEmpty { null } }

data class Meta(
    val year: Int?, val genres: List<String>, val age: String?, val rating: Double?, val overview: String?,
    val countries: List<String>, val cast: List<String>, val originalTitle: String?,
    /** Các thang điểm như web: IMDb, TMDB hoặc điểm nhập tay — (giá trị, nguồn, số lượt chấm) */
    val scores: List<Triple<Double, String, Int>> = emptyList(),
) {
    companion object {
        fun parse(j: JSONObject?): Meta? = j?.let {
            Meta(
                it.optInt("year").takeIf { y -> y > 0 }, it.optJSONArray("genres").strings(), it.str("age"),
                (it.optDouble("imdbRating").takeIf { r -> !r.isNaN() && r > 0 } ?: it.optDouble("rating").takeIf { r -> !r.isNaN() && r > 0 }),
                it.str("overview"), it.optJSONArray("countries").strings(), it.optJSONArray("cast").strings(), it.str("originalTitle"),
                buildList {
                    fun d(k: String) = it.optDouble(k).takeIf { r -> !r.isNaN() && r > 0 }
                    d("imdbRating")?.let { r -> add(Triple(r, "IMDb", it.optInt("imdbVotes"))) }
                    d("rating")?.let { r ->
                        val tmdb = it.optString("ratingSource") == "tmdb" || it.has("tmdbId") && !it.isNull("tmdbId")
                        add(if (tmdb) Triple(r, "TMDB", it.optInt("tmdbVotes")) else Triple(r, if (d("imdbRating") == null && it.str("imdbId") != null) "IMDb" else "Điểm", 0))
                    }
                },
            )
        }
    }
}

data class Video(
    val id: String, val title: String, val series: String?, val episode: Int?, val description: String,
    val duration: Double, val thumb: String?, val vposter: String?, val subtitle: String?, val aiSub: String?, val aiLang: String?,
    val intro: Pair<Double, Double>?, val credits: Double?, val vip: Boolean, val meta: Meta?, val created: Long,
    val hqId: String? = null, val hqRes: Int? = null, val aiSrc: String? = null,
    /** Hẹn giờ công chiếu (chỉ quản trị viên nhận được phim chưa tới giờ) */
    val publishAt: Long? = null,
    /** Mã nguồn lưu đang chứa phim ("link" = liên kết ngoài) */
    val storage: String? = null,
    val size: Long = 0,
    /** Độ phân giải bản thường (chiều cao, vd 1080) — nhãn Chất lượng trong trình phát */
    val res: Int? = null,
    /** Phim Góc 18+: đã mở khoá xem / phụ đề chưa, giá Coin, độc quyền ("coin" | "chillx") */
    val adult: Boolean = false,
    val unlockWatch: Boolean = true, val unlockSub: Boolean = true,
    val priceWatch: Int = 0, val priceSub: Int = 0, val excl: String? = null,
    /** Đoạn quảng cáo trình phát tự bỏ qua (giây) — quản trị viên đánh dấu, không cắt khỏi file */
    val adSkip: List<Pair<Double, Double>> = emptyList(),
) {
    companion object {
        fun parse(j: JSONObject) = Video(
            id = j.getString("id"), title = j.optString("title"), series = j.str("series"),
            episode = if (j.isNull("episode")) null else j.optInt("episode"), description = j.optString("description"),
            duration = j.optDouble("duration", 0.0).let { if (it.isNaN()) 0.0 else it }, thumb = j.str("thumb"), vposter = j.str("vposter"),
            subtitle = j.str("subtitle"), aiSub = j.optJSONObject("aiSub")?.str("url"), aiLang = j.optJSONObject("aiSub")?.str("lang"),
            intro = j.optJSONArray("intro")?.let { if (it.length() == 2) it.optDouble(0) to it.optDouble(1) else null },
            credits = j.optDouble("credits").takeIf { !it.isNaN() && it > 0 }, vip = j.optJSONObject("vip") != null,
            meta = Meta.parse(j.optJSONObject("meta")), created = j.optLong("created"),
            hqId = j.optJSONObject("hq")?.optString("id")?.ifEmpty { null }, hqRes = j.optJSONObject("hq")?.optInt("res")?.takeIf { it > 0 },
            aiSrc = j.optJSONObject("aiSub")?.str("src"),
            publishAt = j.optLong("publishAt").takeIf { it > 0 },
            storage = j.str("storage"), size = j.optLong("size"),
            res = j.optInt("res").takeIf { it > 0 },
            adult = j.optBoolean("adult"),
            unlockWatch = j.optJSONObject("unlock")?.optBoolean("watch", true) ?: true,
            unlockSub = j.optJSONObject("unlock")?.optBoolean("sub", true) ?: true,
            priceWatch = j.optJSONObject("price")?.optInt("watch") ?: 0, priceSub = j.optJSONObject("price")?.optInt("sub") ?: 0,
            excl = j.str("excl"),
            adSkip = j.optJSONArray("adSkip")?.let { a -> (0 until a.length()).mapNotNull { i -> a.optJSONArray(i)?.takeIf { it.length() == 2 }?.let { it.optDouble(0) to it.optDouble(1) } }
                .filter { (x, y) -> !x.isNaN() && !y.isNaN() && y > x } } ?: emptyList(),
        )
    }
}

data class Profile(val id: String, val name: String, val color: String, val kids: Boolean)

/** Một mục trong thư viện: phim lẻ (1 video) hoặc phim bộ (nhiều tập). */
data class Title(
    val key: String, val name: String, val isShow: Boolean, val episodes: List<Video>, val description: String,
    val meta: Meta?, val poster: String?, val backdrop: String?, val introEnd: Double?, val updated: Long,
) {
    val first get() = episodes.first()
    /** Mã phim giống web (bình luận, danh sách, đánh giá dùng chung): phim bộ "s-<tên không dấu>", phim lẻ "u-<id>" */
    val webId: String get() = if (isShow) "s-" + slug(name) else "u-" + episodes.first().id
    val vip get() = episodes.any { it.vip }
    val adult get() = episodes.any { it.adult }
}

class Library(val titles: List<Title>, val profiles: List<Profile>) {
    private val byVideo = titles.flatMap { t -> t.episodes.map { it.id to t } }.toMap()
    fun titleOf(videoId: String) = byVideo[videoId]
    fun video(id: String) = byVideo[id]?.episodes?.firstOrNull { it.id == id }

    /** Phim Góc 18+ (chỉ tài khoản được cấp quyền mới nhận được từ máy chủ) */
    val adultTitles by lazy { titles.filter { it.adult } }

    /** Danh sách thường không bao giờ lẫn phim 18+ (xem riêng trong Góc 18+).
     *  Hồ sơ trẻ em: chỉ phim từ 13 tuổi trở xuống hoặc hoạt hình / gia đình (giống web). */
    fun forProfile(p: Profile?): List<Title> = titles.filter { !it.adult }.let { all -> if (p?.kids != true) all else all.filter { t ->
        val age = t.meta?.age?.filter { it.isDigit() }?.toIntOrNull() ?: 0
        age <= 13 || t.meta?.genres?.any { Regex("hoạt hình|gia đình|animation|family", RegexOption.IGNORE_CASE).containsMatchIn(it) } == true
    } }

    companion object {
        fun parse(b: JSONObject): Library {
            // Góc 18+ đang tắt (ADULT_ZONE = false): bỏ hẳn phim 18+ khỏi thư viện — không lọt vào danh sách, tìm kiếm, quản trị, trình phát
            val vids = b.optJSONArray("videos")?.let { a -> (0 until a.length()).map { Video.parse(a.getJSONObject(it)) } }?.filter { ADULT_ZONE || !it.adult } ?: emptyList()
            val seriesInfo = mutableMapOf<String, JSONObject>()
            b.optJSONArray("series")?.let { a -> for (i in 0 until a.length()) a.getJSONObject(i).let { seriesInfo[it.optString("name").lowercase()] = it } }
            val titles = mutableListOf<Title>()
            for ((name, eps) in vids.filter { it.series != null }.groupBy { it.series!!.lowercase() }) {
                val s = seriesInfo[name]
                val sorted = eps.sortedWith(compareBy({ it.episode ?: Int.MAX_VALUE }, { it.created }))
                val meta = Meta.parse(s?.optJSONObject("meta")) ?: sorted.firstNotNullOfOrNull { it.meta }
                titles += Title(
                    key = "s:$name", name = s?.optString("name")?.ifEmpty { null } ?: sorted.first().series!!, isShow = true, episodes = sorted,
                    description = s?.optString("description")?.ifEmpty { null } ?: meta?.overview ?: sorted.first().description,
                    meta = meta, poster = s?.let { if (it.isNull("vposter")) null else it.optString("vposter") } ?: sorted.firstNotNullOfOrNull { it.vposter },
                    backdrop = s?.let { if (it.isNull("poster")) null else it.optString("poster") } ?: sorted.firstNotNullOfOrNull { it.thumb },
                    introEnd = s?.optDouble("introEnd")?.takeIf { !it.isNaN() && it > 0 }, updated = sorted.maxOf { it.created },
                )
            }
            for (v in vids.filter { it.series == null }) titles += Title(
                key = "v:${v.id}", name = v.title, isShow = false, episodes = listOf(v), description = v.description.ifEmpty { v.meta?.overview ?: "" },
                meta = v.meta, poster = v.vposter, backdrop = v.thumb, introEnd = null, updated = v.created,
            )
            titles.sortByDescending { it.updated }
            val profiles = b.optJSONArray("profiles")?.let { a ->
                (0 until a.length()).map { a.getJSONObject(it) }.map { Profile(it.getString("id"), it.optString("name"), it.optString("color", "#e50914"), it.optBoolean("kids")) }
            } ?: emptyList()
            return Library(titles, profiles)
        }
    }
}


fun slug(s: String): String = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFD).replace(Regex("[\\u0300-\\u036f]"), "")
    .replace("đ", "d").replace("Đ", "d").lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-').ifEmpty { "bo-phim" }
