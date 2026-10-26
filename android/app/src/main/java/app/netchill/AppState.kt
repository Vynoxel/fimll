@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package app.netchill

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.json.JSONObject

/** Góc 18+ đang tắt: ẩn khỏi menu với mọi người (kể cả quản trị viên). Đổi thành true để bật lại */
const val ADULT_ZONE = false

object Net {
    @Volatile private var inst: Api? = null
    // Thư viện + tài khoản + tiến độ hiện tại, để màn hình phát phim dùng chung
    @Volatile var library: Library? = null
    @Volatile var user: User? = null
    @Volatile var progress: Map<String, Progress> = emptyMap()
    @Volatile var marks: JSONObject = JSONObject()
    fun api(ctx: Context): Api = inst ?: synchronized(this) { inst ?: Api(ctx.applicationContext).also { inst = it } }
    /** Tải ảnh cần đăng nhập (ảnh diễn viên Góc 18+): dùng chung phiên cookie của Api */
    @Volatile private var loader: coil.ImageLoader? = null
    fun images(ctx: Context): coil.ImageLoader = loader ?: synchronized(this) { loader ?: coil.ImageLoader.Builder(ctx.applicationContext).okHttpClient(api(ctx).http).build().also { loader = it } }
}

sealed interface Screen {
    data object Loading : Screen
    data object Login : Screen
    data object Profiles : Screen
    data object Home : Screen
    data object Search : Screen
    data object Account : Screen
    data object Downloads : Screen
    data object MyList : Screen
    data object History : Screen
    data object Schedule : Screen
    data object ChillX : Screen
    data object Notebook : Screen
    data object AiPick : Screen
    data object Admin : Screen
    data object AdminVideos : Screen
    data class AdminVideo(val id: String) : Screen
    data object AdminSubs : Screen
    data class AdminSub(val id: String) : Screen
    data object AdminUsers : Screen
    data object AdminPay : Screen
    data object AdminCuts : Screen
    data class AdminCut(val id: String) : Screen
    data object AdminStorage : Screen
    data object AdminPremiere : Screen
    data class Detail(val key: String) : Screen
    data object Adult : Screen
}

data class User(val name: String, val admin: Boolean, val chillx: Boolean, val chillxUntil: Long?, val adult: Boolean = false) {
    companion object {
        fun parse(j: JSONObject?) = j?.let { User(it.optString("username"), it.optString("role") == "admin", it.optBoolean("chillx"), if (it.isNull("chillxUntil")) null else it.optLong("chillxUntil"),
            it.optBoolean("adult") || it.optString("role") == "admin") }
    }
}

/** Trạng thái chung của ứng dụng (một Activity, điều hướng bằng ngăn xếp màn hình). */
class AppState(val api: Api) {
    var stack = mutableStateListOf<Screen>(Screen.Loading)
    var library by mutableStateOf<Library?>(null)
    var user by mutableStateOf<User?>(null)
    var progress by mutableStateOf<Map<String, Progress>>(emptyMap())
    var error by mutableStateOf<String?>(null)
    var busy by mutableStateOf(false)
    var offline by mutableStateOf(false)
    // Dữ liệu cá nhân của hồ sơ — cùng khoá với web nên thêm / bỏ ở đâu cũng thấy ở kia
    var favs by mutableStateOf<List<String>>(emptyList())
    var ratings by mutableStateOf<Map<String, Int>>(emptyMap())
    var follows by mutableStateOf<Set<String>>(emptySet())
    var likes by mutableStateOf<Map<String, Int>>(emptyMap())
    /** Tăng khi bình luận / đánh giá đổi để khung điểm và mục bình luận cùng tải lại */
    var commentsRev by mutableStateOf(0)
    var schedule by mutableStateOf<List<JSONObject>>(emptyList())
    /** Mở Tìm kiếm với bộ lọc có sẵn (bấm "Xem tất cả" ở trang chủ): kind = "show" | "movie" | "", genre */
    var searchKind by mutableStateOf("")
    var searchGenre by mutableStateOf<String?>(null)

    val screen get() = stack.last()
    val profile get() = library?.profiles?.firstOrNull { it.id == api.profileId }
    val titles get() = library?.forProfile(profile) ?: emptyList()
    /** Quản trị: toàn bộ kho (cả phim 18+) */
    val allTitles get() = library?.titles ?: emptyList()
    /** Góc 18+: chỉ tài khoản được cấp quyền, không mở trong hồ sơ trẻ em; đã nhập PIN trong lần mở ứng dụng này.
     *  Đang tắt (ADULT_ZONE = false): ẩn khỏi menu với mọi người, kể cả quản trị viên — giống bản web */
    val adultAllowed get() = ADULT_ZONE && user?.adult == true && profile?.kids != true
    var adultOpen by mutableStateOf(false)
    /** Lọc Góc 18+ theo diễn viên (bấm tên diễn viên ở trang phim) */
    var adultCast by mutableStateOf<String?>(null)
    /** Tìm phim theo khoá — cả phim 18+ khi được phép */
    fun titleByKey(key: String) = titles.firstOrNull { it.key == key } ?: library?.adultTitles?.takeIf { adultAllowed }?.firstOrNull { it.key == key }

    fun go(s: Screen) { stack.add(s) }
    fun tab(s: Screen) { stack.clear(); stack.add(s) }
    fun back(): Boolean { if (stack.size <= 1) return false; stack.removeAt(stack.lastIndex); return true }

