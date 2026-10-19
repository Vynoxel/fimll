package app.netchill

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

private fun say(ctx: android.content.Context, t: String?) = Toast.makeText(ctx, t ?: "Lỗi", Toast.LENGTH_SHORT).show()
private val dt = SimpleDateFormat("HH:mm dd/MM/yyyy", Locale("vi"))
private fun JSONArray.objs() = (0 until length()).map { getJSONObject(it) }

@Composable
private fun Section(title: String, content: @Composable ColumnScope.() -> Unit) {
    Text(title, fontSize = 13.sp, color = Gold, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 16.dp, top = 18.dp, bottom = 4.dp))
    Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp).clip(RoundedCornerShape(12.dp)).background(Card), content = content)
}

@Composable
private fun NavRow(icon: ImageVector, label: String, sub: String? = null, click: () -> Unit) =
    Row(Modifier.fillMaxWidth().clickable(onClick = click).padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, tint = Color.LightGray); Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) { Text(label); sub?.let { Text(it, color = Color.Gray, fontSize = 12.sp) } }
        Icon(Icons.Filled.ChevronRight, null, tint = Color.Gray)
    }

// ---------- Trang Quản trị ----------
@Composable
fun AdminScreen(state: AppState) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var upload by remember { mutableStateOf<Uri?>(null) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { upload = it }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        PageHead(state, "Quản trị")
        Section("Phim") {
            NavRow(Icons.Filled.Upload, "Tải phim lên từ điện thoại", "Tự lấy thời lượng, độ phân giải, ảnh bìa; tải từng phần, song song") { pick.launch("video/*") }
            NavRow(Icons.Filled.VideoLibrary, "Quản lý phim", "Sửa tên / bộ / tập / mô tả, ChillX, hẹn giờ công chiếu, ảnh bìa, phụ đề, xoá") { state.go(Screen.AdminVideos) }
            NavRow(Icons.Filled.ContentCut, "Lịch sử cắt quảng cáo", "Xem các lần cắt, khôi phục bản gốc") { state.go(Screen.AdminCuts) }
            NavRow(Icons.Filled.Campaign, "Báo tập mới ngay", "Gửi thông báo cho người theo dõi (không chờ 5 phút)") {
                scope.launch { runCatching { JSONObject(state.api.post("/api/push/run")) }.onSuccess { say(ctx, "Đã báo ${it.optInt("groups")} nhóm, gửi ${it.optInt("sent")} thiết bị") }.onFailure { say(ctx, it.message) } }
            }
        }
        Section("Phụ đề") {
            NavRow(Icons.Filled.ClosedCaption, "Kho sub", "Duyệt & đăng, sửa từng câu, làm phụ đề studio ngay trên điện thoại, nâng cấp, làm tiếp khi hết lượt AI") { state.go(Screen.AdminSubs) }
        }
        Section("Tài khoản & thanh toán") {
            NavRow(Icons.Filled.People, "Tài khoản", "Tạo, đổi quyền, khoá, ChillX, Coin, đặt lại mật khẩu") { state.go(Screen.AdminUsers) }
            NavRow(Icons.Filled.Payments, "ChillX: đơn nạp & giftcode", "Duyệt đơn chuyển khoản, tạo giftcode / phiếu trải nghiệm") { state.go(Screen.AdminPay) }
        }
        Section("Trên trang web") {
            NavRow(Icons.Filled.OpenInBrowser, "Nén phim, dò & cắt quảng cáo, nguồn lưu, cài đặt", "Các công cụ xử lý video trực tiếp trong trình duyệt") {
                ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(state.api.server + "/#/mine")))
            }
        }
        if (AdminJobs.list.isNotEmpty()) Section("Việc đang chạy") {
            for (j in AdminJobs.list) Column(Modifier.fillMaxWidth().padding(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(j.title, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                    if (!j.done && j.error == null) TextButton(onClick = { j.job?.cancel() }) { Text("Huỷ") }
                    else TextButton(onClick = { AdminJobs.list.remove(j) }) { Text("Ẩn") }
                }
                Text(j.error ?: j.state, color = if (j.error != null) Color(0xFFFF8A80) else if (j.done) Color(0xFF4ADE80) else Color.LightGray, fontSize = 12.sp)
                if (!j.done && j.error == null) LinearProgressIndicator(progress = { j.pct / 100f }, Modifier.fillMaxWidth().padding(top = 4.dp), color = Red, trackColor = Color(0x33FFFFFF))
            }
        }
        Text("Giữ ứng dụng mở trong lúc tải lên / làm phụ đề (màn hình tắt vẫn chạy).", color = Color.Gray, fontSize = 12.sp, modifier = Modifier.padding(16.dp))
    }
    upload?.let { uri -> UploadDialog(state, uri) { upload = null } }
}

