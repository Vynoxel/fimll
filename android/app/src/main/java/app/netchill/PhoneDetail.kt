package app.netchill

import android.content.Intent
import android.os.Build
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import kotlinx.coroutines.launch

// ---------- Trang phim trên điện thoại: bố cục như trang phim của web ----------
// Nền ảnh mờ · poster lớn giữa màn hình (nút phát đỏ ở góc) · nhãn PHIM BỘ / PHIM LẺ · tên phim · nhãn năm / chất lượng / thời lượng ·
// nút Xem đỏ cả hàng · hàng thao tác · các tập dạng ô 2 cột · mô tả · Thông Tin Phim · bình luận · Có Thể Bạn Cũng Thích
@Composable
fun PhoneDetail(state: AppState, t: Title) {
    val ctx = LocalContext.current
    val (resume, rp) = state.resumeOf(t)
    val m = t.meta
    val locked = t.adult && !resume.unlockWatch
    val res = t.episodes.maxOf { it.res ?: 0 }
    val desc = remember(t.description) { t.description.trim().replace(Regex("\\s*\\n\\s*\\n\\s*"), "\n").replace(Regex("[ \\t]+"), " ") }
    var more by remember(t.key) { mutableStateOf(false) }
    var allEps by remember(t.key) { mutableStateOf(false) }
    val similar = remember(t.key, state.titles.size) {
        val gs = m?.genres?.toSet().orEmpty()
        state.titles.filter { it.key != t.key && !it.adult && (gs.isEmpty() || it.meta?.genres?.any { g -> g in gs } == true) }.take(14)
    }
    LazyColumn(Modifier.fillMaxSize().background(Bg)) {
        item {
            Box(Modifier.fillMaxWidth()) {
                // Nền: ảnh phim phóng to, mờ, tối dần xuống nền trang
                Box(Modifier.matchParentSize()) {
                    AsyncImage(state.api.abs(t.backdrop ?: t.poster), null,
                        Modifier.fillMaxSize().then(if (Build.VERSION.SDK_INT >= 31) Modifier.blur(28.dp) else Modifier), contentScale = ContentScale.Crop, alpha = 0.55f)
                    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0f to Color(0x990F1014), 0.55f to Color(0xCC0F1014), 1f to Bg)))
                }
                Column(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.fillMaxWidth()) {
                        IconButton(onClick = { state.back() }, Modifier.align(Alignment.CenterStart)) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại", tint = Color.White) }
                    }
                    // Poster lớn, nút phát tròn đỏ ở góc dưới
                    Box(Modifier.width(200.dp).aspectRatio(2f / 3f)) {
                        Box(Modifier.fillMaxSize().shadow(18.dp, RoundedCornerShape(18.dp)).clip(RoundedCornerShape(18.dp)).background(Card)
                            .clickable(enabled = !locked) { playVideo(ctx, resume) }) {
                            AsyncImage(state.api.abs(t.poster ?: t.backdrop), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                        }
                        if (!locked) Box(Modifier.align(Alignment.BottomEnd).offset(x = (-12).dp, y = (-12).dp).size(48.dp).shadow(10.dp, CircleShape).clip(CircleShape).background(Red)
                            .clickable { playVideo(ctx, resume) }, contentAlignment = Alignment.Center) { Icon(Icons.Filled.PlayArrow, "Phát", tint = Color.White) }
                    }
                    Spacer(Modifier.height(16.dp))
                    Text((if (t.isShow) "Phim bộ" else "Phim lẻ").uppercase(), Modifier.clip(RoundedCornerShape(20.dp)).background(Color(0x2EE50914))
                        .border(1.dp, Color(0x59E50914), RoundedCornerShape(20.dp)).padding(horizontal = 12.dp, vertical = 4.dp),
                        color = Color(0xFFFF5A63), fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                    Spacer(Modifier.height(10.dp))
                    Text(t.name, fontSize = 28.sp, lineHeight = 32.sp, fontWeight = FontWeight.Black, textAlign = TextAlign.Center)
                    m?.originalTitle?.takeIf { it.isNotBlank() && it != t.name }?.let { Text(it, color = Color(0xFFB9B9C2), fontSize = 13.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 4.dp)) }
                    Spacer(Modifier.height(12.dp))
                    // Nhãn: năm · Full HD / 4K · số tập / thời lượng · điểm
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        @Composable fun chip(s: String, bg: Color = Color.Transparent, fg: Color = Color(0xFFE6E6EA), line: Boolean = true) =
                            Text(s, Modifier.clip(RoundedCornerShape(6.dp)).background(bg).then(if (line) Modifier.border(1.dp, Color(0x40FFFFFF), RoundedCornerShape(6.dp)) else Modifier)
                                .padding(horizontal = 9.dp, vertical = 3.dp), color = fg, fontSize = 13.sp, fontWeight = if (bg == Gold) FontWeight.Bold else FontWeight.Medium)
                        m?.year?.let { chip(it.toString()) }
                        if (res >= 1000) chip(if (res >= 2000) "4K" else "Full HD", Gold, Color(0xFF1A1300), false)
                        (if (t.isShow) "${t.episodes.size} tập" else durText(t.first.duration)).takeIf { it.isNotEmpty() }?.let { chip(it) }
                        m?.rating?.let { chip("★ %.1f".format(it), fg = Gold) }
                    }
                    // Đang xem dở: thanh tiến độ + còn bao lâu
                    if (rp != null) Row(Modifier.padding(top = 14.dp).fillMaxWidth(0.8f), verticalAlignment = Alignment.CenterVertically) {
                        LinearProgressIndicator(progress = { rp.pct }, Modifier.weight(1f).height(4.dp).clip(RoundedCornerShape(2.dp)), color = Red, trackColor = Color(0x33FFFFFF))
                        Spacer(Modifier.width(10.dp))
                        Text(if (t.isShow) "Đang xem tập ${resume.episode ?: "?"}" else leftText(resume, rp.pct), color = Color.LightGray, fontSize = 12.sp)
                    }
                    Spacer(Modifier.height(16.dp))
                    Box(Modifier.fillMaxWidth().height(54.dp).shadow(if (locked) 0.dp else 12.dp, RoundedCornerShape(14.dp)).clip(RoundedCornerShape(14.dp))
                        .background(if (locked) Brush.horizontalGradient(listOf(Color(0xFF3A3B44), Color(0xFF3A3B44))) else Brush.horizontalGradient(listOf(Red, Color(0xFFFF3D3D))))
                        .clickable(enabled = !locked) { playVideo(ctx, resume) }, contentAlignment = Alignment.Center) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(if (locked) Icons.Filled.Lock else Icons.Filled.PlayArrow, null, tint = Color.White)
                            Spacer(Modifier.width(8.dp))
                            Text(when {
                                locked -> "Chưa mở khoá"
                                rp != null && t.isShow -> "Xem tiếp tập ${resume.episode ?: "?"}"
                                rp != null -> "Xem tiếp"
                                t.isShow -> "Xem tập ${resume.episode ?: 1}"
                                else -> "Xem ngay"
                            }.tc(), fontWeight = FontWeight.Bold, fontSize = 17.sp, color = Color.White)
                        }
                    }
                    // Nút phụ: Xem từ đầu · Tải về (phim lẻ) — hai nút viên cùng cỡ
                    val pill = Modifier.height(36.dp).clip(RoundedCornerShape(18.dp)).background(Color(0x1FFFFFFF))
                    if ((rp != null && !locked) || (!t.isShow && !t.adult)) Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (rp != null && !locked) Row(pill.clickable { ctx.startActivity(Intent(ctx, PlayerActivity::class.java).putExtra("id", resume.id).putExtra("fromStart", true)) }
                            .padding(horizontal = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.Replay, null, tint = Color.White, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(6.dp)); Text("Xem Từ Đầu", fontSize = 13.sp)
                        }
                        if (!t.isShow && !t.adult) DownloadButton(state, t.first, t, pill.padding(horizontal = 14.dp))
                    }
                    Spacer(Modifier.height(10.dp))
                    TitleActions(state, t)
                }
            }
        }
        item {
            Column(Modifier.padding(horizontal = 16.dp)) {
                if (t.adult) AdultDetailPanel(state, t)
                if (desc.isNotBlank()) {
                    Text(desc, color = Color(0xFFDDDDDD), fontSize = 14.sp, lineHeight = 21.sp, maxLines = if (more) Int.MAX_VALUE else 4, overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 8.dp).clickable { more = !more })
                    if (desc.length > 180) Text(if (more) "Thu Gọn" else "Xem Thêm", color = Color(0xFFFF5A63), fontSize = 13.sp, fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(top = 4.dp).clickable { more = !more })
                }
                m?.genres?.takeIf { it.isNotEmpty() }?.let { gs ->
                    Row(Modifier.padding(top = 12.dp).horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        gs.forEach { g -> Text(g, Modifier.clip(RoundedCornerShape(20.dp)).border(1.dp, Color(0x33FFFFFF), RoundedCornerShape(20.dp)).padding(horizontal = 10.dp, vertical = 4.dp),
                            color = Color(0xFFDDDDDD), fontSize = 12.sp) }
                    }
                }
                ScoreMeter(state, t)
                // Các tập: ô 2 cột như web, tập đang xem đỏ, tập đã xem có vạch tiến độ; nhiều tập thì rút gọn 12 tập đầu
                if (t.isShow) {
                    Row(Modifier.padding(top = 24.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.width(4.dp).height(20.dp).clip(RoundedCornerShape(2.dp)).background(Red)); Spacer(Modifier.width(8.dp))
                        Text("Tập Phim", fontSize = 19.sp, fontWeight = FontWeight.ExtraBold)
                        Spacer(Modifier.width(8.dp)); Text("${t.episodes.size} tập", color = Color.Gray, fontSize = 13.sp)
                    }
                    val shown = if (allEps || t.episodes.size <= 12) t.episodes else t.episodes.take(12)
                    shown.chunked(2).forEach { pair ->
                        Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            pair.forEach { v ->
                                val p = state.progress[v.id]
                                val cur = rp != null && v.id == resume.id
                                Box(Modifier.weight(1f).height(48.dp).clip(RoundedCornerShape(12.dp)).background(if (cur) Red else Card)
                                    .then(if (cur) Modifier else Modifier.border(1.dp, Color(0x14FFFFFF), RoundedCornerShape(12.dp)))
                                    .clickable { playVideo(ctx, v) }) {
                                    Row(Modifier.align(Alignment.Center), verticalAlignment = Alignment.CenterVertically) {
                                        Icon(Icons.Filled.PlayArrow, null, tint = if (cur) Color.White else Color(0xFFB9B9C2), modifier = Modifier.size(18.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text(v.episode?.let { "Tập %02d".format(it) } ?: v.title, maxLines = 1, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.Bold, fontSize = 15.sp, color = if (p != null && p.pct > 0.9f && !cur) Color.Gray else Color.White)
                                    }
                                    if (p != null && !cur) Box(Modifier.align(Alignment.BottomStart).fillMaxWidth(p.pct.coerceIn(0.04f, 1f)).height(3.dp).background(Red))
                                }
                            }
                            if (pair.size == 1) Spacer(Modifier.weight(1f))
                        }
                    }
                    if (t.episodes.size > 12) Text(if (allEps) "Thu Gọn" else "Xem Tất Cả ${t.episodes.size} Tập", color = Color(0xFFFF5A63), fontSize = 14.sp, fontWeight = FontWeight.Bold,
                        modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable { allEps = !allEps }.padding(vertical = 6.dp))
                }
                // Thông tin phim: bảng nhãn – giá trị như web
                Column(Modifier.padding(top = 22.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Card).padding(16.dp)) {
                    Text("Thông Tin Phim", fontSize = 17.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(bottom = 10.dp))
                    @Composable fun row(k: String, v: String?) { if (!v.isNullOrBlank()) Row(Modifier.padding(vertical = 5.dp)) {
                        Text(k, color = Color.Gray, fontSize = 13.sp, modifier = Modifier.width(118.dp)); Text(v, fontSize = 13.sp, modifier = Modifier.weight(1f)) } }
                    row("Loại phim", if (t.isShow) "Phim bộ" else "Phim lẻ")
                    row("Năm phát hành", m?.year?.toString())
                    row(if (t.isShow) "Số tập" else "Thời lượng", if (t.isShow) "${t.episodes.size} tập" else durText(t.first.duration))
                    row("Chất lượng", if (res >= 2000) "4K" else if (res >= 1000) "Full HD" else if (res > 0) "${res}p" else null)
                    row("Quốc gia", m?.countries?.joinToString(", "))
                    row("Độ tuổi", m?.age)
                    if (!t.adult) row("Diễn viên", m?.cast?.take(8)?.joinToString(", "))
                }
            }
        }
        item { CommentsSection(state, t) }
        if (similar.isNotEmpty()) item { PosterRow(state, "Có Thể Bạn Cũng Thích", similar) }
        item { Spacer(Modifier.height(36.dp)) }
    }
}

