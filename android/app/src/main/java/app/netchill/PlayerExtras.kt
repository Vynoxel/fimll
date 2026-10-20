package app.netchill

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.media3.common.util.UnstableApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

data class Cue(val s: Double, val e: Double, val t: String)
/** Câu phụ đề vừa hiện trên màn (để báo lỗi đúng câu): track "sub" = phụ đề Việt, "ai" = phụ đề AI */
data class SeenCue(val s: Double, val e: Double?, val t: String, val track: String)
val SUB_REPORT_KINDS = listOf("meaning" to "Sai nghĩa", "spelling" to "Chính tả", "name" to "Tên riêng", "timing" to "Lệch thời gian", "missing" to "Thiếu câu", "other" to "Khác")

/** keepTags: giữ thẻ hiệu ứng (<c.fx-…>) để lưu lại không mất hiệu ứng */
fun parseVtt(text: String, keepTags: Boolean = false): List<Cue> {
    val sec = { x: String -> val p = x.trim().split(" ")[0].replace(',', '.').split(':').map { it.toDoubleOrNull() ?: 0.0 }; if (p.size == 3) p[0] * 3600 + p[1] * 60 + p[2] else p[0] * 60 + p.getOrElse(1) { 0.0 } }
    return text.replace("\r", "").split(Regex("\n\n+")).mapNotNull { b ->
        val lines = b.split("\n"); val k = lines.indexOfFirst { "-->" in it }
        if (k < 0) return@mapNotNull null
        val (a, z) = lines[k].split("-->")
        val t = lines.drop(k + 1).joinToString(" ").let { if (keepTags) it else it.replace(Regex("<[^>]+>"), "") }.trim()
        if (t.isEmpty()) null else Cue(sec(a), sec(z), t)
    }.sortedBy { it.s }
}

/**
 * Tính năng thêm của trình phát (giống bản web): Chất lượng 4K, "Nãy giờ có gì?", Lưu khoảnh khắc,
 * Học ngoại ngữ (song ngữ + tra từ điển), Xem chung (đồng bộ với cả người xem trên web).
 */
@UnstableApi
class PlayerExtras(private val act: PlayerActivity) {
    private val api get() = Net.api(act)
    private val chillx get() = Net.user?.chillx == true
    private val myName get() = Net.library?.profiles?.firstOrNull { it.id == api.profileId }?.name ?: Net.user?.name ?: ""
    var menu by mutableStateOf(false)
    /** Thông báo mạng yếu / mất mạng (tiêu đề to dòng phụ); null = ẩn */
    var net by mutableStateOf<Pair<String, String>?>(null)
    var hq by mutableStateOf(false)
    var recap by mutableStateOf<String?>(null)
    var recapBusy by mutableStateOf(false)
    // Học ngoại ngữ
    var learn by mutableStateOf(false)
    var src by mutableStateOf<List<Cue>>(emptyList())
    var vi by mutableStateOf<List<Cue>>(emptyList())
    var cur by mutableIntStateOf(-1)
    var dict by mutableStateOf<JSONObject?>(null)
    var dictBusy by mutableStateOf(false)
    // Xem chung
    var party by mutableStateOf<String?>(null)
    var partyOpen by mutableStateOf(false)
    var msgs by mutableStateOf<List<JSONObject>>(emptyList())
    var members by mutableStateOf<List<JSONObject>>(emptyList())
    // Báo lỗi / chấm điểm phụ đề
    var recentCues by mutableStateOf<List<SeenCue>>(emptyList())
    var reportOpen by mutableStateOf(false)
    var rateOpen by mutableStateOf(false)
    var rates by mutableStateOf<JSONObject?>(null)
    private var resumeAfter = false
    /** Đang mở hộp nhập chữ → phím cách / phím điều hướng để cho ô nhập, không điều khiển phim */
    val modal get() = reportOpen || rateOpen || (party != null && partyOpen)
    private var since = 0L
    private var seq = 0L
    private var applyingUntil = 0L

    private fun toast(t: String?) = Toast.makeText(act, t ?: "Lỗi", Toast.LENGTH_SHORT).show()
    private val v get() = act.currentVideo()