@Composable
private fun UploadDialog(state: AppState, uri: Uri, close: () -> Unit) {
    val ctx = LocalContext.current
    val series = state.titles.filter { it.isShow }.map { it.name }
    var title by remember { mutableStateOf(uri.lastPathSegment?.substringAfterLast('/')?.substringBeforeLast('.') ?: "") }
    var show by remember { mutableStateOf("") }
    var ep by remember { mutableStateOf("") }
    var desc by remember { mutableStateOf("") }
    LaunchedEffect(uri) {
        ctx.contentResolver.query(uri, null, null, null, null)?.use { c -> if (c.moveToFirst()) c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME).takeIf { it >= 0 }?.let { title = c.getString(it).substringBeforeLast('.') } }
    }
    LaunchedEffect(show) { if (show.isNotBlank() && ep.isEmpty()) state.titles.firstOrNull { it.isShow && it.name.equals(show.trim(), true) }?.let { t -> ep = ((t.episodes.mapNotNull { it.episode }.maxOrNull() ?: 0) + 1).toString() } }
    AlertDialog(onDismissRequest = close, title = { Text("Tải phim lên") }, text = {
        Column(Modifier.verticalScroll(rememberScrollState())) {
            OutlinedTextField(title, { title = it }, label = { Text("Tên phim / tên tập") }, singleLine = true)
            OutlinedTextField(show, { show = it }, label = { Text("Thuộc bộ phim (để trống nếu phim lẻ)") }, singleLine = true)
            if (series.isNotEmpty() && show.isEmpty()) Row(Modifier.padding(vertical = 4.dp)) {
                series.take(4).forEach { n -> AssistChip(onClick = { show = n }, label = { Text(n, fontSize = 11.sp, maxLines = 1) }, modifier = Modifier.padding(end = 4.dp)) }
            }
            if (show.isNotBlank()) OutlinedTextField(ep, { ep = it.filter(Char::isDigit) }, label = { Text("Tập số") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
            OutlinedTextField(desc, { desc = it }, label = { Text("Mô tả (không bắt buộc)") }, minLines = 2)
        }
    }, confirmButton = { TextButton(enabled = title.isNotBlank(), onClick = {
        AdminJobs.upload(ctx, AdminJobs.UploadInfo(uri, title.trim(), show.trim().ifEmpty { null }, ep.toIntOrNull(), desc.trim().ifEmpty { null }))
        say(ctx, "Đang tải lên — xem tiến độ ở mục Quản trị"); close()
    }) { Text("Tải lên") } }, dismissButton = { TextButton(onClick = close) { Text("Huỷ") } })
}

// ---------- Quản lý phim ----------
@Composable
fun AdminVideosScreen(state: AppState) {
    var q by remember { mutableStateOf("") }
    val all = state.titles.flatMap { t -> t.episodes.map { t to it } }
    val k = q.trim().lowercase()
    val list = if (k.isEmpty()) all else all.filter { (t, v) -> t.name.lowercase().contains(k) || v.title.lowercase().contains(k) }
    Column(Modifier.fillMaxSize()) {
        PageHead(state, "Quản lý phim")
        OutlinedTextField(q, { q = it }, placeholder = { Text("Tìm phim / tập…") }, singleLine = true, modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp))
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(list, key = { it.second.id }) { (t, v) ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Card).clickable { state.go(Screen.AdminVideo(v.id)) }.padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.width(110.dp).aspectRatio(16f / 9f).clip(RoundedCornerShape(6.dp)).background(Color.Black)) {
                        AsyncImage(state.api.abs(v.thumb), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                    }
                    Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f)) {
                        Text(if (t.isShow) "${t.name} · Tập ${v.episode ?: "?"}" else v.title, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(listOfNotNull(if (v.vip) "ChillX" else null, if (v.subtitle != null) "có phụ đề" else "chưa có phụ đề", v.hqRes?.let { "có bản ${it}p" }, "${(v.duration / 60).toInt()} phút").joinToString(" · "),
                            color = Color.Gray, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

@Composable
fun AdminVideoScreen(state: AppState, id: String) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val v = state.library?.video(id) ?: run { state.back(); return }
    var title by remember(id) { mutableStateOf(v.title) }
    var series by remember(id) { mutableStateOf(v.series ?: "") }
    var ep by remember(id) { mutableStateOf(v.episode?.toString() ?: "") }
    var desc by remember(id) { mutableStateOf(v.description) }
    var vip by remember(id) { mutableStateOf(v.vip) }
    var publish by remember(id) { mutableStateOf<Long?>(null) }
    val img = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        uri ?: return@rememberLauncherForActivityResult
        scope.launch {
            runCatching {
                val raw = ctx.contentResolver.openInputStream(uri)!!.use { android.graphics.BitmapFactory.decodeStream(it) } ?: error("Không đọc được ảnh")
                val w = minOf(1280, raw.width)
                val bm = android.graphics.Bitmap.createScaledBitmap(raw, w, (raw.height * w.toFloat() / raw.width).toInt().coerceAtLeast(1), true)
                val bytes = java.io.ByteArrayOutputStream().also { bm.compress(android.graphics.Bitmap.CompressFormat.JPEG, 85, it) }.toByteArray()
                state.api.putBytes("/api/videos/$id/thumb", bytes, "image/jpeg")
            }.onSuccess { say(ctx, "Đã đổi ảnh bìa"); state.boot() }.onFailure { say(ctx, it.message) }
        }
    }
    val subFile = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        uri ?: return@rememberLauncherForActivityResult
        scope.launch {
            runCatching { state.api.putBytes("/api/videos/$id/subtitle", ctx.contentResolver.openInputStream(uri)!!.use { it.readBytes() }, "text/plain; charset=utf-8") }
                .onSuccess { say(ctx, "Đã thêm phụ đề"); state.boot() }.onFailure { say(ctx, it.message) }
        }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        PageHead(state, "Sửa phim")
        Column(Modifier.padding(horizontal = 16.dp)) {
            AsyncImage(state.api.abs(v.thumb), null, Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(10.dp)).background(Color.Black), contentScale = ContentScale.Crop)
            OutlinedTextField(title, { title = it }, label = { Text("Tên") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(series, { series = it }, label = { Text("Bộ phim (trống = phim lẻ)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            if (series.isNotBlank()) OutlinedTextField(ep, { ep = it.filter(Char::isDigit) }, label = { Text("Tập") }, singleLine = true, modifier = Modifier.fillMaxWidth(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
            OutlinedTextField(desc, { desc = it }, label = { Text("Mô tả") }, minLines = 3, modifier = Modifier.fillMaxWidth())
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 8.dp)) { Text("Độc quyền ChillX", Modifier.weight(1f)); Switch(vip, { vip = it }) }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(publish?.let { "Công chiếu lúc " + dt.format(Date(it)) } ?: "Hẹn giờ công chiếu", Modifier.weight(1f))
                TextButton(onClick = {
                    val c = Calendar.getInstance()
                    android.app.DatePickerDialog(ctx, { _, y, m, d ->
                        android.app.TimePickerDialog(ctx, { _, h, mi -> publish = Calendar.getInstance().apply { set(y, m, d, h, mi, 0) }.timeInMillis }, 20, 0, true).show()
                    }, c.get(Calendar.YEAR), c.get(Calendar.MONTH), c.get(Calendar.DAY_OF_MONTH)).show()
                }) { Text("Chọn giờ") }
                if (publish != null) TextButton(onClick = { publish = null }) { Text("Bỏ") }
            }
            Button(onClick = {
                scope.launch {
                    val body = JSONObject().put("title", title.trim()).put("series", series.trim()).put("episode", ep.toIntOrNull() ?: JSONObject.NULL).put("description", desc)
                        .apply { if (vip != v.vip) put("vip", if (vip) "chillx" else "off") }
                    if (publish != null) body.put("publishAt", publish)
                    runCatching { state.api.patch("/api/videos/$id", body) }.onSuccess { say(ctx, "Đã lưu"); state.boot() }.onFailure { say(ctx, it.message) }
                }
            }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp), colors = ButtonDefaults.buttonColors(containerColor = Red)) { Text("Lưu thay đổi") }
            Text("Ảnh bìa & phụ đề", color = Gold, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 18.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { img.launch("image/*") }) { Text("Đổi ảnh bìa") }
                OutlinedButton(onClick = { subFile.launch("*/*") }) { Text(if (v.subtitle != null) "Đổi phụ đề (.srt/.vtt)" else "Thêm phụ đề (.srt/.vtt)") }
            }
            Text("Phụ đề AI (vào Kho sub chờ duyệt)", color = Gold, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 18.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { AdminJobs.subtitle(ctx, v, "studio"); say(ctx, "Đang làm phụ đề studio — xem tiến độ ở Quản trị") }) { Text("Phụ đề studio") }
                if (v.aiSrc != null) OutlinedButton(onClick = { AdminJobs.subtitle(ctx, v, "retr"); say(ctx, "Đang dịch lại") }) { Text("Dịch lại") }
                if (v.subtitle != null || v.aiSub != null) OutlinedButton(onClick = { AdminJobs.subtitle(ctx, v, "upgrade"); say(ctx, "Đang nâng cấp phụ đề") }) { Text("Nâng cấp") }
            }
            var confirm by remember { mutableStateOf(false) }
            OutlinedButton(onClick = { confirm = true }, modifier = Modifier.fillMaxWidth().padding(top = 24.dp)) { Text("Xoá phim này", color = Color(0xFFFF8A80)) }
            if (confirm) AlertDialog(onDismissRequest = { confirm = false }, title = { Text("Xoá “${v.title}”?") }, text = { Text("File trên nguồn lưu cũng bị xoá, không khôi phục được.") },
                confirmButton = { TextButton(onClick = { confirm = false; scope.launch { runCatching { state.api.delete("/api/videos/$id") }.onSuccess { say(ctx, "Đã xoá"); state.boot(); state.back() }.onFailure { say(ctx, it.message) } } }) { Text("Xoá", color = Color(0xFFFF8A80)) } },
                dismissButton = { TextButton(onClick = { confirm = false }) { Text("Huỷ") } })
            Spacer(Modifier.height(40.dp))
        }
    }
}

