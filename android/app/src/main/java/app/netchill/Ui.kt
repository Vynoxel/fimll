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
            when (val s = state.screen) {
                Screen.Loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Red) }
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
                else -> MainTabs(state)
            }
        }
    }
}

@Composable
fun Logo() {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(Icons.Filled.PlayCircleOutline, null, tint = Color.White, modifier = Modifier.size(26.dp))
        Spacer(Modifier.width(6.dp))
        Text("NET", fontWeight = FontWeight.Black, fontSize = 20.sp, color = Color.White)
        Text(" & CHILL", fontWeight = FontWeight.Light, fontSize = 20.sp, color = Color.White)
    }
}

// ---------- Đăng nhập ----------
@Composable
fun LoginScreen(state: AppState) {
    val scope = rememberCoroutineScope()
    var user by remember { mutableStateOf("") }
    var pass by remember { mutableStateOf("") }
    var server by remember { mutableStateOf(state.api.server) }
    var showServer by remember { mutableStateOf(false) }
    val submit: () -> Unit = {
        scope.launch {
            state.busy = true; state.error = null
            try {
                state.api.server = server
                state.api.login(user.trim(), pass)
                state.boot()
            } catch (e: Exception) { state.error = e.message } finally { state.busy = false }
        }
    }
    Column(Modifier.fillMaxSize().systemBarsPadding().imePadding().padding(24.dp), verticalArrangement = Arrangement.Center) {
        Logo()
        Spacer(Modifier.height(28.dp))
        Text("Đăng nhập", fontSize = 28.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(16.dp))
        OutlinedTextField(user, { user = it }, label = { Text("Tên đăng nhập") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next))
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(pass, { pass = it }, label = { Text("Mật khẩu") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
            visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
            keyboardActions = androidx.compose.foundation.text.KeyboardActions(onDone = { submit() }))
        state.error?.let { Spacer(Modifier.height(10.dp)); Text(it, color = Color(0xFFFF8A80)) }
        Spacer(Modifier.height(18.dp))
        Button(onClick = submit, enabled = !state.busy && user.isNotBlank() && pass.isNotEmpty(), modifier = Modifier.fillMaxWidth().height(50.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Red), shape = RoundedCornerShape(6.dp)) {
            if (state.busy) CircularProgressIndicator(Modifier.size(22.dp), color = Color.White, strokeWidth = 2.dp) else Text("Đăng nhập", fontWeight = FontWeight.Bold)
        }
        Spacer(Modifier.height(18.dp))
        TextButton(onClick = { showServer = !showServer }) { Text("Máy chủ: ${server.removePrefix("https://")}", color = Color.Gray, fontSize = 13.sp) }
        if (showServer) OutlinedTextField(server, { server = it }, label = { Text("Địa chỉ web Net & Chill") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri))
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
    Scaffold(
        containerColor = Bg,
        bottomBar = {
            NavigationBar(containerColor = Color(0xFF0E0E0E)) {
                listOf(Triple(Screen.Home, Icons.Filled.Home, "Trang chủ"), Triple(Screen.Search, Icons.Filled.Search, "Tìm kiếm"),
                    Triple(Screen.Downloads, Icons.Filled.DownloadForOffline, "Tải xuống"), Triple(Screen.Account, Icons.Filled.Person, "Tài khoản")).forEach { (s, ic, label) ->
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
    LazyColumn(Modifier.fillMaxSize()) {
        item {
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
                    Column(Modifier.width(220.dp).clickable { playVideo(ctx, v) }) {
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
    RowTitle(title)
    LazyRow(contentPadding = PaddingValues(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        items(list, key = { it.key }) { t -> Poster(state, t, Modifier.width(118.dp)) }
    }
}

@Composable
fun Poster(state: AppState, t: Title, modifier: Modifier = Modifier) {
    Box(modifier.aspectRatio(2f / 3f).clip(RoundedCornerShape(6.dp)).background(Card).clickable { state.go(Screen.Detail(t.key)) }) {
        AsyncImage(state.api.abs(t.poster ?: t.backdrop), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        if (t.poster == null) Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color.Transparent, Color(0xCC000000))))) {
            Text(t.name, Modifier.align(Alignment.BottomStart).padding(8.dp), fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 3, overflow = TextOverflow.Ellipsis)
        }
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
    val t = state.titles.firstOrNull { it.key == key } ?: run { state.back(); return }
    val (resume, rp) = state.resumeOf(t)
    LazyColumn(Modifier.fillMaxSize()) {
        item {
            Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f)) {
                AsyncImage(state.api.abs(t.backdrop ?: t.poster), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0x88000000), Color.Transparent, Bg))))
                IconButton(onClick = { state.back() }, Modifier.statusBarsPadding().padding(4.dp)) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại", tint = Color.White) }
            }
        }
        item {
            Column(Modifier.padding(horizontal = 16.dp)) {
                Text(t.name, fontSize = 26.sp, fontWeight = FontWeight.Black)
                val m = t.meta
                val line = listOfNotNull(m?.year?.toString(), m?.age, m?.rating?.let { "★ %.1f".format(it) }, if (t.isShow) "${t.episodes.size} tập" else null,
                    m?.countries?.firstOrNull()).joinToString("  ·  ")
                if (line.isNotEmpty()) Text(line, color = Color.LightGray, fontSize = 13.sp, modifier = Modifier.padding(vertical = 6.dp))
                Spacer(Modifier.height(8.dp))
                Button(onClick = { playVideo(ctx, resume) }, modifier = Modifier.fillMaxWidth().height(48.dp), shape = RoundedCornerShape(6.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color.Black)) {
                    Icon(Icons.Filled.PlayArrow, null)
                    Text(when {
                        rp != null && t.isShow -> "Xem tiếp tập ${resume.episode ?: "?"}"
                        rp != null -> "Xem tiếp"
                        t.isShow -> "Phát tập ${resume.episode ?: 1}"
                        else -> "Phát"
                    }, fontWeight = FontWeight.Bold)
                }
                if (rp != null) LinearProgressIndicator(progress = { rp.pct }, Modifier.fillMaxWidth().padding(top = 6.dp).height(3.dp), color = Red, trackColor = Color(0x33FFFFFF))
                if (!t.isShow) Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp)) {
                    DownloadButton(state, t.first, t)
                    Text(when (Offline.states[t.first.id]?.done) { true -> "Đã tải — xem được khi không có mạng"; else -> "Tải về xem offline" }, color = Color.LightGray, fontSize = 13.sp)
                }
                TitleActions(state, t)
                if (t.description.isNotBlank()) Text(t.description, color = Color(0xFFDDDDDD), fontSize = 14.sp, lineHeight = 20.sp, modifier = Modifier.padding(top = 12.dp))
                m?.genres?.takeIf { it.isNotEmpty() }?.let { Text("Thể loại: " + it.joinToString(", "), color = Color.Gray, fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp)) }
                m?.cast?.takeIf { it.isNotEmpty() }?.let { Text("Diễn viên: " + it.take(6).joinToString(", "), color = Color.Gray, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp)) }
                if (t.isShow) Text("Các tập", fontSize = 18.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 20.dp, bottom = 8.dp))
            }
        }
        if (t.isShow) items(t.episodes, key = { it.id }) { v ->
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
    val k = fold(q.trim())
    val res = if (k.isEmpty()) state.titles else state.titles.filter { t ->
        fold(t.name).contains(k) || t.meta?.originalTitle?.let { fold(it).contains(k) } == true || t.meta?.cast?.any { fold(it).contains(k) } == true ||
            t.meta?.genres?.any { fold(it).contains(k) } == true
    }
    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        OutlinedTextField(q, { q = it }, placeholder = { Text("Tên phim, diễn viên, thể loại…") }, singleLine = true,
            leadingIcon = { Icon(Icons.Filled.Search, null) }, modifier = Modifier.fillMaxWidth().padding(12.dp))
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
        Spacer(Modifier.height(20.dp))
        Text("Máy chủ: ${state.api.server}", color = Color.Gray, fontSize = 12.sp)
        Text("Ứng dụng gốc Android ${BuildConfig.VERSION_NAME} — phát phim trực tiếp từ kho lưu trữ, không dùng WebView.", color = Color.Gray, fontSize = 12.sp)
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
