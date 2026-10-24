@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package app.netchill

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
    Text(title.tc(), fontSize = 15.sp, color = Color(0xFFD7D7DE), fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 18.dp, top = 20.dp, bottom = 8.dp))
    Column(Modifier.fillMaxWidth().padding(horizontal = 14.dp).clip(RoundedCornerShape(14.dp)).background(Card), content = content)
}

@Composable
private fun NavRow(icon: ImageVector, label: String, sub: String? = null, tint: Color = Color(0xFFFF5A63), click: () -> Unit) =
    Row(Modifier.fillMaxWidth().focusRing(12).clickable(onClick = click).padding(horizontal = 14.dp, vertical = 11.dp), verticalAlignment = Alignment.CenterVertically) {
        IconTile(icon, tint); Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(label.tc(), fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            sub?.let { Text(it, color = Muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) }
        }
        Icon(Icons.Filled.ChevronRight, null, tint = Color(0xFF6B6B75))
    }

// ---------- Trang Quản trị ----------
@Composable
fun AdminScreen(state: AppState) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var upload by remember { mutableStateOf<Uri?>(null) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { upload = it }
    LaunchedEffect(Unit) { prefetchUsers(state) } // bấm vào Tài khoản là hiện ngay
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        PageHead(state, "Quản trị".tc())
        // Nhóm & thứ tự như trang Quản trị trên web; mô tả một dòng
        Section("Phim") {
            NavRow(Icons.Filled.Upload, "Tải phim lên", "Từ điện thoại · tải từng phần, song song") { pick.launch("video/*") }
            RowDivider()
            NavRow(Icons.Filled.VideoLibrary, "Quản lý phim", "Sửa thông tin, ảnh bìa, phụ đề, nén", Color(0xFF6EA8FF)) { state.go(Screen.AdminVideos) }
            RowDivider()
            NavRow(Icons.Filled.Schedule, "Công chiếu hẹn giờ", "Tới giờ tự lên sóng & báo người xem", Color(0xFFFFBE55)) { state.go(Screen.AdminPremiere) }
            RowDivider()
            NavRow(Icons.Filled.ClosedCaption, "Kho phụ đề", "Duyệt, sửa & đăng phụ đề AI", Color(0xFFC08CFF)) { state.go(Screen.AdminSubs) }
        }
        Section("Quảng cáo") {
            NavRow(Icons.Filled.ContentCut, "Lịch sử cắt quảng cáo", "Các lần cắt, khôi phục bản gốc", Color(0xFF3DDBB8)) { state.go(Screen.AdminCuts) }
        }
        Section("Thành viên & doanh thu") {
            NavRow(Icons.Filled.People, "Tài khoản", "Tạo, phân quyền, khoá, ChillX, Coin", Color(0xFF6EA8FF)) { state.go(Screen.AdminUsers) }
            RowDivider()
            NavRow(Icons.Filled.Payments, "ChillX & giftcode", "Duyệt đơn nạp, tạo giftcode", Gold) { state.go(Screen.AdminPay) }
        }
        Section("Hệ thống") {
            NavRow(Icons.Filled.Storage, "Nguồn lưu", "Dung lượng, thêm R2 / Drive / B2", Color(0xFFCCCCCC)) { state.go(Screen.AdminStorage) }
            RowDivider()
            NavRow(Icons.Filled.Campaign, "Báo tập mới ngay", "Gửi thông báo, không chờ 5 phút", Color(0xFF5BD68B)) {
                scope.launch { runCatching { JSONObject(state.api.post("/api/push/run")) }.onSuccess { say(ctx, "Đã báo ${it.optInt("groups")} nhóm, gửi ${it.optInt("sent")} thiết bị") }.onFailure { say(ctx, it.message) } }
            }
        }
        if (AdminJobs.list.isNotEmpty()) Section("Việc đang chạy") {
            for (j in AdminJobs.list) Column(Modifier.fillMaxWidth().padding(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(j.title, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                    if (j.done && j.kind == "adscan" && j.segments.isNotEmpty() && j.videoId != null) TextButton(onClick = { state.go(Screen.AdminCut(j.videoId)) }) { Text("Xem & cắt".tc()) }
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
    val series = state.allTitles.filter { it.isShow }.map { it.name }
    var title by remember { mutableStateOf(uri.lastPathSegment?.substringAfterLast('/')?.substringBeforeLast('.') ?: "") }
    var show by remember { mutableStateOf("") }
    var ep by remember { mutableStateOf("") }
    var desc by remember { mutableStateOf("") }
    LaunchedEffect(uri) {
        ctx.contentResolver.query(uri, null, null, null, null)?.use { c -> if (c.moveToFirst()) c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME).takeIf { it >= 0 }?.let { title = c.getString(it).substringBeforeLast('.') } }
    }
    LaunchedEffect(show) { if (show.isNotBlank() && ep.isEmpty()) state.allTitles.firstOrNull { it.isShow && it.name.equals(show.trim(), true) }?.let { t -> ep = ((t.episodes.mapNotNull { it.episode }.maxOrNull() ?: 0) + 1).toString() } }
    AlertDialog(onDismissRequest = close, title = { Text("Tải phim lên".tc()) }, text = {
        Column(Modifier.verticalScroll(rememberScrollState())) {
            OutlinedTextField(title, { title = it }, label = { Text("Tên phim / tên tập".tc()) }, singleLine = true)
            OutlinedTextField(show, { show = it }, label = { Text("Thuộc bộ phim (để trống nếu phim lẻ)") }, singleLine = true)
            if (series.isNotEmpty() && show.isEmpty()) Row(Modifier.padding(vertical = 4.dp)) {
                series.take(4).forEach { n -> AssistChip(onClick = { show = n }, label = { Text(n, fontSize = 11.sp, maxLines = 1) }, modifier = Modifier.padding(end = 4.dp)) }
            }
            if (show.isNotBlank()) OutlinedTextField(ep, { ep = it.filter(Char::isDigit) }, label = { Text("Tập số".tc()) }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
            OutlinedTextField(desc, { desc = it }, label = { Text("Mô tả (không bắt buộc)".tc()) }, minLines = 2)
        }
    }, confirmButton = { TextButton(enabled = title.isNotBlank(), onClick = {
        AdminJobs.upload(ctx, AdminJobs.UploadInfo(uri, title.trim(), show.trim().ifEmpty { null }, ep.toIntOrNull(), desc.trim().ifEmpty { null }))
        say(ctx, "Đang tải lên — xem tiến độ ở mục Quản trị"); close()
    }) { Text("Tải lên".tc()) } }, dismissButton = { TextButton(onClick = close) { Text("Huỷ") } })
}

// ---------- Quản lý phim ----------
@Composable
fun AdminVideosScreen(state: AppState) {
    var q by remember { mutableStateOf("") }
    val all = state.allTitles.flatMap { t -> t.episodes.map { t to it } }
    val k = q.trim().lowercase()
    val list = if (k.isEmpty()) all else all.filter { (t, v) -> t.name.lowercase().contains(k) || v.title.lowercase().contains(k) }
    Column(Modifier.fillMaxSize()) {
        PageHead(state, "Quản lý phim".tc())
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
        PageHead(state, "Sửa phim".tc())
        Column(Modifier.padding(horizontal = 16.dp)) {
            AsyncImage(state.api.abs(v.thumb), null, Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(10.dp)).background(Color.Black), contentScale = ContentScale.Crop)
            OutlinedTextField(title, { title = it }, label = { Text("Tên") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(series, { series = it }, label = { Text("Bộ phim (trống = phim lẻ)".tc()) }, singleLine = true, modifier = Modifier.fillMaxWidth())
            if (series.isNotBlank()) OutlinedTextField(ep, { ep = it.filter(Char::isDigit) }, label = { Text("Tập") }, singleLine = true, modifier = Modifier.fillMaxWidth(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
            OutlinedTextField(desc, { desc = it }, label = { Text("Mô tả".tc()) }, minLines = 3, modifier = Modifier.fillMaxWidth())
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 8.dp)) { Text("Độc quyền ChillX", Modifier.weight(1f)); Switch(vip, { vip = it }) }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(publish?.let { "Công chiếu lúc " + dt.format(Date(it)) } ?: "Hẹn giờ công chiếu", Modifier.weight(1f))
                TextButton(onClick = {
                    val c = Calendar.getInstance()
                    android.app.DatePickerDialog(ctx, { _, y, m, d ->
                        android.app.TimePickerDialog(ctx, { _, h, mi -> publish = Calendar.getInstance().apply { set(y, m, d, h, mi, 0) }.timeInMillis }, 20, 0, true).show()
                    }, c.get(Calendar.YEAR), c.get(Calendar.MONTH), c.get(Calendar.DAY_OF_MONTH)).show()
                }) { Text("Chọn giờ".tc()) }
                if (publish != null) TextButton(onClick = { publish = null }) { Text("Bỏ") }
            }
            Button(onClick = {
                scope.launch {
                    val body = JSONObject().put("title", title.trim()).put("series", series.trim()).put("episode", ep.toIntOrNull() ?: JSONObject.NULL).put("description", desc)
                        .apply { if (vip != v.vip) put("vip", if (vip) "chillx" else "off") }
                    if (publish != null) body.put("publishAt", publish)
                    runCatching { state.api.patch("/api/videos/$id", body) }.onSuccess { say(ctx, "Đã lưu"); state.boot() }.onFailure { say(ctx, it.message) }
                }
            }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp), colors = ButtonDefaults.buttonColors(containerColor = Red)) { Text("Lưu thay đổi".tc()) }
            Text("Ảnh bìa & phụ đề".tc(), color = Gold, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 18.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { img.launch("image/*") }) { Text("Đổi ảnh bìa".tc()) }
                OutlinedButton(onClick = { subFile.launch("*/*") }) { Text((if (v.subtitle != null) "Đổi phụ đề" else "Thêm phụ đề").tc() + " (.srt/.vtt)") }
            }
            Text("Xử lý video (ngay trên điện thoại)".tc(), color = Gold, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 18.dp))
            var compressing by remember { mutableStateOf(false) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { AdminJobs.adScan(ctx, v); say(ctx, "Đang dò quảng cáo — xong bấm “Xem & cắt” ở Quản trị") }) { Text("Dò quảng cáo".tc()) }
                OutlinedButton(onClick = { state.go(Screen.AdminCut(id)) }) { Text("Cắt thủ công".tc()) }
                OutlinedButton(enabled = v.hqId == null, onClick = { compressing = true }) { Text((if (v.hqId == null) "Nén phim" else "Đã có bản gốc").tc()) }
            }
            var moving by remember { mutableStateOf(false) }
            if (v.storage != null && v.storage != "link") OutlinedButton(onClick = { moving = true }, modifier = Modifier.padding(top = 8.dp)) { Text("Chuyển kho…") }
            if (moving) MoveDialog(state, v, onDismiss = { moving = false })
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            }
            if (compressing) {
                var h by remember { mutableIntStateOf(720) }
                var drop by remember { mutableStateOf(false) }
                AlertDialog(onDismissRequest = { compressing = false }, title = { Text("Nén phim".tc()) }, text = { Column {
                    Text("Điện thoại nén bằng bộ mã hoá phần cứng (H.264), rồi tải bản nén lên và đổi file. Phim giữ nguyên tiến độ xem, bình luận…", fontSize = 13.sp, color = Color.LightGray)
                    Row(Modifier.padding(top = 8.dp)) { for (x in listOf(480, 720, 1080)) { FilterChip(h == x, { h = x }, { Text("${x}p") }); Spacer(Modifier.width(6.dp)) } }
                    Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(drop, { drop = it }); Text("Xoá bản gốc (không giữ làm bản chất lượng cao)", fontSize = 13.sp) }
                    Text("Giữ ứng dụng mở trong lúc nén; phim dài có thể mất vài chục phút.", fontSize = 12.sp, color = Color.Gray)
                } }, confirmButton = { TextButton(onClick = { compressing = false; AdminJobs.compress(ctx, v, h, drop); say(ctx, "Đang nén — xem tiến độ ở Quản trị") }) { Text("Nén") } },
                    dismissButton = { TextButton(onClick = { compressing = false }) { Text("Huỷ") } })
            }
            var subKind by remember { mutableStateOf<String?>(null) }
            Text("Phụ đề AI (vào Kho sub chờ duyệt)".tc(), color = Gold, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 18.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { subKind = "studio" }) { Text("Phụ đề studio".tc()) }
                if (v.aiSrc != null) OutlinedButton(onClick = { subKind = "retr" }) { Text("Dịch lại".tc()) }
                if (v.subtitle != null || v.aiSub != null) OutlinedButton(onClick = { subKind = "upgrade" }) { Text("Nâng cấp".tc()) }
            }
            subKind?.let { k ->
                EngineDialog(state, onDismiss = { subKind = null }) { eng ->
                    subKind = null; AdminJobs.subtitle(ctx, v, k, engine = eng)
                    say(ctx, when (k) { "retr" -> "Đang dịch lại"; "upgrade" -> "Đang nâng cấp phụ đề"; else -> "Đang làm phụ đề studio — xem tiến độ ở Quản trị" })
                }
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
private val SUB_ST = mapOf("pending" to "Chờ duyệt", "working" to "Đang làm", "paused" to "Tạm dừng", "approved" to "Đã duyệt", "replaced" to "Đã thay",
    "archived" to "Lưu trữ", "rejected" to "Từ chối")
private val SUB_KIND = mapOf("studio" to "Phụ đề studio", "retr" to "Dịch lại", "upgrade" to "Nâng cấp", "import" to "Phụ đề đang dùng", "file" to "Nhập từ file")
private val QA_KINDS = mapOf("meaning" to "Sai nghĩa", "missing" to "Thiếu / thừa ý", "pronoun" to "Xưng hô", "name" to "Tên riêng", "grammar" to "Chính tả",
    "unnatural" to "Câu cứng", "untranslated" to "Chưa dịch")
private val SUB_TABS = listOf("pending" to "Chờ duyệt", "work" to "Đang làm", "approved" to "Đã duyệt", "archive" to "Lưu trữ", "rejected" to "Từ chối", "reports" to "Báo lỗi")
private fun subTabOf(st: String) = when (st) { "working", "paused" -> "work"; "archived", "replaced" -> "archive"; else -> st }

/** Dựng VTT ngay trên máy (máy chủ chỉ kiểm tra rồi lưu → bản dài không bị quá tải 503) */
fun buildVtt(cues: List<Cue>): String {
    fun ts(x: Double): String { val ms = (x * 1000).toLong().coerceAtLeast(0); return "%02d:%02d:%02d.%03d".format(ms / 3_600_000, ms / 60_000 % 60, ms / 1000 % 60, ms % 1000) }
    return "WEBVTT\n\n" + cues.filter { it.t.isNotBlank() }.joinToString("\n") { "${ts(it.s)} --> ${ts(maxOf(it.e, it.s + 0.5))}\n${it.t.trim()}\n" }
}

@Composable
private fun QaBadge(score: Double, n: Int) {
    val c = when { score >= 8 -> Color(0xFF8BC34A); score >= 6 -> Gold; else -> Color(0xFFFF8A80) }
    Text("AI chấm %.1f/10".format(score) + if (n > 0) " · $n câu nghi lỗi" else "", color = c, fontSize = 12.sp, fontWeight = FontWeight.Bold)
}

@Composable
fun AdminSubsScreen(state: AppState) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var data by remember { mutableStateOf<JSONObject?>(null) }
    var reports by remember { mutableStateOf<JSONObject?>(null) }
    var tab by remember { mutableStateOf("pending") }
    suspend fun load() { data = runCatching { state.api.getObj("/api/subs") }.getOrNull() }
    suspend fun loadReports() { reports = runCatching { state.api.getObj("/api/subreports?status=open") }.getOrNull() }
    LaunchedEffect(Unit) { load(); loadReports() }
    var reqFor by remember { mutableStateOf<Video?>(null) }
    var reopen by remember { mutableStateOf<JSONObject?>(null) }
    reqFor?.let { v -> EngineDialog(state, onDismiss = { reqFor = null }) { eng -> reqFor = null; AdminJobs.subtitle(ctx, v, "studio", engine = eng); say(ctx, "Đang làm phụ đề studio") } }
    reopen?.let { s -> ReopenDialog(onDismiss = { reopen = null }) { takedown ->
        reopen = null
        scope.launch {
            runCatching { state.api.post("/api/subs/${s.optString("id")}/reopen", JSONObject().put("takedown", takedown)) }
                .onSuccess { say(ctx, if (takedown) "Đã hoàn lại và gỡ khỏi phim" else "Đã hoàn lại — phim vẫn dùng bản này tới khi duyệt lại"); load(); state.boot() }
                .onFailure { say(ctx, it.message) }
        }
    } }
    val subs = data?.optJSONArray("subs")?.objs().orEmpty()
    val reps = reports?.optJSONArray("reports")?.objs().orEmpty()
    val running = AdminJobs.list.filter { !it.done && it.error == null && it.kind == "sub" }.map { it.title }
    Column(Modifier.fillMaxSize()) {
        PageHead(state, "Kho sub".tc())
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val req = data?.optJSONArray("requests")?.objs().orEmpty()
            if (req.isNotEmpty()) item { Text("Thành viên đang xin phụ đề".tc(), color = Gold, fontWeight = FontWeight.Bold) }
            items(req, key = { "r" + it.optString("video") }) { r ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Card).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { Text(r.optString("title"), fontWeight = FontWeight.Bold); Text("${r.optInt("n")} người xin", color = Color.Gray, fontSize = 12.sp) }
                    state.library?.video(r.optString("video"))?.let { v -> Button(onClick = { reqFor = v }, colors = ButtonDefaults.buttonColors(containerColor = Red)) { Text("Làm sub".tc()) } }
                }
            }
            item {
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    for ((k, l) in SUB_TABS) FilterChip(tab == k, { tab = k }, { Text("${l.tc()} ${if (k == "reports") reps.size else subs.count { subTabOf(it.optString("status")) == k }}") })
                }
            }
            if (tab == "reports") {
                if (reps.isEmpty()) item { Text("Không có báo lỗi nào đang mở.", color = Color.Gray) }
                items(reps, key = { "p" + it.optString("id") }) { r -> ReportRow(state, r) { scope.launch { loadReports() } } }
                return@LazyColumn
            }
            val shown = subs.filter { subTabOf(it.optString("status")) == tab }
            if (shown.isEmpty()) item { Text("Không có bản nào.", color = Color.Gray) }
            items(shown, key = { it.optString("id") }) { s ->
                val st = s.optString("status")
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Card).clickable(enabled = st != "working" && st != "paused") { state.go(Screen.AdminSub(s.optString("id"))) }.padding(10.dp)) {
                    Text(s.optString("title"), fontWeight = FontWeight.Bold)
                    Text("${SUB_KIND[s.optString("kind")] ?: s.optString("kind")} · ${SUB_ST[st] ?: st}" + (if (s.optInt("lines") > 0) " · ${s.optInt("lines")} câu" else "") +
                        (if (st == "working" || st == "paused") " · đã làm ${s.optDouble("pct").toInt()}%" else "") + " · " + dt.format(Date(s.optLong("updated"))), color = Color.Gray, fontSize = 12.sp)
                    if (!s.isNull("qa_score")) QaBadge(s.optDouble("qa_score"), s.optInt("qa_n"))
                    s.optString("note").takeIf { it.isNotEmpty() && it != "null" }?.let { Text(it, color = Color(0xFFFF8A80), fontSize = 12.sp) }
                    Row {
                        if ((st == "paused" || st == "working") && running.none { it.endsWith(s.optString("title")) }) state.library?.video(s.optString("video"))?.let { v ->
                            TextButton(onClick = { AdminJobs.subtitle(ctx, v, s.optString("kind"), s.optInt("best", 1) == 1); say(ctx, "Đang làm tiếp từ chỗ đã lưu") }) { Text("▶ Làm tiếp".tc()) }
                        }
                        if (st == "pending") TextButton(onClick = { state.go(Screen.AdminSub(s.optString("id"))) }) { Text("Xem & duyệt".tc()) }
                        if (st == "approved") TextButton(onClick = { reopen = s }) { Text("↩ Hoàn lại".tc()) }
                        if (st in listOf("archived", "replaced", "rejected")) TextButton(onClick = {
                            scope.launch { runCatching { state.api.post("/api/subs/${s.optString("id")}/restore") }.onSuccess { say(ctx, "Đã đưa về Chờ duyệt"); tab = "pending" }.onFailure { say(ctx, it.message) }; load() }
                        }) { Text("Khôi phục".tc()) }
                        if (st != "approved") TextButton(onClick = { scope.launch { runCatching { state.api.delete("/api/subs/${s.optString("id")}") }; load() } }) { Text("Xoá", color = Color.Gray) }
                    }
                }
            }
        }
    }
}

