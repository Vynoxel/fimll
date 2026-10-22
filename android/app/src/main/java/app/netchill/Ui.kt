@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package app.netchill

import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import android.Manifest
import android.os.Build
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.animateFloat
import androidx.compose.foundation.Image
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.border
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import coil.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

val Red = Color(0xFFE50914)
val Gold = Color(0xFFF5B301)
val Bg = Color(0xFF141414)
val Card = Color(0xFF232323)

@Composable
fun NetChillApp(state: AppState) {
    MaterialTheme(colorScheme = darkColorScheme(primary = Red, background = Bg, surface = Bg, onBackground = Color.White, onSurface = Color.White)) {
        Surface(Modifier.fillMaxSize(), color = Bg) {
            BackHandler(enabled = state.stack.size > 1) { state.back() }
            if (Updater.show) UpdateDialog(state.api)
            when (val s = state.screen) {
                Screen.Loading -> LoadingScreen(state)
                Screen.Login -> LoginScreen(state)
                Screen.Profiles -> ProfilesScreen(state)
                is Screen.Detail -> DetailScreen(state, s.key)
                Screen.MyList -> MyListScreen(state)
                Screen.History -> HistoryScreen(state)
                Screen.Schedule -> ScheduleScreen(state)
                Screen.ChillX -> ChillXScreen(state)
                Screen.Notebook -> NotebookScreen(state)
                Screen.AiPick -> AiPickScreen(state)
                Screen.Admin -> AdminScreen(state)
                Screen.AdminVideos -> AdminVideosScreen(state)
                is Screen.AdminVideo -> AdminVideoScreen(state, s.id)
                Screen.AdminSubs -> AdminSubsScreen(state)
                is Screen.AdminSub -> AdminSubScreen(state, s.id)
                Screen.AdminUsers -> AdminUsersScreen(state)
                Screen.AdminPay -> AdminPayScreen(state)
                Screen.AdminCuts -> AdminCutsScreen(state)
                is Screen.AdminCut -> AdminCutScreen(state, s.id)
                Screen.AdminStorage -> AdminStorageScreen(state)
                Screen.AdminPremiere -> AdminPremiereScreen(state)
                Screen.Adult -> AdultScreen(state)
                else -> MainTabs(state)
            }
        }
    }
}

@Composable
fun Logo() {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Image(painterResource(R.drawable.ic_mark), null, Modifier.size(28.dp))
        Spacer(Modifier.width(4.dp))
        Text("NET", fontWeight = FontWeight.Black, fontSize = 20.sp, color = Color.White)
        Text(" & CHILL", fontWeight = FontWeight.Light, fontSize = 20.sp, color = Color.White)
    }
}

// ---------- Màn hình đang tải (mở app) ----------
// Nền: ảnh bìa phim trong kho (nhớ từ lần trước để hiện ngay), làm mờ + tối; giữa: logo, tên, khẩu hiệu; dưới: vòng xoay "Đang tải".
private fun savePosters(ctx: android.content.Context, list: List<String>) =
    ctx.getSharedPreferences("app", android.content.Context.MODE_PRIVATE).edit().putString("posters", list.take(24).joinToString("\n")).apply()
private fun loadPosters(ctx: android.content.Context) =
    ctx.getSharedPreferences("app", android.content.Context.MODE_PRIVATE).getString("posters", null)?.split("\n")?.filter { it.isNotBlank() }.orEmpty()

@Composable
fun LoadingScreen(state: AppState) {
    val ctx = LocalContext.current
    var posters by remember { mutableStateOf(loadPosters(ctx)) }
    LaunchedEffect(Unit) {
        if (posters.isEmpty()) runCatching {
            val a = org.json.JSONArray(state.api.get("/api/public/videos"))
            (0 until a.length()).mapNotNull { i -> a.getJSONObject(i).let { o -> listOf("vposter", "thumb").firstNotNullOfOrNull { k -> o.optString(k).takeIf { it.isNotEmpty() && it != "null" } } } }
                .distinct().shuffled().take(24).mapNotNull { state.api.abs(it) }
        }.getOrNull()?.takeIf { it.isNotEmpty() }?.let { posters = it; savePosters(ctx, it) }
    }
    val anim = androidx.compose.animation.core.rememberInfiniteTransition(label = "load")
    val drift by anim.animateFloat(0f, 1f, androidx.compose.animation.core.infiniteRepeatable(androidx.compose.animation.core.tween(30000, easing = androidx.compose.animation.core.LinearEasing)), label = "drift")
    val spin by anim.animateFloat(0f, 360f, androidx.compose.animation.core.infiniteRepeatable(androidx.compose.animation.core.tween(900, easing = androidx.compose.animation.core.LinearEasing)), label = "spin")
    val pulse by anim.animateFloat(0.92f, 1.04f, androidx.compose.animation.core.infiniteRepeatable(androidx.compose.animation.core.tween(1400), androidx.compose.animation.core.RepeatMode.Reverse), label = "pulse")
    Box(Modifier.fillMaxSize().background(Color(0xFF0B0B0F))) {
        // Ảnh bìa phim xếp lệch, trôi chậm, làm mờ và tối
        if (posters.isNotEmpty()) Box(Modifier.fillMaxSize().graphicsLayer { rotationZ = -8f; scaleX = 1.35f; scaleY = 1.35f; translationY = -drift * 400f; alpha = 0.5f }
            .then(if (android.os.Build.VERSION.SDK_INT >= 31) Modifier.blur(3.dp) else Modifier)) {
            Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                for (col in 0 until 3) Column(Modifier.weight(1f).offset(y = if (col == 1) (-60).dp else 0.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    for (k in 0 until 7) AsyncImage(posters[(col * 5 + k * 2) % posters.size], null,
                        Modifier.fillMaxWidth().aspectRatio(2f / 3f).clip(RoundedCornerShape(6.dp)).background(Card), contentScale = ContentScale.Crop)
                }
            }
        }
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xB30B0B0F), Color(0xD90B0B0F), Color(0xF20B0B0F)))))
        Column(Modifier.align(Alignment.Center).padding(horizontal = 24.dp).padding(bottom = 40.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Image(painterResource(R.drawable.ic_mark), "Net & Chill", Modifier.size(96.dp).graphicsLayer { scaleX = pulse; scaleY = pulse })
            Spacer(Modifier.height(14.dp))
            Row(verticalAlignment = Alignment.Bottom) {
                Text("NET", fontWeight = FontWeight.Black, fontSize = 32.sp, color = Color.White, letterSpacing = 2.sp)
                Text(" & ", fontWeight = FontWeight.Light, fontSize = 28.sp, color = Color(0xFFFF4D57))
                Text("CHILL", fontWeight = FontWeight.Light, fontSize = 32.sp, color = Color.White, letterSpacing = 2.sp)
            }
            Text("Phim hay mỗi tối", color = Color(0xFFB8B8B8), fontSize = 16.sp, modifier = Modifier.padding(top = 8.dp))
        }
        Column(Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 56.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.size(38.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(progress = { 0.75f }, Modifier.fillMaxSize().graphicsLayer { rotationZ = spin }, color = Color.White, strokeWidth = 4.dp, trackColor = Color(0x33FFFFFF))
            }
            Text("Đang tải", color = Color(0xFFCFCFCF), fontSize = 15.sp, fontWeight = FontWeight.Medium, modifier = Modifier.padding(top = 14.dp))
        }
    }
}

