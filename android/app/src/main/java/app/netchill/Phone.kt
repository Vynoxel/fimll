package app.netchill

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// Giao diện điện thoại (màn dọc): ảnh bìa vuốt được, thẻ Xem tiếp có thời gian còn lại, nhãn "Mới" trên poster.

fun leftText(v: Video, pct: Float): String {
    val m = (v.duration * (1 - pct) / 60).toInt()
    return when { v.duration <= 0 -> ""; m >= 60 -> "còn ${m / 60} giờ ${m % 60} phút"; m >= 1 -> "còn $m phút"; else -> "sắp hết" }
}

/** Thanh tiến độ liền mạch (thanh của Material 3 có khe hở + chấm cuối, nhìn rối trên ảnh) */
@Composable
fun ProgressBar(pct: Float, modifier: Modifier, track: Color = Color(0x44FFFFFF)) {
    Box(modifier.background(track)) { Box(Modifier.fillMaxHeight().fillMaxWidth(pct.coerceIn(0.02f, 1f)).background(Red)) }
}

/** Phim mới (≤ 3 ngày) */
fun Title.isFresh() = System.currentTimeMillis() - updated < 3L * 86_400_000

/** Ảnh bìa trang chủ trên điện thoại: vuốt ngang đổi phim, tự đổi sau 8 giây */
@Composable
fun PhoneHero(state: AppState, picks: List<Title>, continuing: Set<String>) {
    if (picks.isEmpty()) return
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val pager = rememberPagerState { picks.size }
    LaunchedEffect(picks.size) { while (picks.size > 1) { delay(8000); pager.animateScrollToPage((pager.currentPage + 1) % picks.size) } }
    val t = picks[pager.currentPage.coerceIn(0, picks.lastIndex)]
    val (resume, rp) = state.resumeOf(t)
    Box(Modifier.fillMaxWidth().aspectRatio(0.74f)) {
        HorizontalPager(pager, Modifier.fillMaxSize()) { i ->
            AsyncImage(state.api.abs(picks[i].poster ?: picks[i].backdrop), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        }
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0f to Color(0xAA000000), 0.22f to Color.Transparent, 0.5f to Color.Transparent, 0.82f to Bg.copy(alpha = 0.92f), 1f to Bg)))
        Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            // Nhãn viên đỏ như web: ĐANG XEM DỞ / MỚI CẬP NHẬT / PHIM BỘ / PHIM LẺ
            Text((if (t.key in continuing) "Đang xem dở" else if (t.isFresh()) "Mới cập nhật" else if (t.isShow) "Phim bộ" else "Phim lẻ").uppercase(),
                Modifier.clip(RoundedCornerShape(20.dp)).background(Color(0x2EE50914)).border(1.dp, Color(0x59E50914), RoundedCornerShape(20.dp)).padding(horizontal = 12.dp, vertical = 4.dp),
                color = Color(0xFFFF5A63), fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            Text(t.name, fontSize = 30.sp, fontWeight = FontWeight.Black, maxLines = 2, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center, lineHeight = 34.sp,
                modifier = Modifier.padding(vertical = 6.dp))
            TitleChips(t)
            if (rp != null) Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 8.dp)) {
                ProgressBar(rp.pct, Modifier.width(90.dp).height(3.dp).clip(RoundedCornerShape(2.dp)), Color(0x44FFFFFF))
                Spacer(Modifier.width(8.dp))
                Text((if (t.isShow) "Tập ${resume.episode ?: "?"} · " else "") + leftText(resume, rp.pct), color = Color(0xFFD7D7DE), fontSize = 12.sp)
            }
            Spacer(Modifier.height(14.dp))
            // Hàng nút như web: Xem Ngay (trắng) · Chi Tiết (xám) · nút vuông thêm vào Danh sách
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.weight(1.2f).height(46.dp).clip(RoundedCornerShape(10.dp)).background(Color.White).focusRing(10).clickable { playVideo(ctx, resume) },
                    horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.PlayArrow, null, tint = Color.Black); Spacer(Modifier.width(4.dp))
                    Text(when { rp != null && t.isShow -> "Tiếp Tập ${resume.episode ?: "?"}"; rp != null -> "Xem Tiếp"; else -> "Xem Ngay" }, color = Color.Black,
                        fontWeight = FontWeight.Bold, fontSize = 16.sp, maxLines = 1)
                }
                Row(Modifier.weight(1f).height(46.dp).clip(RoundedCornerShape(10.dp)).background(Color(0x40FFFFFF)).focusRing(10).clickable { state.go(Screen.Detail(t.key)) },
                    horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Outlined.Info, null, tint = Color.White, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(6.dp))
                    Text("Chi Tiết", fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 1)
                }
                val fav = state.isFav(t)
                Box(Modifier.size(46.dp).clip(RoundedCornerShape(10.dp)).background(Color(0x40FFFFFF)).focusRing(10).clickable {
                    scope.launch { android.widget.Toast.makeText(ctx, if (state.toggleFav(t)) "Đã thêm vào Danh sách của tôi" else "Đã bỏ khỏi Danh sách", android.widget.Toast.LENGTH_SHORT).show() }
                }, contentAlignment = Alignment.Center) {
                    Icon(if (fav) Icons.Filled.Check else Icons.Filled.Add, if (fav) "Đã lưu" else "Thêm vào Danh sách", tint = if (fav) Gold else Color.White)
                }
            }
            if (picks.size > 1) Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                picks.indices.forEach { k ->
                    Box(Modifier.height(5.dp).width(if (k == pager.currentPage) 18.dp else 5.dp).clip(RoundedCornerShape(3.dp))
                        .background(if (k == pager.currentPage) Color.White else Color(0x55FFFFFF)))
                }
            }
        }
    }
}

/** Thẻ Xem tiếp: ảnh tập, "Tập N · còn X phút", thanh tiến độ */
@Composable
fun ContinueCard(state: AppState, t: Title, v: Video, pct: Float, width: androidx.compose.ui.unit.Dp) {
    val ctx = LocalContext.current
    Column(Modifier.width(width).clip(RoundedCornerShape(10.dp)).focusRing(10).clickable { playVideo(ctx, v) }) {
        Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(10.dp)).background(Card)) {
            AsyncImage(state.api.abs(v.thumb ?: t.backdrop), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
            Box(Modifier.fillMaxWidth().fillMaxHeight(0.55f).align(Alignment.BottomCenter).background(Brush.verticalGradient(listOf(Color.Transparent, Color(0xD0000000)))))
            Box(Modifier.align(Alignment.Center).size(40.dp).clip(RoundedCornerShape(20.dp)).background(Color(0x66000000)).border(1.5.dp, Color(0xCCFFFFFF), RoundedCornerShape(20.dp)),
                contentAlignment = Alignment.Center) { Icon(Icons.Filled.PlayArrow, null, tint = Color.White) }
            Text((if (t.isShow) "Tập ${v.episode ?: "?"} · " else "") + leftText(v, pct), Modifier.align(Alignment.BottomStart).padding(start = 8.dp, bottom = 9.dp),
                fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1)
            ProgressBar(pct, Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(3.dp), Color(0x55FFFFFF))
        }
        Text(t.name, maxLines = 1, overflow = TextOverflow.Ellipsis, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 6.dp, start = 2.dp))
    }
}
