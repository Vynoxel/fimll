package app.netchill

import android.net.Uri
import android.provider.OpenableColumns
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

private fun toast(ctx: android.content.Context, t: String?) = Toast.makeText(ctx, t ?: "Lỗi", Toast.LENGTH_SHORT).show()
private fun JSONArray.list() = (0 until length()).map { getJSONObject(it) }
private val Danger = Color(0xFFFF8A80)
private val Green = Color(0xFF2ECC71)

@Composable
private fun Pill(text: String, bg: Color, fg: Color) =
    Text(text, color = fg, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1,
        modifier = Modifier.padding(end = 4.dp, top = 4.dp).clip(RoundedCornerShape(10.dp)).background(bg).padding(horizontal = 8.dp, vertical = 2.dp))

// ===================== Quản lý tài khoản =====================
// Danh sách nhớ trong máy: mở là hiện ngay, tải bản mới ngầm; thao tác đổi giao diện trước rồi mới gửi máy chủ.
private object UsersCache { var list by mutableStateOf<List<JSONObject>?>(null) }

suspend fun prefetchUsers(state: AppState) {
    runCatching { state.api.getArr("/api/users").list() }.onSuccess { UsersCache.list = it }
}

private fun JSONObject.isReq() = optString("role") != "admin" && !optBoolean("chillx") && !isNull("chillx_req")
private fun JSONObject.isCx() = optString("role") == "admin" || optBoolean("chillx")
private fun ago(t: Long): String {
    if (t <= 0) return "chưa đăng nhập"
    val m = (System.currentTimeMillis() - t) / 60_000
    return when {
        m < 2 -> "vừa xong"; m < 60 -> "$m phút trước"; m < 1440 -> "${m / 60} giờ trước"; m < 43_200 -> "${m / 1440} ngày trước"
        else -> SimpleDateFormat("dd/MM/yyyy", Locale("vi")).format(Date(t))
    }
}

private val USER_FILTERS: List<Triple<String, String, (JSONObject) -> Boolean>> = listOf(
    Triple("all", "Tất cả") { _ -> true },
    Triple("req", "Chờ duyệt") { u -> u.isReq() },
    Triple("chillx", "ChillX") { u -> u.isCx() },
    Triple("admin", "Quản trị") { u -> u.optString("role") == "admin" },
    Triple("online", "Đang đăng nhập") { u -> u.optInt("sessions") > 0 },
    Triple("locked", "Đã khoá") { u -> u.optBoolean("disabled") },
)

