@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package app.netchill

import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import kotlinx.coroutines.launch
import org.json.JSONObject

// Góc 18+: tông vàng – đen giống bản web
val AdultGold = Color(0xFFD4AF37)
val AdultBg = Color(0xFF0D0B08)
private val AdultCard = Color(0xFF1C1810)

private fun fmtCoin(n: Int) = "%,d".format(n).replace(',', '.') + " Coin"
private fun foldKey(s: String) = java.text.Normalizer.normalize(s.lowercase(), java.text.Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").replace('đ', 'd')

/** Ảnh diễn viên đã có (tên → phiên bản ảnh), dùng chung giữa Góc 18+ và trang phim */
object AdultPeople {
    var photos by mutableStateOf<Map<String, Long>>(emptyMap())
    private var loadedAt = 0L
    suspend fun load(api: Api, force: Boolean = false) {
        if (!force && System.currentTimeMillis() - loadedAt < 5 * 60_000) return
        runCatching { api.getObj("/api/adult/people").optJSONArray("people") }.getOrNull()?.let { a ->
            photos = (0 until a.length()).map { a.getJSONObject(it) }.associate { it.optString("name") to it.optLong("v") }
            loadedAt = System.currentTimeMillis()
        }
    }
    fun url(api: Api, name: String) = photos[name]?.let { api.server + "/api/adult/people/photo?name=" + Uri.encode(name) + "&v=" + it }
}

/** Ảnh tròn của diễn viên (chưa có ảnh → chữ cái đầu) */
@Composable
fun PersonAvatar(state: AppState, name: String, size: Int) {
    val ctx = LocalContext.current
    val url = AdultPeople.url(state.api, name)
    Box(Modifier.size(size.dp).clip(CircleShape).background(Brush.linearGradient(listOf(Color(0xFF3A2F14), Color(0xFF1A150A))))
        .border(1.5.dp, AdultGold.copy(alpha = 0.6f), CircleShape), contentAlignment = Alignment.Center) {
        if (url != null) AsyncImage(url, name, Net.images(ctx), Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        else Text(name.split(" ").filter { it.isNotEmpty() }.take(2).joinToString("") { it.take(1).uppercase() }, color = AdultGold, fontWeight = FontWeight.Bold, fontSize = (size / 3).sp)
    }
}

/** Thông tin ví / VIP / PIN của Góc 18+ */
private class AdultInfo(j: JSONObject) {
    val balance = j.optInt("balance")
    val free = j.optBoolean("free")
    val hasPin = j.optBoolean("hasPin")
    val vipUntil = j.optLong("vipUntil").takeIf { it > System.currentTimeMillis() }
    val prices = j.optJSONObject("prices") ?: JSONObject()
    val plans = j.optJSONArray("vipPlans")?.let { a -> (0 until a.length()).map { a.getJSONObject(it).let { p -> p.optInt("months") to p.optInt("price") } } } ?: emptyList()
}

@Composable
fun AdultScreen(state: AppState) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    if (!state.adultAllowed) { LaunchedEffect(Unit) { state.back() }; return }
    var info by remember { mutableStateOf<AdultInfo?>(null) }
    var err by remember { mutableStateOf<String?>(null) }
    suspend fun reload() { runCatching { AdultInfo(state.api.getObj("/api/account/adult")) }.onSuccess { info = it; err = null }.onFailure { err = it.message } }
    LaunchedEffect(Unit) { reload(); AdultPeople.load(state.api) }
    val toast = { t: String? -> Toast.makeText(ctx, t ?: "Lỗi", Toast.LENGTH_SHORT).show() }

    Box(Modifier.fillMaxSize().background(AdultBg)) {
        val i = info
        when {
            i == null && err == null -> CircularProgressIndicator(Modifier.align(Alignment.Center), color = AdultGold)
            i == null -> Column(Modifier.align(Alignment.Center).padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(err ?: "Lỗi", color = Color(0xFFFF8A80), textAlign = TextAlign.Center)
                TextButton(onClick = { state.back() }) { Text("Quay lại", color = AdultGold) }
            }
            // Có mã PIN → hỏi một lần mỗi lần mở ứng dụng
            i.hasPin && !state.adultOpen -> PinGate(state, onBack = { state.back() }) { state.adultOpen = true }
            else -> AdultHome(state, i, reload = { scope.launch { reload() } }, toast = toast)
        }
    }
}

@Composable
private fun PinGate(state: AppState, onBack: () -> Unit, onOk: () -> Unit) {
    val scope = rememberCoroutineScope()
    var pin by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val submit = {
        busy = true; err = null
        scope.launch {
            runCatching { state.api.post("/api/account/adult/verify", JSONObject().put("pin", pin)) }
                .onSuccess { onOk() }.onFailure { err = it.message; pin = "" }
            busy = false
        }
    }
    Column(Modifier.fillMaxSize().systemBarsPadding().imePadding().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        Text("18+", color = AdultGold, fontSize = 44.sp, fontWeight = FontWeight.Black)
        Text("Nhập mã PIN để vào Góc 18+", color = Color.LightGray, modifier = Modifier.padding(top = 8.dp, bottom = 16.dp))
        OutlinedTextField(pin, { if (it.length <= 6 && it.all(Char::isDigit)) pin = it }, singleLine = true, label = { Text("Mã PIN") },
            visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
            keyboardActions = androidx.compose.foundation.text.KeyboardActions(onDone = { if (pin.length >= 4 && !busy) submit() }),
            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = AdultGold, cursorColor = AdultGold, focusedLabelColor = AdultGold), modifier = Modifier.widthIn(max = 280.dp))
        err?.let { Text(it, color = Color(0xFFFF8A80), modifier = Modifier.padding(top = 8.dp)) }
        Row(Modifier.padding(top = 16.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedButton(onClick = onBack) { Text("Quay lại", color = Color.LightGray) }
            Button(onClick = { submit() }, enabled = pin.length >= 4 && !busy, colors = ButtonDefaults.buttonColors(containerColor = AdultGold, contentColor = Color.Black)) {
                if (busy) CircularProgressIndicator(Modifier.size(18.dp), color = Color.Black, strokeWidth = 2.dp) else Text("Mở", fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun AdultHome(state: AppState, info: AdultInfo, reload: () -> Unit, toast: (String?) -> Unit) {
    val scope = rememberCoroutineScope()
    val all = state.library?.adultTitles.orEmpty()
    var q by remember { mutableStateOf("") }
    var vipOpen by remember { mutableStateOf(false) }
    var pinOpen by remember { mutableStateOf(false) }
    val cast = state.adultCast
    // Diễn viên: có ảnh lên trước, rồi theo số phim
    val people = remember(all, AdultPeople.photos) {
        all.flatMap { t -> t.meta?.cast.orEmpty() }.groupingBy { it }.eachCount().entries
            .sortedWith(compareByDescending<Map.Entry<String, Int>> { it.key in AdultPeople.photos }.thenByDescending { it.value }).map { it.key to it.value }.take(40)
    }
    val k = foldKey(q.trim())
    val filtered = when {
        cast != null -> all.filter { cast in it.meta?.cast.orEmpty() }
        k.isNotEmpty() -> all.filter { t -> foldKey(t.name).contains(k) || t.meta?.originalTitle?.let { foldKey(it).contains(k) } == true ||
            t.meta?.cast?.any { foldKey(it).contains(k) } == true || t.meta?.genres?.any { foldKey(it).contains(k) } == true }
        else -> null
    }
    if (vipOpen) VipDialog(state, info, onClose = { vipOpen = false }) { reload(); toast(it) }
    if (pinOpen) PinDialog(state, info.hasPin, onClose = { pinOpen = false }) { reload(); toast(it) }

    LazyVerticalGrid(GridCells.Adaptive(110.dp), Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 32.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item(span = { GridItemSpan(maxLineSpan) }) {
            Column(Modifier.background(Brush.verticalGradient(listOf(Color(0xFF2A2210), AdultBg))).statusBarsPadding().padding(bottom = 4.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = { state.adultCast = null; state.back() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại", tint = Color.White) }
                    Text("GÓC ", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Black)
                    Text("18+", color = AdultGold, fontSize = 22.sp, fontWeight = FontWeight.Black)
                    Spacer(Modifier.weight(1f))
                    IconButton(onClick = { pinOpen = true }) { Icon(if (info.hasPin) Icons.Filled.Lock else Icons.Filled.LockOpen, "Mã PIN", tint = AdultGold) }
                }
                // Ví Coin + VIP 18+
                Row(Modifier.padding(horizontal = 14.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(AdultCard)
                    .border(1.dp, AdultGold.copy(alpha = 0.35f), RoundedCornerShape(12.dp)).padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(when {
                            info.free -> "Quản trị viên · xem mọi phim miễn phí"
                            info.vipUntil != null -> "✦ VIP 18+ còn ${((info.vipUntil - System.currentTimeMillis()) / 86_400_000).coerceAtLeast(0)} ngày"
                            else -> "Chưa có VIP 18+"
                        }, color = AdultGold, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Text("Số dư: ${fmtCoin(info.balance)}" + if (!info.free && info.vipUntil == null) " · VIP mở mọi phim & phụ đề" else "", color = Color.LightGray, fontSize = 12.sp)
                    }
                    if (!info.free && info.plans.isNotEmpty()) Button(onClick = { vipOpen = true }, colors = ButtonDefaults.buttonColors(containerColor = AdultGold, contentColor = Color.Black),
                        contentPadding = PaddingValues(horizontal = 14.dp)) { Text(if (info.vipUntil != null) "Gia hạn" else "Mua VIP", fontWeight = FontWeight.Bold) }
                }
                OutlinedTextField(q, { q = it; state.adultCast = null }, placeholder = { Text("Tên phim, mã phim, diễn viên…") }, singleLine = true,
                    leadingIcon = { Icon(Icons.Filled.Search, null) }, trailingIcon = { if (q.isNotEmpty()) IconButton(onClick = { q = "" }) { Icon(Icons.Filled.Close, "Xoá") } },
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = AdultGold, cursorColor = AdultGold), modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp))
                if (people.isNotEmpty()) {
                    Text("Diễn viên", fontSize = 17.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 14.dp, top = 4.dp, bottom = 6.dp))
                    LazyRow(contentPadding = PaddingValues(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(people, key = { it.first }) { (name, n) ->
                            val on = cast == name
                            Column(Modifier.width(76.dp).clip(RoundedCornerShape(8.dp)).clickable { state.adultCast = if (on) null else name; q = "" }
                                .background(if (on) AdultGold.copy(alpha = 0.18f) else Color.Transparent).padding(vertical = 4.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                PersonAvatar(state, name, 64)
                                Text(name, fontSize = 11.sp, maxLines = 2, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center, color = if (on) AdultGold else Color.White,
                                    lineHeight = 13.sp, modifier = Modifier.padding(top = 4.dp))
                                Text("$n phim", fontSize = 10.sp, color = Color.Gray)
                            }
                        }
                    }
                }
                if (filtered == null) {
                    if (all.isEmpty()) Text("Chưa có phim 18+ nào", color = Color.Gray, modifier = Modifier.padding(16.dp))
                    all.filter { it.first.excl != null }.takeIf { it.isNotEmpty() }?.let { AdultRow(state, "Độc quyền", it) }
                    all.filter { t -> t.episodes.any { it.subtitle != null } }.takeIf { it.isNotEmpty() }?.let { AdultRow(state, "Đã có phụ đề Việt", it.take(30)) }
                    AdultRow(state, "Mới cập nhật", all.take(30))
                    Text("Tất cả phim", fontSize = 17.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 14.dp, top = 16.dp))
                } else Text(if (cast != null) "Phim có $cast · ${filtered.size}" else "Kết quả · ${filtered.size}", fontSize = 17.sp, fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(start = 14.dp, top = 16.dp))
            }
        }
        items(filtered ?: all, key = { it.key }) { t -> Box(Modifier.padding(horizontal = 4.dp)) { Poster(state, t) } }
    }
}

@Composable
private fun AdultRow(state: AppState, title: String, list: List<Title>) {
    Text(title, fontSize = 17.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 14.dp, top = 16.dp, bottom = 8.dp))
    LazyRow(contentPadding = PaddingValues(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        items(list, key = { it.key }) { t -> Poster(state, t, Modifier.width(118.dp)) }
    }
}

@Composable
private fun VipDialog(state: AppState, info: AdultInfo, onClose: () -> Unit, done: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    AlertDialog(onDismissRequest = onClose, containerColor = AdultCard, title = { Text("VIP 18+", color = AdultGold, fontWeight = FontWeight.Bold) }, text = {
        Column {
            Text("Xem mọi phim độc quyền và phụ đề trong Góc 18+ không cần mở khoá từng phim. Trừ vào Ví Coin (số dư ${fmtCoin(info.balance)}).", color = Color.LightGray, fontSize = 13.sp)
            for ((m, price) in info.plans) Row(Modifier.fillMaxWidth().padding(top = 8.dp).clip(RoundedCornerShape(10.dp)).background(Color(0xFF2A2416))
                .clickable(enabled = !busy) {
                    busy = true; err = null
                    scope.launch {
                        runCatching { state.api.post("/api/account/adult/vip", JSONObject().put("months", m)) }
                            .onSuccess { onClose(); done("Đã kích hoạt VIP 18+ $m tháng"); state.boot() }.onFailure { err = it.message }
                        busy = false
                    }
                }.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("$m tháng", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Text(fmtCoin(price), color = AdultGold, fontWeight = FontWeight.Bold)
            }
            if (busy) LinearProgressIndicator(Modifier.fillMaxWidth().padding(top = 8.dp), color = AdultGold)
            err?.let { Text(it, color = Color(0xFFFF8A80), fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp)) }
        }
    }, confirmButton = { TextButton(onClick = onClose) { Text("Đóng", color = Color.LightGray) } })
}

@Composable
private fun PinDialog(state: AppState, hasPin: Boolean, onClose: () -> Unit, done: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    var cur by remember { mutableStateOf("") }
    var pin by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }
    val save = { newPin: String? ->
        err = null
        scope.launch {
            runCatching { state.api.post("/api/account/adult/pin", JSONObject().put("current", cur).put("pin", newPin ?: JSONObject.NULL)) }
                .onSuccess { onClose(); done(if (newPin == null) "Đã bỏ mã PIN" else "Đã lưu mã PIN") }.onFailure { err = it.message }
        }
    }
    val digits = { s: String -> s.length <= 6 && s.all(Char::isDigit) }
    AlertDialog(onDismissRequest = onClose, containerColor = AdultCard, title = { Text(if (hasPin) "Đổi mã PIN" else "Đặt mã PIN", color = AdultGold, fontWeight = FontWeight.Bold) }, text = {
        Column {
            Text("Mã PIN 4–6 chữ số, hỏi mỗi lần mở Góc 18+ (dùng chung với trang web).", color = Color.LightGray, fontSize = 13.sp)
            if (hasPin) OutlinedTextField(cur, { if (digits(it)) cur = it }, label = { Text("Mã PIN hiện tại") }, singleLine = true, visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword), modifier = Modifier.padding(top = 8.dp))
            OutlinedTextField(pin, { if (digits(it)) pin = it }, label = { Text("Mã PIN mới") }, singleLine = true, visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword), modifier = Modifier.padding(top = 8.dp))
            err?.let { Text(it, color = Color(0xFFFF8A80), fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp)) }
        }
    }, confirmButton = {
        TextButton(onClick = { save(pin) }, enabled = pin.length >= 4 && (!hasPin || cur.length >= 4)) { Text("Lưu", color = AdultGold) }
    }, dismissButton = {
        Row {
            if (hasPin) TextButton(onClick = { save(null) }, enabled = cur.length >= 4) { Text("Bỏ PIN", color = Color(0xFFFF8A80)) }
            TextButton(onClick = onClose) { Text("Huỷ", color = Color.LightGray) }
        }
    })
}

/** Trang phim 18+: mở khoá xem (phim độc quyền) / phụ đề bằng Coin, diễn viên kèm ảnh */
@Composable
fun AdultDetailPanel(state: AppState, t: Title) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) { AdultPeople.load(state.api) }
    var busy by remember { mutableStateOf<String?>(null) }
    val v = t.first
    fun unlock(kind: String, price: Int) {
        busy = kind
        scope.launch {
            runCatching { state.api.post("/api/account/adult/unlock", JSONObject().put("video", v.id).put("kind", kind)) }
                .onSuccess { Toast.makeText(ctx, if (kind == "sub") "Đã mở khoá phụ đề" else "Đã mở khoá phim", Toast.LENGTH_SHORT).show(); state.boot() }
                .onFailure { Toast.makeText(ctx, it.message, Toast.LENGTH_LONG).show() }
            busy = null
        }
    }
    Column(Modifier.padding(top = 10.dp).fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(AdultCard).border(1.dp, AdultGold.copy(alpha = 0.3f), RoundedCornerShape(10.dp)).padding(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("18+", color = Color.Black, fontWeight = FontWeight.Black, fontSize = 11.sp, modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(AdultGold).padding(horizontal = 6.dp, vertical = 1.dp))
            Text(when (v.excl) { "coin" -> "  Phim độc quyền · mở khoá bằng Coin"; "chillx" -> "  Phim độc quyền ChillX"; else -> "  Góc 18+" }, color = AdultGold, fontSize = 13.sp, fontWeight = FontWeight.Bold)
        }
        if (!v.unlockWatch) {
            if (v.excl == "chillx") Text("Dành cho tài khoản ChillX hoặc VIP 18+.", color = Color.LightGray, fontSize = 13.sp, modifier = Modifier.padding(top = 6.dp))
            else Button(onClick = { unlock("watch", v.priceWatch) }, enabled = busy == null, modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                colors = ButtonDefaults.buttonColors(containerColor = AdultGold, contentColor = Color.Black)) {
                if (busy == "watch") CircularProgressIndicator(Modifier.size(18.dp), color = Color.Black, strokeWidth = 2.dp)
                else Text("Mở khoá xem · ${fmtCoin(v.priceWatch)}", fontWeight = FontWeight.Bold)
            }
        }
        if (t.episodes.any { it.subtitle != null }) {
            if (v.unlockSub) Text("✓ Đã có phụ đề tiếng Việt", color = Color(0xFF8BC34A), fontSize = 13.sp, modifier = Modifier.padding(top = 6.dp))
            else OutlinedButton(onClick = { unlock("sub", v.priceSub) }, enabled = busy == null, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) {
                if (busy == "sub") CircularProgressIndicator(Modifier.size(18.dp), color = AdultGold, strokeWidth = 2.dp)
                else Text("Mở khoá phụ đề Việt · ${fmtCoin(v.priceSub)}", color = AdultGold)
            }
        } else Text("Phim chưa có phụ đề tiếng Việt", color = Color.Gray, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
        if (!v.unlockWatch || !v.unlockSub) Text("Có VIP 18+ thì xem mọi phim & phụ đề không cần mở khoá — mua trong Góc 18+.", color = Color.Gray, fontSize = 11.sp, modifier = Modifier.padding(top = 6.dp))
    }
    t.meta?.cast?.takeIf { it.isNotEmpty() }?.let { cast ->
        Text("Diễn viên", fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 12.dp, bottom = 6.dp))
        LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            items(cast) { name ->
                Column(Modifier.width(72.dp).clickable { state.adultCast = name; state.go(Screen.Adult) }, horizontalAlignment = Alignment.CenterHorizontally) {
                    PersonAvatar(state, name, 60)
                    Text(name, fontSize = 11.sp, maxLines = 2, textAlign = TextAlign.Center, lineHeight = 13.sp, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 4.dp))
                }
            }
        }
    }
}