    fun onVideoChanged() { recentCues = emptyList(); rates = null; hq = false; learn = false; src = emptyList(); vi = emptyList(); cur = -1; dict = null; if (party != null) pushState() }

    // ---------- Chất lượng ----------
    fun toggleQuality() {
        val video = v ?: return
        if (video.hqId == null) return toast("Phim này chỉ có một chất lượng")
        if (!chillx) return toast("Bản ${if ((video.hqRes ?: 2160) >= 2000) "4K" else "chất lượng cao"} dành cho tài khoản ChillX")
        hq = !hq
        act.scope().launch {
            runCatching { api.play(if (hq) video.hqId else video.id) }
                .onSuccess { act.switchSource(it.getString("url"), it.optString("type")); toast(if (hq) "Chất lượng cao" else "Chất lượng thường") }
                .onFailure { hq = !hq; toast(it.message) }
        }
    }

    // ---------- Nãy giờ có gì? (ChillX) ----------
    fun runRecap(kind: String) {
        val video = v ?: return
        if (!chillx) return toast("“Nãy giờ có gì?” dành cho tài khoản ChillX")
        act.player?.pause()
        recapBusy = true; recap = ""
        act.scope().launch {
            runCatching { JSONObject(api.post("/api/account/ai/recap", JSONObject().put("id", video.id).put("at", (act.player?.currentPosition ?: 0) / 1000).put("kind", kind))) }
                .onSuccess { recap = it.optString("text") }.onFailure { recap = "⚠ " + (it.message ?: "Lỗi") }
            recapBusy = false
        }
    }

    // ---------- Lưu khoảnh khắc (đồng bộ với web) ----------
    fun saveMoment() {
        val video = v ?: return
        if (!chillx) return toast("Lưu khoảnh khắc là tính năng ChillX")
        val pid = api.profileId ?: return
        val t = ((act.player?.currentPosition ?: 0) / 1000).toInt()
        val key = "u-${video.id}"
        val old = Net.marks.optJSONObject(key)?.optJSONArray("list") ?: JSONArray()
        val list = JSONArray().apply { for (i in 0 until old.length()) put(old.get(i)); put(JSONObject().put("t", t).put("at", System.currentTimeMillis())) }
        val entry = JSONObject().put("list", list).put("updated", System.currentTimeMillis())
        Net.marks.put(key, entry)
        act.scope().launch { runCatching { api.putState(pid, "marks", JSONObject().put(key, entry)) } }
        toast("Đã lưu khoảnh khắc ${fmtTime(t.toDouble())}")
    }

    // ---------- Học ngoại ngữ ----------
    fun toggleLearn() {
        val video = v ?: return
        if (learn) { learn = false; act.setSubtitlesHidden(false); return }
        if (!chillx) return toast("Học ngoại ngữ qua phim là tính năng ChillX")
        if (video.aiSrc == null || video.aiSub == null) return toast("Phim này chưa có lời gốc để học")
        act.scope().launch {
            runCatching {
                val get = { u: String -> api.http.newCall(okhttp3.Request.Builder().url(api.abs(u)!!).build()).execute().use { it.body!!.string() } }
                val a = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { get(video.aiSrc) }
                val b = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { get(video.aiSub) }
                src = parseVtt(a); vi = parseVtt(b)
            }.onSuccess { learn = true; act.setSubtitlesHidden(true); toast("Chế độ học: chạm vào từ để tra từ điển") }.onFailure { toast(it.message) }
        }
    }
    fun viFor(c: Cue): String = vi.maxByOrNull { (minOf(it.e, c.e) - maxOf(it.s, c.s)) }?.takeIf { minOf(it.e, c.e) > maxOf(it.s, c.s) }?.t ?: ""
    fun playCue(i: Int) { src.getOrNull(i)?.let { act.player?.seekTo(((it.s - 0.15).coerceAtLeast(0.0) * 1000).toLong()); act.player?.play(); cur = i } }
    fun lookUp(word: String) {
        val video = v ?: return
        act.player?.pause()
        dictBusy = true; dict = JSONObject().put("word", word)
        act.scope().launch {
            runCatching { JSONObject(api.post("/api/account/dict", JSONObject().put("word", word).put("lang", video.aiLang ?: "en").put("sentence", src.getOrNull(cur)?.t ?: ""))) }
                .onSuccess { dict = it }.onFailure { dict = JSONObject().put("word", word).put("error", it.message) }
            dictBusy = false
        }
    }
    fun saveWord() {
        val d = dict ?: return
        val c = src.getOrNull(cur)
        act.scope().launch {
            runCatching { api.post("/api/account/vocab", JSONObject().put("word", d.optString("word")).put("lang", d.optString("lang", "en")).put("context", d.optJSONObject("context"))
                .put("sentence", c?.t).put("video", v?.id).put("t", c?.s)) }.onSuccess { toast("Đã lưu “${d.optString("word")}” vào sổ tay") }.onFailure { toast(it.message) }
        }
    }
    fun savePhrase() {
        val c = src.getOrNull(cur) ?: return
        act.scope().launch {
            runCatching { api.post("/api/account/phrases", JSONObject().put("video", v?.id).put("t", c.s).put("e", c.e).put("src", c.t).put("vi", viFor(c)).put("lang", v?.aiLang)) }
                .onSuccess { toast("Đã lưu câu vào sổ tay ⭐") }.onFailure { toast(it.message) }
        }
    }

