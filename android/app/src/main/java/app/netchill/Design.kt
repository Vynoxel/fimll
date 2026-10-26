package app.netchill

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// Bộ khối giao diện dùng chung cho ứng dụng điện thoại: tiêu đề trang, nhóm thẻ cài đặt, dòng có biểu tượng màu, thanh menu dưới.

/** Viết hoa đầu mỗi từ cho tiêu đề (khu quản trị): "Nguồn lưu & chi phí" → "Nguồn Lưu & Chi Phí"; giữ nguyên phần còn lại của từ (ChillX, 720p) */
fun String.tc(): String = split(" ").joinToString(" ") { w -> if (w.isNotEmpty() && w[0].isLowerCase()) w[0].uppercase(java.util.Locale("vi")) + w.substring(1) else w }

val Line = Color(0x14FFFFFF)
val Muted = Color(0xFF9A9AA2)

/** Tiêu đề lớn đầu trang chính (Tìm kiếm, Tải xuống, Tài khoản) */
@Composable
fun ScreenTitle(text: String, sub: String? = null) {
    Column(Modifier.padding(start = 18.dp, end = 18.dp, top = 14.dp, bottom = 8.dp)) {
        Text(text.tc(), fontSize = 28.sp, fontWeight = FontWeight.Black)
        sub?.let { Text(it, color = Muted, fontSize = 13.sp, modifier = Modifier.padding(top = 2.dp)) }
    }
}

/** Biểu tượng trong ô vuông bo góc có nền màu nhạt */
@Composable
fun IconTile(icon: ImageVector, tint: Color, size: Int = 36) {
    Box(Modifier.size(size.dp).clip(RoundedCornerShape((size / 3.2f).dp)).background(tint.copy(alpha = 0.16f)), contentAlignment = Alignment.Center) {
        Icon(icon, null, tint = tint, modifier = Modifier.size((size * 0.56f).dp))
    }
}

/** Nhóm các dòng trong một thẻ bo góc, có tiêu đề nhỏ phía trên */
@Composable
fun SectionCard(title: String? = null, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
        title?.let { Text(it.tc(), color = Color(0xFFB9B9C2), fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 4.dp, bottom = 8.dp, top = 10.dp)) }
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Card), content = content)
    }
}

@Composable
fun RowDivider() = Box(Modifier.padding(start = 62.dp).fillMaxWidth().height(0.5.dp).background(Line))

/** Một dòng trong thẻ: biểu tượng màu, chữ chính / phụ, nhãn, mũi tên hoặc phần tử bên phải */
@Composable
fun SettingRow(icon: ImageVector, tint: Color, label: String, sub: String? = null, badge: String? = null, badgeColor: Color = Gold,
               labelColor: Color = Color.White, trailing: (@Composable () -> Unit)? = null, onClick: (() -> Unit)? = null) {
    Row(Modifier.fillMaxWidth().then(if (onClick != null) Modifier.focusRing(12).clickable(onClick = onClick) else Modifier).padding(horizontal = 14.dp, vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically) {
        IconTile(icon, tint)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(label.tc(), fontSize = 15.sp, fontWeight = FontWeight.Medium, color = labelColor, maxLines = 1, overflow = TextOverflow.Ellipsis)
            sub?.let { Text(it, color = Muted, fontSize = 12.sp, lineHeight = 16.sp) }
        }
        badge?.let {
            Text(it, color = if (badgeColor == Gold) Color.Black else Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(start = 8.dp).clip(RoundedCornerShape(5.dp)).background(badgeColor).padding(horizontal = 6.dp, vertical = 2.dp))
        }
        when {
            trailing != null -> { Spacer(Modifier.width(8.dp)); trailing() }
            onClick != null -> Icon(Icons.Filled.ChevronRight, null, tint = Color(0xFF6B6B75), modifier = Modifier.padding(start = 4.dp))
        }
    }
}

/** Thanh menu dưới như web: mục đang chọn có vạch đỏ phía trên, biểu tượng đỏ trong nền mờ, chữ viết hoa đầu */
@Composable
fun AppBottomBar(items: List<Triple<Screen, ImageVector, String>>, current: Screen, onPick: (Screen) -> Unit) {
    Column(Modifier.fillMaxWidth().background(Color(0xF20B0B0E))) {
        Box(Modifier.fillMaxWidth().height(0.5.dp).background(Line))
        Row(Modifier.fillMaxWidth().navigationBarsPadding().height(62.dp), verticalAlignment = Alignment.CenterVertically) {
            items.forEach { (s, ic, label) ->
                val on = current == s
                Box(Modifier.weight(1f).fillMaxHeight()) {
                if (on) Box(Modifier.align(Alignment.TopCenter).width(28.dp).height(2.5.dp).clip(RoundedCornerShape(bottomStart = 2.dp, bottomEnd = 2.dp)).background(Red))
                Column(Modifier.fillMaxSize().focusRing(12).clickable { onPick(s) }, horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center) {
                    Box(Modifier.width(52.dp).height(28.dp).clip(RoundedCornerShape(14.dp)).background(if (on) Red.copy(alpha = 0.18f) else Color.Transparent),
                        contentAlignment = Alignment.Center) {
                        Icon(ic, label, tint = if (on) Color(0xFFFF4D57) else Color(0xFF8E8E96), modifier = Modifier.size(22.dp))
                    }
                    Text(label.tc(), fontSize = 11.sp, fontWeight = if (on) FontWeight.Bold else FontWeight.Medium, color = if (on) Color.White else Color(0xFF8E8E96),
                        modifier = Modifier.padding(top = 2.dp))
                }
                }
            }
        }
    }
}

/** Đầu trang phụ: nút quay lại tròn + tiêu đề */
@Composable
fun BackHead(title: String, onBack: () -> Unit, sub: String? = null) {
    Row(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 10.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(40.dp).clip(CircleShape).background(Card).focusRing(20).clickable(onClick = onBack), contentAlignment = Alignment.Center) {
            Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại", modifier = Modifier.size(22.dp))
        }
        Spacer(Modifier.width(12.dp))
        Column {
            Text(title.tc(), fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            sub?.let { Text(it, color = Muted, fontSize = 12.sp) }
        }
    }
}

/** Trạng thái trống: biểu tượng lớn + chữ */
@Composable
fun EmptyState(icon: ImageVector, title: String, sub: String) {
    Column(Modifier.fillMaxWidth().padding(vertical = 48.dp, horizontal = 32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(84.dp).clip(CircleShape).background(Card), contentAlignment = Alignment.Center) { Icon(icon, null, tint = Muted, modifier = Modifier.size(40.dp)) }
        Text(title.tc(), fontWeight = FontWeight.Bold, fontSize = 17.sp, modifier = Modifier.padding(top = 14.dp))
        Text(sub, color = Muted, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
    }
}