// ---------- Đăng nhập ----------
// Nền: tường poster phim trong kho (nghiêng, trôi chậm) + ánh đỏ chuyển động; thẻ kính mờ ở giữa.
@Composable
fun LoginScreen(state: AppState) {
    val scope = rememberCoroutineScope()
    val ctx = LocalContext.current
    var user by remember { mutableStateOf("") }
    var pass by remember { mutableStateOf("") }
    var showPass by remember { mutableStateOf(false) }
    var posters by remember { mutableStateOf<List<String>>(emptyList()) }
    LaunchedEffect(state.api.server) {
        posters = runCatching {
            val a = org.json.JSONArray(state.api.get("/api/public/videos"))
            (0 until a.length()).mapNotNull { i -> a.getJSONObject(i).let { o -> listOf("vposter", "thumb").firstNotNullOfOrNull { k -> o.optString(k).takeIf { it.isNotEmpty() && it != "null" } } } }
                .distinct().shuffled().take(24).mapNotNull { state.api.abs(it) }
        }.getOrDefault(emptyList())
        if (posters.isNotEmpty()) savePosters(ctx, posters)
    }
    val submit: () -> Unit = {
        scope.launch {
            state.busy = true; state.error = null
            try { state.api.login(user.trim(), pass); state.boot() } catch (e: Exception) { state.error = e.message } finally { state.busy = false }
        }
    }
    val anim = androidx.compose.animation.core.rememberInfiniteTransition(label = "bg")
    val drift by anim.animateFloat(0f, 1f, androidx.compose.animation.core.infiniteRepeatable(androidx.compose.animation.core.tween(40000, easing = androidx.compose.animation.core.LinearEasing)), label = "drift")
    val glow by anim.animateFloat(0f, 1f, androidx.compose.animation.core.infiniteRepeatable(androidx.compose.animation.core.tween(7000), androidx.compose.animation.core.RepeatMode.Reverse), label = "glow")
    Box(Modifier.fillMaxSize().background(Color(0xFF07070A))) {
        // Tường poster nghiêng trôi chậm
        if (posters.isNotEmpty()) Box(Modifier.fillMaxSize().graphicsLayer { rotationZ = -12f; scaleX = 1.5f; scaleY = 1.5f; translationY = -drift * 600f; alpha = 0.55f }) {
            Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for (col in 0 until 4) Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (k in 0 until 8) {
                        val url = posters[(col * 7 + k * 3) % posters.size]
                        AsyncImage(url, null, Modifier.fillMaxWidth().aspectRatio(2f / 3f).clip(RoundedCornerShape(8.dp)).background(Card), contentScale = ContentScale.Crop)
                    }
                }
            }
        }
        // Ánh đỏ / tím chuyển động + lớp tối để chữ dễ đọc
        Box(Modifier.fillMaxSize().background(Brush.radialGradient(listOf(Color(0xAAE50914), Color.Transparent),
            center = androidx.compose.ui.geometry.Offset(200f + glow * 500f, 300f), radius = 900f)))
        Box(Modifier.fillMaxSize().background(Brush.radialGradient(listOf(Color(0x887B2CBF), Color.Transparent),
            center = androidx.compose.ui.geometry.Offset(900f - glow * 400f, 1900f), radius = 1000f)))
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0x99000000), Color(0xCC07070A), Color(0xF207070A)))))

        Column(Modifier.fillMaxSize().systemBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            Spacer(Modifier.height(48.dp))
            Image(painterResource(R.drawable.ic_mark), "Net & Chill", Modifier.size(88.dp))
            Row(verticalAlignment = Alignment.Bottom) {
                Text("NET", fontWeight = FontWeight.Black, fontSize = 30.sp, color = Color.White, letterSpacing = 2.sp)
                Text(" & ", fontWeight = FontWeight.Light, fontSize = 26.sp, color = Color(0xFFFF4D57))
                Text("CHILL", fontWeight = FontWeight.Light, fontSize = 30.sp, color = Color.White, letterSpacing = 2.sp)
            }
            Text("Phim hay mỗi tối · Phụ đề studio · Xem chung với bạn bè", color = Color(0xFFBBBBBB), fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
            Spacer(Modifier.height(28.dp))
            Column(Modifier.fillMaxWidth().widthIn(max = 460.dp).clip(RoundedCornerShape(24.dp))
                .background(Brush.verticalGradient(listOf(Color(0x26FFFFFF), Color(0x10FFFFFF))))
                .border(1.dp, Brush.verticalGradient(listOf(Color(0x55FFFFFF), Color(0x14FFFFFF))), RoundedCornerShape(24.dp)).padding(22.dp)) {
                Text("Chào mừng trở lại 👋", fontSize = 22.sp, fontWeight = FontWeight.Bold)
                Text("Đăng nhập để xem tiếp phim của bạn", color = Color(0xFFAAAAAA), fontSize = 13.sp, modifier = Modifier.padding(top = 2.dp, bottom = 16.dp))
                val fieldColors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Color(0xFFFF4D57), unfocusedBorderColor = Color(0x33FFFFFF),
                    focusedContainerColor = Color(0x22000000), unfocusedContainerColor = Color(0x22000000), focusedLeadingIconColor = Color(0xFFFF4D57), cursorColor = Color(0xFFFF4D57),
                    focusedLabelColor = Color(0xFFFF8A80))
                OutlinedTextField(user, { user = it }, label = { Text("Tên đăng nhập") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                    leadingIcon = { Icon(Icons.Filled.Person, null) }, shape = RoundedCornerShape(14.dp), colors = fieldColors,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next))
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(pass, { pass = it }, label = { Text("Mật khẩu") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                    leadingIcon = { Icon(Icons.Filled.Lock, null) }, shape = RoundedCornerShape(14.dp), colors = fieldColors,
                    trailingIcon = { IconButton(onClick = { showPass = !showPass }) { Icon(if (showPass) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, if (showPass) "Ẩn mật khẩu" else "Hiện mật khẩu") } },
                    visualTransformation = if (showPass) androidx.compose.ui.text.input.VisualTransformation.None else PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                    keyboardActions = androidx.compose.foundation.text.KeyboardActions(onDone = { if (user.isNotBlank() && pass.isNotEmpty()) submit() }))
                state.error?.let {
                    Row(Modifier.fillMaxWidth().padding(top = 12.dp).clip(RoundedCornerShape(10.dp)).background(Color(0x33FF5252)).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.ErrorOutline, null, tint = Color(0xFFFF8A80), modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp))
                        Text(it, color = Color(0xFFFFB4B4), fontSize = 13.sp)
                    }
                }
                Spacer(Modifier.height(18.dp))
                val enabled = !state.busy && user.isNotBlank() && pass.isNotEmpty()
                Box(Modifier.fillMaxWidth().height(52.dp).clip(RoundedCornerShape(14.dp))
                    .background(if (enabled) Brush.horizontalGradient(listOf(Color(0xFFE50914), Color(0xFFFF5A36))) else Brush.horizontalGradient(listOf(Color(0xFF3A3A3A), Color(0xFF3A3A3A))))
                    .clickable(enabled = enabled, onClick = submit), contentAlignment = Alignment.Center) {
                    if (state.busy) CircularProgressIndicator(Modifier.size(22.dp), color = Color.White, strokeWidth = 2.dp)
                    else Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Đăng nhập", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = if (enabled) Color.White else Color(0xFF888888))
                        Spacer(Modifier.width(6.dp)); Icon(Icons.AutoMirrored.Filled.ArrowForward, null, tint = if (enabled) Color.White else Color(0xFF888888))
                    }
                }
                Text("Chưa có tài khoản? Nhờ quản trị viên tạo cho bạn nhé.", color = Color(0xFF999999), fontSize = 12.sp, textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth().padding(top = 14.dp))
            }
            Row(Modifier.padding(top = 22.dp, bottom = 32.dp), horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                for ((ic, t) in listOf(Icons.Filled.HighQuality to "4K", Icons.Filled.ClosedCaption to "Phụ đề Việt", Icons.Filled.DownloadForOffline to "Xem offline", Icons.Filled.Groups to "Xem chung"))
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(ic, null, tint = Color(0xFFFF4D57), modifier = Modifier.size(22.dp)); Text(t, color = Color(0xFFAAAAAA), fontSize = 11.sp)
                    }
            }
        }
    }
}

