package app.netchill

import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.media.AudioManager
import android.widget.Toast
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.media3.common.util.UnstableApi
import coil.compose.AsyncImage
import kotlinx.coroutines.Job
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject

/** Bảng chọn (Tốc độ, Phụ đề, Chất lượng, Hẹn giờ…): giống .vp-sheet trên web */
data class VpSheet(val title: String, val items: List<Pair<String, String>>, val current: String, val kind: String = "", val onPick: (String) -> Unit)
data class VpGesture(val text: String, val icon: ImageVector? = null, val value: Float? = null, val side: String? = null)
data class VpDbl(val dir: Int, val n: Int, val seq: Long)
data class VpUpNext(val v: Video, val label: String, val thumb: String?, val left: Int?, val atCredits: Boolean, val show: Boolean)

private fun num(f: Float) = if (f == f.toInt().toFloat()) f.toInt().toString() else f.toString()
private fun clock2(t: Double) = fmtTime(t).let { if (Regex("^\\d:\\d\\d$").matches(it)) "0$it" else it }

/**
 * Trình phát kiểu web (.vp): nút, thanh tua, menu ⋮, bảng chọn, cử chỉ, phụ đề tự vẽ — cùng bố cục, chữ và hành vi với trang web.
 * Activity lo phần phát (ExoPlayer, mạng, lưu tiến độ); lớp này lo mọi thứ người xem nhìn thấy và chạm vào.
 */
@UnstableApi
class Vp(val act: PlayerActivity) {
    val prefs = act.getSharedPreferences("app", Context.MODE_PRIVATE)
    lateinit var x: PlayerExtras
    private val chillx get() = Net.user?.chillx == true
    val touch = act.packageManager.hasSystemFeature(PackageManager.FEATURE_TOUCHSCREEN)
    val canRotate = touch && !BuildConfig.SWITCH

    // ---------- Hiện / ẩn ----------
    var ui by mutableStateOf(true)
    private var idleJob: Job? = null
    fun showUi() {
        ui = true
        idleJob?.cancel()
        idleJob = act.scope().launch { delay(3500); if (playing && !panelOpen) ui = false }
    }
    fun hideUi() { idleJob?.cancel(); if (playing) ui = false }
    var menu by mutableStateOf(false)
    var sheet by mutableStateOf<VpSheet?>(null)
    var dialog by mutableStateOf<String?>(null) // "gestures" | "report"
    val panelOpen get() = menu || sheet != null || dialog != null
    fun closePanels() { menu = false; sheet = null; dialog = null; showUi() }
    fun openSheet(s: VpSheet) { menu = false; sheet = s }

    // ---------- Trạng thái phát (Activity cập nhật) ----------
    var playing by mutableStateOf(false)
    var buffering by mutableStateOf(false)
    var pos by mutableDoubleStateOf(0.0)
    var dur by mutableDoubleStateOf(0.0)
    var buf by mutableDoubleStateOf(0.0)
    var seekPreview by mutableStateOf<Double?>(null)
    var videoW by mutableIntStateOf(0)
    var videoH by mutableIntStateOf(0)
    private var spinJob: Job? = null
    fun markBuffering(on: Boolean) {
        spinJob?.cancel()
        if (!on) { buffering = false; return }
        spinJob = act.scope().launch { delay(250); buffering = true } // khựng quá 250 ms mới hiện vòng chờ
    }

    // ---------- Thông báo ----------
    var osd by mutableStateOf<String?>(null)
    private var osdJob: Job? = null
    fun flash(t: String) { osd = t; osdJob?.cancel(); osdJob = act.scope().launch { delay(700); osd = null } }
    var toast by mutableStateOf<String?>(null)
    private var toastJob: Job? = null
    fun toastVp(t: String) { toast = t; toastJob?.cancel(); toastJob = act.scope().launch { delay(1800); toast = null } }
    var gesture by mutableStateOf<VpGesture?>(null)
    var dbl by mutableStateOf<VpDbl?>(null)
    var resumeFrom by mutableStateOf<Double?>(null)
    fun showResume(t: Double) { resumeFrom = t; act.scope().launch { delay(7000); resumeFrom = null } }
    var sleepNote by mutableStateOf(false)

    // ---------- Tốc độ ----------
    val speeds get() = listOf(0.5f, 0.75f, 1f, 1.25f, 1.5f, 2f) + if (chillx) listOf(2.5f, 3f) else emptyList()
    var speed by mutableFloatStateOf(prefs.getFloat("speed", 1f).let { if (it > 2f && !chillx) 1f else it })
    fun changeSpeed(r: Float) { speed = r; act.player?.setPlaybackSpeed(r); prefs.edit().putFloat("speed", r).apply() }
    fun speedLabel() = (if (speed == 1f) "1.0" else num(speed)) + "x"
    fun speedSheet() = openSheet(VpSheet("Tốc độ chơi video", speeds.map { num(it) to if (it == 1f) "Bình thường" else num(it) + "x" }, num(speed)) {
        changeSpeed(it.toFloat()); flash("Tốc độ ${it}x")
    })

