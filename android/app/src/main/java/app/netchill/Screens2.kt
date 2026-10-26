package app.netchill

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private fun toast(ctx: android.content.Context, t: String?) = Toast.makeText(ctx, t ?: "Lỗi", Toast.LENGTH_SHORT).show()
private val dateFmt = SimpleDateFormat("HH:mm dd/MM", Locale("vi"))
fun fmtTime(sec: Double): String { val s = sec.toInt(); return if (s >= 3600) "%d:%02d:%02d".format(s / 3600, s / 60 % 60, s % 60) else "%d:%02d".format(s / 60, s % 60) }

@Composable
fun PageHead(state: AppState, title: String) = BackHead(title, { state.back() })

// ---------- Thanh hành động ở trang phim (giống web) ----------
@Composable
fun TitleActions(state: AppState, t: Title) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    // Mỗi nút chia đều bề ngang, chữ tối đa 2 dòng (trước đây nút thứ 6 "Xin phụ đề" bị ép về gần 0 → chữ xếp dọc từng ký tự,
    // kéo cả hàng cao vống tạo khoảng trống lớn)
    @Composable fun RowScope.act(icon: ImageVector, label: String, on: Boolean = false, click: () -> Unit) =
        Column(Modifier.weight(1f).clip(RoundedCornerShape(8.dp)).clickable(onClick = click).padding(horizontal = 2.dp, vertical = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(icon, null, tint = if (on) Gold else Color.White)
            Spacer(Modifier.height(3.dp))
            Text(label.tc(), fontSize = 11.sp, lineHeight = 13.sp, color = if (on) Gold else Color.LightGray, maxLines = 2, overflow = TextOverflow.Ellipsis,
                textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        }
    val needSub = t.episodes.filter { it.subtitle == null && it.aiSub == null }
    var asked by remember(t.key) { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp, horizontal = 4.dp), verticalAlignment = Alignment.Top) {
        val fav = state.isFav(t)
        act(if (fav) Icons.Filled.Check else Icons.Filled.Add, if (fav) "Đã thêm" else "Danh sách", fav) { scope.launch { toast(ctx, if (state.toggleFav(t)) "Đã thêm vào Danh sách của tôi" else "Đã bỏ khỏi Danh sách") } }
        act(Icons.Filled.Favorite, "Yêu thích", state.rating(t) == 3) { scope.launch { state.rate(t, 3) } }
        act(Icons.Filled.ThumbUp, "Thích ${state.likes[t.webId]?.takeIf { it > 0 } ?: ""}".trim(), state.rating(t) == 2) { scope.launch { state.rate(t, 2) } }
        if (!state.offline) act(Icons.Filled.Notifications, if (state.following(t)) "Đang theo dõi" else "Theo dõi", state.following(t)) {
            scope.launch { runCatching { state.toggleFollow(t) }.onSuccess { toast(ctx, if (it) "Sẽ báo khi có tập mới" else "Đã bỏ theo dõi") }.onFailure { toast(ctx, it.message) } }
        }
        act(Icons.Filled.Share, "Chia sẻ") {
            val url = "${state.api.server}/#/title/${t.webId}"
            ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "Xem “${t.name}” trên Net & Chill: $url"), "Chia sẻ"))
        }
        if (needSub.isNotEmpty() && !state.offline) act(Icons.Filled.ClosedCaption, if (asked) "Đã xin sub" else "Xin phụ đề", asked) {
            scope.launch {
                runCatching { for (v in needSub) state.api.post("/api/account/subreq", JSONObject().put("video", v.id)) }
                    .onSuccess { asked = true; toast(ctx, "Đã gửi yêu cầu phụ đề") }.onFailure { toast(ctx, it.message) }
            }
        }
    }
}