    // ---------- Báo lỗi & chấm điểm phụ đề ----------
    fun onCues(text: String, pos: Double, track: String) {
        val last = recentCues.lastOrNull()
        if (text.isEmpty()) { if (last != null && last.e == null) recentCues = recentCues.dropLast(1) + last.copy(e = pos); return }
        if (last?.t == text) return
        recentCues = (recentCues.map { if (it.e == null) it.copy(e = pos) else it } + SeenCue(pos, null, text, track)).takeLast(6)
    }
    private fun pauseForDialog() { resumeAfter = act.player?.isPlaying == true; act.player?.pause() }
    fun closeDialog() { reportOpen = false; rateOpen = false; if (resumeAfter) act.player?.play(); resumeAfter = false }
    fun openReport() {
        if (v?.subtitle == null && v?.aiSub == null) return toast("Phim này chưa có phụ đề")
        pauseForDialog(); reportOpen = true
    }
    fun sendReport(c: SeenCue?, kind: String, fix: String, note: String) {
        val video = v ?: return
        val t = c?.s ?: ((act.player?.currentPosition ?: 0) / 1000.0)
        val body = JSONObject().put("video", video.id).put("track", c?.track ?: if (video.subtitle == null) "ai" else "sub").put("t", t).put("kind", kind)
            .put("text", c?.t ?: "").put("fix", fix.trim()).put("note", note.trim())
        c?.e?.let { body.put("e", it) }
        act.scope().launch {
            runCatching { api.post("/api/account/subreport", body) }
                .onSuccess { toast("Đã gửi báo lỗi — cảm ơn bạn!"); closeDialog() }.onFailure { toast(it.message) }
        }
    }
    fun openRate() {
        val video = v ?: return
        if (video.subtitle == null && video.aiSub == null) return toast("Phim này chưa có phụ đề")
        pauseForDialog(); rateOpen = true
        act.scope().launch { runCatching { api.getObj("/api/account/subrate?video=${video.id}") }.onSuccess { rates = it }.onFailure { rates = JSONObject() } }
    }
    fun rate(track: String, stars: Int) {
        val video = v ?: return
        act.scope().launch {
            runCatching { JSONObject(api.post("/api/account/subrate", JSONObject().put("video", video.id).put("track", track).put("stars", stars))) }
                .onSuccess { rates = it; toast("Đã chấm $stars★ — cảm ơn bạn!") }.onFailure { toast(it.message) }
        }
    }