// ---------- Kho sub ----------
private val SUB_ST = mapOf("pending" to "Chờ duyệt", "working" to "Đang làm", "paused" to "Tạm dừng", "approved" to "Đã duyệt", "replaced" to "Đã thay", "rejected" to "Từ chối")
private val SUB_KIND = mapOf("studio" to "Phụ đề studio", "retr" to "Dịch lại", "upgrade" to "Nâng cấp")

@Composable
fun AdminSubsScreen(state: AppState) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var data by remember { mutableStateOf<JSONObject?>(null) }
    var tab by remember { mutableStateOf("pending") }
    suspend fun load() { data = runCatching { state.api.getObj("/api/subs") }.getOrNull() }
    LaunchedEffect(Unit) { load() }
    val subs = data?.optJSONArray("subs")?.objs().orEmpty()
    val running = AdminJobs.list.filter { !it.done && it.error == null && it.kind == "sub" }.map { it.title }
    Column(Modifier.fillMaxSize()) {
        PageHead(state, "Kho sub")
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val req = data?.optJSONArray("requests")?.objs().orEmpty()
            if (req.isNotEmpty()) item { Text("Thành viên đang xin phụ đề", color = Gold, fontWeight = FontWeight.Bold) }
            items(req, key = { "r" + it.optString("video") }) { r ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Card).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { Text(r.optString("title"), fontWeight = FontWeight.Bold); Text("${r.optInt("n")} người xin", color = Color.Gray, fontSize = 12.sp) }
                    state.library?.video(r.optString("video"))?.let { v -> Button(onClick = { AdminJobs.subtitle(ctx, v, "studio"); say(ctx, "Đang làm phụ đề studio") }, colors = ButtonDefaults.buttonColors(containerColor = Red)) { Text("Làm sub") } }
                }
            }
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    for ((k, l) in listOf("pending" to "Chờ duyệt", "work" to "Đang làm", "approved" to "Đã duyệt", "rejected" to "Từ chối"))
                        FilterChip(tab == k, { tab = k }, { Text("$l ${subs.count { s -> when (k) { "work" -> s.optString("status") in listOf("working", "paused"); "approved" -> s.optString("status") in listOf("approved", "replaced"); else -> s.optString("status") == k } }}") })
                }
            }
            val shown = subs.filter { s -> when (tab) { "work" -> s.optString("status") in listOf("working", "paused"); "approved" -> s.optString("status") in listOf("approved", "replaced"); else -> s.optString("status") == tab } }
            if (shown.isEmpty()) item { Text("Không có bản nào.", color = Color.Gray) }
            items(shown, key = { it.optString("id") }) { s ->
                val st = s.optString("status")
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Card).clickable(enabled = st != "working" && st != "paused") { state.go(Screen.AdminSub(s.optString("id"))) }.padding(10.dp)) {
                    Text(s.optString("title"), fontWeight = FontWeight.Bold)
                    Text("${SUB_KIND[s.optString("kind")]} · ${SUB_ST[st] ?: st}" + (if (s.optInt("lines") > 0) " · ${s.optInt("lines")} câu" else "") +
                        (if (st == "working" || st == "paused") " · đã làm ${s.optDouble("pct").toInt()}%" else "") + " · " + dt.format(Date(s.optLong("updated"))), color = Color.Gray, fontSize = 12.sp)
                    s.optString("note").takeIf { it.isNotEmpty() && it != "null" }?.let { Text(it, color = Color(0xFFFF8A80), fontSize = 12.sp) }
                    Row {
                        if ((st == "paused" || st == "working") && running.none { it.endsWith(s.optString("title")) }) state.library?.video(s.optString("video"))?.let { v ->
                            TextButton(onClick = { AdminJobs.subtitle(ctx, v, s.optString("kind"), s.optInt("best", 1) == 1); say(ctx, "Đang làm tiếp từ chỗ đã lưu") }) { Text("▶ Làm tiếp") }
                        }
                        if (st == "pending") TextButton(onClick = { state.go(Screen.AdminSub(s.optString("id"))) }) { Text("Xem & duyệt") }
                        TextButton(onClick = { scope.launch { runCatching { state.api.delete("/api/subs/${s.optString("id")}") }; load() } }) { Text("Xoá", color = Color.Gray) }
                    }
                }
            }
        }
    }
}