    // ---------- Phụ đề (tự vẽ như web: cỡ chữ / phông / kiểu, lệch giờ, báo lỗi, chấm điểm) ----------
    var subs by mutableStateOf<Map<String, List<Cue>>>(emptyMap())
    var subPick by mutableStateOf("off")
    var subSize by mutableStateOf(prefs.getString("subSize", "auto")!!)
    var subFont by mutableStateOf(prefs.getString("subFont", "film")!!)
    var subStyle by mutableStateOf(prefs.getString("subStyle", "outline")!!)
    var subOff by mutableDoubleStateOf(0.0)
    var rates by mutableStateOf<JSONObject?>(null)
    val subNames = mapOf("off" to "Tắt", "sub" to "Tiếng Việt", "ai" to "Phụ đề AI")
    private fun offs() = runCatching { JSONObject(prefs.getString("subOff", "{}")!!) }.getOrDefault(JSONObject())
    /** Phim mới: chọn phụ đề như web (nhớ lựa chọn trên máy) rồi tải VTT về tự vẽ */
    fun loadSubs(v: Video) {
        subs = emptyMap(); rates = null
        subOff = offs().optDouble(v.id, 0.0).let { if (it.isNaN()) 0.0 else it }
        val subUrl = v.subtitle.takeIf { !v.adult || v.unlockSub }
        val aiUrl = v.aiSub.takeIf { chillx && (!v.adult || v.unlockSub) }
        val pick = prefs.getString("subPick", "")
        subPick = when { pick == "off" -> "off"; pick == "ai" && aiUrl != null -> "ai"; subUrl != null -> "sub"; aiUrl != null -> "ai"; else -> "off" }
        act.scope().launch {
            val out = mutableMapOf<String, List<Cue>>()
            for ((k, url) in listOf("sub" to subUrl, "ai" to aiUrl)) {
                if (url == null) continue
                val text = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                    runCatching {
                        val f = Offline.subFile(act, v.id, k)
                        if (f.exists()) f.readText()
                        else Net.api(act).http.newCall(okhttp3.Request.Builder().url(Net.api(act).abs(url)!!).build()).execute().use { if (it.isSuccessful) it.body!!.string() else null }
                    }.getOrNull()
                } ?: continue
                out[k] = parseVtt(text, keepTags = true)
            }
            if (act.currentVideo()?.id == v.id) subs = out
        }
    }
    fun setSub(k: String) { subPick = k; prefs.edit().putString("subPick", k).apply() }
    fun setLook(key: String, v: String) {
        when (key) { "subSize" -> subSize = v; "subFont" -> subFont = v; else -> subStyle = v }
        prefs.edit().putString(key, v).apply()
    }
    fun shiftSub(d: Double?) {
        val id = act.currentVideo()?.id ?: return
        val v = if (d == null) 0.0 else Math.round((subOff + d) * 10) / 10.0
        subOff = v
        val all = offs(); if (v == 0.0) all.remove(id) else all.put(id, v)
        prefs.edit().putString("subOff", all.toString()).apply()
    }
    /** Câu đang hiện (đã tính lệch giờ) của phụ đề đang chọn */
    fun cuesAt(t: Double): List<Cue> = subs[subPick]?.filter { t >= it.s + subOff && t <= it.e + subOff }.orEmpty()
    fun subsSheet() {
        val v = act.currentVideo() ?: return
        val items = mutableListOf("off" to "Tắt")
        if (v.subtitle != null) items += "sub" to "Tiếng Việt"
        if (v.aiSub != null) items += "ai" to "Phụ đề AI tiếng Việt" + (if (v.aiLang != null && v.aiLang != "vi") " (dịch tự động)" else "") + if (chillx) "" else " · ChillX"
        openSheet(VpSheet("Phụ đề", items, subPick, kind = "subs") { k ->
            if (k == "ai" && !chillx) { flash("Phụ đề AI tiếng Việt dành cho tài khoản ChillX — nâng cấp trong Tài khoản"); return@VpSheet }
            if (k != "off" && subs[k] == null && v.adult && !v.unlockSub) { flash("Phụ đề phim 18+ cần mở khoá bằng Coin ở trang phim"); return@VpSheet }
            setSub(k); flash(if (k == "off") "Đã tắt phụ đề" else "Phụ đề: ${subNames[k]}")
        })
        loadRates()
    }
    fun loadRates() {
        val v = act.currentVideo() ?: return
        if (rates != null) return
        act.scope().launch { runCatching { Net.api(act).getObj("/api/account/subrate?video=${v.id}") }.onSuccess { rates = it } }
    }
    fun rateSub(stars: Int) {
        val v = act.currentVideo() ?: return
        act.scope().launch {
            runCatching { JSONObject(Net.api(act).post("/api/account/subrate", JSONObject().put("video", v.id).put("track", subPick).put("stars", stars))) }
                .onSuccess { rates = it; flash("Cảm ơn bạn đã chấm $stars sao cho bản dịch") }.onFailure { flash(it.message ?: "Lỗi") }
        }
    }
    // Báo lỗi câu đang hiện (giữa 2 câu → câu vừa qua), bấm ‹ › đổi câu
    var reportIdx by mutableIntStateOf(0)
    private var reportResume = false
    fun openReport() {
        val cues = subs[subPick].orEmpty()
        if (subPick == "off" || cues.isEmpty()) { flash("Chưa có phụ đề đang hiện"); return }
        reportResume = playing; act.player?.pause()
        val t = pos
        reportIdx = cues.indexOfFirst { t >= it.s + subOff && t <= it.e + subOff }.takeIf { it >= 0 } ?: cues.indexOfLast { it.s + subOff <= t }.coerceAtLeast(0)
        sheet = null; menu = false; dialog = "report"
    }
    fun closeReport() { dialog = null; if (reportResume) act.player?.play(); showUi() }
    fun sendReport(kind: String, fix: String, note: String) {
        val v = act.currentVideo() ?: return
        val c = subs[subPick]?.getOrNull(reportIdx) ?: return
        val txt = c.t.replace(Regex("<[^>]+>"), "")
        val body = JSONObject().put("video", v.id).put("track", subPick).put("t", (c.s).coerceAtLeast(0.0)).put("e", c.e).put("text", txt).put("kind", kind)
            .put("fix", fix.trim().takeIf { it.isNotEmpty() && it != txt } ?: "").put("note", note)
        act.scope().launch {
            runCatching { Net.api(act).post("/api/account/subreport", body) }
                .onSuccess { closeReport(); flash("Đã gửi báo lỗi — cảm ơn bạn giúp bản dịch hay hơn!") }.onFailure { flash(it.message ?: "Lỗi") }
        }
    }

    // ---------- Tỷ lệ khung hình ----------
    val fits = listOf("contain" to "Vừa màn hình", "cover" to "Đầy màn hình", "fill" to "Kéo giãn")
    var fit by mutableStateOf(prefs.getString("fit", "contain")!!)
    fun cycleFit() {
        fit = fits[(fits.indexOfFirst { it.first == fit } + 1) % fits.size].first
        prefs.edit().putString("fit", fit).apply()
        act.applyFit(fit)
        toastVp("Tỷ lệ: " + fits.first { it.first == fit }.second)
    }

    // ---------- Cử chỉ ----------
    var gH by mutableStateOf(prefs.getBoolean("gH", true))
    var gV by mutableStateOf(prefs.getBoolean("gV", true))
    var gHold by mutableStateOf(prefs.getBoolean("gHold", true))
    fun setGesture(k: String, on: Boolean) {
        when (k) { "h" -> gH = on; "v" -> gV = on; else -> gHold = on }
        prefs.edit().putBoolean(when (k) { "h" -> "gH"; "v" -> "gV"; else -> "gHold" }, on).apply()
    }
    fun dblSeek(dir: Int) {
        val p = act.player ?: return
        val n = (dbl?.takeIf { it.dir == dir }?.n ?: 0) + 10
        p.seekTo((p.currentPosition + dir * 10_000L).coerceIn(0, p.duration.coerceAtLeast(0)))
        val seq = System.nanoTime()
        dbl = VpDbl(dir, n, seq)
        act.scope().launch { delay(750); if (dbl?.seq == seq) dbl = null }
    }

    // ---------- Khoá tương tác ----------
    var locked by mutableStateOf(false)
    var lockHint by mutableIntStateOf(0) // 0 ẩn · 1 hiện nút · 2 nút + lời nhắc
    private var lockJob: Job? = null
    fun showLockHint(msg: Boolean) {
        lockHint = if (msg) 2 else maxOf(lockHint, 1) // đang hiện lời nhắc thì giữ nguyên
        lockJob?.cancel(); lockJob = act.scope().launch { delay(3000); lockHint = 0 }
    }
    fun lock() { locked = true; menu = false; sheet = null; dialog = null; ui = false; showLockHint(true) }
    fun unlock() { locked = false; lockHint = 0; showUi() }

    // ---------- Danh sách tập ----------
    var drawer by mutableStateOf(false)

    // ---------- Hẹn giờ tắt ----------
    var sleepMode by mutableStateOf("0")
    var sleepUntil = 0L
    var sleepLabel by mutableStateOf("")
    private var sleepJob: Job? = null
    fun sleepSheet() = openSheet(VpSheet("Hẹn giờ tắt", listOf("0" to "Tắt", "15" to "Sau 15 phút", "30" to "Sau 30 phút", "60" to "Sau 60 phút", "end" to "Hết tập / phim này"), sleepMode) { v ->
        sleepJob?.cancel(); sleepMode = v
        when (v) {
            "0" -> { sleepLabel = ""; flash("Đã tắt hẹn giờ") }
            "end" -> { sleepLabel = " · hết tập"; flash("Dừng khi hết tập này") }
            else -> {
                sleepUntil = System.currentTimeMillis() + v.toInt() * 60_000L
                sleepJob = act.scope().launch {
                    while (System.currentTimeMillis() < sleepUntil) { sleepLabel = " · còn ${((sleepUntil - System.currentTimeMillis() + 59_999) / 60_000)} phút"; delay(15_000) }
                    sleepNow()
                }
                flash("Tắt sau $v phút")
            }
        }
    })
    fun sleepNow() { act.player?.pause(); sleepNote = true; sleepMode = "0"; sleepLabel = "" }

    // ---------- Nâng cấp hình ảnh (GPU) — Tự động / Tắt / Nhẹ / Vừa / Mạnh / Phim cũ ----------
    val upLevels = listOf(
        Triple("auto", "Tự động", "Theo độ phân giải phim — nên dùng"), Triple("off", "Tắt", "Hình gốc"),
        Triple("low", "Nhẹ", "Mịn, hợp phim người đóng đẹp sẵn"), Triple("mid", "Vừa", "Cân bằng"),
        Triple("high", "Mạnh", "Rất nét, hợp hoạt hình"), Triple("old", "Phim cũ", "Khử nhiễu, vỡ hình rồi làm nét — phim 480p, phim trước 2010"))
    var upMode by mutableStateOf(prefs.getString("upscale", null) ?: if (prefs.getBoolean("sharp", false)) "mid" else "auto")
    var upInfo by mutableStateOf("")
    /** Đặt độ nét theo mức đang chọn + độ phân giải phim (gọi khi biết kích thước hình) */
    fun applyUpParams() {
        val vh = videoH
        val target = Sharpen.target(act)
        val prm: Pair<Float, Float>? = when (upMode) {
            "off" -> null
            "low" -> 0.3f to 0f; "mid" -> 0.6f to 0.15f; "high" -> 0.9f to 0.2f; "old" -> 0.8f to 0.85f
            else -> if (vh == 0 || vh >= target * 0.95) null else if (vh <= 576) 0.75f to 0.55f else if (vh <= 800) 0.6f to 0.2f else 0.45f to 0f
        }
        Sharpen.strength = prm?.first ?: 0f; Sharpen.denoise = prm?.second ?: 0f
        val name = upLevels.first { it.first == upMode }.second
        val nice = { n: Int -> listOf(480, 540, 576, 720, 1080, 1440, 2160).firstOrNull { kotlin.math.abs(it - n) <= 4 } ?: n }
        upInfo = when {
            upMode == "off" -> ""
            prm == null -> if (upMode == "auto" && vh > 0) " · $name (phim đã đủ nét)" else " · $name"
            vh in 1 until target -> " · $name (${nice(vh)}p → ${nice(target)}p)"
            else -> " · $name (làm nét)"
        }
    }
    fun upSheet() = openSheet(VpSheet("Nâng cấp hình ảnh", upLevels.map { (k, l, h) -> k to "$l — $h" }, upMode) { v ->
        val wasOff = upMode == "off"
        upMode = v; prefs.edit().putString("upscale", v).apply()
        applyUpParams()
        // Bật / tắt cả chuỗi hiệu ứng → dựng lại trình phát tại chỗ đang xem; đổi mức thì đổi ngay
        if (wasOff != (v == "off")) act.rebuildForEffects()
        flash(when {
            v == "off" -> "Đã tắt nâng cấp hình ảnh"
            Sharpen.strength == 0f && Sharpen.denoise == 0f -> "${upLevels.first { it.first == v }.second}: phim đã đủ nét so với màn hình"
            else -> "Nâng cấp hình ảnh: ${upLevels.first { it.first == v }.second}" + upInfo.substringAfter("(", "").substringBefore(")").let { if (it.isNotEmpty() && "→" in it) " · $it" else "" }
        })
    })
    fun upscaleFailed() { upMode = "off"; prefs.edit().putString("upscale", "off").apply(); applyUpParams() }

    // ---------- Chất lượng ----------
    private fun resName(r: Int?) = when { r == null || r <= 0 -> ""; r >= 2000 -> "4K"; r >= 1400 -> "2K"; r >= 1000 -> "1080p"; else -> "${r}p" }
    fun qualitySheet() {
        val v = act.currentVideo() ?: return
        val qStd = resName(v.res).ifEmpty { "HD" }
        if (v.hqId == null) { openSheet(VpSheet("Chất lượng", listOf("std" to "${if (qStd == "HD") "Tự động" else qStd} · bản duy nhất của phim này"), "std") {}); return }
        val qHq = resName(v.hqRes).ifEmpty { "4K" }
        openSheet(VpSheet("Chất lượng", listOf("std" to "$qStd · Thường", "hq" to "$qHq · Chất lượng cao" + if (chillx) "" else " · ChillX"), if (x.hq) "hq" else "std") { k ->
            if (k == "hq" && !chillx) { flash("Bản $qHq dành cho tài khoản ChillX — nâng cấp trong Tài khoản"); return@VpSheet }
            if ((k == "hq") != x.hq) x.toggleQuality()
        })
    }

    // ---------- Bỏ qua mở đầu · Tập tiếp theo ----------
    var upNext by mutableStateOf<VpUpNext?>(null)
    private var upJob: Job? = null
    private var creditsShown = false
    fun onVideoChanged() { upJob?.cancel(); upNext = null; creditsShown = false; sleepNote = false; drawer = false; resumeFrom = null; videoW = 0; videoH = 0; rates = null }
    private fun nextFor(v: Video): Pair<Video, Boolean>? {
        act.nextEpisode()?.let { return it to true }
        val lib = Net.library ?: return null
        val t = act.currentTitle()
        val g = t?.meta?.genres.orEmpty()
        val pool = lib.forProfile(lib.profiles.firstOrNull { it.id == Net.api(act).profileId }).filter { !it.isShow && it.first.id != v.id }
        return (pool.firstOrNull { c -> Net.progress[c.first.id] == null && c.meta?.genres.orEmpty().any { it in g } } ?: pool.firstOrNull())?.first?.let { it to false }
    }
    fun showUpNext(atCredits: Boolean) {
        val v = act.currentVideo() ?: return
        if (sleepMode == "end") { sleepNow(); return }
        val (n, show) = nextFor(v) ?: return
        val label = if (show) "Tập ${n.episode ?: "?"} · ${n.title}" else Net.library?.titleOf(n.id)?.name ?: n.title
        val thumb = n.thumb ?: Net.library?.titleOf(n.id)?.backdrop
        val auto = prefs.getBoolean("autoNext", true)
        upNext = VpUpNext(n, label, thumb, if (auto) (if (show) 5 else 10) else null, atCredits, show)
        upJob?.cancel()
        if (auto) upJob = act.scope().launch {
            while (true) {
                delay(1000)
                val u = upNext ?: return@launch
                val left = (u.left ?: return@launch) - 1
                if (left <= 0) { upNext = null; act.openVideo(n.id); return@launch }
                upNext = u.copy(left = left)
            }
        }
    }
    fun cancelUpNext() { upJob?.cancel(); upNext = null }
    fun onEnded() { upJob?.cancel(); showUpNext(false) }
    /** Gọi mỗi nhịp (Activity): vào đoạn kết đã nhận ra → mời xem tập tiếp */
    fun onTick(t: Double) {
        val v = act.currentVideo() ?: return
        // Đoạn quảng cáo được đánh dấu (không cắt khỏi file): tự nhảy qua
        v.adSkip.firstOrNull { (a, b) -> t >= a && t < b - 0.5 }?.let { (a, b) ->
            if (seekPreview == null) { act.seekTo(b); toastVp("Đã bỏ qua quảng cáo · ${(b - a).roundToInt()} giây") }
            return
        }
        val c = v.credits ?: return
        if (creditsShown || t < c || t > c + 30 || !playing || act.nextEpisode() == null) return
        creditsShown = true
        showUpNext(true)
    }

    // ---------- Linh tinh ----------
    fun share() {
        val v = act.currentVideo() ?: return
        val t = pos.toInt()
        val tt = act.currentTitle()
        val name = if (tt?.isShow == true) "${tt.name} · Tập ${v.episode ?: "?"}" else v.title
        val url = "${Net.api(act).server}/#/watch/u-${v.id}?t=$t"
        act.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "$name — xem từ ${fmtTime(t.toDouble())}\n$url"), "Chia sẻ"))
    }
    fun markIntro() {
        val t = act.currentTitle()?.takeIf { it.isShow } ?: return
        val sec = pos.toInt()
        android.app.AlertDialog.Builder(act).setMessage("Đặt mốc: phần mở đầu của “${t.name}” kết thúc lúc ${fmtTime(sec.toDouble())}?\nMọi tập sẽ có nút “Bỏ qua phần mở đầu”.")
            .setPositiveButton("Đặt mốc") { _, _ ->
                act.scope().launch {
                    runCatching { Net.api(act).put("/api/series/intro", JSONObject().put("name", t.name).put("introEnd", sec)) }
                        .onSuccess { flash("Đã đặt mốc mở đầu ${fmtTime(sec.toDouble())}") }.onFailure { flash(it.message ?: "Lỗi") }
                }
            }.setNegativeButton("Huỷ", null).show()
    }
}