@Composable
fun AdminUsersScreen(state: AppState) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var q by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("all") }
    var adding by remember { mutableStateOf(false) }
    var cxOf by remember { mutableStateOf<JSONObject?>(null) }
    var pwOf by remember { mutableStateOf<JSONObject?>(null) }
    var delOf by remember { mutableStateOf<JSONObject?>(null) }
    LaunchedEffect(Unit) { prefetchUsers(state) }
    // Đổi ngay trên giao diện, lỗi thì trả lại như cũ
    fun act(id: String, change: ((JSONObject) -> Unit)?, msg: String, send: suspend () -> Unit) {
        val before = UsersCache.list
        UsersCache.list = before?.let { l -> if (change == null) l.filter { it.optString("id") != id } else l.map { if (it.optString("id") == id) JSONObject(it.toString()).also(change) else it } }
        toast(ctx, msg)
        scope.launch {
            runCatching { send() }.onSuccess { prefetchUsers(state) }.onFailure { UsersCache.list = before; toast(ctx, it.message) }
        }
    }
    val users = UsersCache.list
    Column(Modifier.fillMaxSize()) {
        PageHead(state, "Quản lý tài khoản".tc())
        if (users == null) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Red) }
            return@Column
        }
        val test = USER_FILTERS.first { it.first == filter }.third
        val k = q.trim().lowercase()
        val shown = users.filter { test(it) && (k.isEmpty() || it.optString("username").contains(k)) }
            .sortedWith(compareByDescending<JSONObject> { it.isReq() }.thenByDescending { it.optLong("last_login") })
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            item {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QuickLink(Icons.Filled.AutoAwesome, "ChillX & thanh toán", Gold, Modifier.weight(1f)) { state.go(Screen.AdminPay) }
                    QuickLink(Icons.Filled.PersonAdd, "Thêm tài khoản", Red, Modifier.weight(1f)) { adding = true }
                }
            }
            item {
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    for ((key, label, t) in USER_FILTERS) {
                        val n = users.count(t) + if (key == "all" || key == "chillx" || key == "admin") 1 else 0 // + chủ trang
                        val on = filter == key
                        Column(Modifier.clip(RoundedCornerShape(12.dp)).background(if (on) Red.copy(alpha = .22f) else Card)
                            .border(1.dp, if (on) Red else Color.Transparent, RoundedCornerShape(12.dp))
                            .clickable { filter = if (on && key != "all") "all" else key }.padding(horizontal = 14.dp, vertical = 10.dp)) {
                            Text("$n", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = when (key) { "req" -> Color(0xFFFFD85A); "chillx" -> Gold; "online" -> Green; else -> Color.White })
                            Text(label, fontSize = 12.sp, color = Color.Gray)
                        }
                    }
                }
            }
            item {
                OutlinedTextField(q, { q = it }, placeholder = { Text("Tìm tên đăng nhập…") }, singleLine = true,
                    leadingIcon = { Icon(Icons.Filled.Search, null) }, modifier = Modifier.fillMaxWidth())
            }
            if (filter == "all" && k.isEmpty()) item {
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Card).padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Avatar("A", Red, false)
                    Spacer(Modifier.width(12.dp))
                    Column { Text("admin", fontWeight = FontWeight.Bold); Row { Pill("Chủ trang", Red.copy(alpha = .25f), Color(0xFFFF7B82)); Pill("ChillX", Gold, Color(0xFF1A1300)) }
                        Text("Mật khẩu đặt trong Cloudflare (Secret FIMLL_PASSWORD)", color = Color.Gray, fontSize = 12.sp) }
                }
            }
            if (shown.isEmpty()) item { Text(if (users.isEmpty()) "Chưa có tài khoản nào khác. Bấm “Thêm tài khoản”." else "Không có tài khoản nào khớp.", color = Color.Gray, modifier = Modifier.padding(8.dp)) }
            items(shown, key = { it.optString("id") }) { u ->
                val id = u.optString("id")
                UserCard(u,
                    onChillx = { cxOf = u },
                    onLock = { val on = !u.optBoolean("disabled")
                        act(id, { it.put("disabled", on); if (on) it.put("sessions", 0) }, if (on) "Đã khoá tài khoản" else "Đã mở khoá") { state.api.patch("/api/users/$id", JSONObject().put("disabled", on)) } },
                    onRole = { val r = if (u.optString("role") == "admin") "viewer" else "admin"
                        act(id, { it.put("role", r) }, if (r == "admin") "Đã chuyển thành Quản Trị Viên" else "Đã chuyển thành Thành Viên") { state.api.patch("/api/users/$id", JSONObject().put("role", r)) } },
                    onReset = { pwOf = u },
                    onKick = { act(id, { it.put("sessions", 0) }, "Đã đăng xuất khỏi mọi máy") { state.api.patch("/api/users/$id", JSONObject().put("logoutAll", true)) } },
                    onDelete = { delOf = u })
            }
            item { Spacer(Modifier.height(40.dp)) }
        }
    }
    if (adding) {
        var name by remember { mutableStateOf("") }; var pass by remember { mutableStateOf("") }; var admin by remember { mutableStateOf(false) }
        AlertDialog(onDismissRequest = { adding = false }, title = { Text("Thêm tài khoản".tc()) }, text = { Column {
            OutlinedTextField(name, { name = it }, label = { Text("Tên đăng nhập".tc()) }, singleLine = true)
            OutlinedTextField(pass, { pass = it }, label = { Text("Mật khẩu (≥ 8 ký tự)".tc()) }, singleLine = true)
            Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(admin, { admin = it }); Text("Quản trị viên") }
        } }, confirmButton = { TextButton(onClick = { scope.launch {
            runCatching { state.api.post("/api/users", JSONObject().put("username", name).put("password", pass).put("role", if (admin) "admin" else "viewer")) }
                .onSuccess { adding = false; toast(ctx, "Đã tạo tài khoản"); prefetchUsers(state) }.onFailure { toast(ctx, it.message) }
        } }) { Text("Tạo") } }, dismissButton = { TextButton(onClick = { adding = false }) { Text("Huỷ") } })
    }
    cxOf?.let { u ->
        val id = u.optString("id")
        var coins by remember(id) { mutableStateOf("") }
        val now = when {
            u.optBoolean("chillx_life") -> "ChillX vĩnh viễn"
            u.optBoolean("chillx") -> "ChillX đến " + SimpleDateFormat("dd/MM/yyyy", Locale("vi")).format(Date(u.optLong("chillx_until")))
            else -> "Chưa có ChillX"
        }
        fun grant(body: JSONObject, change: (JSONObject) -> Unit, msg: String) { cxOf = null; act(id, change, msg) { state.api.patch("/api/users/$id", body) } }
        AlertDialog(onDismissRequest = { cxOf = null }, title = { Text("ChillX · ${u.optString("username")}") }, text = { Column(Modifier.verticalScroll(rememberScrollState())) {
            Text("$now. Gia hạn được cộng nối tiếp.", color = Color.Gray, fontSize = 13.sp)
            Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                for (m in listOf(1, 3, 6, 12)) Button(onClick = {
                    grant(JSONObject().put("chillxAdd", m), { it.put("chillx", true); it.put("chillx_req", JSONObject.NULL)
                        if (!it.optBoolean("chillx_life")) it.put("chillx_until", Calendar.getInstance().apply { timeInMillis = maxOf(System.currentTimeMillis(), it.optLong("chillx_until")); add(Calendar.MONTH, m) }.timeInMillis) },
                        "Đã gia hạn ChillX thêm $m tháng")
                }, contentPadding = PaddingValues(horizontal = 10.dp), colors = ButtonDefaults.buttonColors(containerColor = Gold, contentColor = Color(0xFF1A1300))) { Text("+$m th") }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedButton(onClick = { grant(JSONObject().put("chillx", "life"), { it.put("chillx", true); it.put("chillx_life", true); it.put("chillx_req", JSONObject.NULL) }, "Đã tặng ChillX vĩnh viễn") }) { Text("Vĩnh viễn".tc()) }
                if (u.optBoolean("chillx")) OutlinedButton(onClick = { grant(JSONObject().put("chillx", false), { it.put("chillx", false); it.put("chillx_life", false) }, "Đã tắt ChillX") }) { Text("Tắt ChillX", color = Danger) }
            }
            Text("Ví Coin · số dư ${"%,d".format(u.optLong("balance")).replace(',', '.')}", color = Gold, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 14.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(coins, { coins = it.filter { c -> c.isDigit() || c == '-' } }, label = { Text("Cộng / trừ (vd -5000)".tc()) }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                TextButton(onClick = { val n = coins.toLongOrNull() ?: 0; if (n != 0L) grant(JSONObject().put("walletAdd", n), { it.put("balance", maxOf(0, it.optLong("balance") + n)) }, "Đã cập nhật Coin") }) { Text("OK") }
            }
        } }, confirmButton = { TextButton(onClick = { cxOf = null }) { Text("Đóng") } })
    }
    pwOf?.let { u ->
        var pass by remember { mutableStateOf("") }
        AlertDialog(onDismissRequest = { pwOf = null }, title = { Text("Đặt lại mật khẩu · ${u.optString("username")}") }, text = {
            OutlinedTextField(pass, { pass = it }, label = { Text("Mật khẩu mới (≥ 8 ký tự)") }, singleLine = true)
        }, confirmButton = { TextButton(enabled = pass.length >= 8, onClick = { val id = u.optString("id"); pwOf = null
            act(id, { it.put("sessions", 0) }, "Đã đặt lại mật khẩu (đăng xuất khỏi mọi máy)") { state.api.patch("/api/users/$id", JSONObject().put("password", pass)) } }) { Text("Đặt") } },
            dismissButton = { TextButton(onClick = { pwOf = null }) { Text("Huỷ") } })
    }
    delOf?.let { u ->
        AlertDialog(onDismissRequest = { delOf = null }, title = { Text("Xoá tài khoản?".tc()) },
            text = { Text("Xoá “${u.optString("username")}” cùng hồ sơ, danh sách và lịch sử xem của tài khoản đó. Không thể hoàn tác.") },
            confirmButton = { TextButton(onClick = { val id = u.optString("id"); delOf = null; act(id, null, "Đã xoá tài khoản") { state.api.delete("/api/users/$id") } }) { Text("Xoá", color = Danger) } },
            dismissButton = { TextButton(onClick = { delOf = null }) { Text("Huỷ") } })
    }
}

