package app.netchill

import android.app.PictureInPictureParams
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Rational
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.lifecycleScope
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.PlayerView
import kotlinx.coroutines.launch

/** Trình phát gốc (ExoPlayer) — không WebView; phát thẳng từ kho lưu trữ bằng link có chữ ký. */
@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
class PlayerActivity : ComponentActivity() {
    private lateinit var api: Api
    private lateinit var view: PlayerView
    private lateinit var titleView: TextView
    private lateinit var skipBtn: TextView
    private lateinit var nextBtn: TextView
    private var player: ExoPlayer? = null
    private var video: Video? = null
    private var title: Title? = null
    private var retried = false
    private var nextShown = false
    private val ui = Handler(Looper.getMainLooper())
    private var lastSave = 0L

    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun pill(text: String, onClick: () -> Unit) = TextView(this).apply {
        this.text = text
        setTextColor(Color.BLACK)
        textSize = 15f
        setTypeface(typeface, android.graphics.Typeface.BOLD)
        setPadding(dp(18), dp(10), dp(18), dp(10))
        background = GradientDrawable().apply { setColor(Color.WHITE); cornerRadius = dp(6).toFloat() }
        visibility = View.GONE
        setOnClickListener { onClick() }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Chặn quay / chụp màn hình phim (giống chống tải trên web)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE or WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
        api = Net.api(this)
        val root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        view = PlayerView(this).apply {
            setShowSubtitleButton(true)
            setShowNextButton(false); setShowPreviousButton(false)
            setShowFastForwardButton(true); setShowRewindButton(true)
            keepScreenOn = true
        }
        root.addView(view, FrameLayout.LayoutParams(-1, -1))
        titleView = TextView(this).apply {
            setTextColor(Color.WHITE); textSize = 16f; setShadowLayer(6f, 0f, 1f, Color.BLACK)
            setPadding(dp(56), dp(18), dp(24), dp(8)); maxLines = 1
        }
        root.addView(titleView, FrameLayout.LayoutParams(-1, -2, Gravity.TOP))
        val back = TextView(this).apply {
            text = "✕"; setTextColor(Color.WHITE); textSize = 22f; setPadding(dp(18), dp(12), dp(18), dp(12))
            setOnClickListener { finish() }
        }
        root.addView(back, FrameLayout.LayoutParams(-2, -2, Gravity.TOP or Gravity.START))
        skipBtn = pill("⏭  Bỏ qua phần mở đầu") { skipIntro() }
        nextBtn = pill("Tập tiếp theo  ▶") { playNext() }
        val lp = { FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM or Gravity.END).apply { setMargins(0, 0, dp(28), dp(96)) } }
        root.addView(skipBtn, lp()); root.addView(nextBtn, lp())
        setContentView(root)
        view.setControllerVisibilityListener(PlayerView.ControllerVisibilityListener { v -> titleView.visibility = v; back.visibility = v })
        load(intent.getStringExtra("id") ?: return finish())
    }

    private fun load(id: String) {
        saveNow()
        val lib = Net.library
        video = lib?.video(id); title = lib?.titleOf(id)
        val v = video ?: return finish()
        val t = title
        titleView.text = if (t?.isShow == true) "${t.name} · Tập ${v.episode ?: "?"}" else v.title
        skipBtn.visibility = View.GONE; nextBtn.visibility = View.GONE; nextShown = false; retried = false
        lifecycleScope.launch {
            try {
                val r = api.play(id)
                start(v, r.getString("url"), r.optString("type"))
            } catch (e: Exception) {
                Toast.makeText(this@PlayerActivity, e.message ?: "Không phát được phim", Toast.LENGTH_LONG).show()
                finish()
            }
        }
    }

    private fun start(v: Video, url: String, type: String) {
        player?.release()
        // Phụ đề (VTT) tải qua cùng phiên đăng nhập; phụ đề AI chỉ tài khoản ChillX mới tải được
        val subs = buildList {
            api.abs(v.subtitle)?.let { add(MediaItem.SubtitleConfiguration.Builder(Uri.parse(it)).setMimeType(MimeTypes.TEXT_VTT)
                .setLanguage("vi").setLabel("Tiếng Việt").setSelectionFlags(C.SELECTION_FLAG_DEFAULT).build()) }
            if (Net.user?.chillx == true) api.abs(v.aiSub)?.let { add(MediaItem.SubtitleConfiguration.Builder(Uri.parse(it)).setMimeType(MimeTypes.TEXT_VTT)
                .setLanguage("vi").setLabel("Phụ đề AI").setSelectionFlags(if (v.subtitle == null) C.SELECTION_FLAG_DEFAULT else 0).build()) }
        }
        val item = MediaItem.Builder().setUri(url).setMediaId(v.id).setSubtitleConfigurations(subs)
            .apply { if (type.isNotEmpty()) setMimeType(type) }.build()
        val ds = DefaultDataSource.Factory(this, OkHttpDataSource.Factory(api.http))
        val p = ExoPlayer.Builder(this).setMediaSourceFactory(DefaultMediaSourceFactory(ds)).setSeekBackIncrementMs(10_000).setSeekForwardIncrementMs(10_000).build()
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().setPreferredTextLanguage("vi").build()
        player = p
        view.player = p
        p.setMediaItem(item)
        Net.progress[v.id]?.let { pr -> if (pr.time > 5 && pr.time < pr.duration - 5) p.seekTo((pr.time * 1000).toLong()) }
        p.addListener(object : Player.Listener {
            override fun onPlaybackStateChanged(state: Int) {
                if (state == Player.STATE_ENDED) { saveNow(); if (nextEpisode() != null) playNext() else finish() }
            }
            override fun onIsPlayingChanged(isPlaying: Boolean) { if (!isPlaying) saveNow() }
            override fun onPlayerError(error: PlaybackException) {
                // Link có chữ ký hết hạn / mạng chập chờn → xin link mới một lần, phát tiếp từ chỗ cũ
                if (!retried) {
                    retried = true
                    val at = p.currentPosition
                    lifecycleScope.launch {
                        runCatching { api.play(v.id) }.onSuccess { r ->
                            p.setMediaItem(item.buildUpon().setUri(r.getString("url")).build(), at); p.prepare(); p.play()
                        }.onFailure { Toast.makeText(this@PlayerActivity, it.message, Toast.LENGTH_LONG).show() }
                    }
                } else Toast.makeText(this@PlayerActivity, "Lỗi phát phim: ${error.errorCodeName}", Toast.LENGTH_LONG).show()
            }
        })
        p.prepare(); p.play()
        ui.removeCallbacks(tick); ui.post(tick)
    }

    private fun introRange(): Pair<Double, Double>? = video?.intro ?: title?.introEnd?.let { 0.0 to it }
    private fun nextEpisode(): Video? {
        val t = title ?: return null
        if (!t.isShow) return null
        val i = t.episodes.indexOfFirst { it.id == video?.id }
        return t.episodes.getOrNull(i + 1)
    }
    private fun skipIntro() { introRange()?.let { player?.seekTo((it.second * 1000).toLong()) }; skipBtn.visibility = View.GONE }
    private fun playNext() { nextEpisode()?.let { load(it.id) } }

    private val tick = object : Runnable {
        override fun run() {
            val p = player ?: return
            val t = p.currentPosition / 1000.0
            val ir = introRange()
            skipBtn.visibility = if (ir != null && t >= maxOf(1.0, ir.first) && t < ir.second - 1) View.VISIBLE else View.GONE
            // Vào đoạn kết (tự nhận khi dò quảng cáo) → mời xem tập tiếp
            val credits = video?.credits
            val dur = p.duration.takeIf { it > 0 }?.div(1000.0)
            val atEnd = (credits != null && t >= credits) || (dur != null && dur - t < 20)
            nextBtn.visibility = if (atEnd && nextEpisode() != null && skipBtn.visibility != View.VISIBLE) View.VISIBLE else View.GONE
            if (System.currentTimeMillis() - lastSave > 15_000 && p.isPlaying) saveNow()
            ui.postDelayed(this, 500)
        }
    }

    private fun saveNow() {
        val p = player ?: return
        val v = video ?: return
        val pid = api.profileId ?: return
        val t = p.currentPosition / 1000.0
        val d = p.duration.takeIf { it > 0 }?.div(1000.0) ?: v.duration.takeIf { it > 0 } ?: return
        lastSave = System.currentTimeMillis()
        Net.progress = Net.progress + (v.id to Progress(t, d, lastSave))
        lifecycleScope.launch { runCatching { api.saveProgress(pid, v.id, t, d) } }
    }

    // Thoát ra màn hình chính khi đang phát → hình trong hình
    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && player?.isPlaying == true)
            runCatching { enterPictureInPictureMode(PictureInPictureParams.Builder().setAspectRatio(Rational(16, 9)).build()) }
    }

    override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean, newConfig: android.content.res.Configuration) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        val isInPip = isInPictureInPictureMode
        view.useController = !isInPip
        titleView.visibility = if (isInPip) View.GONE else View.VISIBLE
    }

    override fun onStop() {
        super.onStop()
        saveNow()
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N || !isInPictureInPictureMode) player?.pause()
    }

    override fun onDestroy() {
        ui.removeCallbacks(tick)
        player?.release(); player = null
        super.onDestroy()
    }
}