// ---------- Chọn hồ sơ ----------
fun parseColor(hex: String): Color = runCatching { Color(android.graphics.Color.parseColor(hex)) }.getOrDefault(Red)

@Composable
fun ProfilesScreen(state: AppState) {
    val scope = rememberCoroutineScope()
    val list = state.library?.profiles.orEmpty()
    Column(Modifier.fillMaxSize().systemBarsPadding().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        Text("Ai đang xem?", fontSize = 26.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(24.dp))
        LazyVerticalGrid(GridCells.Adaptive(110.dp), horizontalArrangement = Arrangement.spacedBy(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            items(list) { p ->
                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.clickable {
                    state.api.profileId = p.id
                    scope.launch { state.refreshProgress(); state.tab(Screen.Home) }
                }) {
                    Box(Modifier.size(96.dp).clip(RoundedCornerShape(10.dp)).background(parseColor(p.color)), contentAlignment = Alignment.Center) {
                        Text(p.name.take(1).uppercase(), fontSize = 40.sp, fontWeight = FontWeight.Bold, color = Color.White)
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(p.name + if (p.kids) " · Trẻ em" else "", color = Color.LightGray)
                }
            }
        }
    }
}

// ---------- Khung chính có thanh dưới ----------
@Composable
fun MainTabs(state: AppState) {
    val tabs = listOf(Triple(Screen.Home, Icons.Filled.Home, "Trang chủ"), Triple(Screen.Search, Icons.Filled.Search, "Tìm kiếm"),
        Triple(Screen.Downloads, Icons.Filled.DownloadForOffline, "Tải xuống"), Triple(Screen.Account, Icons.Filled.Person, "Tài khoản"))
    // Màn ngang (Switch, máy tính bảng): thanh menu dọc bên trái kiểu TV
    if (isWide()) {
        Row(Modifier.fillMaxSize().background(Bg)) {
            NavigationRail(containerColor = Color(0xFF0E0E0E), header = {
                Image(painterResource(R.drawable.ic_mark), null, Modifier.padding(top = 10.dp).size(30.dp))
            }) {
                Spacer(Modifier.height(12.dp))
                tabs.forEach { (s, ic, label) ->
                    NavigationRailItem(selected = state.screen == s, onClick = { state.tab(s) }, icon = { Icon(ic, null) }, label = { Text(label, fontSize = 11.sp) },
                        modifier = Modifier.padding(vertical = 4.dp).focusRing(14),
                        colors = NavigationRailItemDefaults.colors(selectedIconColor = Color.White, selectedTextColor = Color.White, indicatorColor = Red,
                            unselectedIconColor = Color.Gray, unselectedTextColor = Color.Gray))
                }
            }
            Box(Modifier.weight(1f)) {
                when (state.screen) {
                    Screen.Search -> SearchScreen(state)
                    Screen.Account -> AccountScreen(state)
                    Screen.Downloads -> DownloadsScreen(state)
                    else -> HomeScreen(state)
                }
            }
        }
        return
    }
    Scaffold(
        containerColor = Bg,
        bottomBar = {
            NavigationBar(containerColor = Color(0xFF0E0E0E)) {
                tabs.forEach { (s, ic, label) ->
                    NavigationBarItem(selected = state.screen == s, onClick = { state.tab(s) }, icon = { Icon(ic, null) }, label = { Text(label) },
                        colors = NavigationBarItemDefaults.colors(selectedIconColor = Color.White, selectedTextColor = Color.White, indicatorColor = Color(0xFF333333),
                            unselectedIconColor = Color.Gray, unselectedTextColor = Color.Gray))
                }
            }
        },
    ) { pad ->
        Box(Modifier.padding(pad)) {
            when (state.screen) {
                Screen.Search -> SearchScreen(state)
                Screen.Account -> AccountScreen(state)
                Screen.Downloads -> DownloadsScreen(state)
                else -> HomeScreen(state)
            }
        }
    }
}

fun playVideo(ctx: android.content.Context, v: Video) {
    ctx.startActivity(Intent(ctx, PlayerActivity::class.java).putExtra("id", v.id))
}

@Composable
fun HomeScreen(state: AppState) {
    val ctx = LocalContext.current
    val api = state.api
    val titles = state.titles
    if (titles.isEmpty()) { Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Text("Chưa có phim nào", color = Color.Gray) }; return }
    val hero = titles.first()
    val cont = titles.mapNotNull { t -> t.episodes.mapNotNull { v -> state.progress[v.id]?.let { v to it } }.maxByOrNull { it.second.updated }?.let { Triple(t, it.first, it.second) } }
        .sortedByDescending { it.third.updated }
    val genres = titles.flatMap { it.meta?.genres.orEmpty() }.groupingBy { it }.eachCount().entries.sortedByDescending { it.value }.take(5).map { it.key }
    val wide = isWide()
    LazyColumn(Modifier.fillMaxSize()) {
        if (wide) item {
            // Phim đang xem dở gần nhất + 4 phim mới có ảnh
            val picks = (cont.take(1).map { it.first } + titles.filter { it.backdrop != null }).distinctBy { it.key }.take(5)
            WideHero(state, picks.ifEmpty { listOf(hero) })
        } else item {
            Box(Modifier.fillMaxWidth().aspectRatio(0.78f)) {
                AsyncImage(api.abs(hero.poster ?: hero.backdrop), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0x99000000), Color.Transparent, Color.Transparent, Bg))))
                Box(Modifier.statusBarsPadding().padding(16.dp)) { Logo() }
                Column(Modifier.align(Alignment.BottomCenter).padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(hero.name, fontSize = 30.sp, fontWeight = FontWeight.Black, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    hero.meta?.genres?.takeIf { it.isNotEmpty() }?.let { Text(it.take(3).joinToString(" • "), color = Color.LightGray, fontSize = 13.sp) }
                    Spacer(Modifier.height(12.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Button(onClick = { playVideo(ctx, state.resumeOf(hero).first) }, colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color.Black),
                            shape = RoundedCornerShape(6.dp)) { Icon(Icons.Filled.PlayArrow, null); Text("Phát", fontWeight = FontWeight.Bold) }
                        Button(onClick = { state.go(Screen.Detail(hero.key)) }, colors = ButtonDefaults.buttonColors(containerColor = Color(0x66808080)),
                            shape = RoundedCornerShape(6.dp)) { Icon(Icons.Filled.Info, null); Spacer(Modifier.width(4.dp)); Text("Thông tin") }
                    }
                    if (!state.offline) TextButton(onClick = { state.go(Screen.AiPick) }) { Text("✦ Tối nay xem gì? (AI gợi ý)", color = Gold) }
                }
            }
        }
        if (cont.isNotEmpty()) item {
            RowTitle("Xem tiếp")
            LazyRow(contentPadding = PaddingValues(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(cont) { (t, v, p) ->
                    Column(Modifier.width(if (wide) 200.dp else 220.dp).focusRing(6).clickable { playVideo(ctx, v) }) {
                        Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(6.dp)).background(Card)) {
                            AsyncImage(api.abs(v.thumb ?: t.backdrop), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                            Icon(Icons.Filled.PlayCircleOutline, null, tint = Color.White, modifier = Modifier.align(Alignment.Center).size(44.dp))
                            LinearProgressIndicator(progress = { p.pct }, modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(3.dp), color = Red, trackColor = Color(0x55FFFFFF))
                        }
                        Text(if (t.isShow) "${t.name} · Tập ${v.episode ?: "?"}" else t.name, maxLines = 1, overflow = TextOverflow.Ellipsis, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
                    }
                }
            }
        }
        state.favs.mapNotNull { id -> titles.firstOrNull { it.webId == id } }.takeIf { it.isNotEmpty() }?.let { l -> item { PosterRow(state, "Danh sách của tôi", l) } }
        if (state.schedule.isNotEmpty()) item {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable { state.go(Screen.Schedule) }) {
                RowTitle("Sắp chiếu"); Icon(Icons.Filled.ChevronRight, null, modifier = Modifier.padding(top = 10.dp))
            }
            LazyRow(contentPadding = PaddingValues(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(state.schedule.take(12)) { it ->
                    Column(Modifier.width(200.dp).clickable { state.go(Screen.Schedule) }) {
                        Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(6.dp)).background(Card)) {
                            AsyncImage(api.abs(it.optString("thumb").ifEmpty { null }), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                            Text(java.text.SimpleDateFormat("HH:mm dd/MM", java.util.Locale("vi")).format(java.util.Date(it.optLong("at"))),
                                Modifier.align(Alignment.BottomStart).padding(4.dp).clip(RoundedCornerShape(4.dp)).background(Red).padding(horizontal = 6.dp, vertical = 2.dp), fontSize = 11.sp)
                        }
                        Text(if (it.isNull("series")) it.optString("title") else "${it.optString("series")} · Tập ${it.optInt("episode")}", fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
        item { PosterRow(state, "Mới cập nhật", titles.take(20)) }
        titles.filter { (state.likes[it.webId] ?: 0) > 0 }.sortedByDescending { state.likes[it.webId] }.take(15).takeIf { it.isNotEmpty() }?.let { l -> item { PosterRow(state, "Được yêu thích nhất", l) } }
        titles.filter { it.isShow }.takeIf { it.isNotEmpty() }?.let { l -> item { PosterRow(state, "Phim bộ", l) } }
        titles.filter { !it.isShow }.takeIf { it.isNotEmpty() }?.let { l -> item { PosterRow(state, "Phim lẻ", l) } }
        for (g in genres) item { PosterRow(state, g, titles.filter { g in it.meta?.genres.orEmpty() }) }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

@Composable
fun RowTitle(text: String) = Text(text, fontSize = 18.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 14.dp, top = 18.dp, bottom = 8.dp))

@Composable
fun PosterRow(state: AppState, title: String, list: List<Title>) {
    val wide = isWide()
    RowTitle(title)
    LazyRow(contentPadding = PaddingValues(horizontal = if (wide) 22.dp else 12.dp), horizontalArrangement = Arrangement.spacedBy(if (wide) 12.dp else 8.dp)) {
        items(list, key = { it.key }) { t -> Poster(state, t, Modifier.width(if (wide) 128.dp else 118.dp)) }
    }
}

@Composable
fun Poster(state: AppState, t: Title, modifier: Modifier = Modifier) {
    Box(modifier.aspectRatio(2f / 3f).focusRing(6).clip(RoundedCornerShape(6.dp)).background(Card).clickable { state.go(Screen.Detail(t.key)) }) {
        AsyncImage(state.api.abs(t.poster ?: t.backdrop), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        if (t.poster == null) Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color.Transparent, Color(0xCC000000))))) {
            Text(t.name, Modifier.align(Alignment.BottomStart).padding(8.dp), fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 3, overflow = TextOverflow.Ellipsis)
        }
        if (t.adult) Text(when (t.first.excl) { null -> "18+"; else -> "Độc quyền" }, Modifier.align(Alignment.TopStart).padding(4.dp).clip(RoundedCornerShape(4.dp))
            .background(AdultGold).padding(horizontal = 5.dp, vertical = 1.dp), color = Color.Black, fontSize = 10.sp, fontWeight = FontWeight.Bold)
        if (t.vip) Text("ChillX", Modifier.align(Alignment.TopEnd).padding(4.dp).clip(RoundedCornerShape(4.dp)).background(Gold).padding(horizontal = 5.dp, vertical = 1.dp),
            color = Color.Black, fontSize = 10.sp, fontWeight = FontWeight.Bold)
        if (t.isShow) Text("${t.episodes.size} tập", Modifier.align(Alignment.BottomEnd).padding(4.dp).clip(RoundedCornerShape(4.dp)).background(Color(0xCC000000))
            .padding(horizontal = 5.dp, vertical = 1.dp), fontSize = 10.sp)
    }
}

// ---------- Trang phim ----------
@Composable
fun DetailScreen(state: AppState, key: String) {
    val ctx = LocalContext.current
    val t = state.titleByKey(key) ?: run { state.back(); return }
    val (resume, rp) = state.resumeOf(t)
    val wide = isWide()
    LazyColumn(Modifier.fillMaxSize()) {
        if (wide) item { WideDetailHeader(state, t) }
        else item {
            Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f)) {
                AsyncImage(state.api.abs(t.backdrop ?: t.poster), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0x88000000), Color.Transparent, Bg))))
                IconButton(onClick = { state.back() }, Modifier.statusBarsPadding().padding(4.dp)) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại", tint = Color.White) }
            }
        }
        item {
            Column(Modifier.padding(horizontal = if (wide) 28.dp else 16.dp)) {
                if (!wide) Text(t.name, fontSize = 26.sp, fontWeight = FontWeight.Black)
                val m = t.meta
                val line = listOfNotNull(m?.year?.toString(), m?.age, m?.rating?.let { "★ %.1f".format(it) }, if (t.isShow) "${t.episodes.size} tập" else null,
                    m?.countries?.firstOrNull()).joinToString("  ·  ")
                if (line.isNotEmpty() && !wide) Text(line, color = Color.LightGray, fontSize = 13.sp, modifier = Modifier.padding(vertical = 6.dp))
                if (!wide) Spacer(Modifier.height(8.dp))
                // Phim độc quyền 18+ chưa mở khoá → nút mở khoá nằm ở khung 18+ bên dưới
                val locked = t.adult && !resume.unlockWatch
                if (!wide) Button(onClick = { playVideo(ctx, resume) }, enabled = !locked, modifier = Modifier.fillMaxWidth().height(48.dp), shape = RoundedCornerShape(6.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color.Black)) {
                    Icon(if (locked) Icons.Filled.Lock else Icons.Filled.PlayArrow, null)
                    Text(when {
                        locked -> "Chưa mở khoá"
                        rp != null && t.isShow -> "Xem tiếp tập ${resume.episode ?: "?"}"
                        rp != null -> "Xem tiếp"
                        t.isShow -> "Phát tập ${resume.episode ?: 1}"
                        else -> "Phát"
                    }, fontWeight = FontWeight.Bold)
                }
                if (rp != null && !wide) LinearProgressIndicator(progress = { rp.pct }, Modifier.fillMaxWidth().padding(top = 6.dp).height(3.dp), color = Red, trackColor = Color(0x33FFFFFF))
                if (!t.isShow) Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp)) {
                    DownloadButton(state, t.first, t)
                    Text(when (Offline.states[t.first.id]?.done) { true -> "Đã tải — xem được khi không có mạng"; else -> "Tải về xem offline" }, color = Color.LightGray, fontSize = 13.sp)
                }
                if (t.adult) AdultDetailPanel(state, t)
                TitleActions(state, t)
                if (t.description.isNotBlank() && !wide) Text(t.description, color = Color(0xFFDDDDDD), fontSize = 14.sp, lineHeight = 20.sp, modifier = Modifier.padding(top = 12.dp))
                m?.genres?.takeIf { it.isNotEmpty() }?.let { Text("Thể loại: " + it.joinToString(", "), color = Color.Gray, fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp)) }
                if (!t.adult) m?.cast?.takeIf { it.isNotEmpty() }?.let { Text("Diễn viên: " + it.take(6).joinToString(", "), color = Color.Gray, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp)) }
                if (t.isShow) Text("Các tập", fontSize = 18.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 20.dp, bottom = 8.dp))
            }
        }
        if (t.isShow && wide) items(t.episodes.chunked(4), key = { it.first().id }) { row -> WideEpisodeRow(state, t, row, 4) }
        if (t.isShow && !wide) items(t.episodes, key = { it.id }) { v ->
            val p = state.progress[v.id]
            Row(Modifier.fillMaxWidth().clickable { playVideo(ctx, v) }.padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.width(140.dp).aspectRatio(16f / 9f).clip(RoundedCornerShape(6.dp)).background(Card)) {
                    AsyncImage(state.api.abs(v.thumb ?: t.backdrop), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                    Icon(Icons.Filled.PlayCircleOutline, null, tint = Color.White, modifier = Modifier.align(Alignment.Center).size(32.dp))
                    if (p != null) LinearProgressIndicator(progress = { p.pct }, Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(3.dp), color = Red, trackColor = Color(0x55FFFFFF))
                }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text("Tập ${v.episode ?: "?"}", fontWeight = FontWeight.Bold)
                    Text(v.title, color = Color.Gray, fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    if (v.duration > 0) Text("${(v.duration / 60).toInt().coerceAtLeast(1)} phút", color = Color.Gray, fontSize = 12.sp)
                }
                DownloadButton(state, v, t)
            }
        }
        item { CommentsSection(state, t) }
        item { Spacer(Modifier.height(32.dp)) }
    }
}