// ---------- Bình luận & đánh giá (dùng chung với web) ----------
@Composable
fun CommentsSection(state: AppState, t: Title) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var list by remember(t.key) { mutableStateOf<List<JSONObject>?>(null) }
    var text by remember { mutableStateOf("") }
    var stars by remember { mutableIntStateOf(0) }
    var spoiler by remember { mutableStateOf(false) }
    var replyTo by remember { mutableStateOf<JSONObject?>(null) }
    suspend fun load() { list = runCatching { state.api.getArr("/api/comments?title=" + Uri.encode(t.webId)).let { a -> (0 until a.length()).map { a.getJSONObject(it) } } }.getOrDefault(emptyList()) }
    LaunchedEffect(t.key, state.commentsRev) { if (!state.offline) load() }
    Column(Modifier.padding(horizontal = 16.dp)) {
        val all = list.orEmpty()
        val reviews = all.filter { it.optString("kind") == "review" }
        Text("Bình luận & đánh giá" + if (all.isNotEmpty()) " (${all.size})" else "", fontSize = 18.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 20.dp, bottom = 6.dp))
        if (reviews.isNotEmpty()) Text("★ %.1f / 10 · %d đánh giá".format(reviews.map { it.optInt("stars") }.average(), reviews.size), color = Gold, fontSize = 14.sp)
        if (state.offline) { Text("Cần có mạng để xem bình luận.", color = Color.Gray); return@Column }
        // Ô viết bình luận / đánh giá
        Column(Modifier.fillMaxWidth().padding(vertical = 8.dp).clip(RoundedCornerShape(10.dp)).background(Card).padding(10.dp)) {
            replyTo?.let { r -> Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Trả lời ${r.optString("author")}", color = Gold, fontSize = 12.sp, modifier = Modifier.weight(1f)); TextButton(onClick = { replyTo = null }) { Text("Huỷ") } } }
            if (replyTo == null) Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Chấm điểm:", fontSize = 12.sp, color = Color.Gray)
                for (i in 1..10) Text(if (i <= stars) "★" else "☆", color = Gold, fontSize = 18.sp, modifier = Modifier.clickable { stars = if (stars == i) 0 else i }.padding(horizontal = 1.dp))
            }
            OutlinedTextField(text, { text = it }, placeholder = { Text(if (stars > 0) "Cảm nhận của bạn (không bắt buộc)" else "Viết bình luận…") }, modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences), minLines = 2)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(spoiler, { spoiler = it }); Text("Có tiết lộ nội dung", fontSize = 12.sp, modifier = Modifier.weight(1f))
                Button(onClick = {
                    scope.launch {
                        val body = JSONObject().put("title", t.webId).put("text", text.trim()).put("spoiler", spoiler).put("author", state.profile?.name ?: state.user?.name ?: "")
                        replyTo?.let { body.put("parent", it.optString("id")) } ?: if (stars > 0) body.put("kind", "review").put("stars", stars) else body
                        runCatching { state.api.post("/api/comments", body) }.onSuccess { text = ""; stars = 0; spoiler = false; replyTo = null; state.commentsRev++; toast(ctx, "Đã gửi") }
                            .onFailure { toast(ctx, it.message) }
                    }
                }, enabled = text.isNotBlank() || (stars > 0 && replyTo == null), colors = ButtonDefaults.buttonColors(containerColor = Red)) { Text("Gửi") }
            }
        }
        if (list == null) CircularProgressIndicator(Modifier.padding(8.dp).size(22.dp), color = Red)
        val roots = all.filter { it.isNull("parent") || it.optString("parent").isEmpty() }
        for (c in roots.take(40)) {
            CommentItem(c, onReply = { replyTo = c })
            for (r in all.filter { it.optString("parent") == c.optString("id") }.sortedBy { it.optLong("created") }) Box(Modifier.padding(start = 28.dp)) { CommentItem(r, onReply = null) }
        }
    }
}

@Composable
private fun CommentItem(c: JSONObject, onReply: (() -> Unit)?) {
    var show by remember { mutableStateOf(!c.optBoolean("spoiler")) }
    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp)) {
        val name = c.optString("author").ifEmpty { "Ẩn danh" }
        val cx = c.optBoolean("chillx")
        Box(Modifier.size(34.dp).clip(CircleShape).background(if (cx) Gold else Color(0xFF444444)), contentAlignment = Alignment.Center) { Text(name.take(1).uppercase(), fontWeight = FontWeight.Bold, color = if (cx) Color.Black else Color.White) }
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(name, fontWeight = FontWeight.Bold, color = if (cx) Gold else Color.White, fontSize = 14.sp)
                if (c.optString("kind") == "review") Text("  ★ ${c.optInt("stars")}/10", color = Gold, fontSize = 13.sp)
                Text("  · " + dateFmt.format(Date(c.optLong("created"))), color = Color.Gray, fontSize = 11.sp)
            }
            val body = c.optString("text")
            if (body.isNotEmpty()) Text(if (show) body else "⚠ Có tiết lộ nội dung — chạm để xem", color = if (show) Color(0xFFDDDDDD) else Gold, fontSize = 14.sp,
                modifier = Modifier.clickable { show = true }.padding(top = 2.dp))
            Row {
                if (c.optInt("likes") > 0) Text("❤ ${c.optInt("likes")}", color = Color.Gray, fontSize = 12.sp, modifier = Modifier.padding(end = 12.dp, top = 4.dp))
                if (onReply != null) Text("Trả lời", color = Color.Gray, fontSize = 12.sp, modifier = Modifier.clickable(onClick = onReply).padding(top = 4.dp))
            }
        }
    }
}