@Composable
fun AdminSubScreen(state: AppState, sid: String) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var x by remember { mutableStateOf<JSONObject?>(null) }
    var lines by remember { mutableStateOf<List<Cue>>(emptyList()) }
    val edits = remember { mutableStateMapOf<Int, String>() }
    var onlyChanged by remember { mutableStateOf(false) }
    LaunchedEffect(sid) {
        x = runCatching { state.api.getObj("/api/subs/$sid") }.getOrNull()
        lines = parseVtt(x?.optString("vtt").orEmpty())
    }
    val src = remember(x) { parseVtt(x?.optString("src").takeIf { it != "null" }.orEmpty()) }
    val old = remember(x) { parseVtt(x?.optString("old").takeIf { it != "null" }.orEmpty()) }
    val norm = { s: String -> s.replace(Regex("\\s+"), " ").trim() }
    val pending = x?.optString("status") == "pending"
    fun cues() = JSONArray(lines.mapIndexed { i, c -> JSONObject().put("s", c.s).put("e", c.e).put("t", edits[i] ?: c.t) })
    Column(Modifier.fillMaxSize()) {
        PageHead(state, x?.optString("title") ?: "Kho sub")
        val changed = if (old.size == lines.size) lines.indices.count { norm(old[it].t) != norm(lines[it].t) } else 0
        Text("${SUB_KIND[x?.optString("kind")] ?: ""} · ${SUB_ST[x?.optString("status")] ?: ""} · ${lines.size} câu" + if (old.isNotEmpty()) " · AI sửa $changed câu" else "",
            color = Color.Gray, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp))
        if (pending) Row(Modifier.padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Button(onClick = {
                scope.launch {
                    runCatching { state.api.put("/api/subs/$sid/lines", JSONObject().put("cues", cues())); state.api.post("/api/subs/$sid/approve") }
                        .onSuccess { say(ctx, "Đã duyệt — mọi tài khoản đã xem được"); state.boot(); state.back() }.onFailure { say(ctx, it.message) }
                }
            }, colors = ButtonDefaults.buttonColors(containerColor = Red)) { Text("Duyệt & đăng") }
            OutlinedButton(onClick = { scope.launch { runCatching { state.api.put("/api/subs/$sid/lines", JSONObject().put("cues", cues())) }.onSuccess { say(ctx, "Đã lưu") }.onFailure { say(ctx, it.message) } } }) { Text("Lưu") }
            TextButton(onClick = { scope.launch { runCatching { state.api.post("/api/subs/$sid/reject", JSONObject()) }.onSuccess { say(ctx, "Đã từ chối"); state.back() } } }) { Text("Từ chối") }
        }
        if (old.isNotEmpty()) Row(Modifier.padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) { Checkbox(onlyChanged, { onlyChanged = it }); Text("Chỉ hiện câu AI đã sửa", fontSize = 13.sp) }
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            val idx = lines.indices.filter { !onlyChanged || (old.size == lines.size && norm(old[it].t) != norm(lines[it].t)) }
            items(idx, key = { it }) { i ->
                val c = lines[i]
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(Card).padding(8.dp)) {
                    Row {
                        Text(fmtTime(c.s), color = Gold, fontSize = 12.sp, modifier = Modifier.clickable {
                            state.library?.let { ctx.startActivity(Intent(ctx, PlayerActivity::class.java).putExtra("id", x?.optString("video")).putExtra("t", c.s - 1)) }
                        })
                        src.getOrNull(i)?.takeIf { src.size == lines.size }?.let { Text("  " + it.t, color = Color(0xFF99AABB), fontSize = 12.sp) }
                    }
                    old.getOrNull(i)?.takeIf { old.size == lines.size && norm(it.t) != norm(c.t) }?.let { Text("Cũ: " + it.t, color = Color(0xFFEE8888), fontSize = 12.sp) }
                    if (pending) OutlinedTextField(edits[i] ?: c.t, { edits[i] = it }, modifier = Modifier.fillMaxWidth(), textStyle = LocalTextStyle.current.copy(fontSize = 14.sp))
                    else Text(c.t, fontSize = 14.sp)
                }
            }
        }
    }
}