@Composable
private fun ReopenDialog(onDismiss: () -> Unit, go: (Boolean) -> Unit) {
    AlertDialog(onDismissRequest = onDismiss, title = { Text("Hoàn lại để sửa".tc()) }, text = {
        Text("Bản này về lại Chờ duyệt để sửa. Trong lúc sửa, phim vẫn dùng bản này — hoặc gỡ khỏi phim và dùng lại phụ đề trước đó.")
    }, confirmButton = { TextButton(onClick = { go(false) }) { Text("Giữ trên phim".tc()) } },
        dismissButton = { Row { TextButton(onClick = { go(true) }) { Text("Gỡ khỏi phim", color = Color(0xFFFF8A80)) }; TextButton(onClick = onDismiss) { Text("Huỷ") } } })
}

/** Một báo lỗi của thành viên: xem câu, sửa / áp dụng ngay vào phụ đề đang đăng, hoặc bỏ qua */
@Composable
private fun ReportRow(state: AppState, r: JSONObject, reload: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var fix by remember(r.optString("id")) { mutableStateOf(r.optString("fix").takeIf { it != "null" }.orEmpty()) }
    val kind = SUB_REPORT_KINDS.toMap()[r.optString("kind")] ?: "Khác"
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Card).padding(10.dp)) {
        Text(r.optString("title"), fontWeight = FontWeight.Bold)
        Text("$kind · ${if (r.optString("track") == "ai") "Phụ đề AI" else "Phụ đề"} · ${fmtTime(r.optDouble("t"))} · ${r.optString("username").takeIf { it != "null" } ?: "?"} · ${dt.format(Date(r.optLong("created")))}",
            color = Color.Gray, fontSize = 12.sp, modifier = Modifier.clickable {
                ctx.startActivity(Intent(ctx, PlayerActivity::class.java).putExtra("id", r.optString("video")).putExtra("t", (r.optDouble("t") - 1).coerceAtLeast(0.0)))
            })
        r.optString("text").takeIf { it.isNotEmpty() && it != "null" }?.let { Text("“$it”", color = Color(0xFFEE8888), fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp)) }
        r.optString("note").takeIf { it.isNotEmpty() && it != "null" }?.let { Text("Ghi chú: $it", color = Color.LightGray, fontSize = 12.sp) }
        OutlinedTextField(fix, { fix = it }, label = { Text("Sửa thành".tc()) }, modifier = Modifier.fillMaxWidth().padding(top = 4.dp), textStyle = LocalTextStyle.current.copy(fontSize = 14.sp))
        Row {
            TextButton(enabled = fix.isNotBlank(), onClick = {
                scope.launch { runCatching { state.api.post("/api/subreports/${r.optString("id")}/apply", JSONObject().put("text", fix.trim())) }
                    .onSuccess { say(ctx, "Đã sửa câu trên phim"); reload() }.onFailure { say(ctx, it.message) } }
            }) { Text("✓ Áp dụng".tc()) }
            TextButton(onClick = { scope.launch { runCatching { state.api.put("/api/subreports/${r.optString("id")}", JSONObject().put("status", "dismissed")) }; reload() } }) { Text("Bỏ qua", color = Color.Gray) }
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
    var onlyQa by remember { mutableStateOf(false) }
    var reopen by remember { mutableStateOf(false) }
    suspend fun load() {
        x = runCatching { state.api.getObj("/api/subs/$sid") }.getOrNull()
        lines = parseVtt(x?.optString("vtt").orEmpty(), keepTags = true); edits.clear()
    }
    LaunchedEffect(sid) { load() }
    val src = remember(x) { parseVtt(x?.optString("src").takeIf { it != "null" }.orEmpty()) }
    val old = remember(x) { parseVtt(x?.optString("old").takeIf { it != "null" }.orEmpty()) }
    // AI tự chấm: câu nghi lỗi gắn vào câu gần thời điểm nhất
    val qa = remember(x) { x?.optString("qa")?.takeIf { it.startsWith("{") }?.let { runCatching { JSONObject(it) }.getOrNull() } }
    val qaAt = remember(qa, lines) {
        val m = mutableMapOf<Int, JSONObject>()
        qa?.optJSONArray("issues")?.objs()?.filter { it.isNull("done") || !it.has("done") }?.forEach { it2 ->
            val t = it2.optDouble("s"); val i = lines.indices.minByOrNull { k -> kotlin.math.abs(lines[k].s - t) }
            if (i != null && kotlin.math.abs(lines[i].s - t) < 3) m[i] = it2
        }
        m
    }
    val norm = { s: String -> s.replace(Regex("\\s+"), " ").trim() }
    val st = x?.optString("status")
    val pending = st == "pending"
    // Câu có hiệu ứng (<c.fx-…>) → sửa chữ nhưng giữ hiệu ứng
    val tagRe = Regex("<[^>]+>")
    fun shown(c: Cue) = c.t.replace(tagRe, "")
    fun vtt() = buildVtt(lines.mapIndexed { i, c -> edits[i]?.let { e -> c.copy(t = Regex("^<c\\.fx-[a-z.]+>").find(c.t)?.let { "${it.value}$e</c>" } ?: e) } ?: c })
    if (reopen) ReopenDialog(onDismiss = { reopen = false }) { takedown ->
        reopen = false
        scope.launch {
            runCatching { state.api.post("/api/subs/$sid/reopen", JSONObject().put("takedown", takedown)) }
                .onSuccess { say(ctx, "Đã hoàn lại — sửa rồi duyệt lại"); load(); state.boot() }.onFailure { say(ctx, it.message) }
        }
    }
    Column(Modifier.fillMaxSize()) {
        PageHead(state, x?.optString("title") ?: "Kho sub")
        val changed = if (old.size == lines.size) lines.indices.count { norm(old[it].t) != norm(shown(lines[it])) } else 0
        Text("${SUB_KIND[x?.optString("kind")] ?: ""} · ${SUB_ST[st] ?: ""} · ${lines.size} câu" + (if (old.isNotEmpty()) " · AI sửa $changed câu" else "") +
            (if (edits.isNotEmpty()) " · bạn sửa ${edits.size} câu" else ""), color = Color.Gray, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp))
        qa?.let { Box(Modifier.padding(horizontal = 16.dp)) { QaBadge(it.optDouble("score"), qaAt.size) } }
        x?.optString("note")?.takeIf { it.isNotEmpty() && it != "null" }?.let { Text(it, color = Color(0xFFFF8A80), fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp)) }
        Row(Modifier.padding(horizontal = 12.dp).horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            if (pending) {
                Button(onClick = {
                    scope.launch {
                        runCatching { if (edits.isNotEmpty()) state.api.put("/api/subs/$sid/lines", JSONObject().put("vtt", vtt())); state.api.post("/api/subs/$sid/approve") }
                            .onSuccess { say(ctx, "Đã duyệt — mọi tài khoản đã xem được"); state.boot(); state.back() }.onFailure { say(ctx, it.message) }
                    }
                }, colors = ButtonDefaults.buttonColors(containerColor = Red)) { Text("Duyệt & đăng".tc()) }
                OutlinedButton(onClick = { scope.launch { runCatching { state.api.put("/api/subs/$sid/lines", JSONObject().put("vtt", vtt())) }
                    .onSuccess { say(ctx, "Đã lưu"); load() }.onFailure { say(ctx, it.message) } } }, enabled = edits.isNotEmpty()) { Text("Lưu") }
                TextButton(onClick = { scope.launch { runCatching { state.api.post("/api/subs/$sid/reject", JSONObject()) }.onSuccess { say(ctx, "Đã từ chối"); state.back() } } }) { Text("Từ chối".tc()) }
            }
            if (st == "approved") OutlinedButton(onClick = { reopen = true }) { Text("↩ Hoàn lại để sửa".tc()) }
            if (st in listOf("archived", "replaced", "rejected")) OutlinedButton(onClick = {
                scope.launch { runCatching { state.api.post("/api/subs/$sid/restore") }.onSuccess { say(ctx, "Đã đưa về Chờ duyệt"); load() }.onFailure { say(ctx, it.message) } }
            }) { Text("Khôi phục về Chờ duyệt".tc()) }
        }
        Row(Modifier.padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            if (old.isNotEmpty()) { Checkbox(onlyChanged, { onlyChanged = it; if (it) onlyQa = false }); Text("Câu AI đã sửa", fontSize = 13.sp) }
            if (qaAt.isNotEmpty()) { Checkbox(onlyQa, { onlyQa = it; if (it) onlyChanged = false }); Text("Câu AI nghi lỗi (${qaAt.size})", fontSize = 13.sp) }
        }
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            val idx = lines.indices.filter { (!onlyChanged || (old.size == lines.size && norm(old[it].t) != norm(shown(lines[it])))) && (!onlyQa || it in qaAt) }
            items(idx, key = { it }) { i ->
                val c = lines[i]
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(Card).padding(8.dp)) {
                    Row {
                        Text(fmtTime(c.s), color = Gold, fontSize = 12.sp, modifier = Modifier.clickable {
                            state.library?.let { ctx.startActivity(Intent(ctx, PlayerActivity::class.java).putExtra("id", x?.optString("video")).putExtra("t", c.s - 1)) }
                        })
                        src.getOrNull(i)?.takeIf { src.size == lines.size }?.let { Text("  " + it.t, color = Color(0xFF99AABB), fontSize = 12.sp) }
                    }
                    old.getOrNull(i)?.takeIf { old.size == lines.size && norm(it.t) != norm(shown(c)) }?.let { Text("Cũ: " + it.t, color = Color(0xFFEE8888), fontSize = 12.sp) }
                    qaAt[i]?.let { q ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("🧪 ${QA_KINDS[q.optString("kind")] ?: "Nghi lỗi"}" + q.optString("note").takeIf { it.isNotEmpty() }?.let { ": $it" }.orEmpty(),
                                color = Gold, fontSize = 12.sp, modifier = Modifier.weight(1f))
                            q.optString("fix").takeIf { it.isNotEmpty() && pending }?.let { f -> TextButton(onClick = { edits[i] = f }) { Text("Dùng gợi ý", fontSize = 12.sp) } }
                        }
                        q.optString("fix").takeIf { it.isNotEmpty() }?.let { Text("Gợi ý: $it", color = Color(0xFF8BC34A), fontSize = 12.sp) }
                    }
                    if (pending) OutlinedTextField(edits[i] ?: shown(c), { edits[i] = it }, modifier = Modifier.fillMaxWidth(), textStyle = LocalTextStyle.current.copy(fontSize = 14.sp))
                    else Text(shown(c), fontSize = 14.sp)
                }
            }
        }
    }
}