@Composable
private fun QuickLink(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, tint: Color, modifier: Modifier, click: () -> Unit) =
    Row(modifier.clip(RoundedCornerShape(12.dp)).background(Card).clickable(onClick = click).padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, tint = tint); Spacer(Modifier.width(8.dp))
        Text(label, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, maxLines = 2, modifier = Modifier.weight(1f))
        Icon(Icons.Filled.ChevronRight, null, tint = Color.Gray)
    }

@Composable
private fun Avatar(letter: String, color: Color, online: Boolean) = Box {
    Box(Modifier.size(44.dp).clip(CircleShape).background(Brush.linearGradient(listOf(color, color.copy(alpha = .65f)))), contentAlignment = Alignment.Center) {
        Text(letter, fontWeight = FontWeight.Bold, fontSize = 18.sp)
    }
    if (online) Box(Modifier.align(Alignment.BottomEnd).size(13.dp).clip(CircleShape).background(Card).padding(2.dp).clip(CircleShape).background(Green))
}

@Composable
private fun UserCard(u: JSONObject, onChillx: () -> Unit, onLock: () -> Unit, onRole: () -> Unit, onReset: () -> Unit, onKick: () -> Unit, onDelete: () -> Unit) {
    val name = u.optString("username")
    val admin = u.optString("role") == "admin"
    val off = u.optBoolean("disabled")
    val req = u.isReq()
    val hue = name.fold(7) { h, c -> (h * 31 + c.code) % 360 }.toFloat()
    var menu by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Card)
        .border(1.dp, if (req) Gold.copy(alpha = .6f) else Color(0x10FFFFFF), RoundedCornerShape(14.dp))
        .padding(12.dp).then(if (off) Modifier.background(Color.Transparent) else Modifier)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(name.take(1).uppercase(), Color.hsv(hue, .55f, .6f), u.optInt("sessions") > 0)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(name, fontWeight = FontWeight.Bold, fontSize = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, color = if (off) Color.Gray else Color.White)
                Row(Modifier.horizontalScroll(rememberScrollState())) {
                    if (admin) Pill("Quản Trị Viên", Red.copy(alpha = .25f), Color(0xFFFF7B82)) else Pill("Thành Viên", Color(0x332F80ED), Color(0xFF8AB8FF))
                    if (u.isCx()) Pill(if (admin || u.optBoolean("chillx_life")) "ChillX" else "ChillX · " + SimpleDateFormat("dd/MM/yy", Locale("vi")).format(Date(u.optLong("chillx_until"))), Gold, Color(0xFF1A1300))
                    if (req) Pill("Muốn nâng cấp", Gold.copy(alpha = .2f), Color(0xFFFFD85A))
                    if (off) Pill("Đã khoá", Color(0x22FFFFFF), Color.LightGray)
                }
            }
            Box {
                IconButton(onClick = { menu = true }) { Icon(Icons.Filled.MoreVert, "Thêm thao tác", tint = Color.Gray) }
                DropdownMenu(menu, { menu = false }) {
                    DropdownMenuItem(text = { Text(if (admin) "Chuyển Thành Thành Viên" else "Chuyển Thành Quản Trị Viên") }, leadingIcon = { Icon(Icons.Filled.Person, null) }, onClick = { menu = false; onRole() })
                    DropdownMenuItem(text = { Text("Đặt lại mật khẩu".tc()) }, leadingIcon = { Icon(Icons.Filled.Lock, null) }, onClick = { menu = false; onReset() })
                    if (u.optInt("sessions") > 0) DropdownMenuItem(text = { Text("Đăng xuất mọi máy".tc()) }, leadingIcon = { Icon(Icons.Filled.Logout, null) }, onClick = { menu = false; onKick() })
                    DropdownMenuItem(text = { Text("Xoá tài khoản", color = Danger) }, leadingIcon = { Icon(Icons.Filled.Delete, null, tint = Danger) }, onClick = { menu = false; onDelete() })
                }
            }
        }
        Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.Schedule, null, tint = Color.Gray, modifier = Modifier.size(14.dp))
            Text(" " + ago(if (u.isNull("last_login")) 0 else u.optLong("last_login")), color = Color.Gray, fontSize = 12.sp)
            Spacer(Modifier.width(12.dp))
            Icon(Icons.Filled.Devices, null, tint = Color.Gray, modifier = Modifier.size(14.dp))
            Text(" " + (u.optInt("sessions").takeIf { it > 0 }?.let { "$it thiết bị" } ?: "không thiết bị nào"), color = Color.Gray, fontSize = 12.sp)
            if (u.optLong("balance") > 0) { Spacer(Modifier.width(12.dp)); Text("${"%,d".format(u.optLong("balance")).replace(',', '.')} Coin", color = Color(0xFFFFD85A), fontSize = 12.sp) }
        }
        Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (admin) Text("Quản trị viên luôn có ChillX", color = Color.Gray, fontSize = 12.sp, modifier = Modifier.weight(1f).align(Alignment.CenterVertically))
            else Button(onClick = onChillx, modifier = Modifier.weight(1f), contentPadding = PaddingValues(horizontal = 8.dp),
                colors = if (req) ButtonDefaults.buttonColors(containerColor = Gold, contentColor = Color(0xFF1A1300)) else ButtonDefaults.buttonColors(containerColor = Color(0xFF3A3A3A), contentColor = Color.White)) {
                Icon(Icons.Filled.AutoAwesome, null, Modifier.size(16.dp)); Spacer(Modifier.width(6.dp)); Text(if (req) "Duyệt ChillX" else "ChillX & Coin")
            }
            Button(onClick = onLock, modifier = Modifier.weight(1f), colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF3A3A3A), contentColor = Color.White)) {
                Icon(if (off) Icons.Filled.LockOpen else Icons.Filled.Lock, null, Modifier.size(16.dp)); Spacer(Modifier.width(6.dp)); Text(if (off) "Mở Khoá" else "Khoá")
            }
        }
    }
}