// ---------- Tìm kiếm ----------
private fun fold(s: String) = java.text.Normalizer.normalize(s.lowercase(), java.text.Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").replace('đ', 'd')

@Composable
fun SearchScreen(state: AppState) {
    var q by remember { mutableStateOf("") }
    val ctx = LocalContext.current
    // Tìm bằng giọng nói (tiếng Việt) qua bộ nhận giọng nói có sẵn của Android
    val voice = rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult()) { r ->
        r.data?.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.let { q = it }
    }
    val voiceIntent = remember {
        android.content.Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, "vi-VN")
            .putExtra(android.speech.RecognizerIntent.EXTRA_PROMPT, "Nói tên phim, diễn viên hoặc thể loại…")
    }
    val canVoice = remember { voiceIntent.resolveActivity(ctx.packageManager) != null }
    val k = fold(q.trim())
    val res = if (k.isEmpty()) state.titles else state.titles.filter { t ->
        fold(t.name).contains(k) || t.meta?.originalTitle?.let { fold(it).contains(k) } == true || t.meta?.cast?.any { fold(it).contains(k) } == true ||
            t.meta?.genres?.any { fold(it).contains(k) } == true
    }
    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        OutlinedTextField(q, { q = it }, placeholder = { Text("Tên phim, diễn viên, thể loại…") }, singleLine = true,
            leadingIcon = { Icon(Icons.Filled.Search, null) },
            trailingIcon = {
                if (q.isNotEmpty()) IconButton(onClick = { q = "" }) { Icon(Icons.Filled.Close, "Xoá") }
                else if (canVoice) IconButton(onClick = { runCatching { voice.launch(voiceIntent) } }) { Icon(Icons.Filled.Mic, "Tìm bằng giọng nói", tint = Red) }
            },
            modifier = Modifier.fillMaxWidth().padding(12.dp))
        if (res.isEmpty()) Text("Không tìm thấy phim nào", color = Color.Gray, modifier = Modifier.padding(16.dp))
        LazyVerticalGrid(GridCells.Adaptive(110.dp), contentPadding = PaddingValues(12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(res, key = { it.key }) { Poster(state, it) }
        }
    }
}