// ---------- Tài khoản ----------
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
        PageHead(state, "ChillX & thanh toán".tc())
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val orders = data?.optJSONArray("orders")?.objs().orEmpty()
            item { Text("Đơn nạp / mua".tc(), color = Gold, fontWeight = FontWeight.Bold) }
            if (orders.isEmpty()) item { Text("Chưa có đơn nào.", color = Color.Gray) }
            items(orders, key = { "o" + it.optString("id") }) { o ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Card).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("${o.optString("username")} · ${money(o.optLong("amount"))}đ" + if (o.optString("kind") == "topup") " (nạp Coin)" else " (${o.optInt("months")} tháng)", fontWeight = FontWeight.Bold)
                        Text("Mã ${o.optString("code")} · ${mapOf("pending" to "chờ thanh toán", "paid" to "đã thanh toán", "cancelled" to "đã huỷ")[o.optString("status")]} · " + dt.format(Date(o.optLong("created"))), color = Color.Gray, fontSize = 12.sp)
                    }
                    if (o.optString("status") == "pending") {
                        TextButton(onClick = { scope.launch { runCatching { state.api.post("/api/chillx/orders/${o.optString("id")}/confirm") }.onSuccess { say(ctx, "Đã xác nhận nhận tiền"); load() }.onFailure { say(ctx, it.message) } } }) { Text("Đã nhận".tc()) }
                        TextButton(onClick = { scope.launch { runCatching { state.api.post("/api/chillx/orders/${o.optString("id")}/cancel") }; load() } }) { Text("Huỷ", color = Color.Gray) }
                    }
                }
            }
            item {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 12.dp)) {
                    Text("Giftcode", color = Gold, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                    Button(onClick = { making = true }, colors = ButtonDefaults.buttonColors(containerColor = Red)) { Text("+ Tạo giftcode".tc()) }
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
        AlertDialog(onDismissRequest = { making = false }, title = { Text("Tạo giftcode".tc()) }, text = { Column(Modifier.verticalScroll(rememberScrollState())) {
            Row { FilterChip(kind == "gift", { kind = "gift" }, { Text("Quà Tặng") }); Spacer(Modifier.width(8.dp)); FilterChip(kind == "trial", { kind = "trial" }, { Text("Phiếu Trải Nghiệm") }) }
            if (kind == "gift") OutlinedTextField(months, { months = it.filter(Char::isDigit) }, label = { Text("Số tháng ChillX".tc()) }, singleLine = true)
            else OutlinedTextField(days, { days = it.filter(Char::isDigit) }, label = { Text("Số ngày dùng thử".tc()) }, singleLine = true)
            if (kind == "gift") OutlinedTextField(coins, { coins = it.filter(Char::isDigit) }, label = { Text("Tặng thêm Coin".tc()) }, singleLine = true)
            OutlinedTextField(max, { max = it.filter(Char::isDigit) }, label = { Text("Mỗi mã dùng được mấy lượt".tc()) }, singleLine = true)
            OutlinedTextField(count, { count = it.filter(Char::isDigit) }, label = { Text("Tạo bao nhiêu mã (≤ 50)".tc()) }, singleLine = true)
            OutlinedTextField(note, { note = it }, label = { Text("Ghi chú".tc()) }, singleLine = true)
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
        PageHead(state, "Lịch sử cắt quảng cáo".tc())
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
                        TextButton(onClick = { scope.launch { runCatching { state.api.post("/api/videos/${r.optString("video")}/restore") }.onSuccess { say(ctx, "Đã khôi phục bản gốc"); state.boot(); load() }.onFailure { say(ctx, it.message) } } }) { Text("Khôi phục bản gốc".tc()) }
                        TextButton(onClick = { scope.launch { runCatching { state.api.delete("/api/videos/${r.optString("video")}/backup") }.onSuccess { say(ctx, "Đã xoá bản gốc"); load() } } }) { Text("Xoá bản gốc", color = Color.Gray) }
                    }
                }
            }
        }
    }
}


