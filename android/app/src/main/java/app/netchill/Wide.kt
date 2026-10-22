package app.netchill

import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// Bố cục ngang kiểu TV: Nintendo Switch (LineageOS), máy tính bảng nằm ngang.
// Ảnh bìa ngang có chữ bên trái, thanh menu dọc, trang phim có poster + lưới tập — thay cho bố cục dọc của điện thoại.

/** Màn ngang đủ rộng (Switch 1280×720, máy tính bảng xoay ngang) */
@Composable
fun isWide(): Boolean {
    val c = LocalConfiguration.current
    return BuildConfig.SWITCH || (c.screenWidthDp > c.screenHeightDp && c.screenWidthDp >= 600)
}

private fun durText(sec: Double): String {
    val m = if (sec > 0) (sec / 60).toInt().coerceAtLeast(1) else 0
    return when { m >= 60 -> "${m / 60} giờ ${m % 60} phút"; m > 0 -> "$m phút"; else -> "" }
}

/** Nhãn nhỏ: năm, Full HD / 4K, số tập / thời lượng, thể loại */
@Composable
fun TitleChips(t: Title) {
    val res = t.episodes.maxOf { it.res ?: 0 }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        @Composable fun chip(s: String, bg: Color = Color(0x2EFFFFFF), fg: Color = Color(0xFFE6E6EA)) =
            Text(s, Modifier.clip(RoundedCornerShape(5.dp)).background(bg).padding(horizontal = 7.dp, vertical = 2.dp), color = fg, fontSize = 12.sp,
                fontWeight = if (bg == Gold) FontWeight.Bold else FontWeight.Normal)
        t.meta?.year?.let { chip(it.toString()) }
        if (res >= 1000) chip(if (res >= 2000) "4K" else "Full HD", Gold, Color(0xFF1A1300))
        (if (t.isShow) "${t.episodes.size} tập" else durText(t.first.duration)).takeIf { it.isNotEmpty() }?.let { chip(it) }
        t.meta?.genres?.take(2)?.takeIf { it.isNotEmpty() }?.let { Text(it.joinToString(" · "), color = Color.LightGray, fontSize = 13.sp, maxLines = 1) }
    }
}

@Composable
private fun ResumeLine(state: AppState, t: Title, v: Video, pct: Float) {
    val left = state.progress[v.id]?.let { (v.duration * (1 - it.pct)).coerceAtLeast(0.0) } ?: 0.0
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 10.dp)) {
        LinearProgressIndicator(progress = { pct }, Modifier.width(120.dp).height(4.dp).clip(RoundedCornerShape(2.dp)), color = Red, trackColor = Color(0x44FFFFFF))
        Spacer(Modifier.width(10.dp))
        Text((if (t.isShow) "Tập ${v.episode ?: "?"} · " else "") + "còn " + (durText(left).ifEmpty { "ít phút" }), color = Color(0xFFD7D7DE), fontSize = 13.sp)
    }
}

/** Nút có biểu tượng: trắng (chính) hoặc xám trong */
@Composable
fun WideButton(label: String, icon: androidx.compose.ui.graphics.vector.ImageVector, primary: Boolean, enabled: Boolean = true, click: () -> Unit) {
    Button(onClick = click, enabled = enabled, modifier = Modifier.height(42.dp).focusRing(8), shape = RoundedCornerShape(8.dp),
        contentPadding = PaddingValues(horizontal = 16.dp),
        colors = if (primary) ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color.Black)
        else ButtonDefaults.buttonColors(containerColor = Color(0x40808080), contentColor = Color.White)) {
        Icon(icon, null, Modifier.size(20.dp)); Spacer(Modifier.width(6.dp)); Text(label, fontWeight = FontWeight.Bold, fontSize = 14.sp)
    }
}