    // ---------- Xem chung ----------
    fun createParty() {
        val video = v ?: return
        if (party != null) { partyOpen = true; return }
        act.scope().launch {
            runCatching { JSONObject(api.post("/api/account/party", JSONObject().put("video", video.id).put("pos", (act.player?.currentPosition ?: 0) / 1000.0)
                .put("playing", act.player?.isPlaying == true).put("name", myName))) }.onSuccess { r ->
                join(r.getString("code"))
                val url = "${api.server}/#/party/${r.getString("code")}"
                act.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain")
                    .putExtra(Intent.EXTRA_TEXT, "Vào xem chung với mình trên Net & Chill nhé! Mã phòng ${r.getString("code")}: $url"), "Mời bạn bè"))
            }.onFailure { toast(it.message) }
        }
    }
    fun join(code: String) { party = code; partyOpen = true; since = 0; seq = 0 }
    fun leave() {
        val code = party ?: return
        party = null; partyOpen = false
        act.scope().launch { runCatching { api.post("/api/account/party/$code/leave", JSONObject().put("name", myName)) } }
    }
    /** Người xem tự phát / dừng / tua / đổi tập → báo cả phòng */
    fun pushState() {
        val code = party ?: return
        if (System.currentTimeMillis() < applyingUntil) return
        val p = act.player ?: return
        act.scope().launch {
            runCatching { JSONObject(api.post("/api/account/party/$code/state", JSONObject().put("video", v?.id).put("playing", p.isPlaying || p.playWhenReady)
                .put("pos", p.currentPosition / 1000.0).put("rate", p.playbackParameters.speed).put("name", myName))) }.onSuccess { seq = it.optLong("seq", seq) }
        }
    }
    suspend fun poll() {
        val code = party ?: return
        val r = runCatching { api.getObj("/api/account/party/$code?since=$since&name=" + Uri.encode(myName)) }.getOrElse {
            if (it is ApiError && it.status == 404) { toast(it.message); party = null; partyOpen = false }
            return
        }
        members = r.optJSONArray("members")?.let { a -> (0 until a.length()).map { a.getJSONObject(it) } } ?: emptyList()
        val add = r.optJSONArray("msgs")?.let { a -> (0 until a.length()).map { a.getJSONObject(it) } } ?: emptyList()
        if (add.isNotEmpty()) {
            msgs = (msgs + add).takeLast(80); since = add.last().optLong("id")
            add.filter { it.optString("kind") == "react" && !it.optBoolean("me") }.forEach { act.flashText(it.optString("text") + " " + it.optString("name")) }
        }
        val st = r.optJSONObject("state") ?: return
        if (st.optLong("seq") <= seq) return
        seq = st.optLong("seq")
        if (st.optString("by") == myName) return
        // Áp trạng thái của người khác: đổi tập, tua (lệch > 2 giây), phát / dừng
        applyingUntil = System.currentTimeMillis() + 1500
        val video = r.optString("video")
        val elapsed = if (st.optBoolean("playing")) (r.optLong("now") - st.optLong("at")) / 1000.0 * st.optDouble("rate", 1.0) else 0.0
        val pos = st.optDouble("pos") + elapsed
        if (video.isNotEmpty() && video != v?.id) { act.loadVideo(video, pos); return }
        val p = act.player ?: return
        if (kotlin.math.abs(p.currentPosition / 1000.0 - pos) > 2) p.seekTo((pos * 1000).toLong())
        if (st.optBoolean("playing")) p.play() else p.pause()
        act.flashText("${st.optString("by")} ${if (st.optBoolean("playing")) "▶" else "⏸"}")
    }
    fun send(text: String, kind: String = "chat") {
        val code = party ?: return
        act.scope().launch { runCatching { api.post("/api/account/party/$code/msg", JSONObject().put("text", text).put("kind", kind).put("name", myName)) }.onFailure { toast(it.message) }; poll() }
    }
}

