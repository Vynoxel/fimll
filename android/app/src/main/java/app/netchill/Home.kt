package app.netchill

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// Các khối của trang chủ (điện thoại): thanh trên cùng, nút chọn nhanh, tiêu đề mục có "Xem tất cả", hàng Top 10.

/** Thanh trên cùng nổi trên ảnh bìa: logo, nút tìm, ảnh hồ sơ — nền đậm dần khi cuộn xuống */
@Composable
fun HomeTopBar(state: AppState, solid: Float) {
    val p = state.profile
    Row(Modifier.fillMaxWidth().background(Brush.verticalGradient(listOf(Bg.copy(alpha = 0.55f + 0.45f * solid), Bg.copy(alpha = 0.95f * solid))))
        .statusBarsPadding().padding(start = 16.dp, end = 10.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Logo()
        Spacer(Modifier.weight(1f))
        IconButton(onClick = { state.tab(Screen.Search) }, Modifier.focusRing(20)) { Icon(Icons.Filled.Search, "Tìm kiếm", modifier = Modifier.size(26.dp)) }
        Box(Modifier.padding(start = 2.dp).size(32.dp).clip(RoundedCornerShape(9.dp)).background(parseColor(p?.color ?: "#e50914")).focusRing(10)
            .clickable { state.tab(Screen.Account) }, contentAlignment = Alignment.Center) {
            Text((p?.name ?: state.user?.name ?: "?").take(1).uppercase(), fontWeight = FontWeight.Black, fontSize = 15.sp)
        }
    }
}

/** Hàng nút chọn nhanh dưới ảnh bìa */
@Composable
fun QuickChips(state: AppState) {
    val items = buildList<Triple<ImageVector, String, () -> Unit>> {
        add(Triple(Icons.Filled.Tv, "Phim bộ") { state.searchKind = "show"; state.searchGenre = null; state.tab(Screen.Search) })
        add(Triple(Icons.Filled.Movie, "Phim lẻ") { state.searchKind = "movie"; state.searchGenre = null; state.tab(Screen.Search) })
        add(Triple(Icons.Filled.BookmarkBorder, "Danh sách") { state.go(Screen.MyList) })
        if (!state.offline) {
            add(Triple(Icons.Filled.Event, "Lịch chiếu") { state.go(Screen.Schedule) })
            add(Triple(Icons.Filled.AutoAwesome, "AI gợi ý") { state.go(Screen.AiPick) })
        }
    }
    LazyRow(contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        items(items.size) { i ->
            val (ic, label, go) = items[i]
            Row(Modifier.clip(RoundedCornerShape(20.dp)).background(Card).focusRing(20).clickable(onClick = go).padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Icon(ic, null, tint = if (label == "AI gợi ý") Gold else Color(0xFFD0D0D6), modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text(label.tc(), fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

/** Tiêu đề mục + "Xem tất cả" */
@Composable
fun SectionHead(title: String, onAll: (() -> Unit)? = null) {
    Row(Modifier.fillMaxWidth().padding(start = 14.dp, end = 6.dp, top = 20.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        // Vạch đỏ đầu tiêu đề như web
        Box(Modifier.width(4.dp).height(20.dp).clip(RoundedCornerShape(2.dp)).background(Red)); Spacer(Modifier.width(8.dp))
        Text(title.tc(), fontSize = 19.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
        onAll?.let {
            Row(Modifier.clip(RoundedCornerShape(14.dp)).focusRing(14).clickable(onClick = it).padding(horizontal = 8.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Xem Tất Cả", color = Muted, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                Icon(Icons.Filled.ChevronRight, null, tint = Muted, modifier = Modifier.size(18.dp))
            }
        }
    }
}

/** Hàng poster có tiêu đề "Xem tất cả" */
@Composable
fun PosterSection(state: AppState, title: String, list: List<Title>, onAll: (() -> Unit)? = null) {
    SectionHead(title, onAll)
    LazyRow(contentPadding = PaddingValues(horizontal = 14.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        items(list.size, key = { list[it].key }) { i -> Poster(state, list[i], Modifier.width(118.dp)) }
    }
}

/** Top 10: số thứ tự lớn viền chữ cạnh poster */
@Composable
fun Top10Row(state: AppState, list: List<Title>) {
    SectionHead("Top 10 Được Yêu Thích")
    LazyRow(contentPadding = PaddingValues(horizontal = 6.dp), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        itemsIndexed(list.take(10), key = { _, t -> t.key }) { i, t ->
            Row(verticalAlignment = Alignment.Bottom) {
                Text("${i + 1}", fontSize = 84.sp, fontWeight = FontWeight.Black, color = Bg, lineHeight = 84.sp,
                    style = TextStyle(shadow = Shadow(Color(0xFF8A8A92), blurRadius = 3f)),
                    modifier = Modifier.offset(x = 14.dp, y = 12.dp))
                Poster(state, t, Modifier.width(104.dp))
            }
        }
    }
}