// ---------- Tài khoản ----------
@Composable
fun AccountScreen(state: AppState) {
    val scope = rememberCoroutineScope()
    val u = state.user
    Column(Modifier.fillMaxSize().statusBarsPadding().verticalScroll(androidx.compose.foundation.rememberScrollState()).padding(20.dp)) {
        Text("Tài khoản", fontSize = 26.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(16.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(56.dp).clip(CircleShape).background(parseColor(state.profile?.color ?: "#e50914")), contentAlignment = Alignment.Center) {
                Text((state.profile?.name ?: u?.name ?: "?").take(1).uppercase(), fontSize = 24.sp, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.width(14.dp))
            Column {
                Text(state.profile?.name ?: u?.name.orEmpty(), fontSize = 18.sp, fontWeight = FontWeight.Bold)
                Text(u?.name.orEmpty() + if (u?.admin == true) " · quản trị viên" else "", color = Color.Gray, fontSize = 13.sp)
            }
        }
        Spacer(Modifier.height(16.dp))
        Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(if (u?.chillx == true) Color(0x33F5B301) else Card).padding(14.dp)) {
            Text(if (u?.chillx == true) "✦ ChillX đang bật" + (u.chillxUntil?.let { " · còn ${((it - System.currentTimeMillis()) / 86_400_000).coerceAtLeast(0)} ngày" } ?: "")
                 else "Tài khoản thường — nâng cấp ChillX trên web để xem phim độc quyền, bản 4K, phụ đề AI…", color = if (u?.chillx == true) Gold else Color.LightGray)
        }
        Spacer(Modifier.height(8.dp))
        var joinParty by remember { mutableStateOf(false) }
        if (joinParty) JoinPartyDialog(state) { joinParty = false }
        val ctx = LocalContext.current
        @Composable fun row(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, badge: String? = null, click: () -> Unit) =
            Row(Modifier.fillMaxWidth().clickable(onClick = click).padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(icon, null, tint = Color.LightGray); Spacer(Modifier.width(14.dp)); Text(label, Modifier.weight(1f))
                badge?.let { Text(it, color = Color.Black, fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(Gold).padding(horizontal = 6.dp, vertical = 1.dp)) }
                Icon(Icons.Filled.ChevronRight, null, tint = Color.Gray)
            }
        if (u?.admin == true && !state.offline) row(Icons.Filled.AdminPanelSettings, "Quản trị", "Admin") { state.go(Screen.Admin) }
        if (state.adultAllowed && !state.offline) row(Icons.Filled.Whatshot, "Góc 18+", "18+") { state.go(Screen.Adult) }
        // Thông báo tập mới về máy (bộ đang theo dõi / Nhắc tôi), chạy nền kể cả khi đóng ứng dụng
        var notifyOn by remember { mutableStateOf(Notify.enabled(ctx) && Notify.allowed(ctx)) }
        val askNotify = rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.RequestPermission()) { ok ->
            Notify.set(ctx, ok); notifyOn = ok
            Toast.makeText(ctx, if (ok) "Đã bật thông báo tập mới" else "Chưa được cấp quyền thông báo", Toast.LENGTH_SHORT).show()
        }
        Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.Notifications, null, tint = Color.LightGray); Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) { Text("Thông báo tập mới"); Text("Bộ đang theo dõi có tập mới / tới giờ công chiếu", color = Color.Gray, fontSize = 12.sp) }
            Switch(notifyOn, { on ->
                if (on && android.os.Build.VERSION.SDK_INT >= 33 && !Notify.allowed(ctx)) askNotify.launch(android.Manifest.permission.POST_NOTIFICATIONS)
                else { Notify.set(ctx, on); notifyOn = on }
            })
        }
        // Tiết kiệm dữ liệu khi dùng 4G (bản Switch tự chọn theo cầm tay / dock nên không cần)
        if (!BuildConfig.SWITCH) {
            var saver by remember { mutableStateOf(state.api.dataSaver) }
            Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.DataSaverOn, null, tint = Color.LightGray); Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f)) { Text("Tiết kiệm dữ liệu di động"); Text("Dùng 4G: phát bản 720p nếu phim có, đệm trước ít hơn. Wi-Fi vẫn xem bản nét nhất", color = Color.Gray, fontSize = 12.sp) }
                Switch(saver, { saver = it; state.api.dataSaver = it })
            }
        }
        // Cập nhật ngay trong ứng dụng (bản Switch tải đúng file Switch)
        val updScope = rememberCoroutineScope()
        Row(Modifier.fillMaxWidth().focusRing(6).clickable {
                Toast.makeText(ctx, "Đang kiểm tra bản mới…", Toast.LENGTH_SHORT).show()
                updScope.launch { Updater.check(state.api); Updater.status = null; Updater.show = true }
            }.padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.SystemUpdate, null, tint = Color.LightGray); Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) { Text("Cập nhật ứng dụng"); Text("Bản ${BuildConfig.VERSION_NAME}" + (Updater.info?.let { " · có bản mới ${it.version}" } ?: ""), color = Color.Gray, fontSize = 12.sp) }
            if (Updater.info != null) Text("MỚI", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(Red).padding(horizontal = 6.dp, vertical = 1.dp))
            Icon(Icons.Filled.ChevronRight, null, tint = Color.Gray)
        }
        row(Icons.Filled.List, "Danh sách của tôi") { state.go(Screen.MyList) }
        row(Icons.Filled.History, "Đang xem") { state.go(Screen.History) }
        if (!state.offline) {
            row(Icons.Filled.Event, "Lịch chiếu") { state.go(Screen.Schedule) }
            row(Icons.Filled.AutoAwesome, "Tối nay xem gì? (AI gợi ý)") { state.go(Screen.AiPick) }
            row(Icons.Filled.Groups, "Vào phòng xem chung") { joinParty = true }
            row(Icons.Filled.Translate, "Sổ tay ngoại ngữ", "ChillX") { state.go(Screen.Notebook) }
            if (u?.admin != true || state.api.profileId != null) row(Icons.Filled.WorkspacePremium, "ChillX · Ví Coin · Giftcode") { state.go(Screen.ChillX) }
            row(Icons.Filled.OpenInBrowser, "Mở trang web (quản lý phim, tải lên…)") { ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(state.api.server))) }
        }
        Spacer(Modifier.height(8.dp))
        if ((state.library?.profiles?.size ?: 0) > 1) OutlinedButton(onClick = { state.tab(Screen.Profiles) }, modifier = Modifier.fillMaxWidth()) { Text("Đổi hồ sơ") }
        OutlinedButton(onClick = { scope.launch { state.busy = true; state.boot(); state.busy = false } }, modifier = Modifier.fillMaxWidth()) { Text("Tải lại thư viện") }
        OutlinedButton(onClick = { scope.launch { state.api.logout(); state.library = null; state.user = null; state.tab(Screen.Login) } }, modifier = Modifier.fillMaxWidth()) {
            Text("Đăng xuất", color = Color(0xFFFF8A80))
        }
    }
}