@UnstableApi
@Composable
fun PlayerOverlay(x: PlayerExtras, act: PlayerActivity) {
    // Đồng bộ câu đang nói (chế độ học) và phòng xem chung
    LaunchedEffect(x.learn) {
        while (x.learn) {
            val t = (act.player?.currentPosition ?: 0) / 1000.0
            val i = x.src.indexOfLast { it.s <= t + 0.05 }.takeIf { it >= 0 && t <= x.src[it].e + 1.5 } ?: -1
            if (i != x.cur && i >= 0) x.cur = i
            delay(150)
        }
    }
    LaunchedEffect(x.party) { while (x.party != null) { x.poll(); delay(1500) } }
    val pill = Modifier.clip(RoundedCornerShape(20.dp)).background(Color(0xCC141414))
    Box(Modifier.fillMaxSize()) {
        x.net?.let { (title, sub) ->
            Row(Modifier.align(Alignment.TopCenter).padding(top = 64.dp, start = 16.dp, end = 16.dp).widthIn(max = 520.dp)
                .clip(RoundedCornerShape(12.dp)).background(Color(0xE6141414)).padding(start = 14.dp, end = 8.dp, top = 8.dp, bottom = 8.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Text("ⓘ", color = Gold, fontSize = 20.sp)
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f, fill = false)) {
                    Text(title, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    Text(sub, color = Color(0xFFBBBBBB), fontSize = 12.sp)
                }
                Spacer(Modifier.width(10.dp))
                Button(onClick = { act.reconnect() }, colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color(0xFF111111)),
                    contentPadding = PaddingValues(horizontal = 12.dp)) { Text("Thử lại", fontWeight = FontWeight.Bold) }
            }
        }
        // Nút ⋯ (góc trên phải, cạnh khoá / hẹn giờ) do Activity vẽ; ở đây là bảng chọn
        if (x.menu) Column(Modifier.align(Alignment.TopEnd).padding(top = 52.dp, end = 12.dp).width(280.dp).clip(RoundedCornerShape(14.dp)).background(Color(0xF01E1E20)).padding(6.dp)) {
            @Composable fun item(label: String, cx: Boolean = false, click: () -> Unit) = Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).clickable { x.menu = false; click() }.padding(12.dp)) {
                Text(label, color = Color.White, modifier = Modifier.weight(1f)); if (cx && Net.user?.chillx != true) Text("ChillX", color = Gold, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            }
            val v = act.currentVideo()
            if (v?.hqId != null) item(if (x.hq) "Chất lượng: cao ✓ (chuyển về thường)" else "Chất lượng cao ${if ((v.hqRes ?: 2160) >= 2000) "4K" else "${v.hqRes}p"}", true) { x.toggleQuality() }
            item(if (act.nightOn) "Chế độ đêm (nghe rõ lời thoại) ✓" else "Chế độ đêm — nghe rõ lời thoại") { act.toggleNight() }
            item("Nãy giờ có gì? — 5 phút qua", true) { x.runRecap("5") }
            item("Nãy giờ có gì? — từ đầu tới đây", true) { x.runRecap("all") }
            if (v?.series != null) item("Tóm tắt tập trước", true) { x.runRecap("prev") }
            item("Lưu khoảnh khắc này", true) { x.saveMoment() }
            if (v?.aiSrc != null && v.aiLang != "vi") item(if (x.learn) "Tắt chế độ học ngoại ngữ" else "Học ngoại ngữ qua phim (song ngữ)", true) { x.toggleLearn() }
            item(if (x.party != null) "Phòng xem chung ${x.party}" else "Xem chung với bạn bè", false) { x.createParty() }
            if (x.party != null) item("Rời phòng xem chung") { x.leave() }
            if (v?.subtitle != null || v?.aiSub != null) {
                item("Báo lỗi phụ đề") { x.openReport() }
                item("Chấm điểm phụ đề ★") { x.openRate() }
            }
            item(if (act.sharpOn) "Làm nét hình ảnh ✓" else "Làm nét hình ảnh (nâng cấp video mờ)") { act.toggleSharp() }
        }
        if (x.reportOpen) ReportCard(x)
        if (x.rateOpen) RateCard(x, act)
        // "Nãy giờ có gì?"
        x.recap?.let { text ->
            Box(Modifier.fillMaxSize().background(Color(0x99000000)).clickable { x.recap = null }, contentAlignment = Alignment.Center) {
                Column(Modifier.widthIn(max = 520.dp).padding(24.dp).clip(RoundedCornerShape(18.dp)).background(Color(0xFF1E1C17)).clickable(enabled = false) {}.padding(18.dp)) {
                    Text("✦ Nãy giờ có gì?", color = Gold, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    if (x.recapBusy) Row(Modifier.padding(vertical = 16.dp), verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(Modifier.size(20.dp), color = Gold, strokeWidth = 2.dp); Text("  AI đang xem lại lời thoại…", color = Color.LightGray) }
                    else Text(text, color = Color(0xFFEEEEEE), fontSize = 15.sp, lineHeight = 22.sp, modifier = Modifier.heightIn(max = 300.dp).verticalScroll(rememberScrollState()).padding(vertical = 10.dp))
                    Text("Tóm tắt bằng AI từ lời thoại — có thể chưa chính xác hoàn toàn.", color = Color.Gray, fontSize = 11.sp)
                    Row(Modifier.padding(top = 10.dp)) { Button(onClick = { x.recap = null; act.player?.play() }, colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color.Black)) { Text("▶ Xem tiếp") } }
                }
            }
        }
        // Học ngoại ngữ: lời gốc (chạm từng từ để tra) + tiếng Việt + nút học từng câu
        if (x.learn) Column(Modifier.align(Alignment.BottomCenter).padding(bottom = 92.dp, start = 16.dp, end = 16.dp).widthIn(max = 760.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            x.dict?.let { d -> DictCard(x, d) }
            x.src.getOrNull(x.cur)?.let { c ->
                @OptIn(ExperimentalLayoutApi::class)
                FlowRow(Modifier.clip(RoundedCornerShape(8.dp)).background(Color(0xAA000000)).padding(horizontal = 10.dp, vertical = 4.dp), horizontalArrangement = Arrangement.Center) {
                    for (w in Regex("""\S+""").findAll(c.t).map { it.value }) {
                        val clean = w.trim { !it.isLetterOrDigit() && it != '\'' }
                        Text("$w ", color = Color(0xFFFFD85A), fontSize = 20.sp, fontWeight = FontWeight.Bold,
                            modifier = if (clean.isNotEmpty()) Modifier.clickable { x.lookUp(clean) } else Modifier)
                    }
                }
                Text(x.viFor(c), color = Color.White, fontSize = 16.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 4.dp).clip(RoundedCornerShape(8.dp)).background(Color(0xAA000000)).padding(horizontal = 10.dp, vertical = 3.dp))
            }
            Row(pill.padding(top = 4.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                for ((label, f) in listOf<Pair<String, () -> Unit>>("⏮ Câu trước" to { x.playCue((x.cur - 1).coerceAtLeast(0)) }, "↻ Nghe lại" to { x.playCue(x.cur) },
                    "⏭ Câu sau" to { x.playCue(x.cur + 1) }, "★ Lưu câu" to { x.savePhrase() }, "✕" to { x.toggleLearn() }))
                    TextButton(onClick = f) { Text(label, color = Color.White, fontSize = 13.sp) }
            }
        }
        // Xem chung: nút phòng + bảng chat
        x.party?.let { code ->
            if (!x.partyOpen) Text("💬 Phòng $code · ${x.members.size}", color = Color.White, modifier = Modifier.align(Alignment.CenterEnd).padding(end = 8.dp).then(pill).clickable { x.partyOpen = true }.padding(horizontal = 12.dp, vertical = 8.dp))
            else Column(Modifier.align(Alignment.CenterEnd).padding(8.dp).width(290.dp).fillMaxHeight(0.8f).clip(RoundedCornerShape(14.dp)).background(Color(0xEE141414)).padding(10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Phòng $code", color = Gold, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                    Text("—", color = Color.White, modifier = Modifier.clickable { x.partyOpen = false }.padding(6.dp))
                }
                Text(x.members.joinToString(", ") { it.optString("name") + if (it.optBoolean("host")) " (chủ)" else "" }, color = Color.Gray, fontSize = 11.sp)
                val ls = rememberLazyListState()
                LaunchedEffect(x.msgs.size) { if (x.msgs.isNotEmpty()) ls.animateScrollToItem(x.msgs.size - 1) }
                LazyColumn(Modifier.weight(1f).padding(vertical = 6.dp), state = ls) {
                    items(x.msgs) { m ->
                        Text(when (m.optString("kind")) { "sys" -> "· ${m.optString("text")}"; else -> "${m.optString("name")}: ${m.optString("text")}" },
                            color = if (m.optString("kind") == "sys") Color.Gray else Color.White, fontSize = 13.sp, modifier = Modifier.padding(vertical = 2.dp))
                    }
                }
                Row { for (e in listOf("😂", "❤️", "😮", "😢", "👏", "🔥")) Text(e, fontSize = 20.sp, modifier = Modifier.clickable { x.send(e, "react") }.padding(4.dp)) }
                var text by remember { mutableStateOf("") }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(text, { text = it }, placeholder = { Text("Nhắn…", fontSize = 13.sp) }, singleLine = true, modifier = Modifier.weight(1f))
                    TextButton(onClick = { if (text.isNotBlank()) { x.send(text.trim()); text = "" } }) { Text("Gửi") }
                }
            }
        }
    }
}