// ---------- Tài khoản ----------
@Composable
fun AdminUsersScreen(state: AppState) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var users by remember { mutableStateOf<List<JSONObject>>(emptyList()) }
    var adding by remember { mutableStateOf(false) }
    var edit by remember { mutableStateOf<JSONObject?>(null) }
    suspend fun load() { users = runCatching { state.api.getArr("/api/users").objs() }.getOrDefault(emptyList()) }
    LaunchedEffect(Unit) { load() }
    suspend fun patch(id: String, body: JSONObject, msg: String) { runCatching { state.api.patch("/api/users/$id", body) }.onSuccess { say(ctx, msg); load() }.onFailure { say(ctx, it.message) } }
    Column(Modifier.fillMaxSize()) {
        PageHead(state, "Tài khoản")
        Button(onClick = { adding = true }, modifier = Modifier.padding(horizontal = 12.dp), colors = ButtonDefaults.buttonColors(containerColor = Red)) { Text("+ Thêm tài khoản") }
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(users, key = { it.optString("id") }) { u ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Card).clickable { edit = u }.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(u.optString("username") + if (u.optBoolean("disabled")) " (đã khoá)" else "", fontWeight = FontWeight.Bold, color = if (u.optBoolean("chillx")) Gold else Color.White)
                        Text(listOfNotNull(if (u.optString("role") == "admin") "Quản trị viên" else "Thành viên",
                            if (u.optBoolean("chillx_life")) "ChillX vĩnh viễn" else if (u.optBoolean("chillx")) "ChillX đến " + SimpleDateFormat("dd/MM/yy", Locale("vi")).format(Date(u.optLong("chillx_until"))) else null,
                            if (!u.isNull("chillx_req")) "⏳ xin ChillX" else null, "${u.optLong("balance")} Coin",
                            if (u.isNull("last_login")) "chưa đăng nhập" else "vào " + dt.format(Date(u.optLong("last_login")))).joinToString(" · "), color = Color.Gray, fontSize = 12.sp)
                    }
                    Icon(Icons.Filled.Edit, null, tint = Color.Gray)
                }
            }
        }
    }
    if (adding) {
        var name by remember { mutableStateOf("") }; var pass by remember { mutableStateOf("") }; var admin by remember { mutableStateOf(false) }
        AlertDialog(onDismissRequest = { adding = false }, title = { Text("Thêm tài khoản") }, text = { Column {
            OutlinedTextField(name, { name = it }, label = { Text("Tên đăng nhập") }, singleLine = true)
            OutlinedTextField(pass, { pass = it }, label = { Text("Mật khẩu (≥ 8 ký tự)") }, singleLine = true)
            Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(admin, { admin = it }); Text("Quản trị viên") }
        } }, confirmButton = { TextButton(onClick = { scope.launch {
            runCatching { state.api.post("/api/users", JSONObject().put("username", name).put("password", pass).put("role", if (admin) "admin" else "viewer")) }
                .onSuccess { adding = false; say(ctx, "Đã tạo"); load() }.onFailure { say(ctx, it.message) }
        } }) { Text("Tạo") } }, dismissButton = { TextButton(onClick = { adding = false }) { Text("Huỷ") } })
    }
    edit?.let { u ->
        val id = u.optString("id")
        var pass by remember(id) { mutableStateOf("") }
        var coins by remember(id) { mutableStateOf("") }
        AlertDialog(onDismissRequest = { edit = null }, title = { Text(u.optString("username")) }, text = { Column(Modifier.verticalScroll(rememberScrollState())) {
            Text("ChillX", color = Gold, fontWeight = FontWeight.Bold)
            Row { for (m in listOf(1, 3, 6, 12)) TextButton(onClick = { scope.launch { patch(id, JSONObject().put("chillxAdd", m), "+$m tháng ChillX") } }) { Text("+${m}th") } }
            Row {
                TextButton(onClick = { scope.launch { patch(id, JSONObject().put("chillx", "life"), "Đã bật ChillX vĩnh viễn") } }) { Text("Vĩnh viễn") }
                TextButton(onClick = { scope.launch { patch(id, JSONObject().put("chillx", false), "Đã tắt ChillX") } }) { Text("Tắt ChillX", color = Color(0xFFFF8A80)) }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(coins, { coins = it.filter { c -> c.isDigit() || c == '-' } }, label = { Text("Tặng / trừ Coin") }, singleLine = true, modifier = Modifier.weight(1f))
                TextButton(onClick = { scope.launch { patch(id, JSONObject().put("walletAdd", coins.toLongOrNull() ?: 0), "Đã cập nhật Coin") } }) { Text("OK") }
            }
            Text("Quyền & bảo mật", color = Gold, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 8.dp))
            TextButton(onClick = { scope.launch { patch(id, JSONObject().put("role", if (u.optString("role") == "admin") "viewer" else "admin"), "Đã đổi quyền") } }) {
                Text(if (u.optString("role") == "admin") "Đổi thành Thành viên" else "Đổi thành Quản trị viên") }
            TextButton(onClick = { scope.launch { patch(id, JSONObject().put("disabled", !u.optBoolean("disabled")), if (u.optBoolean("disabled")) "Đã mở khoá" else "Đã khoá") } }) {
                Text(if (u.optBoolean("disabled")) "Mở khoá tài khoản" else "Khoá tài khoản") }
            Row(verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(pass, { pass = it }, label = { Text("Mật khẩu mới") }, singleLine = true, modifier = Modifier.weight(1f))
                TextButton(enabled = pass.length >= 8, onClick = { scope.launch { patch(id, JSONObject().put("password", pass).put("logoutAll", true), "Đã đặt lại mật khẩu") } }) { Text("Đặt") }
            }
            TextButton(onClick = { scope.launch { runCatching { state.api.delete("/api/users/$id") }.onSuccess { edit = null; say(ctx, "Đã xoá"); load() }.onFailure { say(ctx, it.message) } } }) {
                Text("Xoá tài khoản", color = Color(0xFFFF8A80)) }
        } }, confirmButton = { TextButton(onClick = { edit = null }) { Text("Đóng") } })
    }
}