// ---------- Tải về xem offline (ChillX, chỉ có trên ứng dụng) ----------
@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
@Composable
fun DownloadButton(state: AppState, v: Video, t: Title?) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val dl = Offline.states[v.id]
    val askNotify = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { }
    IconButton(onClick = {
        when {
            dl?.done == true -> Toast.makeText(ctx, "Đã tải — vào mục Tải xuống để xem / xoá", Toast.LENGTH_SHORT).show()
            dl != null && !dl.failed -> Toast.makeText(ctx, "Đang tải… ${dl.pct.toInt()}%", Toast.LENGTH_SHORT).show()
            state.user?.chillx != true -> Toast.makeText(ctx, "Tải về xem offline là đặc quyền ChillX", Toast.LENGTH_LONG).show()
            state.offline -> Toast.makeText(ctx, "Cần có mạng để tải phim", Toast.LENGTH_SHORT).show()
            else -> {
                if (Build.VERSION.SDK_INT >= 33) askNotify.launch(Manifest.permission.POST_NOTIFICATIONS)
                scope.launch {
                    runCatching { Offline.start(ctx, v, t) }
                        .onSuccess { Toast.makeText(ctx, "Bắt đầu tải — xem tiến độ ở mục Tải xuống", Toast.LENGTH_SHORT).show() }
                        .onFailure { Toast.makeText(ctx, it.message ?: "Không tải được", Toast.LENGTH_LONG).show() }
                }
            }
        }
    }) {
        when {
            dl?.done == true -> Icon(Icons.Filled.DownloadDone, "Đã tải", tint = Gold)
            dl != null && !dl.failed -> CircularProgressIndicator(progress = { dl.pct / 100f }, Modifier.size(22.dp), color = Gold, strokeWidth = 2.5.dp, trackColor = Color(0x33FFFFFF))
            else -> Icon(Icons.Filled.Download, "Tải về xem offline", tint = Color.White)
        }
    }
}

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
@Composable
fun DownloadsScreen(state: AppState) {
    val ctx = LocalContext.current
    val list = Offline.states.entries.sortedByDescending { it.value.meta.optLong("at") }
    // % tải chỉ đọc được bằng cách hỏi → cập nhật mỗi giây khi còn phim đang tải
    LaunchedEffect(list.any { !it.value.done && !it.value.failed }) {
        while (true) { Offline.refresh(ctx); delay(1000) }
    }
    val allowed = Offline.allowed(ctx)
    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        Text("Tải xuống", fontSize = 26.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 16.dp, top = 16.dp))
        if (state.offline) Text("Đang ngoại tuyến — chỉ xem được phim đã tải.", color = Gold, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp))
        Text("Phim lưu trong bộ nhớ riêng của ứng dụng, chỉ xem được trong Net & Chill. Mở ứng dụng có mạng ít nhất 30 ngày một lần để giữ quyền xem offline (ChillX).",
            color = Color.Gray, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp))
        if (!allowed && list.isNotEmpty()) Text("Quá 30 ngày chưa kiểm tra ChillX — kết nối mạng và mở lại ứng dụng để xem tiếp.", color = Color(0xFFFF8A80),
            fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp))
        if (list.isEmpty()) Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(32.dp)) {
                Icon(Icons.Filled.DownloadForOffline, null, tint = Color.Gray, modifier = Modifier.size(56.dp))
                Text("Chưa tải phim nào", fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 8.dp))
                Text("Bấm biểu tượng tải ở trang phim / từng tập (ChillX).", color = Color.Gray, fontSize = 13.sp)
            }
        }
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(list, key = { it.key }) { (id, d) ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Card)
                    .clickable(enabled = d.done && allowed) { ctx.startActivity(Intent(ctx, PlayerActivity::class.java).putExtra("id", id)) }.padding(8.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.width(120.dp).aspectRatio(16f / 9f).clip(RoundedCornerShape(6.dp)).background(Color.Black)) {
                        AsyncImage(state.api.abs(d.meta.optString("thumb").ifEmpty { null }), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                        if (d.done) Icon(Icons.Filled.PlayCircleOutline, null, tint = Color.White, modifier = Modifier.align(Alignment.Center).size(34.dp))
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(d.meta.optString("title", "Phim"), fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        val mb = d.bytes / 1_000_000.0
                        Text(when {
                            d.done -> "Đã tải · " + if (mb >= 1000) "%.2f GB".format(mb / 1000) else "%.0f MB".format(mb)
                            d.failed -> "Tải lỗi — mở lại ứng dụng khi có mạng để tải tiếp"
                            else -> "Đang tải ${d.pct.toInt()}%"
                        }, color = if (d.failed) Color(0xFFFF8A80) else Color.Gray, fontSize = 12.sp)
                        if (!d.done && !d.failed) LinearProgressIndicator(progress = { d.pct / 100f }, Modifier.fillMaxWidth().padding(top = 4.dp).height(3.dp), color = Gold, trackColor = Color(0x33FFFFFF))
                    }
                    IconButton(onClick = { Offline.remove(ctx, id) }) { Icon(Icons.Filled.Delete, "Xoá bản tải", tint = Color.Gray) }
                }
            }
        }
    }
}