// ---------- Danh sách của tôi / Đang xem ----------
@Composable
fun MyListScreen(state: AppState) {
    val titles = state.titles
    val list = state.favs.mapNotNull { id -> titles.firstOrNull { it.webId == id } }
    Column(Modifier.fillMaxSize()) {
        PageHead(state, "Danh sách của tôi")
        if (list.isEmpty()) EmptyState(Icons.Filled.BookmarkBorder, "Danh sách đang trống", "Bấm “Danh sách” ở trang phim để lưu phim muốn xem")
        androidx.compose.foundation.lazy.grid.LazyVerticalGrid(androidx.compose.foundation.lazy.grid.GridCells.Adaptive(110.dp), contentPadding = PaddingValues(12.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(list.size) { i -> Poster(state, list[i]) }
        }
    }
}

@Composable
fun HistoryScreen(state: AppState) {
    val ctx = LocalContext.current
    val rows = state.titles.flatMap { t -> t.episodes.mapNotNull { v -> state.progress[v.id]?.let { Triple(t, v, it) } } }.sortedByDescending { it.third.updated }
    Column(Modifier.fillMaxSize()) {
        PageHead(state, "Đang xem")
        if (rows.isEmpty()) EmptyState(Icons.Filled.History, "Chưa xem dở phim nào", "Phim đang xem sẽ hiện ở đây để xem tiếp")
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(rows, key = { it.second.id }) { (t, v, p) ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Card).clickable { playVideo(ctx, v) }.padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.width(130.dp).aspectRatio(16f / 9f).clip(RoundedCornerShape(10.dp))) {
                        AsyncImage(state.api.abs(v.thumb ?: t.backdrop), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                        ProgressBar(p.pct, Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(3.dp), Color(0x55FFFFFF))
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(if (t.isShow) "${t.name} · Tập ${v.episode ?: "?"}" else t.name, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        Text("Còn ${fmtTime(p.duration - p.time)} · " + dateFmt.format(Date(p.updated)), color = Color.Gray, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

// ---------- Lịch chiếu ----------
@Composable
fun ScheduleScreen(state: AppState) {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { delay(1000); now = System.currentTimeMillis() } }
    val cd = { at: Long -> val s = ((at - now) / 1000).coerceAtLeast(0); if (s >= 86400) "còn ${s / 86400} ngày ${s % 86400 / 3600} giờ" else "còn %02d:%02d:%02d".format(s / 3600, s / 60 % 60, s % 60) }
    Column(Modifier.fillMaxSize()) {
        PageHead(state, "Lịch chiếu")
        if (state.schedule.isEmpty()) EmptyState(Icons.Filled.Event, "Chưa có lịch chiếu", "Tập sắp công chiếu sẽ hiện ở đây kèm giờ đếm ngược")
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(state.schedule) { it ->
                val name = if (it.isNull("series")) it.optString("title") else "${it.optString("series")} · Tập ${it.optInt("episode")}"
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Card).padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.width(120.dp).aspectRatio(16f / 9f).clip(RoundedCornerShape(10.dp)).background(Color.Black)) {
                        AsyncImage(state.api.abs(it.optString("thumb").ifEmpty { null }), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(name, fontWeight = FontWeight.Bold)
                        Text(dateFmt.format(Date(it.optLong("at"))) + if (it.optBoolean("vip")) " · ChillX" else "", color = Color.Gray, fontSize = 12.sp)
                        Text(cd(it.optLong("at")), color = Gold, fontSize = 13.sp)
                    }
                }
            }
        }
    }
}

// ---------- ChillX: gói, ví Coin (nạp qua QR ngân hàng), giftcode ----------
@Composable
fun ChillXScreen(state: AppState) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var info by remember { mutableStateOf<JSONObject?>(null) }
    var wallet by remember { mutableStateOf<JSONObject?>(null) }
    var order by remember { mutableStateOf<JSONObject?>(null) }
    var code by remember { mutableStateOf("") }
    suspend fun load() {
        info = runCatching { state.api.getObj("/api/account/chillx") }.getOrNull()
        wallet = if (info?.optBoolean("wallet") == true) runCatching { state.api.getObj("/api/account/wallet") }.getOrNull() else null
    }
    LaunchedEffect(Unit) { load() }
    // Đơn nạp đang chờ: kiểm tra mỗi 5 giây (ngân hàng báo về → tự cộng Coin)
    LaunchedEffect(order?.optString("id")) {
        val id = order?.optString("id") ?: return@LaunchedEffect
        while (order?.optString("status") == "pending") {
            delay(5000)
            order = runCatching { state.api.getObj("/api/account/chillx/order/$id") }.getOrNull() ?: order
        }
        if (order?.optString("status") == "paid") { toast(ctx, "Đã nhận tiền — Coin đã vào ví"); load(); state.boot() }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        PageHead(state, "ChillX")
        val i = info
        Column(Modifier.padding(horizontal = 16.dp)) {
            if (i == null) { CircularProgressIndicator(color = Red); return@Column }
            Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(if (i.optBoolean("chillx")) Color(0x33F5B301) else Card).padding(14.dp)) {
                Text(when {
                    i.optBoolean("chillxLife") -> "✦ ChillX vĩnh viễn"
                    i.optBoolean("chillx") -> "✦ ChillX đến " + SimpleDateFormat("dd/MM/yyyy", Locale("vi")).format(Date(i.optLong("chillxUntil")))
                    else -> "Chưa có ChillX — mở phim độc quyền, bản 4K, phụ đề AI, học ngoại ngữ, tải offline, xem chung…"
                }, color = if (i.optBoolean("chillx")) Gold else Color.LightGray, fontWeight = FontWeight.Bold)
            }
            if (i.optBoolean("wallet")) {
                Text("Ví: ${"%,d".format(i.optLong("balance")).replace(',', '.')} Coin", fontSize = 18.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 16.dp))
                val plans = i.optJSONArray("plans") ?: JSONArray()
                if (plans.length() > 0) Text("Mua / gia hạn bằng Coin", color = Color.Gray, modifier = Modifier.padding(top = 10.dp))
                for (k in 0 until plans.length()) {
                    val p = plans.getJSONObject(k)
                    OutlinedButton(onClick = {
                        scope.launch {
                            runCatching { state.api.post("/api/account/chillx/buy", JSONObject().put("months", p.optInt("months"))) }
                                .onSuccess { toast(ctx, "Đã gia hạn ChillX ${p.optInt("months")} tháng"); load(); state.boot() }.onFailure { toast(ctx, it.message) }
                        }
                    }, modifier = Modifier.fillMaxWidth().padding(top = 6.dp)) {
                        Text("${p.optInt("months")} tháng · ${"%,d".format(p.optLong("price")).replace(',', '.')} Coin" + if (p.optInt("off") > 0) "  (−${p.optInt("off")}%)" else "")
                    }
                }
                val packs = wallet?.optJSONArray("packs") ?: JSONArray()
                if (packs.length() > 0) {
                    Text("Nạp Coin (chuyển khoản ngân hàng)", color = Color.Gray, modifier = Modifier.padding(top = 16.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        for (k in 0 until packs.length()) {
                            val amt = packs.optLong(k)
                            OutlinedButton(onClick = {
                                scope.launch { runCatching { state.api.post("/api/account/wallet/topup", JSONObject().put("amount", amt)) }.onSuccess { order = JSONObject(it) }.onFailure { toast(ctx, it.message) } }
                            }, contentPadding = PaddingValues(horizontal = 8.dp)) { Text("${amt / 1000}k", fontSize = 13.sp) }
                        }
                    }
                }
                order?.takeIf { it.optString("status") == "pending" }?.let { o ->
                    Column(Modifier.fillMaxWidth().padding(top = 12.dp).clip(RoundedCornerShape(12.dp)).background(Color.White).padding(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        AsyncImage(o.optString("qr"), "Mã QR chuyển khoản", Modifier.size(240.dp))
                        Text("${o.optString("bank")} · ${o.optString("account")} · ${o.optString("name")}", color = Color.Black, fontSize = 13.sp)
                        Text("Số tiền: ${"%,d".format(o.optLong("amount")).replace(',', '.')}đ · Nội dung: ${o.optString("content")}", color = Color.Black, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        Text(if (o.optBoolean("auto")) "Chuyển xong Coin tự vào ví trong ~1 phút" else "Quản Trị Viên sẽ duyệt sau khi nhận tiền", color = Color.DarkGray, fontSize = 12.sp)
                    }
                }
            }
            Text("Giftcode", fontSize = 18.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 20.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(code, { code = it.uppercase() }, placeholder = { Text("CHX-XXXX-XXXX") }, singleLine = true, modifier = Modifier.weight(1f))
                Spacer(Modifier.width(8.dp))
                Button(onClick = {
                    scope.launch {
                        runCatching { JSONObject(state.api.post("/api/account/chillx/redeem", JSONObject().put("code", code))) }.onSuccess { r ->
                            code = ""
                            toast(ctx, listOfNotNull(r.optInt("months").takeIf { it > 0 }?.let { "+$it tháng ChillX" }, r.optInt("days").takeIf { it > 0 }?.let { "+$it ngày ChillX" },
                                r.optLong("coins").takeIf { it > 0 }?.let { "+$it Coin" }).joinToString(", ").ifEmpty { "Đã đổi giftcode" })
                            load(); state.boot()
                        }.onFailure { toast(ctx, it.message) }
                    }
                }, enabled = code.length >= 6, colors = ButtonDefaults.buttonColors(containerColor = Red)) { Text("Đổi") }
            }
            Spacer(Modifier.height(40.dp))
        }
    }
}

// ---------- Sổ tay ngoại ngữ: câu thoại & từ vựng đã lưu ----------
@Composable
fun NotebookScreen(state: AppState) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var tab by remember { mutableIntStateOf(0) }
    var phrases by remember { mutableStateOf<List<JSONObject>>(emptyList()) }
    var words by remember { mutableStateOf<List<JSONObject>>(emptyList()) }
    var quiz by remember { mutableStateOf(false) }
    suspend fun load() {
        phrases = runCatching { state.api.getArr("/api/account/phrases").let { a -> (0 until a.length()).map { a.getJSONObject(it) } } }.getOrDefault(emptyList())
        words = runCatching { state.api.getArr("/api/account/vocab").let { a -> (0 until a.length()).map { a.getJSONObject(it) } } }.getOrDefault(emptyList())
    }
    LaunchedEffect(Unit) { load() }
    Column(Modifier.fillMaxSize()) {
        PageHead(state, "Sổ tay ngoại ngữ")
        Row(Modifier.padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            FilterChip(tab == 0, { tab = 0 }, { Text("Từ vựng ${words.size}") }); Spacer(Modifier.width(8.dp))
            FilterChip(tab == 1, { tab = 1 }, { Text("Câu thoại ${phrases.size}") }); Spacer(Modifier.weight(1f))
            Text("Ôn tập", fontSize = 13.sp); Switch(quiz, { quiz = it })
        }
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val list = if (tab == 0) words else phrases
            items(list, key = { it.optString("id") }) { x ->
                var reveal by remember { mutableStateOf(false) }
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Card).clickable { reveal = !reveal }.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        if (tab == 0) {
                            val d = x.optJSONObject("data") ?: JSONObject()
                            Text(x.optString("word") + "  " + (d.optJSONObject("ipa")?.optString("uk") ?: d.optString("reading")), fontWeight = FontWeight.Bold)
                            val mean = d.optJSONObject("context")?.optString("vi")?.ifEmpty { null } ?: d.optJSONArray("senses")?.optJSONObject(0)?.optString("vi") ?: ""
                            Text(if (quiz && !reveal) "••• chạm để xem nghĩa" else mean + (d.optString("level").takeIf { it.isNotEmpty() }?.let { " · $it" } ?: ""), color = Color.LightGray, fontSize = 13.sp)
                            x.optString("sentence").takeIf { it.isNotEmpty() && it != "null" }?.let { Text("“$it”", color = Color.Gray, fontSize = 12.sp) }
                        } else {
                            Text(x.optString("src"), fontWeight = FontWeight.Bold)
                            Text(if (quiz && !reveal) "••• chạm để xem nghĩa" else x.optString("vi"), color = Color.LightGray, fontSize = 13.sp)
                            Text(x.optString("title") + " · " + fmtTime(x.optDouble("t")), color = Color.Gray, fontSize = 12.sp)
                        }
                    }
                    if (tab == 1) IconButton(onClick = {
                        ctx.startActivity(Intent(ctx, PlayerActivity::class.java).putExtra("id", x.optString("video")).putExtra("t", x.optDouble("t") - 1))
                    }) { Icon(Icons.Filled.PlayArrow, "Xem lại câu này", tint = Gold) }
                    IconButton(onClick = {
                        scope.launch { runCatching { state.api.delete(if (tab == 0) "/api/account/vocab/${x.optString("id")}" else "/api/account/phrases/${x.optString("id")}") }; load() }
                    }) { Icon(Icons.Filled.Close, "Xoá", tint = Color.Gray) }
                }
            }
        }
    }
}