@UnstableApi
@Composable
private fun DictCard(x: PlayerExtras, d: JSONObject) {
    Column(Modifier.padding(bottom = 8.dp).fillMaxWidth().heightIn(max = 260.dp).clip(RoundedCornerShape(14.dp)).background(Color(0xF21E1C17)).verticalScroll(rememberScrollState()).padding(14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(d.optString("word"), color = Color(0xFFFFD85A), fontSize = 22.sp, fontWeight = FontWeight.Bold)
            d.optString("level").takeIf { it.isNotEmpty() }?.let { Text("  $it", color = Gold, fontWeight = FontWeight.Bold) }
            Spacer(Modifier.weight(1f))
            Text("✕", color = Color.White, modifier = Modifier.clickable { x.dict = null }.padding(6.dp))
        }
        if (x.dictBusy) { CircularProgressIndicator(Modifier.size(20.dp), color = Gold, strokeWidth = 2.dp); return@Column }
        d.optString("error").takeIf { it.isNotEmpty() }?.let { Text(it, color = Color(0xFFFF8A80)); return@Column }
        val ipa = d.optJSONObject("ipa")
        listOfNotNull(ipa?.optString("uk")?.takeIf { it.isNotEmpty() }?.let { "🇬🇧 $it" }, ipa?.optString("us")?.takeIf { it.isNotEmpty() && it != ipa.optString("uk") }?.let { "🇺🇸 $it" },
            d.optString("reading").takeIf { it.isNotEmpty() }).joinToString("   ").takeIf { it.isNotEmpty() }?.let { Text(it, color = Color.LightGray, fontSize = 13.sp) }
        d.optJSONObject("context")?.optString("vi")?.takeIf { it.isNotEmpty() }?.let { Text("Trong câu này: $it", color = Color.White, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 6.dp)) }
        val senses = d.optJSONArray("senses") ?: JSONArray()
        for (i in 0 until senses.length()) senses.getJSONObject(i).let { s ->
            Text("${i + 1}. ${s.optString("pos")} — ${s.optString("vi")}", color = Color(0xFFDDDDDD), fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp))
            s.optString("ex").takeIf { it.isNotEmpty() }?.let { Text("   “$it” — ${s.optString("exVi")}", color = Color.Gray, fontSize = 12.sp) }
        }
        d.optJSONArray("collocations")?.takeIf { it.length() > 0 }?.let { a -> Text("Collocations: " + (0 until a.length()).joinToString(", ") { a.optString(it) }, color = Color.LightGray, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp)) }
        d.optJSONArray("synonyms")?.takeIf { it.length() > 0 }?.let { a -> Text("Đồng nghĩa: " + (0 until a.length()).joinToString(", ") { a.optString(it) }, color = Color.LightGray, fontSize = 12.sp) }
        d.optString("ielts").takeIf { it.isNotEmpty() }?.let { Text("IELTS: $it", color = Color.LightGray, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp)) }
        TextButton(onClick = { x.saveWord() }) { Text("★ Lưu từ vào sổ tay", color = Gold) }
    }
}