// ======================================================================================================
// Giao diện
// ======================================================================================================

private val SheetBg = Color(0xFF2B2D2E)
private val DialogBg = Color(0xFF383B3C)
private val OkGreen = Color(0xFF4DBB6A)

@Composable
private fun VpIc(icon: ImageVector, desc: String, size: Int = 46, iconSize: Int = 26, enabled: Boolean = true, onClick: () -> Unit) {
    Box(Modifier.size(size.dp).clip(CircleShape).clickable(enabled = enabled, onClick = onClick), contentAlignment = Alignment.Center) {
        Icon(icon, desc, tint = Color.White, modifier = Modifier.size(iconSize.dp))
    }
}

@UnstableApi
@Composable
fun VpScreen(vp: Vp, x: PlayerExtras, act: PlayerActivity) {
    // Nhịp cập nhật thanh tua / phụ đề
    LaunchedEffect(Unit) {
        while (true) {
            act.player?.let { p ->
                vp.pos = p.currentPosition / 1000.0
                vp.dur = p.duration.takeIf { it > 0 }?.div(1000.0) ?: 0.0
                vp.buf = p.bufferedPosition / 1000.0
            }
            delay(if (vp.ui && vp.playing) 33 else 100)
        }
    }
    var size by remember { mutableStateOf(IntSize(1, 1)) }
    val density = LocalDensity.current
    val wide = with(density) { size.width.toDp() } >= 600.dp
    val shortH = with(density) { size.height.toDp() } <= 500.dp
    val uiAlpha by animateFloatAsState(if (vp.ui && !vp.locked && vp.dbl == null && vp.gesture?.side == null) 1f else 0f, tween(250), label = "ui")

    Box(Modifier.fillMaxSize().onSizeChanged { size = it }) {
        // Vùng chạm: chạm ẩn / hiện, chạm đúp tua, giữ 2x, vuốt ngang tua, vuốt dọc âm lượng / độ sáng
        GestureSurface(vp, act)
        CueLayer(vp, x, size)
        // Phụ đề song ngữ / tra từ (học ngoại ngữ)
        if (x.learn) LearnLayer(x)

        // Lớp điều khiển (.vp-ui)
        if (uiAlpha > 0f) Box(Modifier.fillMaxSize().alpha(uiAlpha).background(Color(0x61000000))) {
            val on = vp.ui
            Column(Modifier.fillMaxSize().systemBarsPadding(), verticalArrangement = Arrangement.SpaceBetween) {
                // Trên: đóng · tên phim · hình trong hình · ⋮
                Row(Modifier.fillMaxWidth().padding(start = 14.dp, end = 14.dp, top = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    VpIc(VpIcons.close, "Đóng", enabled = on) { act.finish() }
                    val v = act.currentVideo(); val t = act.currentTitle()
                    Text(buildAnnotatedTitle(t, v), color = Color.White, fontSize = if (wide && !shortH) 20.sp else 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                    if (android.os.Build.VERSION.SDK_INT >= 26 && !BuildConfig.SWITCH) VpIc(VpIcons.pip, "Hình trong hình", enabled = on) { vp.closePanels(); act.enterPip() }
                    VpIc(VpIcons.more, "Tuỳ chọn", enabled = on) { val open = !vp.menu; vp.closePanels(); vp.menu = open }
                }
                // Giữa: lùi 10 · phát / dừng · tới 10
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                    VpIc(VpIcons.rew, "Lùi 10 giây", 64, if (shortH) 36 else 40, on) { act.seekBy(-10); vp.showUi() }
                    Spacer(Modifier.width(if (wide) 110.dp else 48.dp))
                    Box(Modifier.alpha(if (vp.buffering) 0f else 1f)) {
                        VpIc(if (vp.playing) VpIcons.pause else VpIcons.play, "Phát / dừng", if (wide) 84 else 70, if (shortH) 48 else 56, on) { act.togglePlay(); vp.showUi() }
                    }
                    Spacer(Modifier.width(if (wide) 110.dp else 48.dp))
                    VpIc(VpIcons.fwd, "Tới 10 giây", 64, if (shortH) 36 else 40, on) { act.seekBy(10); vp.showUi() }
                }
                // Dưới: thanh tua + thanh nút
                Column(Modifier.fillMaxWidth().padding(horizontal = 18.dp).padding(bottom = 8.dp)) {
                    SeekRow(vp, act, on)
                    Row(Modifier.fillMaxWidth().padding(top = 4.dp, bottom = 2.dp), horizontalArrangement = Arrangement.SpaceAround, verticalAlignment = Alignment.CenterVertically) {
                        @Composable fun bar(icon: ImageVector, label: String, gold: Boolean = false, click: () -> Unit) =
                            Row(Modifier.clip(RoundedCornerShape(8.dp)).clickable(enabled = on, onClick = click).padding(horizontal = if (shortH) 8.dp else 10.dp, vertical = if (shortH) 6.dp else 8.dp),
                                verticalAlignment = Alignment.CenterVertically) {
                                Icon(icon, label, tint = if (gold) Gold else Color.White, modifier = Modifier.size(24.dp))
                                if (wide) { Spacer(Modifier.width(10.dp)); Text(label, color = Color.White, fontSize = if (shortH) 15.sp else 16.sp) }
                            }
                        if (vp.touch) bar(VpIcons.lock, "Khoá") { vp.lock() }
                        else bar(if (act.muted) VpIcons.volOff else VpIcons.volOn, "Âm thanh") { act.toggleMute(); vp.flash(if (act.muted) "Tắt tiếng" else "Bật tiếng") }
                        if (vp.canRotate) bar(VpIcons.rotate, "Xoay") { act.rotate() }
                        bar(VpIcons.aspect, "Tỷ lệ") { vp.cycleFit() }
                        if (act.currentTitle()?.isShow == true) bar(VpIcons.list, "Tập") { vp.drawer = !vp.drawer } else bar(VpIcons.speed, "Tốc độ") { vp.speedSheet() }
                        bar(VpIcons.gear, "Chất lượng", gold = x.hq) { vp.qualitySheet() }
                    }
                }
            }
        }
        if (vp.buffering) CircularProgressIndicator(Modifier.align(Alignment.Center).size(54.dp), color = Color.White, strokeWidth = 4.dp, trackColor = Color(0x40FFFFFF))

        // Nút / thẻ nổi
        val bottomGap = 130.dp
        val ir = act.introRange()
        val inIntro = ir != null && vp.pos >= maxOf(1.0, ir.first) && vp.pos < ir.second - 1
        if (!vp.locked && inIntro && vp.upNext == null) Row(Modifier.align(Alignment.BottomEnd).padding(end = if (wide) 32.dp else 16.dp, bottom = bottomGap)
            .clip(RoundedCornerShape(4.dp)).background(Color.White).clickable { act.seekTo(ir!!.second); vp.flash("Đã bỏ qua phần mở đầu") }.padding(horizontal = 18.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically) {
            Icon(VpIcons.skip, null, tint = Color.Black, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(6.dp))
            Text("Bỏ qua phần mở đầu", color = Color.Black, fontWeight = FontWeight.Bold, fontSize = if (wide) 16.sp else 14.sp)
        }
        vp.upNext?.takeIf { !vp.locked }?.let { u -> UpNextCard(vp, act, u, Modifier.align(Alignment.BottomEnd).padding(end = if (wide) 32.dp else 16.dp, bottom = bottomGap)) }
        vp.resumeFrom?.let { t ->
            Row(Modifier.padding(start = if (wide) 24.dp else 12.dp, top = if (wide) 80.dp else 64.dp).clip(RoundedCornerShape(6.dp)).background(Color(0xE0141414)).padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Text("Đang xem tiếp từ ", color = Color.White, fontSize = 15.sp); Text(fmtTime(t), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Spacer(Modifier.width(12.dp))
                Text("Xem từ đầu", color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(Color(0xB36D6D6E))
                    .clickable { act.seekTo(0.0); vp.resumeFrom = null; act.player?.play() }.padding(horizontal = 10.dp, vertical = 5.dp))
            }
        }
        if (vp.sleepNote) Row(Modifier.align(Alignment.Center).clip(RoundedCornerShape(6.dp)).background(Color(0xE0141414)).clickable { vp.sleepNote = false }.padding(horizontal = 22.dp, vertical = 16.dp),
            verticalAlignment = Alignment.CenterVertically) {
            Icon(VpIcons.moon, null, tint = Color.White, modifier = Modifier.size(22.dp)); Spacer(Modifier.width(12.dp))
            Text("Đã tạm dừng theo hẹn giờ. Chúc ngủ ngon!", color = Color.White, fontSize = 17.sp)
        }
        // Mạng yếu / mất mạng
        x.net?.let { n ->
            // Đang mở / đang tải đoạn vừa tua: chữ nhỏ dưới vòng chờ; mạng chậm / lỗi / mất mạng: thẻ phía trên có nút
            if (n.kind == "load") Column(Modifier.align(Alignment.Center).padding(top = 140.dp).widthIn(max = 460.dp).padding(horizontal = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(n.title, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp, textAlign = TextAlign.Center,
                    style = TextStyle(shadow = Shadow(Color.Black, blurRadius = 6f)))
                if (n.sub.isNotEmpty()) Text(n.sub, color = Color(0xFFCCCCCC), fontSize = 13.sp, textAlign = TextAlign.Center, style = TextStyle(shadow = Shadow(Color.Black, blurRadius = 6f)))
            } else NetBanner(n, Modifier.align(Alignment.TopCenter), retry = { act.retry() }, low = { x.toggleQuality() }, close = { act.finish() })
        }
        // Thông báo
        vp.osd?.let { Text(it, color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold, modifier = Modifier.align(Alignment.Center).clip(RoundedCornerShape(10.dp)).background(Color(0xA6000000)).padding(horizontal = 22.dp, vertical = 14.dp)) }
        vp.toast?.let { Box(Modifier.fillMaxSize().padding(top = with(density) { (size.height * 0.22f).toDp() })) {
            Text(it, color = Color(0xFFEEEEEE), fontSize = 15.sp, maxLines = 1, modifier = Modifier.align(Alignment.TopCenter).clip(RoundedCornerShape(50)).background(Color(0xD95A5A5A)).padding(horizontal = 20.dp, vertical = 10.dp))
        } }
        vp.gesture?.let { GestureOsd(it, Modifier.align(Alignment.Center)) }
        vp.dbl?.let { DblRipple(it, size) }

        // Khoá tương tác
        if (vp.locked) LockLayer(vp)
        // Danh sách tập
        if (vp.drawer && !vp.locked) EpisodeDrawer(vp, act, Modifier.align(Alignment.CenterEnd))
        // Xem chung
        PartyLayer(x)
        // Menu ⋮ / bảng chọn
        if (vp.menu || vp.sheet != null) Box(Modifier.fillMaxSize().pointerInput(Unit) { detectTapGestures { vp.closePanels() } }) {
            Column(Modifier.align(Alignment.TopEnd).systemBarsPadding().padding(top = 12.dp, end = 14.dp).widthIn(max = 380.dp).fillMaxWidth(if (wide) 1f else 0.94f)
                .clip(RoundedCornerShape(24.dp)).background(SheetBg).clickable(remember { MutableInteractionSource() }, null) {}.verticalScroll(rememberScrollState()).padding(vertical = 10.dp)) {
                if (vp.menu) VpMenu(vp, x, act, shortH) else vp.sheet?.let { SheetBody(vp, x, it, shortH) }
            }
        }
        when (vp.dialog) {
            "gestures" -> GesturesDialog(vp)
            "report" -> ReportDialog(vp)
        }
        // "Nãy giờ có gì?" & từ điển
        RecapLayer(x, act)
    }
}

private fun buildAnnotatedTitle(t: Title?, v: Video?) = androidx.compose.ui.text.buildAnnotatedString {
    if (v == null) return@buildAnnotatedString
    // Phim 18+: không hiện tên khi chia sẻ màn hình — giữ như web (tên vẫn hiện trong trình phát)
    if (t?.isShow == true) {
        pushStyle(androidx.compose.ui.text.SpanStyle(fontWeight = FontWeight.Bold)); append(t.name); pop()
        append(" · Tập ${v.episode ?: "?"}")
    } else { pushStyle(androidx.compose.ui.text.SpanStyle(fontWeight = FontWeight.Bold)); append(v.title); pop() }
}

@UnstableApi
@Composable
private fun SeekRow(vp: Vp, act: PlayerActivity, on: Boolean) {
    var w by remember { mutableIntStateOf(1) }
    val d = vp.dur
    val t = vp.seekPreview ?: vp.pos
    val pct = if (d > 0) (t / d).toFloat().coerceIn(0f, 1f) else 0f
    val bpct = if (d > 0) (vp.buf / d).toFloat().coerceIn(0f, 1f) else 0f
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(clock2(t), color = Color.White, fontSize = 15.sp)
        Spacer(Modifier.width(14.dp))
        Box(Modifier.weight(1f).height(30.dp).onSizeChanged { w = it.width }
            .pointerInput(on, d) {
                if (!on || d <= 0) return@pointerInput
                detectTapGestures { o -> act.seekTo(d * (o.x / w).coerceIn(0f, 1f)); vp.showUi() }
            }
            .pointerInput(on, d) {
                if (!on || d <= 0) return@pointerInput
                detectHorizontalDragGestures(
                    onDragStart = { o -> vp.seekPreview = d * (o.x / w).coerceIn(0f, 1f); vp.showUi() },
                    onDragEnd = { vp.seekPreview?.let { act.seekTo(it) }; vp.seekPreview = null },
                    onDragCancel = { vp.seekPreview = null },
                ) { ch, _ -> vp.seekPreview = d * (ch.position.x / w).coerceIn(0f, 1f); vp.showUi() }
            }, contentAlignment = Alignment.CenterStart) {
            val skips = act.currentVideo()?.adSkip.orEmpty()
            Box(Modifier.fillMaxWidth().height(3.dp).clip(RoundedCornerShape(2.dp)).background(Color(0x40FFFFFF)).drawWithContent {
                drawContent()
                // Đoạn quảng cáo sẽ tự bỏ qua: vạch vàng
                if (d > 0) skips.forEach { (a, b) -> drawRect(Color(0xBFF5B301), topLeft = Offset(size.width * (a / d).toFloat(), 0f), size = Size(size.width * ((minOf(b, d) - a) / d).toFloat(), size.height)) }
            }) {
                Box(Modifier.fillMaxHeight().fillMaxWidth(bpct).background(Color(0x66FFFFFF)))
                Box(Modifier.fillMaxHeight().fillMaxWidth(pct).background(Color.White))
            }
            val density = LocalDensity.current
            Box(Modifier.offset(x = with(density) { (w * pct).toDp() } - 9.dp).size(18.dp).clip(CircleShape).background(Color.White))
            vp.seekPreview?.let { p ->
                Text(fmtTime(p), color = Color.White, fontSize = 14.sp, modifier = Modifier.offset(x = with(density) { (w * pct).toDp() } - 24.dp, y = (-30).dp)
                    .clip(RoundedCornerShape(4.dp)).background(Color(0xCC000000)).padding(horizontal = 8.dp, vertical = 3.dp))
            }
        }
        Spacer(Modifier.width(14.dp))
        Text(if (d > 0) clock2(d) else "--:--", color = Color.White, fontSize = 15.sp)
    }
}

@UnstableApi
@Composable
private fun GestureSurface(vp: Vp, act: PlayerActivity) {
    val audio = remember { act.getSystemService(Context.AUDIO_SERVICE) as AudioManager }
    val scope = rememberCoroutineScope()
    var lastTap by remember { mutableLongStateOf(0L) }
    var tapJob by remember { mutableStateOf<Job?>(null) }
    Box(Modifier.fillMaxSize().pointerInput(Unit) {
        awaitEachGesture {
            val down = awaitFirstDown(requireUnconsumed = false)
            if (vp.locked) { vp.showLockHint(false); return@awaitEachGesture }
            val w = size.width.toFloat(); val h = size.height.toFloat()
            val x0 = down.position.x; val y0 = down.position.y
            val right = x0 > w / 2
            val t0 = vp.pos
            val maxVol = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
            val vol0 = audio.getStreamVolume(AudioManager.STREAM_MUSIC).toFloat() / maxVol
            val br0 = act.window.attributes.screenBrightness.let { if (it < 0) runCatching { android.provider.Settings.System.getInt(act.contentResolver, android.provider.Settings.System.SCREEN_BRIGHTNESS) / 255f }.getOrDefault(0.5f) else it }
            var mode: String? = null
            var moved = false
            var holding = false
            var target: Double? = null
            var rateBefore = vp.speed
            val holdJob = scope.launch {
                delay(550)
                if (vp.gHold && mode == null && vp.playing) {
                    holding = true; rateBefore = vp.speed; act.player?.setPlaybackSpeed(2f); vp.gesture = VpGesture("Tốc độ 2x")
                }
            }
            var up = false
            while (!up) {
                val ev = awaitPointerEvent()
                val c = ev.changes.firstOrNull { it.id == down.id } ?: break
                if (!c.pressed) { up = true; break }
                val dx = c.position.x - x0; val dy = c.position.y - y0
                if (mode == null) {
                    if (maxOf(kotlin.math.abs(dx), kotlin.math.abs(dy)) < 16.dp.toPx()) continue
                    holdJob.cancel()
                    if (holding) continue
                    if (kotlin.math.abs(dx) > kotlin.math.abs(dy)) { if (!vp.gH || vp.dur <= 0) { moved = true; continue }; mode = "seek" }
                    else { if (!vp.gV) { moved = true; continue }; mode = if (right) "vol" else "br" }
                }
                moved = true
                c.consume()
                when (mode) {
                    "seek" -> {
                        val delta = (dx / w) * 120.0
                        val tg = (t0 + delta).coerceIn(0.0, vp.dur); target = tg
                        vp.gesture = VpGesture("${if (delta < 0) "Lùi " else "Tới "}${fmtTime(kotlin.math.abs(tg - t0))}  (${fmtTime(tg)})")
                        vp.seekPreview = tg
                    }
                    "vol" -> {
                        val v = (vol0 - dy / (h * 0.6f)).coerceIn(0f, 1f)
                        audio.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(v * maxVol), 0)
                        vp.gesture = VpGesture("", if (v == 0f) VpIcons.volOff else VpIcons.volOn, v, "r")
                    }
                    "br" -> {
                        val v = (br0 - dy / (h * 0.6f)).coerceIn(0.01f, 1f)
                        act.window.attributes = act.window.attributes.apply { screenBrightness = v }
                        vp.gesture = VpGesture("", VpIcons.sun, v, "l")
                    }
                }
            }
            holdJob.cancel()
            val wasHold = holding
            if (holding) { act.player?.setPlaybackSpeed(rateBefore) }
            if (mode == "seek") { target?.let { act.seekTo(it) }; vp.seekPreview = null }
            scope.launch { delay(400); vp.gesture = null }
            if (!up || moved || mode != null || wasHold) return@awaitEachGesture
            // Chạm 1 lần: hiện / ẩn điều khiển · chạm 2 lần nửa trái / phải: tua 10 giây (chạm tiếp → cộng dồn)
            val fx = x0 / w
            val now = System.currentTimeMillis()
            val side = fx < 0.4f || fx > 0.6f
            val dir = if (fx > 0.6f) 1 else -1
            if (vp.dbl != null && side && dir == vp.dbl!!.dir) { tapJob?.cancel(); vp.dblSeek(dir); lastTap = 0; return@awaitEachGesture }
            if (now - lastTap < 300 && side) { tapJob?.cancel(); vp.dblSeek(dir); lastTap = 0; return@awaitEachGesture }
            lastTap = now
            tapJob?.cancel()
            tapJob = scope.launch {
                delay(260)
                if (vp.panelOpen) vp.closePanels() else if (vp.ui) vp.hideUi() else vp.showUi()
            }
        }
    })
}

@UnstableApi
@Composable
private fun CueLayer(vp: Vp, x: PlayerExtras, size: IntSize) {
    if (x.learn || vp.subPick == "off") return
    val cues = vp.cuesAt(vp.pos)
    if (cues.isEmpty()) return
    val density = LocalDensity.current
    val ctx = androidx.compose.ui.platform.LocalContext.current
    // Phần hình phim thật trong khung (Vừa màn hình → có viền đen) → cỡ chữ và vị trí theo phần hình đó
    val H = size.height.toFloat(); val W = size.width.toFloat()
    val contain = vp.fit == "contain" && vp.videoW > 0 && vp.videoH > 0
    val ch = if (contain) minOf(H, W * vp.videoH / vp.videoW) else H
    val cw = if (contain) minOf(W, H * vp.videoW / vp.videoH) else W
    val vpad = (H - ch) / 2
    val fxRe = Regex("""<c\.fx-([a-z]+)((?:\.[a-z]+)*)>([\s\S]*?)</c>""", RegexOption.IGNORE_CASE)
    val fx = cues.mapNotNull { c -> fxRe.find(c.t)?.let { m -> Triple(m.groupValues[1].lowercase(), m.groupValues[2].split(".").firstOrNull { it in listOf("top", "mid", "bot") } ?: "bot", m.groupValues[3].replace(Regex("<[^>]+>"), "").trim()) } }
    val lines = cues.filter { fxRe.find(it.t) == null }.map { it.t.replace(Regex("<[^>]+>"), "").trim() }.filter { it.isNotEmpty() }
    // Cỡ chữ: 5,2% chiều cao hình × cỡ đã chọn (Tự động: khung nhỏ to hơn, hồ sơ trẻ em to hơn, câu dài thu nhỏ để không quá 2 dòng)
    val chDp = with(density) { ch.toDp().value }
    var k = when (vp.subSize) { "s" -> 0.8f; "m" -> 1f; "l" -> 1.25f; "xl" -> 1.55f; else -> 0f }
    if (k == 0f) {
        k = if (chDp < 240) 1.3f else if (chDp < 360) 1.15f else if (chDp < 560) 1.05f else 1f
        if (Net.library?.profiles?.firstOrNull { it.id == Net.api(ctx).profileId }?.kids == true) k *= 1.12f
        val longest = lines.flatMap { it.split("\n") }.maxOfOrNull { it.length } ?: 0
        if (longest > 0) {
            val px = maxOf(13f, chDp * 0.052f * k); val lineW = longest * px * 0.53f; val room = with(density) { cw.toDp().value } * 0.9f * 2
            if (lineW > room) k *= maxOf(0.78f, room / lineW)
        }
    }
    val fontSp = maxOf(13f, chDp * 0.052f * k)
    val raised = vp.ui && !vp.locked
    val bottomDp = with(density) { (vpad + ch * 0.07f).toDp() }.let { if (raised) maxOf(it, (chDp * 0.04f + 84).dp) else it }
    val family = when (vp.subFont) { "serif" -> FontFamily.Serif; "system" -> FontFamily.Default; else -> FontFamily.SansSerif }
    val color = if (vp.subStyle == "yellow") Color(0xFFFFE14D) else Color.White
    val weight = if (vp.subStyle == "box") FontWeight.SemiBold else FontWeight.Bold
    Box(Modifier.fillMaxSize()) {
        if (lines.isNotEmpty()) Column(Modifier.align(Alignment.BottomCenter).padding(bottom = bottomDp).fillMaxWidth(0.92f), horizontalAlignment = Alignment.CenterHorizontally) {
            for (l in lines.flatMap { it.split("\n") }) SubLine(l, fontSp, family, weight, color, vp.subStyle == "box")
        }
        for ((name, at, text) in fx) {
            val fs = maxOf(17f, chDp * 0.068f * (if (vp.subSize == "auto") 1f else k))
            val mod = when (at) {
                "top" -> Modifier.align(Alignment.TopCenter).padding(top = with(density) { (vpad + ch * 0.08f).toDp() })
                "mid" -> Modifier.align(Alignment.TopCenter).padding(top = with(density) { (vpad + ch * 0.45f).toDp() })
                else -> Modifier.align(Alignment.BottomCenter).padding(bottom = with(density) { (vpad + ch * 0.06f).toDp() }.let { if (raised) maxOf(it, (chDp * 0.03f + 84).dp) else it })
            }
            FxText(name, text, fs, mod)
        }
    }
}

@Composable
private fun SubLine(text: String, sp: Float, family: FontFamily, weight: FontWeight, color: Color, box: Boolean) {
    val base = TextStyle(fontSize = sp.sp, fontFamily = family, fontWeight = weight, lineHeight = (sp * 1.32f).sp, textAlign = TextAlign.Center, letterSpacing = (sp * 0.005f).sp)
    if (box) {
        Text(text, style = base.copy(color = color), modifier = Modifier.clip(RoundedCornerShape((sp * 0.2f).dp)).background(Color(0xB8000000)).padding(horizontal = (sp * 0.28f).dp, vertical = (sp * 0.04f).dp))
        return
    }
    // Chữ viền đen + bóng mờ (như text-shadow của web)
    Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(horizontal = (sp * 0.28f).dp)) {
        Text(text, style = base.copy(color = Color.Black, drawStyle = Stroke(width = sp * 0.16f), shadow = Shadow(Color(0xA6000000), androidx.compose.ui.geometry.Offset(0f, sp * 0.1f), sp * 0.3f)))
        Text(text, style = base.copy(color = color))
    }
}

@Composable
private fun FxText(name: String, text: String, sp: Float, mod: Modifier) {
    var shown by remember(text) { mutableStateOf(false) }
    LaunchedEffect(text) { shown = true }
    val s by animateFloatAsState(if (shown) 1f else 0.55f, tween(450), label = "fx")
    val a by animateFloatAsState(if (shown) 1f else 0f, tween(300), label = "fxa")
    val tint = when (name) { "omni" -> Color(0xFF9FF23A); "card" -> Color(0xFFFFD84D); "shout" -> Color(0xFFFF6A3D); else -> Color.White }
    val st = TextStyle(fontSize = sp.sp, fontWeight = FontWeight.Black, fontFamily = FontFamily.SansSerif, letterSpacing = (sp * 0.03f).sp, textAlign = TextAlign.Center)
    Box(mod.scale(s).alpha(a), contentAlignment = Alignment.Center) {
        Text(text.uppercase(), style = st.copy(color = Color.Black, drawStyle = Stroke(width = sp * 0.15f)))
        Text(text.uppercase(), style = st.copy(color = tint, shadow = Shadow(Color.Black, androidx.compose.ui.geometry.Offset(0f, sp * 0.07f), 0f)))
    }
}

@Composable
private fun GestureOsd(g: VpGesture, mod: Modifier) {
    if (g.side != null) {
        // Âm lượng (phải) / độ sáng (trái): thanh dọc mảnh có %
        Box(Modifier.fillMaxSize()) {
            Column(Modifier.align(if (g.side == "r") Alignment.CenterEnd else Alignment.CenterStart).padding(horizontal = 48.dp).clip(RoundedCornerShape(14.dp))
                .background(Color(0xA6000000)).padding(horizontal = 18.dp, vertical = 12.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("${Math.round((g.value ?: 0f) * 100)}%", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                Box(Modifier.width(6.dp).height(170.dp).clip(RoundedCornerShape(3.dp)).background(Color(0x40FFFFFF)), contentAlignment = Alignment.BottomCenter) {
                    Box(Modifier.fillMaxWidth().fillMaxHeight(g.value ?: 0f).clip(RoundedCornerShape(3.dp)).background(Color.White))
                }
                g.icon?.let { Icon(it, null, tint = Color.White, modifier = Modifier.size(26.dp)) }
            }
        }
        return
    }
    Text(g.text, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 21.sp, modifier = mod.clip(RoundedCornerShape(14.dp)).background(Color(0xA6000000)).padding(horizontal = 18.dp, vertical = 12.dp))
}

@Composable
private fun DblRipple(d: VpDbl, size: IntSize) {
    val density = LocalDensity.current
    val a by animateFloatAsState(0.06f, tween(750), label = "dbl")
    Box(Modifier.fillMaxSize()) {
        val w = with(density) { (size.width * 0.38f).toDp() }
        val shape = if (d.dir > 0) RoundedCornerShape(topStartPercent = 50, bottomStartPercent = 50) else RoundedCornerShape(topEndPercent = 50, bottomEndPercent = 50)
        Box(Modifier.align(if (d.dir > 0) Alignment.CenterEnd else Alignment.CenterStart).width(w).fillMaxHeight().clip(shape).background(Color.White.copy(alpha = maxOf(a, 0.1f))),
            contentAlignment = Alignment.Center) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(if (d.dir > 0) VpIcons.fwd else VpIcons.rew, null, tint = Color.White, modifier = Modifier.size(28.dp)); Spacer(Modifier.width(6.dp))
                Text(if (d.dir > 0) "+${d.n}" else "−${d.n}", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
            }
        }
    }
}

@UnstableApi
@Composable
private fun LockLayer(vp: Vp) {
    Box(Modifier.fillMaxSize().navigationBarsPadding().padding(bottom = 26.dp), contentAlignment = Alignment.BottomCenter) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Text("Đã khóa tương tác. Ấn lại vào biểu tượng nút khóa để mở khóa.", color = Color(0xFFDDDDDD), fontSize = 15.sp, textAlign = TextAlign.Center,
                style = TextStyle(shadow = Shadow(Color.Black, blurRadius = 3f)), modifier = Modifier.widthIn(max = 340.dp).alpha(if (vp.lockHint == 2) 1f else 0f))
            Box(Modifier.size(56.dp).alpha(if (vp.lockHint > 0) 1f else 0f).clip(CircleShape).background(Color.White)
                .clickable { if (vp.lockHint > 0) vp.unlock() else vp.showLockHint(false) }, contentAlignment = Alignment.Center) {
                Icon(VpIcons.lock, "Mở khoá", tint = Color(0xFF111111), modifier = Modifier.size(26.dp))
            }
        }
    }
}