// ---------- ChillX: đơn nạp & giftcode ----------
@Composable
fun AdminPayScreen(state: AppState) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var data by remember { mutableStateOf<JSONObject?>(null) }
    var making by remember { mutableStateOf(false) }
    var made by remember { mutableStateOf<List<String>>(emptyList()) }
    suspend fun load() { data = runCatching { state.api.getObj("/api/chillx") }.getOrNull() }
    LaunchedEffect(Unit) { load() }
    val money = { n: Long -> "%,d".format(n).replace(',', '.') }
    Column(Modifier.fillMaxSize()) {
        PageHead(state, "ChillX & thanh toán")
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val orders = data?.optJSONArray("orders")?.objs().orEmpty()
            item { Text("Đơn nạp / mua", color = Gold, fontWeight = FontWeight.Bold) }
            if (orders.isEmpty()) item { Text("Chưa có đơn nào.", color = Color.Gray) }
            items(orders, key = { "o" + it.optString("id") }) { o ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Card).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("${o.optString("username")} · ${money(o.optLong("amount"))}đ" + if (o.optString("kind") == "topup") " (nạp Coin)" else " (${o.optInt("months")} tháng)", fontWeight = FontWeight.Bold)
                        Text("Mã ${o.optString("code")} · ${mapOf("pending" to "chờ thanh toán", "paid" to "đã thanh toán", "cancelled" to "đã huỷ")[o.optString("status")]} · " + dt.format(Date(o.optLong("created"))), color = Color.Gray, fontSize = 12.sp)
                    }
                    if (o.optString("status") == "pending") {
                        TextButton(onClick = { scope.launch { runCatching { state.api.post("/api/chillx/orders/${o.optString("id")}/confirm") }.onSuccess { say(ctx, "Đã xác nhận nhận tiền"); load() }.onFailure { say(ctx, it.message) } } }) { Text("Đã nhận") }
                        TextButton(onClick = { scope.launch { runCatching { state.api.post("/api/chillx/orders/${o.optString("id")}/cancel") }; load() } }) { Text("Huỷ", color = Color.Gray) }
                    }
                }
            }
            item {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 12.dp)) {
                    Text("Giftcode", color = Gold, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                    Button(onClick = { making = true }, colors = ButtonDefaults.buttonColors(containerColor = Red)) { Text("+ Tạo giftcode") }
                }
                if (made.isNotEmpty()) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Color(0x334ADE80)).padding(10.dp)) {
                    Text("Mã vừa tạo (chạm để chia sẻ):", fontSize = 12.sp)
                    made.forEach { c -> Text(c, fontWeight = FontWeight.Bold, fontSize = 16.sp, modifier = Modifier.clickable {
                        ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "Giftcode Net & Chill: $c — đổi ở Tài khoản › ChillX"), "Gửi giftcode"))
                    }.padding(vertical = 2.dp)) }
                }
            }
            items(data?.optJSONArray("codes")?.objs().orEmpty(), key = { "c" + it.optString("key") }) { g ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Card).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(g.optString("code"), fontWeight = FontWeight.Bold, color = if (g.optBoolean("active")) Color.White else Color.Gray)
                        Text(listOfNotNull(if (g.optString("kind") == "trial") "Phiếu trải nghiệm" else null, g.optInt("months").takeIf { it > 0 }?.let { "$it tháng" }, g.optInt("days").takeIf { it > 0 }?.let { "$it ngày" },
                            g.optLong("coins").takeIf { it > 0 }?.let { "$it Coin" }, "dùng ${g.optInt("uses")}/${g.optInt("max")}", g.optString("note").takeIf { it.isNotEmpty() && it != "null" }).joinToString(" · "), color = Color.Gray, fontSize = 12.sp)
                    }
                    Switch(g.optBoolean("active"), { on -> scope.launch { runCatching { state.api.patch("/api/chillx/codes/${g.optString("key")}", JSONObject().put("active", on)) }; load() } })
                }
            }
        }
    }
    if (making) {
        var kind by remember { mutableStateOf("gift") }; var months by remember { mutableStateOf("1") }; var days by remember { mutableStateOf("") }
        var coins by remember { mutableStateOf("") }; var max by remember { mutableStateOf("1") }; var count by remember { mutableStateOf("1") }; var note by remember { mutableStateOf("") }
        AlertDialog(onDismissRequest = { making = false }, title = { Text("Tạo giftcode") }, text = { Column(Modifier.verticalScroll(rememberScrollState())) {
            Row { FilterChip(kind == "gift", { kind = "gift" }, { Text("Quà tặng") }); Spacer(Modifier.width(8.dp)); FilterChip(kind == "trial", { kind = "trial" }, { Text("Phiếu trải nghiệm") }) }
            if (kind == "gift") OutlinedTextField(months, { months = it.filter(Char::isDigit) }, label = { Text("Số tháng ChillX") }, singleLine = true)
            else OutlinedTextField(days, { days = it.filter(Char::isDigit) }, label = { Text("Số ngày dùng thử") }, singleLine = true)
            if (kind == "gift") OutlinedTextField(coins, { coins = it.filter(Char::isDigit) }, label = { Text("Tặng thêm Coin") }, singleLine = true)
            OutlinedTextField(max, { max = it.filter(Char::isDigit) }, label = { Text("Mỗi mã dùng được mấy lượt") }, singleLine = true)
            OutlinedTextField(count, { count = it.filter(Char::isDigit) }, label = { Text("Tạo bao nhiêu mã (≤ 50)") }, singleLine = true)
            OutlinedTextField(note, { note = it }, label = { Text("Ghi chú") }, singleLine = true)
        } }, confirmButton = { TextButton(onClick = { scope.launch {
            runCatching { JSONObject(state.api.post("/api/chillx/codes", JSONObject().put("kind", kind).put("months", months.toIntOrNull() ?: 0).put("days", days.toIntOrNull() ?: 0)
                .put("coins", coins.toLongOrNull() ?: 0).put("max", max.toIntOrNull() ?: 1).put("count", count.toIntOrNull() ?: 1).put("note", note))) }
                .onSuccess { r -> made = r.optJSONArray("codes")?.let { a -> (0 until a.length()).map { a.optString(it) } } ?: emptyList(); making = false; load() }.onFailure { say(ctx, it.message) }
        } }) { Text("Tạo") } }, dismissButton = { TextButton(onClick = { making = false }) { Text("Huỷ") } })
    }
}

