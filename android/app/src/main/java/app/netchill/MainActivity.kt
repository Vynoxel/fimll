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
        Coil.setImageLoader(ImageLoader.Builder(this).okHttpClient(api.http).crossfade(180)
            .memoryCache { coil.memory.MemoryCache.Builder(this).maxSizePercent(0.25).build() }
            .diskCache { coil.disk.DiskCache.Builder().directory(cacheDir.resolve("images")).maxSizeBytes(300L * 1024 * 1024).build() }
            .respectCacheHeaders(false).build())
        Notify.schedule(this)
        setContent {
            val s = remember { AppState(api).also { state = it } }
            LaunchedEffect(Unit) {
                // Mở tức thì bằng thư viện lần trước, cập nhật bản mới ngầm ngay sau đó
                s.warm()
                Offline.manager(this@MainActivity)
                s.boot()
                openFromIntent(intent)
                // Bản tải bị dừng (link 6 giờ hết hạn, mất mạng) → xin link mới, tải tiếp
                if (!s.offline && s.user?.chillx == true) runCatching { Offline.resumeFailed(this@MainActivity) }
            }
            NetChillApp(s)
        }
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