// ===================== Công chiếu hẹn giờ =====================
private val whenFmt = SimpleDateFormat("HH:mm · EEE dd/MM", Locale("vi"))
private fun left(t: Long): String {
    val s = maxOf(0, (t - System.currentTimeMillis()) / 1000); val d = s / 86400; val h = s % 86400 / 3600; val m = s % 3600 / 60
    return when { s <= 0 -> "Đang lên sóng…"; d > 0 -> "còn $d ngày $h giờ"; h > 0 -> "còn $h giờ $m phút"; else -> "còn $m phút ${s % 60} giây" }
}
private fun at(dayOffset: Int, hour: Int) = Calendar.getInstance().apply { add(Calendar.DAY_OF_MONTH, dayOffset); set(Calendar.HOUR_OF_DAY, hour); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0) }.timeInMillis
private fun presets(): List<Pair<String, Long>> {
    val now = System.currentTimeMillis()
    val sat = Calendar.getInstance().let { c -> val d = ((Calendar.SATURDAY - c.get(Calendar.DAY_OF_WEEK)) + 7) % 7; at(if (d == 0) 7 else d, 20) }
    return listOfNotNull(
        at(0, 20).takeIf { it > now + 5 * 60_000 }?.let { "Tối nay 20:00" to it },
        "Ngày mai 20:00" to at(1, 20),
        "Sau 1 giờ" to ((now + 3_600_000) / 300_000 + 1) * 300_000,
        "Thứ Bảy 20:00" to sat,
    )
}
private val EVERY = listOf("Cùng lúc" to 0L, "Cách 1 giờ" to 3_600_000L, "Cách 1 ngày" to 86_400_000L, "Cách 1 tuần" to 604_800_000L)

private fun pickDateTime(ctx: android.content.Context, init: Long?, done: (Long) -> Unit) {
    val c = Calendar.getInstance().apply { timeInMillis = init ?: at(0, 20) }
    android.app.DatePickerDialog(ctx, { _, y, m, d ->
        android.app.TimePickerDialog(ctx, { _, h, mi -> done(Calendar.getInstance().apply { set(y, m, d, h, mi, 0); set(Calendar.MILLISECOND, 0) }.timeInMillis) },
            c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE), true).show()
    }, c.get(Calendar.YEAR), c.get(Calendar.MONTH), c.get(Calendar.DAY_OF_MONTH)).apply { datePicker.minDate = System.currentTimeMillis() - 1000 }.show()
}