// ---------- Lịch sử cắt quảng cáo ----------
@Composable
fun AdminCutsScreen(state: AppState) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var list by remember { mutableStateOf<List<JSONObject>>(emptyList()) }
    suspend fun load() { list = runCatching { state.api.getArr("/api/cutlog").objs() }.getOrDefault(emptyList()) }
    LaunchedEffect(Unit) { load() }
    val MODES = mapOf("auto" to "Tự động", "smart" to "Dò thông minh", "review" to "Duyệt đoạn AI", "manual" to "Thủ công")
    Column(Modifier.fillMaxSize()) {
        PageHead(state, "Lịch sử cắt quảng cáo")
        val live = list.filter { it.isNull("restoredAt") }
        val secs = live.sumOf { r -> r.optJSONArray("cuts")?.let { a -> (0 until a.length()).sumOf { a.getJSONArray(it).let { c -> c.optDouble(1) - c.optDouble(0) } } } ?: 0.0 }
        Text("${list.size} lần cắt · đã bỏ ${fmtTime(secs)} quảng cáo", color = Color.Gray, modifier = Modifier.padding(horizontal = 16.dp))
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(list, key = { it.optString("id") }) { r ->
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Card).padding(10.dp)) {
                    Text(r.optString("title"), fontWeight = FontWeight.Bold)
                    val cuts = r.optJSONArray("cuts") ?: JSONArray(); val notes = r.optJSONArray("notes") ?: JSONArray()
                    Text("${MODES[r.optString("mode")] ?: ""} · ${dt.format(Date(r.optLong("at")))} · ${r.optString("by")}" + when {
                        !r.isNull("restoredAt") -> " · đã khôi phục"; r.optBoolean("gone") -> " · phim đã xoá"; r.isNull("backup") -> " · đã xoá bản gốc"; else -> "" }, color = Color.Gray, fontSize = 12.sp)
                    Text((0 until cuts.length()).joinToString("   ") { i -> cuts.getJSONArray(i).let { c -> "${fmtTime(c.optDouble(0))}–${fmtTime(c.optDouble(1))}" } + (notes.optString(i).takeIf { it.isNotEmpty() }?.let { " ($it)" } ?: "") },
                        fontSize = 13.sp, color = Color(0xFFDDDDDD))
                    if (!r.isNull("backup")) Row {
                        TextButton(onClick = { scope.launch { runCatching { state.api.post("/api/videos/${r.optString("video")}/restore") }.onSuccess { say(ctx, "Đã khôi phục bản gốc"); state.boot(); load() }.onFailure { say(ctx, it.message) } } }) { Text("Khôi phục bản gốc") }
                        TextButton(onClick = { scope.launch { runCatching { state.api.delete("/api/videos/${r.optString("video")}/backup") }.onSuccess { say(ctx, "Đã xoá bản gốc"); load() } } }) { Text("Xoá bản gốc", color = Color.Gray) }
                    }
                }
            }
        }
    }
}