/** Ảnh bìa trang chủ: phim đang xem dở + vài phim mới, tự đổi sau 9 giây */
@Composable
fun WideHero(state: AppState, picks: List<Title>) {
    if (picks.isEmpty()) return
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val h = LocalConfiguration.current.screenHeightDp
    var i by remember { mutableIntStateOf(0) }
    LaunchedEffect(picks.size) { while (picks.size > 1) { delay(9000); i = (i + 1) % picks.size } }
    val t = picks[i.coerceIn(0, picks.lastIndex)]
    val (resume, rp) = state.resumeOf(t)
    Box(Modifier.fillMaxWidth().height((h * 0.68f).dp)) {
        AsyncImage(state.api.abs(t.backdrop ?: t.poster), null, Modifier.fillMaxHeight().fillMaxWidth(0.74f).align(Alignment.TopEnd), contentScale = ContentScale.Crop)
        Box(Modifier.fillMaxSize().background(Brush.horizontalGradient(0f to Bg, 0.27f to Bg, 0.5f to Bg.copy(alpha = 0.7f), 0.75f to Color.Transparent)))
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0.55f to Color.Transparent, 1f to Bg)))
        Column(Modifier.fillMaxWidth(0.52f).align(Alignment.CenterStart).padding(start = 28.dp)) {
            Text(if (rp != null) "ĐANG XEM DỞ" else "MỚI CẬP NHẬT", color = Color(0xFFFF5A63), fontSize = 12.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            Text(t.name, fontSize = 30.sp, fontWeight = FontWeight.Black, maxLines = 2, overflow = TextOverflow.Ellipsis, lineHeight = 34.sp, modifier = Modifier.padding(vertical = 6.dp))
            TitleChips(t)
            if (rp != null) ResumeLine(state, t, resume, rp.pct)
            else if (t.description.isNotBlank()) Text(t.description, color = Color(0xFFCFCFD4), fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis, lineHeight = 18.sp,
                modifier = Modifier.padding(top = 10.dp))
            Spacer(Modifier.height(14.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                WideButton(when { rp != null && t.isShow -> "Xem tiếp tập ${resume.episode ?: "?"}"; rp != null -> "Xem tiếp"; t.isShow -> "Xem tập ${resume.episode ?: 1}"; else -> "Xem ngay" },
                    Icons.Filled.PlayArrow, true) { playVideo(ctx, resume) }
                WideButton("Chi tiết", Icons.Filled.Info, false) { state.go(Screen.Detail(t.key)) }
                val fav = state.isFav(t)
                WideButton(if (fav) "Trong danh sách" else "Danh sách", if (fav) Icons.Filled.Check else Icons.Filled.Add, false) { scope.launch { state.toggleFav(t) } }
            }
        }
        if (picks.size > 1) Row(Modifier.align(Alignment.BottomEnd).padding(end = 28.dp, bottom = 22.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            picks.indices.forEach { k ->
                Box(Modifier.height(6.dp).width(if (k == i) 20.dp else 6.dp).clip(RoundedCornerShape(3.dp)).background(if (k == i) Color.White else Color(0x55FFFFFF))
                    .clickable { i = k })
            }
        }
    }
}

/** Đầu trang phim (màn ngang): ảnh nền, poster, tên, nhãn, nút xem */
@Composable
fun WideDetailHeader(state: AppState, t: Title) {
    val ctx = LocalContext.current
    val h = LocalConfiguration.current.screenHeightDp
    val (resume, rp) = state.resumeOf(t)
    val locked = t.adult && !resume.unlockWatch
    Box(Modifier.fillMaxWidth().heightIn(min = (h * 0.62f).dp)) {
        AsyncImage(state.api.abs(t.backdrop ?: t.poster), null, Modifier.matchParentSize().padding(start = 120.dp), contentScale = ContentScale.Crop)
        Box(Modifier.matchParentSize().background(Brush.horizontalGradient(0f to Bg, 0.3f to Bg, 0.55f to Bg.copy(alpha = 0.75f), 1f to Color.Transparent)))
        Box(Modifier.matchParentSize().background(Brush.verticalGradient(0.6f to Color.Transparent, 1f to Bg)))
        IconButton(onClick = { state.back() }, Modifier.statusBarsPadding().padding(4.dp).focusRing(20)) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại", tint = Color.White) }
        Row(Modifier.statusBarsPadding().padding(start = 28.dp, end = 28.dp, top = 40.dp, bottom = 16.dp), verticalAlignment = Alignment.Top) {
            Box(Modifier.width(150.dp).aspectRatio(2f / 3f).clip(RoundedCornerShape(10.dp)).background(Card)) {
                AsyncImage(state.api.abs(t.poster ?: t.backdrop), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
            }
            Spacer(Modifier.width(24.dp))
            Column(Modifier.widthIn(max = 560.dp)) {
                Text(t.name, fontSize = 28.sp, fontWeight = FontWeight.Black, maxLines = 2, overflow = TextOverflow.Ellipsis, lineHeight = 32.sp)
                Spacer(Modifier.height(8.dp))
                TitleChips(t)
                if (t.description.isNotBlank()) Text(t.description, color = Color(0xFFD0D0D6), fontSize = 13.sp, maxLines = 3, overflow = TextOverflow.Ellipsis, lineHeight = 18.sp,
                    modifier = Modifier.padding(top = 10.dp))
                if (rp != null) ResumeLine(state, t, resume, rp.pct)
                Spacer(Modifier.height(14.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    WideButton(when { locked -> "Chưa mở khoá"; rp != null && t.isShow -> "Xem tiếp tập ${resume.episode ?: "?"}"; rp != null -> "Xem tiếp"
                        t.isShow -> "Xem tập ${resume.episode ?: 1}"; else -> "Xem phim" }, if (locked) Icons.Filled.Lock else Icons.Filled.PlayArrow, true, !locked) { playVideo(ctx, resume) }
                    if (rp != null && !locked) WideButton("Xem từ đầu", Icons.Filled.Replay, false) {
                        ctx.startActivity(Intent(ctx, PlayerActivity::class.java).putExtra("id", resume.id).putExtra("fromStart", true))
                    }
                }
            }
        }
    }
}

/** Các tập dạng lưới (màn ngang): ảnh, số tập, thời lượng / tiến độ */
@Composable
fun WideEpisodeRow(state: AppState, t: Title, row: List<Video>, perRow: Int) {
    val ctx = LocalContext.current
    val (resume, rp) = state.resumeOf(t)
    Row(Modifier.fillMaxWidth().padding(horizontal = 22.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        row.forEach { v ->
            val p = state.progress[v.id]
            val cur = rp != null && v.id == resume.id
            Column(Modifier.weight(1f).clip(RoundedCornerShape(8.dp)).focusRing(8).clickable { playVideo(ctx, v) }) {
                Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(8.dp)).background(Card)
                    .then(if (cur) Modifier.background(Red) else Modifier)) {
                    AsyncImage(state.api.abs(v.thumb ?: t.backdrop), null, Modifier.fillMaxSize().padding(if (cur) 2.dp else 0.dp).clip(RoundedCornerShape(7.dp)), contentScale = ContentScale.Crop)
                    Text("Tập ${v.episode ?: "?"}", Modifier.padding(6.dp).clip(RoundedCornerShape(4.dp)).background(Color(0xBB000000)).padding(horizontal = 6.dp, vertical = 1.dp),
                        fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    if (p != null) LinearProgressIndicator(progress = { p.pct }, Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(8.dp).height(3.dp).clip(RoundedCornerShape(2.dp)),
                        color = Red, trackColor = Color(0x55FFFFFF))
                }
                Text(v.title.takeIf { it.isNotBlank() && it != t.name } ?: "Tập ${v.episode ?: "?"}", fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 1,
                    overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 5.dp))
                Text(when { p != null && p.pct > 0.9f -> "Đã xem"; p != null -> "Đang xem · còn " + durText(v.duration * (1 - p.pct)).ifEmpty { "ít phút" }; else -> durText(v.duration) },
                    color = if (cur) Color(0xFFFF8A90) else Color.Gray, fontSize = 12.sp, maxLines = 1)
            }
        }
        repeat(perRow - row.size) { Spacer(Modifier.weight(1f)) }
    }
}
