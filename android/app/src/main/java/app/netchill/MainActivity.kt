package app.netchill

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.lifecycle.lifecycleScope
import coil.Coil
import coil.ImageLoader
import kotlinx.coroutines.launch

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
class MainActivity : ComponentActivity() {
    private var state: AppState? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val api = Net.api(this)
        // Ảnh bìa / poster tải bằng cùng phiên đăng nhập; nhớ đệm 25% RAM + 300 MB trên máy → cuộn mượt, mở lại không tải lại ảnh
        // Bản Switch: bỏ hiệu ứng mờ dần + nhớ đệm RAM nhỏ hơn (Tegra X1 chia RAM với GPU) → cuộn không giật
        val sw = BuildConfig.SWITCH
        Coil.setImageLoader(ImageLoader.Builder(this).okHttpClient(api.http).crossfade(if (sw) 0 else 180)
            .memoryCache { coil.memory.MemoryCache.Builder(this).maxSizePercent(if (sw) 0.15 else 0.25).build() }
            .diskCache { coil.disk.DiskCache.Builder().directory(cacheDir.resolve("images")).maxSizeBytes(300L * 1024 * 1024).build() }
            .respectCacheHeaders(false)
            // Máy ít RAM: ảnh 16-bit (nhẹ gấp đôi), tránh văng vì hết bộ nhớ khi cuộn nhiều poster
            .allowRgb565(sw || getSystemService(android.app.ActivityManager::class.java).let { it.isLowRamDevice || it.memoryClass < 192 })
            .build())
        Notify.schedule(this)
        setContent {
            val s = remember { AppState(api).also { state = it } }
            LaunchedEffect(Unit) {
                // Mở tức thì bằng thư viện lần trước, cập nhật bản mới ngầm ngay sau đó
                s.warm()
                kotlinx.coroutines.yield()
                Offline.manager(this@MainActivity)
                s.boot()
                openFromIntent(intent)
                if (s.user != null) sendCrash(api)
                checkUpdate(api)
                // Bản Switch mở lần đầu: chỉ cách dùng Joy-Con
                getSharedPreferences("app", MODE_PRIVATE).let { pr -> if (BuildConfig.SWITCH && !pr.getBoolean("padHelp", false)) {
                    pr.edit().putBoolean("padHelp", true).apply(); Gamepad.help(this@MainActivity, player = false) } }
                // Bản tải bị dừng (link 6 giờ hết hạn, mất mạng) → xin link mới, tải tiếp
                if (!s.offline && s.user?.chillx == true) runCatching { Offline.resumeFailed(this@MainActivity) }
            }
            NetChillApp(s)
        }
    }

    // Tay cầm: A = chọn, B = quay lại (Nintendo Switch / Android TV)
    @android.annotation.SuppressLint("RestrictedApi") // lint báo nhầm khi ghi đè dispatchKeyEvent của ComponentActivity
    override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean {
        if (event.keyCode == android.view.KeyEvent.KEYCODE_BUTTON_X && event.action == android.view.KeyEvent.ACTION_UP) {
            state?.let { if (it.library != null) it.tab(Screen.Search) }; return true
        }
        if (event.keyCode == android.view.KeyEvent.KEYCODE_BUTTON_SELECT) {
            if (event.action == android.view.KeyEvent.ACTION_UP) Gamepad.help(this, player = false); return true
        }
        return super.dispatchKeyEvent(Gamepad.remap(event) ?: event)
    }

    // Có bản mới trên máy chủ (app/version.json) → hỏi tải; bản Switch tải đúng file Switch
    private suspend fun checkUpdate(api: Api) {
        val j = runCatching { kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
            api.http.newCall(okhttp3.Request.Builder().url("${api.server}/app/version.json").build()).execute().use { org.json.JSONObject(it.body!!.string()) }
        } }.getOrNull() ?: return
        if (j.optInt("code") <= BuildConfig.VERSION_CODE) return
        val prefs = getSharedPreferences("app", MODE_PRIVATE)
        if (prefs.getInt("skipUpdate", 0) == j.optInt("code")) return
        val file = if (BuildConfig.SWITCH) "NetChill-Switch.apk" else "NetChill.apk"
        android.app.AlertDialog.Builder(this).setTitle("Có bản mới ${j.optString("version")}")
            .setMessage(j.optString("notes").ifBlank { "Bản cập nhật mới của Net & Chill đã sẵn sàng." } + "\n\nTải về rồi cài đè — không mất đăng nhập.")
            .setPositiveButton("Tải ngay") { _, _ -> runCatching { startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse("${api.server}/app/$file"))) } }
            .setNegativeButton("Để sau", null)
            .setNeutralButton("Bỏ qua bản này") { _, _ -> prefs.edit().putInt("skipUpdate", j.optInt("code")).apply() }
            .show()
    }

    // Lần trước ứng dụng bị văng → gửi báo cáo lỗi về máy chủ (quản trị viên xem ở Cài đặt trên web)
    private suspend fun sendCrash(api: Api) {
        val f = java.io.File(filesDir, "crash.txt")
        if (!f.exists()) return
        val text = runCatching { f.readText() }.getOrNull()
        f.delete()
        if (text.isNullOrBlank()) return
        runCatching { api.post("/api/account/app/crash", org.json.JSONObject().put("text", text).put("device", NetChillApp.deviceInfo())) }
        android.widget.Toast.makeText(this, "Lần trước ứng dụng bị lỗi — đã gửi báo cáo để sửa", android.widget.Toast.LENGTH_LONG).show()
    }

    // Bấm thông báo tập mới → mở thẳng tập đó
    private fun openFromIntent(i: android.content.Intent?) {
        val id = i?.getStringExtra("openVideo") ?: return
        i.removeExtra("openVideo")
        startActivity(android.content.Intent(this, PlayerActivity::class.java).putExtra("id", id))
    }
    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        if (state?.library != null) openFromIntent(intent)
    }

    // Quay lại từ trình phát → cập nhật "Xem tiếp"
    override fun onResume() {
        super.onResume()
        state?.let { s -> if (s.library != null) lifecycleScope.launch { s.refreshProgress() } }
    }
}