@UnstableApi
@Composable
private fun UpNextCard(vp: Vp, act: PlayerActivity, u: VpUpNext, mod: Modifier) {
    Column(mod.width(340.dp).clip(RoundedCornerShape(6.dp)).background(Color(0xF2181818))) {
        AsyncImage(Net.api(act).abs(u.thumb), null, Modifier.fillMaxWidth().aspectRatio(16f / 9f).background(Color(0xFF333333)), contentScale = ContentScale.Crop)
        Column(Modifier.padding(start = 14.dp, end = 14.dp, top = 12.dp, bottom = 14.dp)) {
            Text(((if (u.show) "Tập tiếp theo" else "Phim tiếp theo") + (u.left?.let { " sau $it giây" } ?: "")).uppercase(), color = Color(0xFFA3A3A3), fontSize = 12.sp, letterSpacing = 0.6.sp)
            Text(u.label, color = Color.White, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(Modifier.clip(RoundedCornerShape(4.dp)).background(Color.White).clickable { vp.cancelUpNext(); act.openVideo(u.v.id) }.padding(horizontal = 12.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Icon(VpIcons.play, null, tint = Color.Black, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(4.dp)); Text("Phát ngay", color = Color.Black, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
                Text(if (u.atCredits) "Xem đoạn kết" else "Huỷ", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp,
                    modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(Color(0xB36D6D6E)).clickable { vp.cancelUpNext() }.padding(horizontal = 12.dp, vertical = 7.dp))
            }
        }
    }
}

@UnstableApi
@Composable
private fun EpisodeDrawer(vp: Vp, act: PlayerActivity, mod: Modifier) {
    val t = act.currentTitle() ?: return
    val cur = act.currentVideo()?.id
    val ls = rememberLazyListState()
    LaunchedEffect(Unit) { t.episodes.indexOfFirst { it.id == cur }.takeIf { it > 2 }?.let { ls.scrollToItem(it - 2) } }
    Column(mod.fillMaxHeight().widthIn(max = 360.dp).fillMaxWidth(0.88f).background(Color(0xF5101010)).border(1.dp, Color(0x1AFFFFFF)).systemBarsPadding()) {
        Row(Modifier.padding(start = 16.dp, end = 12.dp, top = 14.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(t.name, color = Color.White, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
            Text("${t.episodes.size} tập", color = Color(0xFFA3A3A3), fontSize = 13.sp); Spacer(Modifier.width(8.dp))
            VpIc(VpIcons.close, "Đóng", 36, 20) { vp.drawer = false }
        }
        HorizontalDivider(color = Color(0x14FFFFFF))
        LazyColumn(state = ls, contentPadding = PaddingValues(6.dp)) {
            itemsIndexed(t.episodes, key = { _, e -> e.id }) { _, e ->
                val now = e.id == cur
                val pr = Net.progress[e.id]
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(if (now) Color(0x24F5C518) else Color.Transparent)
                    .then(if (now) Modifier.border(1.dp, Color(0x80F5C518), RoundedCornerShape(8.dp)) else Modifier)
                    .clickable { vp.drawer = false; if (!now) act.openVideo(e.id) }.padding(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.width(112.dp).aspectRatio(16f / 9f).clip(RoundedCornerShape(4.dp)).background(Color(0xFF222222))) {
                        AsyncImage(Net.api(act).abs(e.thumb ?: t.backdrop), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                        pr?.let { LinearProgressIndicator(progress = { it.pct }, Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(3.dp), color = Red, trackColor = Color(0x55FFFFFF)) }
                    }
                    Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f)) {
                        Text("Tập ${e.episode ?: "?"}", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Text(e.title, color = Color(0xFFA3A3A3), fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }
}

@UnstableApi
@Composable
private fun VpMenu(vp: Vp, x: PlayerExtras, act: PlayerActivity, shortH: Boolean) {
    val chillx = Net.user?.chillx == true
    val v = act.currentVideo()
    @Composable fun item(icon: ImageVector, label: String, note: String? = null, value: String = "", cx: Boolean = false, click: () -> Unit) =
        Row(Modifier.fillMaxWidth().clickable(onClick = click).padding(horizontal = if (shortH) 22.dp else 24.dp, vertical = if (shortH) 11.dp else 14.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, null, tint = Color.White, modifier = Modifier.size(24.dp)); Spacer(Modifier.width(22.dp))
            Text(androidx.compose.ui.text.buildAnnotatedString {
                append(label)
                note?.let { pushStyle(androidx.compose.ui.text.SpanStyle(fontSize = 13.sp, color = Color(0xFFBBBBBB))); append(" $it"); pop() }
                append(value)
            }, color = Color.White, fontSize = 17.sp, modifier = Modifier.weight(1f, fill = false))
            if (cx && !chillx) { Spacer(Modifier.width(6.dp)); CxBadge() }
        }
    item(VpIcons.speed, "Tốc độ chơi video (${vp.speedLabel()})") { vp.speedSheet() }
    item(VpIcons.timer, "Hẹn giờ tắt", value = vp.sleepLabel) { vp.sleepSheet() }
    item(VpIcons.moon, "Chế độ đêm — nghe rõ lời thoại", value = if (act.nightOn) " · bật" else "") { vp.menu = false; act.toggleNight(); vp.flash(if (act.nightOn) "Chế độ đêm: bật — lời thoại rõ, tiếng ồn lớn nhỏ lại" else "Chế độ đêm: tắt") }
    item(VpIcons.spark, "Nâng cấp hình ảnh", "nét hơn, độ phân giải màn hình", vp.upInfo) { vp.upSheet() }
    item(VpIcons.gesture, "Tùy chỉnh các cử chỉ") { vp.menu = false; vp.dialog = "gestures" }
    item(VpIcons.link, "Chia sẻ đúng thời điểm này") { vp.closePanels(); vp.share() }
    if (v?.subtitle != null || v?.aiSub != null) item(VpIcons.cc, "Phụ đề", value = " (${vp.subNames[vp.subPick]})") { vp.subsSheet() }
    item(VpIcons.users, if (x.party != null) "Phòng xem chung ${x.party}" else "Xem chung với bạn bè") { vp.closePanels(); x.createParty() }
    if (x.party != null) item(VpIcons.close, "Rời phòng xem chung") { vp.closePanels(); x.leave() }
    item(VpIcons.spark, "Nãy giờ có gì?", "AI tóm tắt", cx = true) {
        if (!chillx) { vp.closePanels(); vp.flash("“Nãy giờ có gì?” dành cho tài khoản ChillX — nâng cấp trong Tài khoản"); return@item }
        val items = mutableListOf("5" to "5 phút vừa qua", "10" to "10 phút vừa qua", "all" to "Từ đầu tới chỗ đang xem")
        act.prevEpisode()?.let { items += "prev" to "Tóm tắt tập trước (tập ${it.episode ?: "?"})" }
        vp.openSheet(VpSheet("Nãy giờ có gì? · AI tóm tắt, không spoil", items, "") { k -> x.runRecap(k) })
    }
    if (v?.aiSrc != null && v.aiLang != "vi") item(VpIcons.cc, if (x.learn) "Tắt chế độ học ngoại ngữ" else "Học ngoại ngữ qua phim", "song ngữ", cx = true) { vp.closePanels(); x.toggleLearn() }
    item(VpIcons.star, "Lưu khoảnh khắc này", cx = true) { vp.closePanels(); x.saveMoment() }
    if (act.currentTitle()?.isShow == true && Net.user?.admin == true) item(VpIcons.skip, "Đặt mốc hết phần mở đầu tại đây") { vp.closePanels(); vp.markIntro() }
}

@Composable
private fun CxBadge() = Text("ChillX", color = Color(0xFF1A1300), fontSize = 10.sp, fontWeight = FontWeight.Bold,
    modifier = Modifier.clip(RoundedCornerShape(6.dp)).background(androidx.compose.ui.graphics.Brush.horizontalGradient(listOf(Gold, Color(0xFFFFD85A)))).padding(horizontal = 6.dp, vertical = 1.dp))

@UnstableApi
@Composable
private fun SheetBody(vp: Vp, x: PlayerExtras, s: VpSheet, shortH: Boolean) {
    Text(s.title, color = Color(0x99FFFFFF), fontSize = 14.sp, modifier = Modifier.padding(start = 24.dp, end = 24.dp, top = 10.dp, bottom = 8.dp))
    for ((k, label) in s.items) {
        val on = k == s.current
        Row(Modifier.fillMaxWidth().clickable { s.onPick(k); if (vp.sheet === s) vp.closePanels() }.padding(horizontal = if (shortH) 22.dp else 24.dp, vertical = if (shortH) 11.dp else 14.dp),
            verticalAlignment = Alignment.CenterVertically) {
            if (on) Icon(VpIcons.check, null, tint = Color(0xFF6FDC8C), modifier = Modifier.size(24.dp)) else Spacer(Modifier.width(24.dp))
            Spacer(Modifier.width(22.dp))
            Text(label, color = if (on) Color(0xFF6FDC8C) else Color.White, fontSize = 17.sp)
        }
    }
    if (s.kind == "subs") SubsExtra(vp)
}

/** Trong bảng Phụ đề: cỡ chữ · phông · kiểu, lệch phụ đề, báo lỗi & chấm điểm bản dịch (như web) */
@UnstableApi
@Composable
private fun SubsExtra(vp: Vp) {
    Column(Modifier.fillMaxWidth().padding(top = 6.dp).padding(start = 12.dp, end = 12.dp, top = 10.dp, bottom = 4.dp)) {
        HorizontalDivider(color = Color(0x1AFFFFFF), modifier = Modifier.padding(bottom = 10.dp))
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Aa", color = Gold, fontFamily = FontFamily.Serif, fontSize = 18.sp, modifier = Modifier.padding(horizontal = 4.dp))
            LookSelect(Modifier.weight(1f), "Cỡ chữ", listOf("auto" to "Tự động", "s" to "Nhỏ", "m" to "Vừa", "l" to "Lớn", "xl" to "Rất lớn"), vp.subSize) { vp.setLook("subSize", it) }
            LookSelect(Modifier.weight(1f), "Phông chữ", listOf("film" to "Kiểu phim (Arial đậm)", "system" to "Mặc định của máy", "serif" to "Có chân (cổ điển)"), vp.subFont) { vp.setLook("subFont", it) }
            LookSelect(Modifier.weight(1f), "Kiểu chữ", listOf("outline" to "Chữ trắng viền đen", "box" to "Nền đen mờ", "yellow" to "Chữ vàng viền đen"), vp.subStyle) { vp.setLook("subStyle", it) }
        }
        Text(androidx.compose.ui.text.buildAnnotatedString {
            append("Lệch phụ đề "); pushStyle(androidx.compose.ui.text.SpanStyle(color = Color(0xFF888888), fontSize = 12.sp)); append("(chữ sớm hơn tiếng → +)"); pop()
        }, color = Color(0xFFCCCCCC), fontSize = 14.sp, modifier = Modifier.padding(top = 10.dp))
        Row(Modifier.padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            @Composable fun b(label: String, d: Double?) = Text(label, color = Color.White, fontSize = 14.sp, modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(Color(0x1AFFFFFF)).clickable { vp.shiftSub(d) }.padding(horizontal = 10.dp, vertical = 6.dp))
            b("−0,5", -0.5); b("−0,1", -0.1)
            val o = vp.subOff
            Text(if (o == 0.0) "0s" else "${if (o > 0) "+" else "−"}${"%.1f".format(kotlin.math.abs(o)).replace('.', ',')}s", color = Gold, fontSize = 14.sp, textAlign = TextAlign.Center, modifier = Modifier.widthIn(min = 52.dp))
            b("+0,1", 0.1); b("+0,5", 0.5); b("Về 0", null)
        }
        if (vp.subPick != "off") {
            HorizontalDivider(color = Color(0x14FFFFFF), modifier = Modifier.padding(top = 12.dp, bottom = 10.dp))
            @OptIn(ExperimentalLayoutApi::class)
            FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Báo lỗi câu đang hiện", color = Color(0xFFFFB4B8), fontSize = 14.sp, modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(Color(0x26E50914))
                    .border(1.dp, Color(0x73FF5A63), RoundedCornerShape(10.dp)).clickable { vp.openReport() }.padding(horizontal = 12.dp, vertical = 8.dp))
                val r = vp.rates?.optJSONObject(vp.subPick)
                val mine = r?.optInt("mine") ?: 0
                Row(Modifier.align(Alignment.CenterVertically), verticalAlignment = Alignment.CenterVertically) {
                    Text("Bản dịch:", color = Color(0xFFBBBBBB), fontSize = 13.sp)
                    for (n in 1..5) Icon(VpIcons.star, "$n sao", tint = if (n <= mine) Gold else Color(0xFF5D6264), modifier = Modifier.clickable { vp.rateSub(n) }.padding(2.dp).size(22.dp))
                    Text(if (r != null && r.optInt("n") > 0) "${r.optDouble("avg").toString().replace('.', ',')} sao · ${r.optInt("n")} phiếu" else "chưa ai chấm",
                        color = Color(0xFF888888), fontSize = 12.sp, modifier = Modifier.padding(start = 6.dp))
                }
            }
        }
    }
}

@Composable
private fun LookSelect(mod: Modifier, title: String, opts: List<Pair<String, String>>, cur: String, pick: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box(mod) {
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).border(1.dp, Color(0x33FFFFFF), RoundedCornerShape(8.dp)).background(Color(0x14FFFFFF))
            .clickable { open = true }.padding(start = 10.dp, end = 6.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(opts.firstOrNull { it.first == cur }?.second ?: title, color = Color.White, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
            Icon(VpIcons.down, null, tint = Color(0xFFAAAAAA), modifier = Modifier.size(16.dp))
        }
        DropdownMenu(open, { open = false }) {
            for ((k, l) in opts) DropdownMenuItem(text = { Text(l, color = if (k == cur) Color(0xFF6FDC8C) else Color.Unspecified) }, onClick = { open = false; pick(k) })
        }
    }
}

@Composable
private fun VpDialog(onDismiss: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Box(Modifier.fillMaxSize().background(Color(0x8C000000)).pointerInput(Unit) { detectTapGestures { onDismiss() } }.imePadding(), contentAlignment = Alignment.Center) {
        Column(Modifier.widthIn(max = 640.dp).fillMaxWidth().padding(20.dp).clip(RoundedCornerShape(28.dp)).background(DialogBg)
            .clickable(remember { MutableInteractionSource() }, null) {}.verticalScroll(rememberScrollState()).padding(start = 28.dp, end = 28.dp, top = 24.dp, bottom = 20.dp), content = content)
    }
}

@Composable
private fun OkButton(label: String, onClick: () -> Unit) = Text(label, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp,
    modifier = Modifier.clip(RoundedCornerShape(50)).background(OkGreen).clickable(onClick = onClick).padding(horizontal = 30.dp, vertical = 12.dp))

@UnstableApi
@Composable
private fun GesturesDialog(vp: Vp) {
    VpDialog({ vp.closePanels() }) {
        Text("Tùy chỉnh các cử chỉ", color = Color.White, fontSize = 23.sp, modifier = Modifier.padding(bottom = 14.dp))
        for ((k, l, on) in listOf(Triple("h", "Vuốt ngang để tua nhanh", vp.gH), Triple("v", "Vuốt dọc để điều chỉnh âm lượng & ánh sáng", vp.gV), Triple("hold", "Nhấn giữ để phát nhanh 2x", vp.gHold)))
            Row(Modifier.fillMaxWidth().clickable { vp.setGesture(k, !on) }.padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(l, color = Color.White, fontSize = 17.sp, modifier = Modifier.weight(1f))
                Switch(on, { vp.setGesture(k, it) }, colors = SwitchDefaults.colors(checkedTrackColor = OkGreen, checkedThumbColor = Color(0xFF0C3D1B), uncheckedTrackColor = Color(0xFF5D6264), uncheckedThumbColor = Color(0xFFC6CACB), uncheckedBorderColor = Color.Transparent))
            }
        Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.End) { OkButton("OK") { vp.closePanels() } }
    }
}

@UnstableApi
@Composable
private fun ReportDialog(vp: Vp) {
    val cues = vp.subs[vp.subPick].orEmpty()
    val c = cues.getOrNull(vp.reportIdx) ?: return
    val txt = c.t.replace(Regex("<[^>]+>"), "")
    var kind by remember { mutableStateOf("meaning") }
    var fix by remember(vp.reportIdx) { mutableStateOf(txt) }
    var note by remember { mutableStateOf("") }
    VpDialog({ vp.closeReport() }) {
        Text("Báo lỗi bản dịch", color = Color.White, fontSize = 23.sp, modifier = Modifier.padding(bottom = 10.dp))
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Color(0x0FFFFFFF)).padding(10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            @Composable fun step(label: String, d: Int, en: Boolean) = Box(Modifier.size(34.dp).alpha(if (en) 1f else 0.3f).clip(CircleShape).background(Color(0x1AFFFFFF))
                .clickable(enabled = en) { vp.reportIdx += d }, contentAlignment = Alignment.Center) { Text(label, color = Color.White, fontSize = 20.sp) }
            step("‹", -1, vp.reportIdx > 0)
            Column(Modifier.weight(1f)) {
                Text(fmtTime(c.s), color = Gold, fontSize = 13.sp)
                Text("“$txt”", color = Color.White, fontWeight = FontWeight.SemiBold)
            }
            step("›", 1, vp.reportIdx < cues.size - 1)
        }
        @OptIn(ExperimentalLayoutApi::class)
        FlowRow(Modifier.padding(vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            for ((k, l) in listOf("meaning" to "Sai nghĩa", "spelling" to "Chính tả / ngữ pháp", "name" to "Tên, xưng hô", "timing" to "Lệch giờ", "missing" to "Thiếu câu", "other" to "Khác"))
                Row(Modifier.clip(RoundedCornerShape(8.dp)).clickable { kind = k }.padding(end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    RadioButton(kind == k, { kind = k }, colors = RadioButtonDefaults.colors(selectedColor = OkGreen)); Text(l, color = Color.White, fontSize = 14.sp)
                }
        }
        Text("Nên dịch / sửa thành", color = Color(0xFFCCCCCC), fontSize = 14.sp)
        OutlinedTextField(fix, { fix = it }, minLines = 2, modifier = Modifier.fillMaxWidth().padding(top = 4.dp, bottom = 10.dp))
        Text(androidx.compose.ui.text.buildAnnotatedString { append("Ghi chú "); pushStyle(androidx.compose.ui.text.SpanStyle(color = Color(0xFF888888), fontSize = 12.sp)); append("(không bắt buộc)"); pop() },
            color = Color(0xFFCCCCCC), fontSize = 14.sp)
        OutlinedTextField(note, { if (it.length <= 300) note = it }, singleLine = true, placeholder = { Text("vd: nhân vật đang nói đùa, không phải mắng", fontSize = 13.sp) },
            modifier = Modifier.fillMaxWidth().padding(top = 4.dp))
        Row(Modifier.fillMaxWidth().padding(top = 14.dp), horizontalArrangement = Arrangement.End, verticalAlignment = Alignment.CenterVertically) {
            Text("Huỷ", color = Color.White, fontSize = 16.sp, modifier = Modifier.clip(RoundedCornerShape(50)).clickable { vp.closeReport() }.padding(horizontal = 20.dp, vertical = 12.dp))
            Spacer(Modifier.width(8.dp))
            OkButton("Gửi báo lỗi") { vp.sendReport(kind, fix, note) }
        }
    }
}

@Composable
fun NetBanner(n: Notice, mod: Modifier, retry: () -> Unit, low: () -> Unit, close: () -> Unit) {
    // Màu theo loại: vàng = mạng chậm, đỏ = lỗi, xám = mất mạng
    val tint = when (n.kind) { "error" -> Color(0xFFFF6B6B); "offline" -> Color(0xFFB0B0B0); else -> Gold }
    Row(mod.padding(top = 64.dp, start = 16.dp, end = 16.dp).widthIn(max = 560.dp).clip(RoundedCornerShape(12.dp)).background(Color(0xE6141414))
        .border(1.dp, tint.copy(alpha = 0.35f), RoundedCornerShape(12.dp))
        .padding(start = 14.dp, end = 8.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(VpIcons.info, null, tint = tint, modifier = Modifier.size(22.dp))
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f, fill = false)) {
            Text(n.title, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            if (n.sub.isNotEmpty()) Text(n.sub, color = Color(0xFFBBBBBB), fontSize = 12.sp)
        }
        Spacer(Modifier.width(10.dp))
        val pill = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color(0xFF111111))
        val ghost = ButtonDefaults.buttonColors(containerColor = Color(0x33FFFFFF), contentColor = Color.White)
        if (n.low) { Button(onClick = low, colors = ghost, contentPadding = PaddingValues(horizontal = 12.dp)) { Text("Xem bản thường") }; Spacer(Modifier.width(6.dp)) }
        if (n.retry) Button(onClick = retry, colors = pill, contentPadding = PaddingValues(horizontal = 12.dp)) { Text("Thử lại", fontWeight = FontWeight.Bold) }
        if (n.close) { Spacer(Modifier.width(6.dp)); Button(onClick = close, colors = if (n.retry) ghost else pill, contentPadding = PaddingValues(horizontal = 12.dp)) { Text("Đóng") } }
    }
}