@Composable
private fun TimeChooser(value: Long, onChange: (Long) -> Unit) {
    val ctx = LocalContext.current
    val list = remember { presets() }
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        for ((l, t) in list) FilterChip(selected = value == t, onClick = { onChange(t) }, label = { Text(l.tc()) })
    }
    OutlinedButton(onClick = { pickDateTime(ctx, value, onChange) }, modifier = Modifier.fillMaxWidth()) {
        Icon(Icons.Filled.Event, null, Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text(whenFmt.format(Date(value)))
    }
}

@Composable
fun AdminPremiereScreen(state: AppState) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var files by remember { mutableStateOf<List<Uri>>(emptyList()) }
    var series by remember { mutableStateOf("") }
    var time by remember { mutableLongStateOf(presets().firstOrNull { it.first.contains("20:00") }?.second ?: at(1, 20)) }
    var every by remember { mutableLongStateOf(0L) }
    var vip by remember { mutableStateOf(false) }
    var picking by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf<String?>(null) }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.GetMultipleContents()) { list ->
        files = list
        if (list.isNotEmpty() && series.isBlank()) {
            // Đoán tên bộ từ tên file (vd "Ha.Canh.S01E03.mkv" → "Ha Canh")
            val n = nameOf(ctx, list.first())
            Regex("""^(.+?)[ ._-]+(?:S\d+)?E(?:P)?\d+""", RegexOption.IGNORE_CASE).find(n)?.groupValues?.get(1)?.replace(Regex("[._]+"), " ")?.trim()?.let { guess ->
                series = state.allTitles.firstOrNull { it.isShow && it.name.equals(guess, true) }?.name ?: guess
            }
        }
    }
    val upcoming = state.allTitles.flatMap { t -> t.episodes.map { t to it } }.filter { (it.second.publishAt ?: 0) > now }.sortedBy { it.second.publishAt }
    val jobs = AdminJobs.list.filter { it.kind == "upload" && !it.done && it.error == null }
    // Đồng hồ đếm ngược; tới giờ thì tải lại thư viện để phim hiện ra
    LaunchedEffect(Unit) {
        while (true) {
            delay(1000); now = System.currentTimeMillis()
            if (state.allTitles.any { t -> t.episodes.any { (it.publishAt ?: Long.MAX_VALUE) in (now - 1000)..now } }) { delay(3000); state.boot() }
        }
    }
    val doneUploads = AdminJobs.list.count { it.kind == "upload" && it.done }
    LaunchedEffect(doneUploads) { if (doneUploads > 0) state.boot() }
    suspend fun schedule(ids: List<String>, at: Long?, gap: Long = 0) {
        for ((i, id) in ids.withIndex()) state.api.put("/api/videos/$id/publish", JSONObject().put("at", at?.let { it + i * gap } ?: JSONObject.NULL))
        state.boot()
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        PageHead(state, "Công chiếu".tc())
        Text("Đăng phim và hẹn giờ: trước giờ chiếu phim ẩn với người xem (họ thấy trong Lịch chiếu và bấm Nhắc tôi); đúng giờ phim tự lên sóng và người theo dõi nhận thông báo.",
            color = Color.Gray, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp))
        // ----- Đăng phim mới -----
        Column(Modifier.padding(12.dp).fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Card).padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) { Icon(Icons.Filled.Upload, null, tint = Red); Spacer(Modifier.width(8.dp)); Text("Đăng phim mới & hẹn giờ".tc(), fontWeight = FontWeight.Bold, fontSize = 17.sp) }
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).border(2.dp, Red.copy(alpha = .7f), RoundedCornerShape(12.dp)).clickable { pick.launch("video/*") }.padding(18.dp),
                horizontalAlignment = Alignment.CenterHorizontally) {
                Icon(Icons.Filled.VideoFile, null, tint = Red, modifier = Modifier.size(32.dp))
                Text(when (files.size) { 0 -> "Chọn phim / các tập cần đăng"; 1 -> nameOf(ctx, files[0]); else -> "${files.size} file đã chọn" }, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text("Chọn nhiều file để đăng cả loạt tập", color = Color.Gray, fontSize = 12.sp)
            }
            OutlinedTextField(series, { series = it }, label = { Text("Thuộc bộ phim (để trống nếu là phim lẻ)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            val shows = state.allTitles.filter { it.isShow }.map { it.name }
            if (series.isEmpty() && shows.isNotEmpty()) Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                shows.take(8).forEach { n -> AssistChip(onClick = { series = n }, label = { Text(n, fontSize = 12.sp, maxLines = 1) }) }
            }
            Text("Giờ công chiếu", color = Color.Gray, fontSize = 13.sp)
            TimeChooser(time) { time = it }
            if (files.size > 1) {
                Text("Nhiều tập: mỗi tập lên sóng", color = Color.Gray, fontSize = 13.sp)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    for ((l, v) in EVERY) FilterChip(selected = every == v, onClick = { every = v }, label = { Text(l.tc()) })
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically) { Text("Độc quyền ChillX", Modifier.weight(1f)); Switch(vip, { vip = it }) }
            Button(enabled = files.isNotEmpty(), onClick = {
                if (time < System.currentTimeMillis() + 60_000) { toast(ctx, "Giờ công chiếu phải sau bây giờ ít nhất 1 phút"); return@Button }
                val show = series.trim().ifEmpty { null }
                val sorted = files.map { it to nameOf(ctx, it) }.sortedWith { a, b -> naturalCmp(a.second, b.second) }
                var ep = show?.let { s -> (state.allTitles.firstOrNull { it.isShow && it.name.equals(s, true) }?.episodes?.mapNotNull { it.episode }?.maxOrNull() ?: 0) + 1 }
                sorted.forEachIndexed { i, (uri, n) ->
                    val title = n.substringBeforeLast('.').ifBlank { "Phim" }
                    AdminJobs.upload(ctx, AdminJobs.UploadInfo(uri, if (show != null) "Tập $ep" else title, show, ep, null, publishAt = time + i * every, vip = vip))
                    ep = ep?.plus(1)
                }
                toast(ctx, "Đang tải ${files.size} phim lên · công chiếu ${whenFmt.format(Date(time))}")
                files = emptyList()
            }, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Red)) {
                Icon(Icons.Filled.Upload, null); Spacer(Modifier.width(6.dp)); Text("Tải lên & hẹn giờ".tc())
            }
        }
        // ----- Phim đã có -----
        Row(Modifier.padding(horizontal = 12.dp).fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Card).clickable { picking = true }.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.Movie, null, tint = Red); Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) { Text("Hẹn giờ cho phim đã tải lên".tc(), fontWeight = FontWeight.Bold); Text("Chọn phim / tập — phim ẩn đi và lên sóng lại đúng giờ", color = Color.Gray, fontSize = 12.sp) }
            Icon(Icons.Filled.ChevronRight, null, tint = Color.Gray)
        }
        // ----- Danh sách chờ chiếu -----
        Row(Modifier.padding(start = 16.dp, top = 22.dp, bottom = 6.dp), verticalAlignment = Alignment.Bottom) {
            Text("Đang chờ công chiếu".tc(), fontWeight = FontWeight.Bold, fontSize = 19.sp)
            if (upcoming.isNotEmpty()) Text("  ${upcoming.size} phim", color = Color.Gray, fontSize = 13.sp)
        }
        Column(Modifier.padding(horizontal = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            for (j in jobs) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Card).padding(12.dp)) {
                Text(j.title, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(j.state, color = Color.LightGray, fontSize = 12.sp)
                LinearProgressIndicator(progress = { j.pct / 100f }, Modifier.fillMaxWidth().padding(top = 6.dp), color = Red, trackColor = Color(0x33FFFFFF))
            }
            if (upcoming.isEmpty() && jobs.isEmpty()) Column(Modifier.fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Icon(Icons.Filled.Schedule, null, tint = Color.Gray, modifier = Modifier.size(40.dp))
                Text("Chưa có phim nào đang chờ công chiếu", fontWeight = FontWeight.Bold)
                Text("Đăng phim mới ở trên, hoặc hẹn giờ cho phim đã tải lên.", color = Color.Gray, fontSize = 12.sp)
            }
            for ((t, v) in upcoming) {
                val pa = v.publishAt ?: continue
                val working = busy == v.id
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Card).padding(12.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.width(112.dp).aspectRatio(16f / 9f).clip(RoundedCornerShape(8.dp)).background(Color.Black)) {
                            AsyncImage(state.api.abs(v.thumb), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(if (t.isShow) "${t.name} · Tập ${v.episode ?: "?"}" else v.title, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Text(whenFmt.format(Date(pa)) + if (v.vip) " · ChillX" else "", color = Color.Gray, fontSize = 12.sp)
                            Text(left(pa), color = Color(0xFFFFD85A), fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        }
                    }
                    Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(enabled = !working, onClick = {
                            pickDateTime(ctx, pa) { nt ->
                                if (nt < System.currentTimeMillis() + 60_000) { toast(ctx, "Giờ công chiếu phải sau bây giờ ít nhất 1 phút"); return@pickDateTime }
                                busy = v.id
                                scope.launch { runCatching { schedule(listOf(v.id), nt) }.onSuccess { toast(ctx, "Đã đổi giờ: " + whenFmt.format(Date(nt))) }.onFailure { toast(ctx, it.message) }; busy = null }
                            }
                        }, modifier = Modifier.weight(1f), contentPadding = PaddingValues(horizontal = 6.dp)) { Text("Đổi giờ".tc()) }
                        var confirm by remember(v.id) { mutableStateOf(false) }
                        Button(enabled = !working, onClick = { confirm = true }, modifier = Modifier.weight(1f), contentPadding = PaddingValues(horizontal = 6.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Red)) { Icon(Icons.Filled.PlayArrow, null, Modifier.size(18.dp)); Text("Chiếu ngay") }
                        IconButton(onClick = { state.go(Screen.AdminVideo(v.id)) }) { Icon(Icons.Filled.Edit, "Sửa", tint = Color.Gray) }
                        if (confirm) AlertDialog(onDismissRequest = { confirm = false }, title = { Text("Công chiếu ngay?".tc()) },
                            text = { Text("Phim lên sóng ngay bây giờ và người theo dõi nhận thông báo.") },
                            confirmButton = { TextButton(onClick = { confirm = false; busy = v.id
                                scope.launch { runCatching { schedule(listOf(v.id), null) }.onSuccess { toast(ctx, "Đã công chiếu — phim đã lên sóng") }.onFailure { toast(ctx, it.message) }; busy = null } }) { Text("Chiếu ngay".tc()) } },
                            dismissButton = { TextButton(onClick = { confirm = false }) { Text("Huỷ") } })
                    }
                }
            }
            Spacer(Modifier.height(40.dp))
        }
    }
    if (picking) PickToSchedule(state, onClose = { picking = false }) { ids, at, gap ->
        picking = false
        scope.launch { runCatching { schedule(ids, at, gap) }.onSuccess { toast(ctx, "Đã hẹn giờ ${ids.size} phim · ${whenFmt.format(Date(at))}") }.onFailure { toast(ctx, it.message) } }
    }
}