@UnstableApi
@Composable
private fun DialogBox(x: PlayerExtras, content: @Composable ColumnScope.() -> Unit) {
    Box(Modifier.fillMaxSize().background(Color(0x99000000)).clickable { x.closeDialog() }, contentAlignment = Alignment.Center) {
        Column(Modifier.widthIn(max = 560.dp).padding(16.dp).clip(RoundedCornerShape(18.dp)).background(Color(0xFF1E1E20)).clickable(enabled = false) {}
            .verticalScroll(rememberScrollState()).padding(16.dp), content = content)
    }
}

/** Báo lỗi một câu phụ đề: chọn câu vừa hiện, loại lỗi, đề xuất sửa → quản trị viên xem & sửa trong Kho sub */
@UnstableApi
@Composable
private fun ReportCard(x: PlayerExtras) {
    val cues = x.recentCues.reversed()
    var pick by remember { mutableIntStateOf(0) }
    var kind by remember { mutableStateOf(if (cues.isEmpty()) "missing" else "meaning") }
    var fix by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    DialogBox(x) {
        Text("Báo lỗi phụ đề", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Text(if (cues.isEmpty()) "Chưa có câu nào vừa hiện — sẽ báo tại thời điểm đang dừng." else "Chọn câu bị lỗi:", color = Color.Gray, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
        cues.forEachIndexed { i, c ->
            Row(Modifier.fillMaxWidth().padding(top = 6.dp).clip(RoundedCornerShape(8.dp)).background(if (i == pick) Color(0x33F5B301) else Color(0xFF2A2A2D))
                .clickable { pick = i }.padding(10.dp)) {
                Text(fmtTime(c.s), color = Gold, fontSize = 12.sp, modifier = Modifier.width(52.dp))
                Text(c.t + if (c.track == "ai") "  · AI" else "", color = Color.White, fontSize = 14.sp)
            }
        }
        @OptIn(ExperimentalLayoutApi::class)
        FlowRow(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            for ((k, label) in SUB_REPORT_KINDS) FilterChip(selected = kind == k, onClick = { kind = k }, label = { Text(label, fontSize = 12.sp) })
        }
        OutlinedTextField(fix, { fix = it }, label = { Text(if (kind == "missing") "Câu bị thiếu (nếu nghe được)" else "Đề xuất sửa thành (không bắt buộc)") },
            modifier = Modifier.fillMaxWidth().padding(top = 6.dp), maxLines = 3)
        OutlinedTextField(note, { note = it }, label = { Text("Ghi chú (không bắt buộc)") }, modifier = Modifier.fillMaxWidth().padding(top = 6.dp), maxLines = 3)
        Row(Modifier.padding(top = 12.dp).align(Alignment.End), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TextButton(onClick = { x.closeDialog() }) { Text("Huỷ", color = Color.LightGray) }
            Button(onClick = { x.sendReport(cues.getOrNull(pick), kind, fix, note) }, colors = ButtonDefaults.buttonColors(containerColor = Gold, contentColor = Color.Black)) {
                Text("Gửi báo lỗi", fontWeight = FontWeight.Bold)
            }
        }
    }
}

/** Chấm 1–5 sao cho bản dịch (mỗi tài khoản một phiếu / phim / loại phụ đề) */
@UnstableApi
@Composable
private fun RateCard(x: PlayerExtras, act: PlayerActivity) {
    val v = act.currentVideo()
    DialogBox(x) {
        Text("Chấm điểm phụ đề", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Text("Điểm giúp đội dịch biết bản nào cần sửa.", color = Color.Gray, fontSize = 13.sp)
        val r = x.rates
        if (r == null) CircularProgressIndicator(Modifier.padding(16.dp).size(22.dp), color = Gold, strokeWidth = 2.dp)
        else for ((track, label) in listOfNotNull(("sub" to "Phụ đề tiếng Việt").takeIf { v?.subtitle != null }, ("ai" to "Phụ đề AI").takeIf { v?.aiSub != null && Net.user?.chillx == true })) {
            val o = r.optJSONObject(track)
            val mine = o?.optInt("mine") ?: 0
            Text(label, color = Color.White, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 12.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                for (n in 1..5) Text(if (n <= mine) "★" else "☆", color = if (n <= mine) Gold else Color.Gray, fontSize = 34.sp,
                    modifier = Modifier.clip(RoundedCornerShape(6.dp)).clickable { x.rate(track, n) }.padding(horizontal = 4.dp))
                Spacer(Modifier.width(10.dp))
                Text(if (o != null && o.optInt("n") > 0) "TB ${o.optDouble("avg")}★ · ${o.optInt("n")} lượt" else "Chưa ai chấm", color = Color.Gray, fontSize = 12.sp)
            }
        }
        Row(Modifier.padding(top = 12.dp).align(Alignment.End)) {
            TextButton(onClick = { x.rateOpen = false; x.reportOpen = true }) { Text("Báo lỗi một câu", color = Gold) }
            TextButton(onClick = { x.closeDialog() }) { Text("Xong", color = Color.LightGray) }
        }
    }
}
