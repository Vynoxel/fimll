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
        // Ảnh bìa / poster tải bằng cùng phiên đăng nhập
        Coil.setImageLoader(ImageLoader.Builder(this).okHttpClient(api.http).crossfade(true).build())
        setContent {
            val s = remember { AppState(api).also { state = it } }
            LaunchedEffect(Unit) {
                Offline.manager(this@MainActivity)
                s.boot()
                // Bản tải bị dừng (link 6 giờ hết hạn, mất mạng) → xin link mới, tải tiếp
                if (!s.offline && s.user?.chillx == true) runCatching { Offline.resumeFailed(this@MainActivity) }
            }
            NetChillApp(s)
        }
    }

    // Quay lại từ trình phát → cập nhật "Xem tiếp"
    override fun onResume() {
        super.onResume()
        state?.let { s -> if (s.library != null) lifecycleScope.launch { s.refreshProgress() } }
    }
}