@Composable
private fun PickToSchedule(state: AppState, onClose: () -> Unit, onDone: (List<String>, Long, Long) -> Unit) {
    val ctx = LocalContext.current
    val now = System.currentTimeMillis()
    val groups = state.allTitles.map { t -> t to t.episodes.filter { (it.publishAt ?: 0) <= now }.sortedBy { it.episode ?: Int.MAX_VALUE } }.filter { it.second.isNotEmpty() }
    val picked = remember { mutableStateListOf<String>() }
    var time by remember { mutableLongStateOf(presets().firstOrNull { it.first.contains("20:00") }?.second ?: at(1, 20)) }
    var every by remember { mutableLongStateOf(0L) }
    var open by remember { mutableStateOf<String?>(null) }
    AlertDialog(onDismissRequest = onClose, title = { Text("Hẹn giờ công chiếu".tc()) }, text = {
        Column {
            LazyColumn(Modifier.heightIn(max = 300.dp)) {
                items(groups, key = { it.first.key }) { (t, eps) ->
                    val ids = eps.map { it.id }
                    val all = ids.all { it in picked }
                    Row(Modifier.fillMaxWidth().clickable { open = if (open == t.key) null else t.key }, verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(all, { on -> if (on) ids.filterNot { it in picked }.let(picked::addAll) else picked.removeAll(ids) })
                        Text(t.name, Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.SemiBold)
                        if (t.isShow) Text("${ids.count { it in picked }}/${ids.size}", color = Color.Gray, fontSize = 12.sp)
                        if (t.isShow) Icon(if (open == t.key) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore, null, tint = Color.Gray)
                    }
                    if (t.isShow && open == t.key) for (e in eps) Row(Modifier.padding(start = 28.dp), verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(e.id in picked, { on -> if (on) picked.add(e.id) else picked.remove(e.id) })
                        Text("Tập ${e.episode ?: "?"}" + if (e.title.isNotBlank() && e.title != "Tập ${e.episode}") " · ${e.title}" else "", fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
            Spacer(Modifier.height(8.dp))
            TimeChooser(time) { time = it }
            if (picked.size > 1) Row(Modifier.horizontalScroll(rememberScrollState()).padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                for ((l, v) in EVERY) FilterChip(selected = every == v, onClick = { every = v }, label = { Text(l.tc()) })
            }
        }
    }, confirmButton = { TextButton(enabled = picked.isNotEmpty(), onClick = {
        if (time < System.currentTimeMillis() + 60_000) { toast(ctx, "Giờ công chiếu phải sau bây giờ ít nhất 1 phút"); return@TextButton }
        // Theo thứ tự bộ → tập để "cách nhau" xếp đúng
        val order = groups.flatMap { (_, eps) -> eps.map { it.id } }
        onDone(order.filter { it in picked }, time, every)
    }) { Text(if (picked.isEmpty()) "Hẹn Giờ" else "Hẹn Giờ ${picked.size} Phim") } }, dismissButton = { TextButton(onClick = onClose) { Text("Huỷ") } })
}

private fun nameOf(ctx: android.content.Context, uri: Uri): String =
    ctx.contentResolver.query(uri, null, null, null, null)?.use { c -> if (c.moveToFirst()) c.getColumnIndex(OpenableColumns.DISPLAY_NAME).takeIf { it >= 0 }?.let { c.getString(it) } else null }
        ?: uri.lastPathSegment?.substringAfterLast('/') ?: "video"

/** So sánh tự nhiên: "Tập 2" đứng trước "Tập 10" */
private fun naturalCmp(a: String, b: String): Int {
    val ra = Regex("""\d+|\D+""").findAll(a.lowercase()).map { it.value }.toList()
    val rb = Regex("""\d+|\D+""").findAll(b.lowercase()).map { it.value }.toList()
    for (i in 0 until minOf(ra.size, rb.size)) {
        val x = ra[i]; val y = rb[i]
        val c = if (x[0].isDigit() && y[0].isDigit()) (x.toBigInteger().compareTo(y.toBigInteger())) else x.compareTo(y)
        if (c != 0) return c
    }
    return ra.size - rb.size
}

// ===================== Chọn model dịch phụ đề studio =====================
/** Hộp chọn model trước khi làm phụ đề: Workers AI (miễn phí) hoặc Claude (trả phí, cần khoá API trong Cài đặt trên web) */
@Composable
fun EngineDialog(state: AppState, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    var info by remember { mutableStateOf<JSONObject?>(null) }
    var err by remember { mutableStateOf<String?>(null) }
    var pick by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) {
        runCatching { JSONObject(state.api.get("/api/settings")) }
            .onSuccess { info = it; pick = it.optString("studioEngine") }.onFailure { err = it.message }
    }
    AlertDialog(onDismissRequest = onDismiss, title = { Text("Model dịch".tc()) }, text = {
        Column(Modifier.verticalScroll(rememberScrollState())) {
            val i = info
            if (i == null) { if (err != null) Text(err!!, color = Danger) else CircularProgressIndicator(color = Red); return@Column }
            for (e in i.optJSONArray("engines")?.list().orEmpty()) {
                val id = e.optString("id"); val paid = e.optBoolean("paid")
                val needs = e.optString("needs").takeIf { it.isNotEmpty() && it != "null" }
                val ok = needs == null || i.optBoolean(needs)
                val parts = e.optString("label").split(" · ")
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(if (pick == id) Red.copy(alpha = .18f) else Color.Transparent)
                    .clickable(enabled = ok) { pick = id }.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    RadioButton(pick == id, { pick = id }, enabled = ok)
                    Column(Modifier.weight(1f)) {
                        Text(parts[0] + when (id) { "claude-opus" -> "  ★ Hay nhất"; "gemini-flash" -> "  ★ Miễn phí tốt nhất"; else -> "" }, fontWeight = FontWeight.Bold, color = if (ok) Color.White else Color.Gray)
                        Text(parts.drop(1).joinToString(" · ") + when {
                            !ok -> " · cần khoá ${if (needs == "gemini") "Gemini (miễn phí)" else "API Claude"} (Cài đặt trên web)"
                            !paid -> ""
                            else -> " · ~" + (if (e.optDouble("cost") < .1) "%.2f" else "%.1f").format(e.optDouble("cost")) + " USD / tập 45 phút"
                        }, color = Color.Gray, fontSize = 12.sp)
                    }
                }
            }
            Text("Làm xong phụ đề vào Kho sub chờ duyệt. Tiến độ được lưu sau từng bước.", color = Color.Gray, fontSize = 12.sp, modifier = Modifier.padding(top = 8.dp))
        }
    }, confirmButton = { TextButton(enabled = pick != null, onClick = { pick?.let(onPick) }) { Text("Bắt đầu".tc()) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Huỷ") } })
}

// ===================== Chuyển kho =====================
/** Chọn kho đích cho một tập (hoặc cả bộ); máy chủ tự chép, xong mới xoá bản ở kho cũ */
@Composable
fun MoveDialog(state: AppState, v: Video, onDismiss: () -> Unit) {
    val ctx = LocalContext.current
    var list by remember { mutableStateOf<List<JSONObject>?>(null) }
    var to by remember { mutableStateOf<String?>(null) }
    val show = state.allTitles.firstOrNull { t -> t.isShow && t.episodes.any { it.id == v.id } }
    var whole by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { list = runCatching { state.api.getArr("/api/storages").list() }.getOrDefault(emptyList()) }
    val items = (if (whole && show != null) show.episodes else listOf(v)).filter { it.storage != null && it.storage != "link" && it.storage != to }
    val total = items.sumOf { it.size }
    fun free(s: JSONObject) = s.optJSONObject("usage")?.let { u -> if (u.optLong("limit") > 0) maxOf(0, u.optLong("limit") - u.optLong("used")) else Long.MAX_VALUE } ?: Long.MAX_VALUE
    fun gb(b: Long) = if (b == Long.MAX_VALUE) "không giới hạn" else "%.1f GB".format(b / 1e9)
    AlertDialog(onDismissRequest = onDismiss, title = { Text("Chuyển kho".tc()) }, text = {
        Column(Modifier.verticalScroll(rememberScrollState())) {
            Text("Máy chủ tự chép phim sang kho mới (không tốn mạng điện thoại), chép xong mới xoá bản ở kho cũ. Lượt xem, tiến độ, bình luận, phụ đề giữ nguyên.",
                color = Color.Gray, fontSize = 12.sp)
            if (show != null) Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(whole, { whole = it }); Text("Chuyển cả bộ “${show.name}” (${show.episodes.size} tập)", fontSize = 13.sp) }
            val l = list
            if (l == null) CircularProgressIndicator(color = Red)
            else for (s in l.filter { it.optString("id") != v.storage || whole }) {
                val id = s.optString("id")
                Row(Modifier.fillMaxWidth().clickable { to = id }.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    RadioButton(to == id, { to = id })
                    Column { Text(s.optString("name"), fontWeight = FontWeight.Bold); Text("Còn trống ${gb(free(s))}", color = Color.Gray, fontSize = 12.sp) }
                }
            }
            Text("Sẽ chuyển ${items.size} phim · ${"%.2f".format(total / 1e9)} GB", color = Color.LightGray, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
        }
    }, confirmButton = { TextButton(enabled = to != null && items.isNotEmpty(), onClick = {
        val dest = to ?: return@TextButton
        for (e in items) AdminJobs.move(ctx, e.id, dest, if (show != null) "${show.name} · Tập ${e.episode ?: "?"}" else e.title)
        toast(ctx, "Đang chuyển ${items.size} phim — xem tiến độ ở Quản trị"); onDismiss()
    }) { Text("Chuyển") } }, dismissButton = { TextButton(onClick = onDismiss) { Text("Huỷ") } })
}