// ---------- Tối nay xem gì? (AI gợi ý) ----------
@Composable
fun AiPickScreen(state: AppState) {
    val scope = rememberCoroutineScope()
    var q by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var picks by remember { mutableStateOf<List<JSONObject>>(emptyList()) }
    var err by remember { mutableStateOf<String?>(null) }
    val ask = { text: String ->
        q = text
        scope.launch {
            busy = true; err = null
            runCatching { JSONObject(state.api.post("/api/account/ai/pick", JSONObject().put("q", text).put("kids", state.profile?.kids == true))) }
                .onSuccess { r -> picks = r.optJSONArray("picks")?.let { a -> (0 until a.length()).map { a.getJSONObject(it) } } ?: emptyList() }
                .onFailure { err = it.message }
            busy = false
        }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        PageHead(state, "Tối nay xem gì?")
        Column(Modifier.padding(horizontal = 16.dp)) {
            Text("Kể tâm trạng hay kiểu phim bạn muốn — AI chọn 3 phim trong kho.", color = Color.Gray, fontSize = 13.sp)
            OutlinedTextField(q, { q = it }, placeholder = { Text("vd: phim nhẹ nhàng xem cùng người yêu") }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
            Row(Modifier.padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                for (c in listOf("Hài, vui vẻ", "Trinh thám phá án", "Lãng mạn", "Hành động gay cấn")) AssistChip(onClick = { ask(c) }, label = { Text(c, fontSize = 12.sp) })
            }
            Button(onClick = { ask(q) }, enabled = q.length >= 2 && !busy, colors = ButtonDefaults.buttonColors(containerColor = Red)) {
                if (busy) CircularProgressIndicator(Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp) else Text("✦ Gợi ý cho tôi")
            }
            err?.let { Text(it, color = Color(0xFFFF8A80), modifier = Modifier.padding(top = 8.dp)) }
            for (p in picks) {
                val t = state.titles.firstOrNull { tt -> tt.episodes.any { it.id == p.optString("id") } }
                Row(Modifier.fillMaxWidth().padding(top = 12.dp).clip(RoundedCornerShape(10.dp)).background(Card).clickable(enabled = t != null) { t?.let { state.go(Screen.Detail(it.key)) } }.padding(10.dp)) {
                    if (t != null) Box(Modifier.width(80.dp)) { Poster(state, t) }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(p.optString("title"), fontWeight = FontWeight.Bold)
                        Text(p.optString("reason"), color = Color.LightGray, fontSize = 13.sp)
                    }
                }
            }
        }
    }
}

// ---------- Vào phòng xem chung bằng mã ----------
@Composable
fun JoinPartyDialog(state: AppState, onClose: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var code by remember { mutableStateOf("") }
    AlertDialog(onDismissRequest = onClose, title = { Text("Vào phòng xem chung") },
        text = { OutlinedTextField(code, { code = it.uppercase().filter { c -> c.isLetterOrDigit() }.take(6) }, placeholder = { Text("Mã phòng 6 ký tự") }, singleLine = true) },
        confirmButton = { TextButton(enabled = code.length == 6, onClick = {
            scope.launch {
                runCatching { state.api.getObj("/api/account/party/$code?name=" + Uri.encode(state.profile?.name ?: state.user?.name ?: "")) }
                    .onSuccess { r -> onClose(); ctx.startActivity(Intent(ctx, PlayerActivity::class.java).putExtra("id", r.optString("video")).putExtra("party", code)) }
                    .onFailure { toast(ctx, it.message) }
            }
        }) { Text("Vào phòng") } },
        dismissButton = { TextButton(onClick = onClose) { Text("Huỷ") } })
}