// ---------- Khung điểm như web: vòng điểm IMDb / TMDB + điểm Net&Chill (trung bình các đánh giá có sao) ----------
fun scoreColor(v: Double) = Color(if (v >= 8) 0xFF46D369 else if (v >= 6.5) 0xFFF5C518 else if (v >= 5) 0xFFF39C12 else 0xFFE50914)
fun scoreWord(v: Double) = if (v >= 8.5) "Xuất Sắc" else if (v >= 7.5) "Rất Hay" else if (v >= 6.5) "Khá Hay" else if (v >= 5) "Trung Bình" else "Chưa Hay"
private fun fmtVotes(n: Int) = if (n >= 1_000_000) "%.1f triệu".format(n / 1e6).replace(",0 ", " ").replace(".0 ", " ") else if (n >= 1000) "${n / 1000} nghìn" else "$n"

@Composable
fun ScoreMeter(state: AppState, t: Title) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var nc by remember(t.webId) { mutableStateOf<Pair<Double, Int>?>(null) }
    var mine by remember(t.webId) { mutableStateOf<org.json.JSONObject?>(null) }
    var pick by remember(t.webId) { mutableIntStateOf(0) }
    var sending by remember { mutableStateOf(false) }
    LaunchedEffect(t.webId, state.commentsRev) {
        val all = runCatching { state.api.getArr("/api/comments?title=" + android.net.Uri.encode(t.webId)) }.getOrNull()?.let { a -> (0 until a.length()).map { a.getJSONObject(it) } } ?: return@LaunchedEffect
        val rv = all.filter { it.optString("kind") == "review" && it.optInt("stars") > 0 }
        nc = rv.map { it.optInt("stars") }.takeIf { it.isNotEmpty() }?.let { it.average() to it.size }
        mine = rv.firstOrNull { it.optBoolean("mine") }
        pick = mine?.optInt("stars") ?: 0
    }
    val cards = t.meta?.scores.orEmpty().map { (v, src, votes) -> Triple(v, src, if (votes > 0) "${fmtVotes(votes)} lượt chấm" else "trên thang 10") } +
        listOfNotNull(nc?.let { (v, n) -> Triple(v, "Net&Chill", "$n đánh giá") })
    // Điểm của bạn: chạm sao để chấm (1–10) — giống ô chấm điểm của web, chấm lại thì thay điểm cũ, giữ lời đánh giá
    if (!state.offline) Column(Modifier.padding(top = 16.dp).fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Card)
        .border(1.dp, if (mine != null) Color(0x59F5C518) else Color(0x14FFFFFF), RoundedCornerShape(14.dp)).padding(horizontal = 12.dp, vertical = 10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Điểm Của Bạn", fontWeight = FontWeight.ExtraBold, fontSize = 15.sp, modifier = Modifier.weight(1f))
            Text(if (pick > 0) "$pick/10 · ${scoreWord(pick.toDouble())}" else "Chạm sao để chấm", color = if (pick > 0) scoreColor(pick.toDouble()) else Color.Gray,
                fontSize = 13.sp, fontWeight = if (pick > 0) FontWeight.Bold else FontWeight.Normal)
        }
        Row(Modifier.padding(top = 6.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            for (i in 1..10) Box(Modifier.size(30.dp).clip(CircleShape).clickable(enabled = !sending) {
                if (mine?.optInt("stars") == i) return@clickable
                val old = mine; pick = i; sending = true
                scope.launch {
                    val body = org.json.JSONObject().put("title", t.webId).put("kind", "review").put("stars", i)
                        .put("text", old?.optString("text").orEmpty()).put("spoiler", old?.optBoolean("spoiler") == true)
                        .put("author", state.profile?.name ?: state.user?.name ?: "")
                    runCatching { state.api.post("/api/comments", body) }
                        .onSuccess { state.commentsRev++; toast(ctx, if (old == null) "Đã chấm $i/10" else "Đã đổi thành $i/10") }
                        .onFailure { pick = old?.optInt("stars") ?: 0; toast(ctx, it.message) }
                    sending = false
                }
            }, contentAlignment = Alignment.Center) {
                Icon(if (i <= pick) Icons.Filled.Star else Icons.Filled.StarBorder, "$i sao", tint = if (i <= pick) Gold else Color(0x80FFFFFF), modifier = Modifier.size(24.dp))
            }
        }
    }
    if (cards.isEmpty()) return
    // Hai thẻ mỗi hàng cho vừa màn hình điện thoại
    Column(Modifier.padding(top = 16.dp)) { cards.chunked(2).forEach { pair -> Row(Modifier.padding(bottom = 10.dp).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        pair.forEach { (v, src, sub) ->
            val c = scoreColor(v)
            Row(Modifier.weight(1f).clip(RoundedCornerShape(14.dp)).background(Card).border(1.dp, Color(0x14FFFFFF), RoundedCornerShape(14.dp)).padding(10.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(50.dp), contentAlignment = Alignment.Center) {
                    androidx.compose.foundation.Canvas(Modifier.fillMaxSize().padding(3.dp)) {
                        val w = 5.dp.toPx()
                        val st = androidx.compose.ui.graphics.drawscope.Stroke(w, cap = androidx.compose.ui.graphics.StrokeCap.Round)
                        drawCircle(Color(0x26FFFFFF), style = androidx.compose.ui.graphics.drawscope.Stroke(w))
                        drawArc(c, -90f, (360f * v / 10f).toFloat(), false, style = st)
                    }
                    Text("%.1f".format(v), fontWeight = FontWeight.Black, fontSize = 14.sp)
                }
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text(if (src == "Điểm") "★ Điểm" else src, fontSize = 11.sp, fontWeight = FontWeight.Black, maxLines = 1,
                        color = when (src) { "IMDb" -> Color(0xFF1A1300); "TMDB" -> Color(0xFF032541); else -> Color.White },
                        modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(when (src) { "IMDb" -> Color(0xFFF5C518); "TMDB" -> Color(0xFF01B4E4); "Net&Chill" -> Red; else -> Color(0x33FFFFFF) })
                            .padding(horizontal = 6.dp, vertical = 1.dp))
                    Text(scoreWord(v), fontWeight = FontWeight.Bold, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 3.dp))
                    Text(sub, color = Color.Gray, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Box(Modifier.padding(top = 5.dp).fillMaxWidth().height(4.dp).clip(RoundedCornerShape(2.dp)).background(Color(0x26FFFFFF))) {
                        Box(Modifier.fillMaxWidth((v / 10).toFloat().coerceIn(0f, 1f)).fillMaxHeight().background(c))
                    }
                }
            }
        }
        if (pair.size == 1) Spacer(Modifier.weight(1f))
    } } }
}

private fun toast(ctx: android.content.Context, t: String?) = android.widget.Toast.makeText(ctx, t ?: "Lỗi", android.widget.Toast.LENGTH_SHORT).show()
