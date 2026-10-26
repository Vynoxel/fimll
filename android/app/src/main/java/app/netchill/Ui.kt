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
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.automirrored.filled.Logout
import coil.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

val Red = Color(0xFFE50914)
val Gold = Color(0xFFF5B301)
val Bg = Color(0xFF0F1014)
val Card = Color(0xFF1C1D23)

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
                Text("Chào mừng trở lại", fontSize = 22.sp, fontWeight = FontWeight.Bold)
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
    Column(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xFF1A0B0D), Bg, Bg))).systemBarsPadding().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        Logo()
        Spacer(Modifier.height(36.dp))
        Text("Ai đang xem?", fontSize = 28.sp, fontWeight = FontWeight.Black)
        Text("Mỗi hồ sơ có danh sách và tiến độ xem riêng", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
        Spacer(Modifier.height(28.dp))
        LazyVerticalGrid(GridCells.Fixed(if (list.size <= 2) list.size.coerceAtLeast(1) else 3), Modifier.widthIn(max = 420.dp),
            horizontalArrangement = Arrangement.spacedBy(18.dp), verticalArrangement = Arrangement.spacedBy(22.dp)) {
            items(list) { p ->
                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.clip(RoundedCornerShape(16.dp)).focusRing(18).clickable {
                    state.api.profileId = p.id
                    scope.launch { state.refreshProgress(); state.tab(Screen.Home) }
                }.padding(6.dp)) {
                    val c = parseColor(p.color)
                    Box(Modifier.size(104.dp).clip(RoundedCornerShape(22.dp)).background(Brush.linearGradient(listOf(c, c.copy(alpha = 0.65f)))), contentAlignment = Alignment.Center) {
                        Text(p.name.take(1).uppercase(), fontSize = 44.sp, fontWeight = FontWeight.Black, color = Color.White)
                    }
                    Text(p.name, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, modifier = Modifier.padding(top = 10.dp), maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (p.kids) Text("Trẻ em", color = Gold, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

// ---------- Khung chính có thanh dưới ----------
@Composable
fun MainTabs(state: AppState) {
    val tabs = listOf(Triple(Screen.Home, Icons.Filled.Home, "Trang Chủ"), Triple(Screen.Search, Icons.Filled.Search, "Tìm Kiếm"),
        Triple(Screen.Downloads, Icons.Filled.DownloadForOffline, "Tải Xuống"), Triple(Screen.Account, Icons.Filled.Person, "Tài Khoản"))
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
        bottomBar = { AppBottomBar(tabs, state.screen) { state.tab(it) } },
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
    val api = state.api
    val titles = state.titles
    if (titles.isEmpty()) { EmptyState(Icons.Filled.Movie, "Chưa có phim nào", "Phim mới sẽ hiện ở đây"); return }
    val hero = titles.first()
    val cont = titles.mapNotNull { t -> t.episodes.mapNotNull { v -> state.progress[v.id]?.let { v to it } }.maxByOrNull { it.second.updated }?.let { Triple(t, it.first, it.second) } }
        .sortedByDescending { it.third.updated }
    val genres = titles.flatMap { it.meta?.genres.orEmpty() }.groupingBy { it }.eachCount().entries.sortedByDescending { it.value }.take(5).map { it.key }
    val wide = isWide()
    val list = androidx.compose.foundation.lazy.rememberLazyListState()
    // Thanh trên cùng đậm dần khi cuộn qua ảnh bìa
    val solid by remember { derivedStateOf { if (list.firstVisibleItemIndex > 0) 1f else (list.firstVisibleItemScrollOffset / 900f).coerceIn(0f, 1f) } }
    val openSearch = { kind: String, genre: String? -> state.searchKind = kind; state.searchGenre = genre; state.tab(Screen.Search) }
    Box(Modifier.fillMaxSize()) {
    LazyColumn(Modifier.fillMaxSize(), state = list) {
        if (wide) item {
            // Phim đang xem dở gần nhất + 4 phim mới có ảnh
            val picks = (cont.take(1).map { it.first } + titles.filter { it.backdrop != null }).distinctBy { it.key }.take(5)
            WideHero(state, picks.ifEmpty { listOf(hero) })
        } else item {
            // Chỉ phim có ảnh (phim chưa có ảnh làm ảnh bìa trống)
            val picks = (cont.take(1).map { it.first } + titles).filter { it.poster != null || it.backdrop != null }.distinctBy { it.key }.take(5).ifEmpty { listOf(hero) }
            PhoneHero(state, picks, cont.take(1).map { it.first.key }.toSet())
            QuickChips(state)
        }
        if (cont.isNotEmpty()) item {
            SectionHead("Xem tiếp", { state.go(Screen.History) })
            LazyRow(contentPadding = PaddingValues(horizontal = 14.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                items(cont) { (t, v, p) -> ContinueCard(state, t, v, p.pct, if (wide) 200.dp else 210.dp) }
            }
        }
        state.favs.mapNotNull { id -> titles.firstOrNull { it.webId == id } }.takeIf { it.isNotEmpty() }?.let { l -> item { PosterSection(state, "Danh sách của tôi", l) { state.go(Screen.MyList) } } }
        if (state.schedule.isNotEmpty()) item {
            SectionHead("Sắp chiếu", { state.go(Screen.Schedule) })
            LazyRow(contentPadding = PaddingValues(horizontal = 14.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                items(state.schedule.take(12)) { it ->
                    Column(Modifier.width(200.dp).clip(RoundedCornerShape(10.dp)).focusRing(10).clickable { state.go(Screen.Schedule) }) {
                        Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(10.dp)).background(Card)) {
                            AsyncImage(api.abs(it.optString("thumb").ifEmpty { null }), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                            Text(java.text.SimpleDateFormat("HH:mm dd/MM", java.util.Locale("vi")).format(java.util.Date(it.optLong("at"))),
                                Modifier.align(Alignment.BottomStart).padding(6.dp).clip(RoundedCornerShape(5.dp)).background(Red).padding(horizontal = 6.dp, vertical = 2.dp),
                                fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                        Text(if (it.isNull("series")) it.optString("title") else "${it.optString("series")} · Tập ${it.optInt("episode")}", fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 6.dp, start = 2.dp))
                    }
                }
            }
        }
        item { PosterSection(state, "Mới cập nhật", titles.take(20)) { openSearch("", null) } }
        titles.filter { (state.likes[it.webId] ?: 0) > 0 }.sortedByDescending { state.likes[it.webId] }.takeIf { it.size >= 3 }?.let { l -> item { Top10Row(state, l) } }
        titles.filter { it.isShow }.takeIf { it.isNotEmpty() }?.let { l -> item { PosterSection(state, "Phim bộ", l.take(20)) { openSearch("show", null) } } }
        titles.filter { !it.isShow }.takeIf { it.isNotEmpty() }?.let { l -> item { PosterSection(state, "Phim lẻ", l.take(20)) { openSearch("movie", null) } } }
        for (g in genres) item { PosterSection(state, g, titles.filter { g in it.meta?.genres.orEmpty() }.take(20)) { openSearch("", g) } }
        item { Spacer(Modifier.height(24.dp)) }
    }
    if (!wide) HomeTopBar(state, solid)
    }
}

@Composable
fun RowTitle(text: String) = Row(Modifier.padding(start = 14.dp, top = 22.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
    if (!isWide()) { Box(Modifier.width(4.dp).height(20.dp).clip(RoundedCornerShape(2.dp)).background(Red)); Spacer(Modifier.width(8.dp)) }
    Text(text.tc(), fontSize = 19.sp, fontWeight = FontWeight.ExtraBold)
}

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
    Box(modifier.aspectRatio(2f / 3f).focusRing(8).clip(RoundedCornerShape(8.dp)).background(Card).clickable { state.go(Screen.Detail(t.key)) }) {
        AsyncImage(state.api.abs(t.poster ?: t.backdrop), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        if (t.poster == null) Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color.Transparent, Color(0xCC000000))))) {
            Text(t.name, Modifier.align(Alignment.BottomStart).padding(8.dp), fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 3, overflow = TextOverflow.Ellipsis)
        }
        if (t.adult) Text(when (t.first.excl) { null -> "18+"; else -> "Độc quyền" }, Modifier.align(Alignment.TopStart).padding(4.dp).clip(RoundedCornerShape(4.dp))
            .background(AdultGold).padding(horizontal = 5.dp, vertical = 1.dp), color = Color.Black, fontSize = 10.sp, fontWeight = FontWeight.Bold)
        if (t.isFresh() && !t.adult) Text(if (t.isShow) "Tập mới" else "Mới", Modifier.align(Alignment.TopStart).padding(5.dp).clip(RoundedCornerShape(4.dp)).background(Red)
            .padding(horizontal = 5.dp, vertical = 1.dp), fontSize = 10.sp, fontWeight = FontWeight.Bold)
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
    if (!isWide()) { PhoneDetail(state, t); return }                     // điện thoại: bố cục như trang phim của web
    val (resume, rp) = state.resumeOf(t)
    val wide = isWide()
    LazyColumn(Modifier.fillMaxSize()) {
        if (wide) item { WideDetailHeader(state, t) }
        // Điện thoại: ảnh nền cao tràn viền mờ dần xuống nền, poster + tên phim đè lên mép dưới ảnh (giống trang phim trên web)
        else item {
            Box(Modifier.fillMaxWidth().height(330.dp)) {
                Box(Modifier.fillMaxWidth().height(260.dp)) {
                    AsyncImage(state.api.abs(t.backdrop ?: t.poster), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0f to Color(0x99000000), 0.35f to Color.Transparent, 0.75f to Color(0xAA0F1014), 1f to Bg)))
                }
                IconButton(onClick = { state.back() }, Modifier.statusBarsPadding().padding(4.dp)) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại", tint = Color.White) }
            Row(Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(horizontal = 16.dp), verticalAlignment = Alignment.Bottom) {
                Box(Modifier.width(104.dp).aspectRatio(2f / 3f).clip(RoundedCornerShape(10.dp)).background(Card).border(1.dp, Color(0x33FFFFFF), RoundedCornerShape(10.dp))) {
                    AsyncImage(state.api.abs(t.poster ?: t.backdrop), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                }
                Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f)) {
                    Text((if (t.isShow) "Phim bộ" else "Phim lẻ").uppercase(), Modifier.clip(RoundedCornerShape(20.dp)).background(Color(0x2EE50914))
                        .border(1.dp, Color(0x59E50914), RoundedCornerShape(20.dp)).padding(horizontal = 10.dp, vertical = 3.dp),
                        color = Color(0xFFFF5A63), fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.8.sp)
                    Spacer(Modifier.height(6.dp))
                    Text(t.name, fontSize = 24.sp, lineHeight = 27.sp, fontWeight = FontWeight.Black, maxLines = 3, overflow = TextOverflow.Ellipsis)
                }
            }
            }
        }
        item {
            Column(Modifier.padding(horizontal = if (wide) 28.dp else 16.dp).padding(top = if (wide) 0.dp else 14.dp)) {
                val m = t.meta
                if (!wide) {
                    TitleChips(t)
                    val extra = listOfNotNull(m?.age?.let { "Độ tuổi $it" }, m?.rating?.let { "★ %.1f".format(it) }, m?.countries?.firstOrNull()).joinToString("  ·  ")
                    if (extra.isNotEmpty()) Text(extra, color = Color(0xFFB9B9C2), fontSize = 12.sp, modifier = Modifier.padding(top = 8.dp))
                    Spacer(Modifier.height(14.dp))
                }
                // Phim độc quyền 18+ chưa mở khoá → nút mở khoá nằm ở khung 18+ bên dưới
                val locked = t.adult && !resume.unlockWatch
                if (!wide) Box(Modifier.fillMaxWidth().height(52.dp).clip(RoundedCornerShape(12.dp))
                    .background(if (locked) Brush.horizontalGradient(listOf(Color(0xFF3A3B44), Color(0xFF3A3B44))) else Brush.horizontalGradient(listOf(Red, Color(0xFFFF4D3D))))
                    .clickable(enabled = !locked) { playVideo(ctx, resume) }, contentAlignment = Alignment.Center) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(if (locked) Icons.Filled.Lock else Icons.Filled.PlayArrow, null, tint = Color.White)
                        Spacer(Modifier.width(6.dp))
                        Text(when {
                            locked -> "Chưa mở khoá"
                            rp != null && t.isShow -> "Xem tiếp tập ${resume.episode ?: "?"}"
                            rp != null -> "Xem tiếp"
                            t.isShow -> "Xem tập ${resume.episode ?: 1}"
                            else -> "Xem ngay"
                        }.tc(), fontWeight = FontWeight.Bold, fontSize = 16.sp, color = Color.White)
                    }
                }
                if (rp != null && !wide) Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 10.dp)) {
                    LinearProgressIndicator(progress = { rp.pct }, Modifier.weight(1f).height(4.dp).clip(RoundedCornerShape(2.dp)), color = Red, trackColor = Color(0x33FFFFFF))
                    Spacer(Modifier.width(10.dp))
                    Text(leftText(resume, rp.pct), color = Color.LightGray, fontSize = 12.sp)
                }
                // Nút phụ: Xem từ đầu · Tải về (phim lẻ)
                if (!wide && ((rp != null && !locked) || !t.isShow)) Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (rp != null && !locked) Row(Modifier.weight(1f).height(44.dp).clip(RoundedCornerShape(10.dp)).background(Card)
                        .clickable { ctx.startActivity(Intent(ctx, PlayerActivity::class.java).putExtra("id", resume.id).putExtra("fromStart", true)) },
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
                        Icon(Icons.Filled.Replay, null, tint = Color.White, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(6.dp)); Text("Xem Từ Đầu", fontSize = 14.sp)
                    }
                    if (!t.isShow) Row(Modifier.weight(1f).height(44.dp).clip(RoundedCornerShape(10.dp)).background(Card), verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center) {
                        DownloadButton(state, t.first, t)
                        Text(if (Offline.states[t.first.id]?.done == true) "Đã Tải Về" else "Tải Về Xem Offline", fontSize = 14.sp, maxLines = 1)
                    }
                }
                if (t.adult) AdultDetailPanel(state, t)
                Box(Modifier.padding(top = if (wide) 0.dp else 14.dp).fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(if (wide) Color.Transparent else Card)) { TitleActions(state, t) }
                // Mô tả: bỏ dòng trống thừa (mô tả lấy về hay kèm nhiều dòng trống → khoảng trống lớn), dài thì thu gọn 4 dòng
                val desc = remember(t.description) { t.description.trim().replace(Regex("\\s*\\n\\s*\\n\\s*"), "\n").replace(Regex("[ \\t]+"), " ") }
                var more by remember(t.key) { mutableStateOf(false) }
                if (desc.isNotBlank() && !wide) {
                    Text(desc, color = Color(0xFFDDDDDD), fontSize = 14.sp, lineHeight = 21.sp, maxLines = if (more) Int.MAX_VALUE else 4, overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 14.dp).clickable { more = !more })
                    if (desc.length > 180) Text(if (more) "Thu Gọn" else "Xem Thêm", color = Color(0xFFFF5A63), fontSize = 13.sp, fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(top = 4.dp).clickable { more = !more })
                }
                m?.genres?.takeIf { it.isNotEmpty() }?.let { gs ->
                    Row(Modifier.padding(top = 12.dp).horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        gs.forEach { g -> Text(g, Modifier.clip(RoundedCornerShape(20.dp)).border(1.dp, Color(0x33FFFFFF), RoundedCornerShape(20.dp)).padding(horizontal = 10.dp, vertical = 4.dp),
                            color = Color(0xFFDDDDDD), fontSize = 12.sp) }
                    }
                }
                if (!t.adult) m?.cast?.takeIf { it.isNotEmpty() }?.let { Text("Diễn viên: " + it.take(6).joinToString(", "), color = Color.Gray, fontSize = 13.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 10.dp)) }
                if (t.isShow) Row(Modifier.padding(top = 22.dp, bottom = 8.dp), verticalAlignment = Alignment.Bottom) {
                    Text("Các Tập", fontSize = 19.sp, fontWeight = FontWeight.ExtraBold)
                    Spacer(Modifier.width(8.dp)); Text("${t.episodes.size} tập", color = Color.Gray, fontSize = 13.sp)
                }
            }
        }
        if (t.isShow && wide) items(t.episodes.chunked(4), key = { it.first().id }) { row -> WideEpisodeRow(state, t, row, 4) }
        if (t.isShow && !wide) items(t.episodes, key = { it.id }) { v ->
            val p = state.progress[v.id]
            val cur = rp != null && v.id == resume.id
            Row(Modifier.fillMaxWidth().background(if (cur) Color(0x14E50914) else Color.Transparent).clickable { playVideo(ctx, v) }.padding(horizontal = 16.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.width(140.dp).aspectRatio(16f / 9f).clip(RoundedCornerShape(8.dp)).background(Card)
                    .then(if (cur) Modifier.border(2.dp, Red, RoundedCornerShape(8.dp)) else Modifier)) {
                    AsyncImage(state.api.abs(v.thumb ?: t.backdrop), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                    Icon(Icons.Filled.PlayCircleOutline, null, tint = Color.White, modifier = Modifier.align(Alignment.Center).size(32.dp))
                    if (p != null) LinearProgressIndicator(progress = { p.pct }, Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(3.dp), color = Red, trackColor = Color(0x55FFFFFF))
                }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text("Tập ${v.episode ?: "?"}", fontWeight = FontWeight.Bold)
                    Text(v.title, color = Color.Gray, fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    when {
                        p != null && p.pct > 0.9f -> Text("Đã xem", color = Color.Gray, fontSize = 12.sp)
                        p != null -> Text("Đang xem · " + leftText(v, p.pct), color = if (cur) Color(0xFFFF8A90) else Color.Gray, fontSize = 12.sp)
                        v.duration > 0 -> Text("${(v.duration / 60).toInt().coerceAtLeast(1)} phút", color = Color.Gray, fontSize = 12.sp)
                    }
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

// Tìm gần đây (lưu trên máy, tối đa 8)
private fun recentSearches(ctx: android.content.Context) =
    ctx.getSharedPreferences("app", android.content.Context.MODE_PRIVATE).getString("recentSearch", "")!!.split("\n").filter { it.isNotBlank() }
private fun saveRecent(ctx: android.content.Context, list: List<String>) =
    ctx.getSharedPreferences("app", android.content.Context.MODE_PRIVATE).edit().putString("recentSearch", list.take(8).joinToString("\n")).apply()

// Màu ô thể loại (ổn định theo tên)
private val GENRE_COLORS = listOf(0xFFE50914, 0xFF7B2CBF, 0xFF1E88E5, 0xFF00897B, 0xFFF4511E, 0xFF6D4C41, 0xFFD81B60, 0xFF3949AB, 0xFF43A047, 0xFFFB8C00)
    .map { Color(it) }

@Composable
fun SearchScreen(state: AppState) {
    var q by remember { mutableStateOf("") }
    var kind by remember { mutableStateOf(state.searchKind) }         // "" | show | movie
    var genre by remember { mutableStateOf(state.searchGenre) }
    var sort by remember { mutableStateOf("new") }                      // new | az | year
    LaunchedEffect(Unit) { state.searchKind = ""; state.searchGenre = null }
    val ctx = LocalContext.current
    var recent by remember { mutableStateOf(recentSearches(ctx)) }
    val addRecent = { term: String -> val t = term.trim(); if (t.length >= 2) { recent = (listOf(t) + recent.filter { !it.equals(t, true) }).take(8); saveRecent(ctx, recent) } }
    // Tìm bằng giọng nói (tiếng Việt) qua bộ nhận giọng nói có sẵn của Android
    val voice = rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult()) { r ->
        r.data?.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.let { q = it; addRecent(it) }
    }
    val voiceIntent = remember {
        android.content.Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, "vi-VN")
            .putExtra(android.speech.RecognizerIntent.EXTRA_PROMPT, "Nói tên phim, diễn viên hoặc thể loại…")
    }
    val canVoice = remember { voiceIntent.resolveActivity(ctx.packageManager) != null }
    val all = state.titles
    val genreCount = remember(all) { all.flatMap { it.meta?.genres.orEmpty() }.groupingBy { it }.eachCount().entries.sortedByDescending { it.value }.map { it.key to it.value } }
    val k = fold(q.trim())
    val filtering = k.isNotEmpty() || kind.isNotEmpty() || genre != null
    val res = all.filter { t ->
        (kind.isEmpty() || (kind == "show") == t.isShow) && (genre == null || genre in t.meta?.genres.orEmpty()) &&
            (k.isEmpty() || fold(t.name).contains(k) || t.meta?.originalTitle?.let { fold(it).contains(k) } == true ||
                t.meta?.cast?.any { fold(it).contains(k) } == true || t.meta?.genres?.any { fold(it).contains(k) } == true)
    }.let { l -> when (sort) { "az" -> l.sortedBy { fold(it.name) }; "year" -> l.sortedByDescending { it.meta?.year ?: 0 }; else -> l } }
    val chip = @Composable { label: String, on: Boolean, click: () -> Unit ->
        Text(label, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = if (on) Color.White else Color(0xFFD0D0D6),
            modifier = Modifier.clip(RoundedCornerShape(18.dp)).background(if (on) Red else Card).focusRing(18).clickable(onClick = click)
                .padding(horizontal = 14.dp, vertical = 7.dp))
    }
    val openTitle = { t: Title -> if (k.isNotEmpty()) addRecent(q); state.go(Screen.Detail(t.key)) }
    // Bấm poster (mở trang phim) cũng lưu từ khoá đang tìm
    DisposableEffect(Unit) { onDispose { if (q.trim().length >= 2 && res.isNotEmpty()) saveRecent(ctx, (listOf(q.trim()) + recentSearches(ctx).filter { !it.equals(q.trim(), true) })) } }
    LazyVerticalGrid(GridCells.Adaptive(108.dp), Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 14.dp, end = 14.dp, bottom = 20.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        val full = { content: @Composable () -> Unit -> item(span = { androidx.compose.foundation.lazy.grid.GridItemSpan(maxLineSpan) }) { content() } }
        full {
            Column(Modifier.statusBarsPadding().padding(top = 14.dp)) {
                Text("Tìm Kiếm", fontSize = 28.sp, fontWeight = FontWeight.Black, modifier = Modifier.padding(start = 4.dp, bottom = 10.dp))
                TextField(q, { q = it }, placeholder = { Text("Tên phim, diễn viên, thể loại…", color = Muted) }, singleLine = true,
                    leadingIcon = { Icon(Icons.Filled.Search, null, tint = Muted) },
                    trailingIcon = {
                        if (q.isNotEmpty()) IconButton(onClick = { q = "" }) { Icon(Icons.Filled.Close, "Xoá") }
                        else if (canVoice) IconButton(onClick = { runCatching { voice.launch(voiceIntent) } }) { Icon(Icons.Filled.Mic, "Tìm bằng giọng nói", tint = Color(0xFFFF4D57)) }
                    },
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    keyboardActions = androidx.compose.foundation.text.KeyboardActions(onSearch = { addRecent(q) }),
                    shape = RoundedCornerShape(16.dp),
                    colors = TextFieldDefaults.colors(focusedContainerColor = Card, unfocusedContainerColor = Card, focusedIndicatorColor = Color.Transparent,
                        unfocusedIndicatorColor = Color.Transparent, cursorColor = Color(0xFFFF4D57)),
                    modifier = Modifier.fillMaxWidth())
                // Lọc: loại phim + sắp xếp
                Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    chip("Tất Cả", kind.isEmpty()) { kind = "" }
                    chip("Phim Bộ", kind == "show") { kind = if (kind == "show") "" else "show" }
                    chip("Phim Lẻ", kind == "movie") { kind = if (kind == "movie") "" else "movie" }
                    Spacer(Modifier.weight(1f))
                    var open by remember { mutableStateOf(false) }
                    Box {
                        Row(Modifier.clip(RoundedCornerShape(18.dp)).focusRing(18).clickable { open = true }.padding(horizontal = 8.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.Sort, null, tint = Muted, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(4.dp))
                            Text(mapOf("new" to "Mới Cập Nhật", "az" to "Tên A–Z", "year" to "Năm")[sort]!!, color = Muted, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                        }
                        DropdownMenu(open, { open = false }) {
                            listOf("new" to "Mới Cập Nhật", "az" to "Tên A–Z", "year" to "Năm Phát Hành").forEach { (key, label) ->
                                DropdownMenuItem(text = { Text(label, fontWeight = if (sort == key) FontWeight.Bold else FontWeight.Normal) }, onClick = { sort = key; open = false },
                                    leadingIcon = { if (sort == key) Icon(Icons.Filled.Check, null, tint = Red) })
                            }
                        }
                    }
                }
                genre?.let { g ->
                    Row(Modifier.padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("Thể Loại:", color = Muted, fontSize = 13.sp); Spacer(Modifier.width(8.dp))
                        Row(Modifier.clip(RoundedCornerShape(18.dp)).background(Red).clickable { genre = null }.padding(start = 12.dp, end = 8.dp, top = 5.dp, bottom = 5.dp),
                            verticalAlignment = Alignment.CenterVertically) {
                            Text(g, fontSize = 13.sp, fontWeight = FontWeight.Bold); Icon(Icons.Filled.Close, "Bỏ lọc", modifier = Modifier.padding(start = 4.dp).size(16.dp))
                        }
                    }
                }
            }
        }
        if (!filtering) {
            // Chưa gõ gì: tìm gần đây + ô thể loại
            if (recent.isNotEmpty()) full {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp)) {
                        Text("Tìm Gần Đây", fontSize = 17.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.weight(1f))
                        Text("Xoá", color = Muted, fontSize = 13.sp, modifier = Modifier.clip(RoundedCornerShape(12.dp)).clickable { recent = emptyList(); saveRecent(ctx, recent) }.padding(8.dp))
                    }
                    recent.forEach { r ->
                        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).focusRing(10).clickable { q = r }.padding(vertical = 9.dp, horizontal = 4.dp),
                            verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.History, null, tint = Muted, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(12.dp))
                            Text(r, Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Icon(Icons.Filled.NorthWest, null, tint = Color(0xFF6B6B75), modifier = Modifier.size(18.dp))
                        }
                    }
                }
            }
            if (genreCount.isNotEmpty()) full {
                Column {
                    Text("Thể Loại", fontSize = 17.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(top = 8.dp, bottom = 10.dp))
                    genreCount.take(12).chunked(2).forEach { pair ->
                        Row(Modifier.padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            pair.forEach { (g, n) ->
                                val c = GENRE_COLORS[(g.hashCode() and 0x7fffffff) % GENRE_COLORS.size]
                                val pic = all.firstOrNull { g in it.meta?.genres.orEmpty() && (it.poster ?: it.backdrop) != null }
                                Box(Modifier.weight(1f).height(72.dp).clip(RoundedCornerShape(14.dp)).background(Brush.linearGradient(listOf(c, c.copy(alpha = 0.55f))))
                                    .focusRing(14).clickable { genre = g }) {
                                    pic?.let {
                                        AsyncImage(state.api.abs(it.poster ?: it.backdrop), null, Modifier.align(Alignment.CenterEnd).fillMaxHeight().width(54.dp)
                                            .graphicsLayer { rotationZ = 14f; translationX = 18f; translationY = 10f }.clip(RoundedCornerShape(6.dp)), contentScale = ContentScale.Crop)
                                    }
                                    Column(Modifier.align(Alignment.CenterStart).padding(start = 14.dp, end = 60.dp)) {
                                        Text(g, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Text("$n phim", fontSize = 11.sp, color = Color(0xDDFFFFFF))
                                    }
                                }
                            }
                            if (pair.size == 1) Spacer(Modifier.weight(1f))
                        }
                    }
                }
            }
            full { Text("Gợi Ý Cho Bạn", fontSize = 17.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(top = 4.dp)) }
        } else full {
            Text("${res.size} phim" + if (k.isNotEmpty()) " cho “${q.trim()}”" else "", color = Muted, fontSize = 13.sp, fontWeight = FontWeight.Bold)
        }
        if (filtering && res.isEmpty()) full { EmptyState(Icons.Filled.SearchOff, "Không tìm thấy phim nào", "Thử tên khác, tên diễn viên hoặc bỏ bớt bộ lọc") }
        items((if (filtering) res else all.take(18)), key = { it.key }) { t ->
            Column(Modifier.clickable { openTitle(t) }) {
                Poster(state, t)
                // Phim không có poster dọc: tên đã ghi trên ảnh
                if (t.poster != null) Text(t.name, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 5.dp, start = 2.dp))
                Text(listOfNotNull(t.meta?.year?.toString(), if (t.isShow) "${t.episodes.size} tập" else durText(t.first.duration).ifEmpty { null }).joinToString(" · "), fontSize = 11.sp, color = Muted,
                    modifier = Modifier.padding(start = 2.dp))
            }
        }
    }
}