// ---------- Xem & cắt quảng cáo ----------
@Composable
fun AdminCutScreen(state: AppState, id: String) {
    val ctx = LocalContext.current
    val v = state.library?.video(id) ?: run { state.back(); return }
    // Lấy kết quả dò gần nhất của phim này (nếu có); "Cắt thủ công" thì bắt đầu trống
    val job = remember(id) { AdminJobs.list.firstOrNull { it.kind == "adscan" && it.videoId == id && it.done } }
    val segs = remember(id) { mutableStateListOf<AdSeg>().apply { job?.segments?.let { addAll(it) } } }
    val parse = { s: String -> s.trim().split(":").mapNotNull { it.toDoubleOrNull() }.let { p -> when (p.size) { 3 -> p[0] * 3600 + p[1] * 60 + p[2]; 2 -> p[0] * 60 + p[1]; 1 -> p[0]; else -> null } } }
    Column(Modifier.fillMaxSize()) {
        PageHead(state, "Cắt quảng cáo".tc())
        Text(v.title + " · " + fmtTime(v.duration), color = Color.Gray, modifier = Modifier.padding(horizontal = 16.dp))
        Text("Bấm ▶ để xem thử từ 3 giây trước đoạn. Sửa giờ dạng phút:giây. Bản gốc được giữ 7 ngày để khôi phục nếu cắt nhầm.",
            color = Color.Gray, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp))
        LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (segs.isEmpty()) item { Text(if (job != null) "Không thấy quảng cáo. Có thể thêm đoạn thủ công." else "Chưa có đoạn nào — bấm “Thêm đoạn”.", color = Color.Gray) }
            items(segs.size) { i ->
                val sg = segs[i]
                var a by remember(sg) { mutableStateOf(fmtTime(sg.a)) }
                var b by remember(sg) { mutableStateOf(fmtTime(sg.b)) }
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Card).padding(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(sg.on, { sg.on = it })
                        OutlinedTextField(a, { a = it; parse(it)?.let { x -> sg.a = x } }, label = { Text("Từ") }, singleLine = true, modifier = Modifier.weight(1f))
                        Spacer(Modifier.width(6.dp))
                        OutlinedTextField(b, { b = it; parse(it)?.let { x -> sg.b = x } }, label = { Text("Đến") }, singleLine = true, modifier = Modifier.weight(1f))
                        IconButton(onClick = { ctx.startActivity(Intent(ctx, PlayerActivity::class.java).putExtra("id", id).putExtra("t", maxOf(0.0, sg.a - 3))) }) { Icon(Icons.Filled.PlayArrow, "Xem thử", tint = Gold) }
                        IconButton(onClick = { segs.remove(sg) }) { Icon(Icons.Filled.Close, "Bỏ", tint = Color.Gray) }
                    }
                    if (sg.text.isNotEmpty()) Text("AI đọc được: “${sg.text}”", color = Color(0xFFFF8A80), fontSize = 12.sp)
                }
            }
        }
        val chosen = segs.filter { it.on && it.b > it.a }
        Row(Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { segs.add(AdSeg(0.0, minOf(v.duration, 15.0), "")) }) { Text("+ Thêm đoạn".tc()) }
            Button(enabled = chosen.isNotEmpty(), modifier = Modifier.weight(1f), colors = ButtonDefaults.buttonColors(containerColor = Red), onClick = {
                AdminJobs.cut(ctx, v, chosen.map { it.a to it.b }, if (job != null) "review" else "manual", chosen.map { it.text })
                say(ctx, "Đang cắt — xem tiến độ ở Quản trị"); state.back()
            }) { Text("Cắt ${chosen.size} đoạn (${fmtTime(chosen.sumOf { it.b - it.a })})") }
        }
    }
}