    /** Mở ứng dụng: hiện ngay thư viện lần trước (nếu đã đăng nhập & đã chọn hồ sơ) trong lúc tải bản mới */
    suspend fun warm() {
        if (library != null) return
        // Đọc file thư viện ở luồng phụ (file lớn đọc ở luồng chính dễ gây giật / "ứng dụng không phản hồi" trên máy yếu)
        val cached = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { api.cachedBoot() } ?: return
        if (!cached.first.optBoolean("authed")) return
        val p = cached.second.profiles
        if (p.size > 1 && (api.profileId == null || p.none { it.id == api.profileId })) return
        if (p.size == 1) api.profileId = p[0].id
        user = User.parse(cached.first.optJSONObject("user")); library = cached.second
        Net.library = cached.second; Net.user = user
        if (screen == Screen.Loading) tab(Screen.Home)
    }

    suspend fun boot() {
        error = null
        try {
            val (st, lib) = api.boot()
            if (!st.optBoolean("authed") || lib == null) { tab(Screen.Login); return }
            user = User.parse(st.optJSONObject("user"))
            library = lib; offline = false
            Net.library = lib; Net.user = user
            Offline.markChecked(api.ctx, user?.chillx == true)
            val p = lib.profiles
            if (p.size == 1) api.profileId = p[0].id
            if (api.profileId == null || p.none { it.id == api.profileId }) { if (p.size > 1) { tab(Screen.Profiles); return } }
            refreshProgress()
            if (screen == Screen.Loading || screen == Screen.Login || screen == Screen.Profiles) tab(Screen.Home)
        } catch (e: Exception) {
            // Không có mạng: mở thư viện lần trước, vào thẳng mục Tải xuống để xem phim đã tải
            val cached = if (e is ApiError) null else api.cachedBoot()
            if (cached != null && cached.first.optBoolean("authed")) {
                user = User.parse(cached.first.optJSONObject("user")); library = cached.second; offline = true
                Net.library = cached.second; Net.user = user
                tab(Screen.Downloads)
                return
            }
            error = e.message ?: "Không kết nối được máy chủ"
            if (screen == Screen.Loading) tab(Screen.Login)
        }
    }

    suspend fun refreshProgress() {
        val pid = api.profileId ?: return
        runCatching {
            val st = api.state(pid)
            val pv = st.optJSONObject("progress")?.optJSONObject("value") ?: JSONObject()
            progress = buildMap {
                for (k in pv.keys()) { val e = pv.optJSONObject(k) ?: continue
                    if (!e.optBoolean("deleted") && e.optDouble("duration", 0.0) > 0) put(k.removePrefix("u-"), Progress(e.optDouble("time"), e.optDouble("duration"), e.optLong("updated"))) }
            }
            Net.progress = progress
            favs = st.optJSONObject("favs")?.optJSONArray("value")?.let { a -> (0 until a.length()).map { a.optString(it) } } ?: emptyList()
            ratings = st.optJSONObject("ratings")?.optJSONObject("value")?.let { o -> buildMap { for (k in o.keys()) o.optJSONObject(k)?.takeIf { !it.optBoolean("deleted") }?.let { put(k, it.optInt("v")) } } } ?: emptyMap()
            Net.marks = st.optJSONObject("marks")?.optJSONObject("value") ?: JSONObject()
        }
        runCatching { follows = api.getArr("/api/account/follows").let { a -> (0 until a.length()).map { a.optString(it).lowercase() }.toSet() } }
        runCatching { likes = api.getObj("/api/likes").let { o -> buildMap { for (k in o.keys()) put(k, o.optInt(k)) } } }
        runCatching { schedule = api.getArr("/api/account/schedule").let { a -> (0 until a.length()).map { a.getJSONObject(it) } } }
    }

    fun isFav(t: Title) = t.webId in favs
    suspend fun toggleFav(t: Title): Boolean {
        val on = t.webId !in favs
        favs = if (on) listOf(t.webId) + favs else favs - t.webId
        api.profileId?.let { pid -> runCatching { api.putState(pid, "favs", org.json.JSONArray(favs)) } }
        return on
    }
    fun rating(t: Title) = ratings[t.webId] ?: 0
    /** 1 = không thích, 2 = thích, 3 = rất thích (giống web); bấm lại cùng mức để bỏ */
    suspend fun rate(t: Title, v: Int) {
        val now = System.currentTimeMillis()
        val off = rating(t) == v
        ratings = if (off) ratings - t.webId else ratings + (t.webId to v)
        val e = if (off) JSONObject().put("deleted", true).put("updated", now) else JSONObject().put("v", v).put("updated", now)
        api.profileId?.let { pid -> runCatching { api.putState(pid, "ratings", JSONObject().put(t.webId, e)) } }
    }
    fun following(t: Title) = (if (t.isShow) t.name else "v:" + t.first.id).lowercase() in follows
    suspend fun toggleFollow(t: Title): Boolean {
        val key = if (t.isShow) t.name else "v:" + t.first.id
        val on = !following(t)
        api.post("/api/account/follows", JSONObject().put("series", key).put("on", on))
        follows = if (on) follows + key.lowercase() else follows - key.lowercase()
        return on
    }

    /** Tập nên xem tiếp của một bộ: tập đang xem dở mới nhất, hoặc tập sau tập xem gần nhất. */
    fun resumeOf(t: Title): Pair<Video, Progress?> {
        val seen = t.episodes.mapNotNull { v -> progress[v.id]?.let { v to it } }.maxByOrNull { it.second.updated }
        return seen ?: (t.episodes.first() to null)
    }
}