// ---------- Tài khoản ----------
@Composable
fun AccountScreen(state: AppState) {
    val scope = rememberCoroutineScope()
    val ctx = LocalContext.current
    val u = state.user
    var joinParty by remember { mutableStateOf(false) }
    if (joinParty) JoinPartyDialog(state) { joinParty = false }
    var notifyOn by remember { mutableStateOf(Notify.enabled(ctx) && Notify.allowed(ctx)) }
    val askNotify = rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.RequestPermission()) { ok ->
        Notify.set(ctx, ok); notifyOn = ok
        Toast.makeText(ctx, if (ok) "Đã bật thông báo tập mới" else "Chưa được cấp quyền thông báo", Toast.LENGTH_SHORT).show()
    }
    val pc = parseColor(state.profile?.color ?: "#e50914")
    Column(Modifier.fillMaxSize().verticalScroll(androidx.compose.foundation.rememberScrollState())) {
        // Đầu trang như web: thẻ chào có viền vàng mờ, ảnh đại diện tròn viền đỏ, nhãn ChillX, ô số liệu
        val cx = u?.chillx == true
        Column(Modifier.statusBarsPadding().padding(horizontal = 16.dp, vertical = 12.dp).fillMaxWidth().clip(RoundedCornerShape(20.dp))
            .background(Brush.linearGradient(listOf(pc.copy(alpha = 0.22f), Color(0xFF17171C), Color(0x332A2000))))
            .border(1.dp, Color(0x55F5C518), RoundedCornerShape(20.dp)).padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(72.dp).clip(CircleShape).background(Color(0xFFE50914)).padding(3.dp).clip(CircleShape).background(Bg).padding(3.dp).clip(CircleShape).background(pc),
                    contentAlignment = Alignment.Center) {
                    Text((state.profile?.name ?: u?.name ?: "?").take(1).uppercase(), fontSize = 28.sp, fontWeight = FontWeight.Black)
                }
                Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f)) {
                    Text("Xin chào,", color = Muted, fontSize = 13.sp)
                    Text(state.profile?.name ?: u?.name.orEmpty(), fontSize = 22.sp, fontWeight = FontWeight.Black, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text("@" + u?.name.orEmpty() + if (u?.admin == true) " · Quản Trị Viên" else "", color = Muted, fontSize = 13.sp)
                    if (cx) Text("ChillX", Modifier.padding(top = 4.dp).clip(RoundedCornerShape(6.dp)).background(Gold).padding(horizontal = 8.dp, vertical = 2.dp),
                        color = Color.Black, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                }
            }
            if ((state.library?.profiles?.size ?: 0) > 1) Row(Modifier.padding(top = 14.dp).fillMaxWidth().height(42.dp).clip(RoundedCornerShape(12.dp))
                .border(1.dp, Color(0x40FFFFFF), RoundedCornerShape(12.dp)).focusRing(12).clickable { state.tab(Screen.Profiles) },
                horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.SwitchAccount, null, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text("Đổi Hồ Sơ", fontWeight = FontWeight.Bold, fontSize = 14.sp)
            }
            // Ô số liệu: Đang Xem · Trong Danh Sách · ChillX
            val watching = state.progress.values.count { it.pct in 0.02f..0.92f }
            Row(Modifier.padding(top = 14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                @Composable fun stat(v: String, k: String, c: Color = Color.White, go: (() -> Unit)?) =
                    Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(Color(0x59000000)).border(1.dp, Color(0x14FFFFFF), RoundedCornerShape(12.dp))
                        .then(if (go != null) Modifier.clickable(onClick = go) else Modifier).padding(vertical = 10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(v, fontWeight = FontWeight.Black, fontSize = 18.sp, color = c, maxLines = 1)
                        Text(k, color = Muted, fontSize = 11.sp, maxLines = 1)
                    }
                stat("$watching", "Đang Xem") { state.go(Screen.History) }
                stat("${state.favs.size}", "Trong Danh Sách") { state.go(Screen.MyList) }
                stat(if (!cx) "Chưa Có" else u?.chillxUntil?.let { "${((it - System.currentTimeMillis()) / 86_400_000).coerceAtLeast(0)} Ngày" } ?: "Trọn Đời", "ChillX",
                    if (cx) Gold else Color.White, if (!state.offline && (u?.admin != true || state.api.profileId != null)) ({ state.go(Screen.ChillX) }) else null)
            }
            if (!cx && !state.offline) Text("Nâng cấp ChillX để xem phim độc quyền, bản 4K, phụ đề AI, tải offline", color = Color(0xFFCFCFD4), fontSize = 12.sp,
                modifier = Modifier.padding(top = 10.dp).clickable { state.go(Screen.ChillX) })
        }
        SectionCard("Của Tôi") {
            SettingRow(Icons.AutoMirrored.Filled.List, Color(0xFF4DA3FF), "Danh sách của tôi", "${state.favs.size} phim") { state.go(Screen.MyList) }
            RowDivider()
            SettingRow(Icons.Filled.History, Color(0xFFFF8A3D), "Đang xem", "Các tập xem dở") { state.go(Screen.History) }
            if (!state.offline) {
                RowDivider()
                SettingRow(Icons.Filled.Translate, Color(0xFF34C77B), "Sổ tay ngoại ngữ", badge = "ChillX") { state.go(Screen.Notebook) }
            }
        }
        if (!state.offline) SectionCard("Khám Phá") {
            SettingRow(Icons.Filled.Event, Color(0xFFB36BFF), "Lịch chiếu", "Tập sắp công chiếu") { state.go(Screen.Schedule) }
            RowDivider()
            SettingRow(Icons.Filled.AutoAwesome, Gold, "Tối nay xem gì?", "AI gợi ý theo sở thích") { state.go(Screen.AiPick) }
            RowDivider()
            SettingRow(Icons.Filled.Groups, Color(0xFF4DD0E1), "Vào phòng xem chung", "Xem cùng bạn bè, đồng bộ từng giây") { joinParty = true }
            if (state.adultAllowed) { RowDivider(); SettingRow(Icons.Filled.Whatshot, Color(0xFFFF4D57), "Góc 18+", badge = "18+") { state.go(Screen.Adult) } }
        }
        SectionCard("Cài Đặt") {
            SettingRow(Icons.Filled.Notifications, Color(0xFFFF4D57), "Thông báo tập mới", "Bộ đang theo dõi có tập mới / tới giờ công chiếu", trailing = {
                Switch(notifyOn, { on ->
                    if (on && Build.VERSION.SDK_INT >= 33 && !Notify.allowed(ctx)) askNotify.launch(Manifest.permission.POST_NOTIFICATIONS)
                    else { Notify.set(ctx, on); notifyOn = on }
                }, colors = SwitchDefaults.colors(checkedTrackColor = Red, checkedThumbColor = Color.White, checkedBorderColor = Red))
            })
            // Tiết kiệm dữ liệu khi dùng 4G (bản Switch tự chọn theo cầm tay / dock nên không cần)
            if (!BuildConfig.SWITCH) {
                RowDivider()
                var saver by remember { mutableStateOf(state.api.dataSaver) }
                SettingRow(Icons.Filled.DataSaverOn, Color(0xFF34C77B), "Tiết kiệm dữ liệu 4G", "Dùng 4G: phát bản 720p nếu có. Wi-Fi vẫn xem bản nét nhất", trailing = {
                    Switch(saver, { saver = it; state.api.dataSaver = it }, colors = SwitchDefaults.colors(checkedTrackColor = Red, checkedThumbColor = Color.White, checkedBorderColor = Red))
                })
            }
        }
        SectionCard("Ứng Dụng") {
            // Cập nhật ngay trong ứng dụng (bản Switch tải đúng file Switch)
            SettingRow(Icons.Filled.SystemUpdate, Color(0xFF4DA3FF), "Cập nhật ứng dụng",
                "Bản ${BuildConfig.VERSION_NAME}" + (Updater.info?.let { " · có bản mới ${it.version}" } ?: ""), badge = Updater.info?.let { "MỚI" }, badgeColor = Red) {
                Toast.makeText(ctx, "Đang kiểm tra bản mới…", Toast.LENGTH_SHORT).show()
                scope.launch { Updater.check(state.api); Updater.status = null; Updater.show = true }
            }
            if (u?.admin == true && !state.offline) { RowDivider(); SettingRow(Icons.Filled.AdminPanelSettings, Color(0xFFFF8A3D), "Quản trị", badge = "Admin") { state.go(Screen.Admin) } }
            if (!state.offline) {
                RowDivider()
                SettingRow(Icons.Filled.OpenInBrowser, Color(0xFF9A9AA2), "Mở trang web", "Quản lý phim, tải lên, nạp Coin…") {
                    ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(state.api.server)))
                }
            }
            RowDivider()
            SettingRow(Icons.Filled.Refresh, Color(0xFF9A9AA2), "Tải lại thư viện") { scope.launch { state.busy = true; state.boot(); state.busy = false } }
            RowDivider()
            SettingRow(Icons.AutoMirrored.Filled.Logout, Color(0xFFFF6B73), "Đăng xuất", labelColor = Color(0xFFFF8A80)) {
                scope.launch { state.api.logout(); state.library = null; state.user = null; state.tab(Screen.Login) }
            }
        }
        Text("Net & Chill ${BuildConfig.VERSION_NAME}", color = Color(0xFF5E5E66), fontSize = 12.sp, modifier = Modifier.fillMaxWidth().padding(vertical = 20.dp),
            textAlign = TextAlign.Center)
    }
}