// ---------- Nguồn lưu ----------
private val S3_PRESETS = listOf(
    Triple("r2", "Cloudflare R2", "https://<ACCOUNT_ID>.r2.cloudflarestorage.com"),
    Triple("b2", "Backblaze B2", "https://s3.<region>.backblazeb2.com"),
    Triple("c2", "Synology C2 (15 GB)", "https://us-001.s3.synologyc2.net"),
    Triple("tigris", "Tigris (5 GB)", "https://t3.storage.dev"),
    Triple("wasabi", "Wasabi", "https://s3.<region>.wasabisys.com"),
    Triple("other", "S3 khác (MinIO, AWS…)", "https://"),
)

@Composable
fun AdminStorageScreen(state: AppState) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var list by remember { mutableStateOf<List<JSONObject>>(emptyList()) }
    var adding by remember { mutableStateOf<String?>(null) } // "s3" | "gdrive"
    var edit by remember { mutableStateOf<JSONObject?>(null) }
    suspend fun load() { list = runCatching { state.api.getArr("/api/storages").objs() }.getOrDefault(emptyList()) }
    LaunchedEffect(Unit) { load() }
    val gb = { b: Long -> "%.1f GB".format(b / 1e9) }
    Column(Modifier.fillMaxSize()) {
        PageHead(state, "Nguồn lưu".tc())
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(list, key = { it.optString("id") }) { st ->
                val u = st.optJSONObject("usage") ?: JSONObject()
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Card).padding(12.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(st.optString("name"), fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                        if (st.optBoolean("isDefault")) Text("Mặc định", color = Color.Black, fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(Gold).padding(horizontal = 6.dp, vertical = 1.dp))
                    }
                    val used = u.optLong("used"); val lim = u.optLong("limit")
                    Text(if (lim > 0) "${gb(used)} / ${gb(lim)}" else gb(used) + if (u.optInt("active") > 0) " · đang tải ${u.optInt("active")} phim" else "", color = Color.Gray, fontSize = 13.sp)
                    if (lim > 0) LinearProgressIndicator(progress = { (used.toFloat() / lim).coerceIn(0f, 1f) }, Modifier.fillMaxWidth().padding(vertical = 6.dp), color = if (used > lim * 0.9) Color(0xFFE87C03) else Red, trackColor = Color(0x33FFFFFF))
                    Row {
                        TextButton(onClick = { scope.launch { runCatching { JSONObject(state.api.post("/api/storages/${st.optString("id")}/test")) }.onSuccess { say(ctx, it.optString("message", "Kết nối tốt")) }.onFailure { say(ctx, it.message) } } }) { Text("Kiểm tra".tc()) }
                        if (!st.optBoolean("isDefault")) TextButton(onClick = { scope.launch { runCatching { state.api.post("/api/storages/${st.optString("id")}/default") }; load() } }) { Text("Đặt mặc định".tc()) }
                        TextButton(onClick = { edit = st }) { Text("Sửa") }
                        if (st.optString("kind") != "r2b") TextButton(onClick = { scope.launch { runCatching { state.api.delete("/api/storages/${st.optString("id")}") }.onSuccess { say(ctx, "Đã xoá"); load() }.onFailure { say(ctx, it.message) } } }) { Text("Xoá", color = Color.Gray) }
                    }
                }
            }
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = { adding = "s3" }, colors = ButtonDefaults.buttonColors(containerColor = Red)) { Text("+ R2 / B2 / S3") }
                    OutlinedButton(onClick = { adding = "gdrive" }) { Text("+ Google Drive") }
                }
                Text("Khoá bí mật chỉ gửi lên máy chủ của bạn, không hiện lại sau khi lưu.", color = Color.Gray, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
            }
        }
    }
    val kind = adding ?: edit?.optString("kind")
    if (kind != null) {
        val old = edit?.optJSONObject("config") ?: JSONObject()
        var name by remember(kind, edit) { mutableStateOf(edit?.optString("name") ?: "") }
        val fields = when (kind) {
            "s3" -> listOf("preset" to "Loại", "endpoint" to "Endpoint", "region" to "Region (R2: auto)", "bucket" to "Bucket", "accessKeyId" to "Access key ID", "secretAccessKey" to "Secret access key", "prefix" to "Thư mục (không bắt buộc)", "limitGb" to "Giới hạn GB (không bắt buộc)")
            "gdrive" -> listOf("clientId" to "OAuth Client ID", "clientSecret" to "Client secret", "refreshToken" to "Refresh token", "folderId" to "ID thư mục (không bắt buộc)")
            else -> listOf("limitGb" to "Giới hạn GB")
        }
        val values = remember(kind, edit) { mutableStateMapOf<String, String>().apply { for ((k, _) in fields) put(k, old.optString(k).takeIf { it != "null" } ?: if (k == "preset") "r2" else "") } }
        AlertDialog(onDismissRequest = { adding = null; edit = null }, title = { Text((if (edit != null) "Sửa nguồn lưu" else if (kind == "gdrive") "Thêm Google Drive" else "Thêm nguồn S3").tc()) }, text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                OutlinedTextField(name, { name = it }, label = { Text("Tên hiển thị".tc()) }, singleLine = true)
                for ((k, label) in fields) {
                    if (k == "preset") Row(Modifier.horizontalScroll(rememberScrollState()).padding(vertical = 4.dp)) {
                        for ((pk, pl, ep) in S3_PRESETS) FilterChip(values["preset"] == pk, { values["preset"] = pk; if (values["endpoint"].isNullOrBlank() || values["endpoint"]!!.contains("<")) values["endpoint"] = ep; if (pk == "r2") values["region"] = "auto" },
                            { Text(pl.substringBefore(" ("), fontSize = 11.sp) }, modifier = Modifier.padding(end = 4.dp))
                    } else OutlinedTextField(values[k] ?: "", { values[k] = it }, label = { Text(label) }, singleLine = true,
                        placeholder = { if (edit != null && k in listOf("secretAccessKey", "clientSecret", "refreshToken")) Text("(để trống = giữ nguyên)") })
                }
            }
        }, confirmButton = { TextButton(onClick = { scope.launch {
            val cfg = JSONObject().apply { for ((k, v) in values) if (v.isNotBlank()) put(k, v.trim()) }
            // Giống bản web: Tigris dùng endpoint chung, vùng "auto", bucket nằm trong tên miền; C2 / B2 lấy vùng từ endpoint
            when (cfg.optString("preset")) {
                "tigris" -> cfg.put("endpoint", "https://t3.storage.dev").put("region", "auto").put("style", "vhost")
                "c2" -> if (!cfg.has("region")) Regex("""//([a-z]{2}-\d{3})\.s3\.synologyc2""").find(cfg.optString("endpoint"))?.let { cfg.put("region", it.groupValues[1]) }
                "b2" -> if (!cfg.has("region")) Regex("""s3\.([a-z0-9-]+)\.backblazeb2""").find(cfg.optString("endpoint"))?.let { cfg.put("region", it.groupValues[1]) }
            }
            runCatching {
                if (edit != null) JSONObject(state.api.put("/api/storages/${edit!!.optString("id")}", JSONObject().put("name", name).put("config", cfg)))
                else JSONObject(state.api.post("/api/storages", JSONObject().put("kind", kind).put("name", name).put("config", cfg)))
            }.onSuccess { say(ctx, it.optString("message").ifEmpty { "Đã lưu" }); adding = null; edit = null; load() }.onFailure { say(ctx, it.message) }
        } }) { Text("Kiểm tra & lưu".tc()) } }, dismissButton = { TextButton(onClick = { adding = null; edit = null }) { Text("Huỷ") } })
    }
}