// ---------- Tải về xem offline (ChillX, chỉ có trên ứng dụng) ----------
@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
@Composable
fun DownloadButton(state: AppState, v: Video, t: Title?, pill: Modifier? = null) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val dl = Offline.states[v.id]
    val askNotify = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { }
    val click: () -> Unit = {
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
    }
    // Dạng nút viên có chữ (trang phim điện thoại) — cùng cỡ với các nút viên khác
    if (pill != null) {
        Row(pill.clickable { click() }, verticalAlignment = Alignment.CenterVertically) {
            when {
                dl?.done == true -> Icon(Icons.Filled.DownloadDone, null, tint = Gold, modifier = Modifier.size(16.dp))
                dl != null && !dl.failed -> CircularProgressIndicator(progress = { dl.pct / 100f }, Modifier.size(14.dp), color = Gold, strokeWidth = 2.dp, trackColor = Color(0x33FFFFFF))
                else -> Icon(Icons.Filled.Download, null, tint = Color.White, modifier = Modifier.size(16.dp))
            }
            Spacer(Modifier.width(6.dp))
            Text(when { dl?.done == true -> "Đã Tải Về"; dl != null && !dl.failed -> "Đang Tải ${dl.pct.toInt()}%"; else -> "Tải Về" }, fontSize = 13.sp)
        }
        return
    }
    IconButton(onClick = click) {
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
        ScreenTitle("Tải xuống", "Xem không cần mạng · ChillX")
        if (state.offline) Text("Đang ngoại tuyến — chỉ xem được phim đã tải.", color = Gold, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp))
        Text("Phim lưu trong bộ nhớ riêng của ứng dụng, chỉ xem được trong Net & Chill. Mở ứng dụng có mạng ít nhất 30 ngày một lần để giữ quyền xem offline (ChillX).",
            color = Color.Gray, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp))
        if (!allowed && list.isNotEmpty()) Text("Quá 30 ngày chưa kiểm tra ChillX — kết nối mạng và mở lại ứng dụng để xem tiếp.", color = Color(0xFFFF8A80),
            fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp))
        if (list.isEmpty()) EmptyState(Icons.Filled.DownloadForOffline, "Chưa tải phim nào", "Bấm biểu tượng tải ở trang phim hoặc từng tập (ChillX)")
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(list, key = { it.key }) { (id, d) ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Card)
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
                        if (!d.done && !d.failed) ProgressBar(d.pct / 100f, Modifier.fillMaxWidth().padding(top = 6.dp).height(3.dp).clip(RoundedCornerShape(2.dp)), Color(0x33FFFFFF))
                    }
                    IconButton(onClick = { Offline.remove(ctx, id) }) { Icon(Icons.Filled.Delete, "Xoá bản tải", tint = Color.Gray) }
                }
            }
        }
    }
}
