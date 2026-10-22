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
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioManager
import android.view.GestureDetector
import android.view.MotionEvent
import android.widget.FrameLayout
import android.widget.LinearLayout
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
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.PlayerView
import androidx.compose.ui.platform.ComposeView
import kotlinx.coroutines.launch

/** Trình phát gốc (ExoPlayer) — không WebView; phát thẳng từ kho lưu trữ bằng link có chữ ký. */
@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
class PlayerActivity : ComponentActivity() {
    private lateinit var api: Api
    private lateinit var view: PlayerView
    var player: ExoPlayer? = null
        private set
    private lateinit var extras: PlayerExtras
    private lateinit var vp: Vp
    private var startOverride: Double? = null
    private var lastItem: MediaItem? = null
    private var video: Video? = null
    private var title: Title? = null
    private var retried = false
    // Khựng (đang tải) từ lúc nào; đã tự kết nối lại lần nào chưa — để báo mạng yếu / mất mạng
    private var bufSince = 0L
    private var autoReconnected = false
    private val ui = Handler(Looper.getMainLooper())
    private var lastSave = 0L

    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Chặn quay / chụp màn hình phim (giống chống tải trên web)
        window.addFlags((if (BuildConfig.DEBUG) 0 else WindowManager.LayoutParams.FLAG_SECURE) or WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) // bản debug: cho chụp màn hình để kiểm thử
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
        api = Net.api(this)
        val root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        // PlayerView chỉ làm mặt hiển thị hình; nút, thanh tua, phụ đề, cử chỉ đều do lớp Compose vẽ (giống hệt trình phát web)
        view = PlayerView(this).apply {
            useController = false
            subtitleView?.visibility = View.GONE
            keepScreenOn = true
        }
        root.addView(view, FrameLayout.LayoutParams(-1, -1))
        extras = PlayerExtras(this)
        vp = Vp(this)
        extras.vp = vp; vp.x = extras
        applyFit(vp.fit)
        root.addView(ComposeView(this).apply { setContent { VpScreen(vp, extras, this@PlayerActivity) } }, FrameLayout.LayoutParams(-1, -1))
        setContentView(root)
        // Nút Quay lại: đóng bảng / danh sách tập trước, khoá thì không thoát
        onBackPressedDispatcher.addCallback(this, object : androidx.activity.OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when {
                    vp.locked -> vp.showLockHint(true)
                    vp.dialog == "report" -> vp.closeReport()
                    vp.panelOpen -> vp.closePanels()
                    vp.drawer -> vp.drawer = false
                    extras.recap != null -> extras.recap = null
                    else -> finish()
                }
            }
        })
        intent.getDoubleExtra("t", -1.0).takeIf { it >= 0 }?.let { startOverride = it }
        load(intent.getStringExtra("id") ?: return finish())
        intent.getStringExtra("party")?.let { extras.join(it) }
    }

    fun currentVideo() = video
    fun currentTitle() = title
    fun scope() = lifecycleScope
    fun flashText(t: String) = vp.flash(t)
    /** Xem chung: người khác chuyển tập → mở tập đó đúng giây */
    fun loadVideo(id: String, at: Double) { startOverride = at; load(id) }
    fun openVideo(id: String) = load(id)
    fun seekTo(sec: Double) { player?.let { it.seekTo((sec * 1000).toLong().coerceIn(0, it.duration.coerceAtLeast(0))) } }
    fun seekBy(sec: Int) {
        val p = player ?: return
        p.seekTo((p.currentPosition + sec * 1000L).coerceIn(0, p.duration.coerceAtLeast(0)))
        vp.flash(if (sec < 0) "Lùi ${-sec} giây" else "Tới $sec giây")
    }
    fun togglePlay() { val p = player ?: return; if (p.isPlaying || (p.playWhenReady && p.playbackState == Player.STATE_BUFFERING)) p.pause() else { if (p.playbackState == Player.STATE_ENDED) p.seekTo(0); p.play() } }
    val muted get() = (player?.volume ?: 1f) == 0f
    fun toggleMute() { player?.let { it.volume = if (it.volume == 0f) 1f else 0f } }
    /** Tỷ lệ: Vừa màn hình / Đầy màn hình / Kéo giãn */
    fun applyFit(fit: String) {
        view.resizeMode = when (fit) { "cover" -> androidx.media3.ui.AspectRatioFrameLayout.RESIZE_MODE_ZOOM; "fill" -> androidx.media3.ui.AspectRatioFrameLayout.RESIZE_MODE_FILL
            else -> androidx.media3.ui.AspectRatioFrameLayout.RESIZE_MODE_FIT }
    }
    fun rotate() {
        val land = resources.configuration.orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE
        requestedOrientation = if (land) android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT else android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
    }
    fun enterPip() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val r = player?.videoSize?.let { if (it.width > 0 && it.height > 0) Rational(it.width, it.height) else null } ?: Rational(16, 9)
        runCatching { enterPictureInPictureMode(PictureInPictureParams.Builder().setAspectRatio(r).build()) }.onFailure { vp.toastVp("Không mở được hình trong hình") }
    }
    /** Bật / tắt chuỗi hiệu ứng nâng cấp hình ảnh → dựng lại trình phát đúng chỗ đang xem (xin link mới) */
    fun rebuildForEffects() {
        val v = video ?: return
        startOverride = (player?.currentPosition ?: 0) / 1000.0
        extras.hq = false
        load(v.id)
    }
    /** Đổi chất lượng (bản thường ↔ bản 4K): giữ nguyên chỗ đang xem */
    fun switchSource(url: String, type: String) {
        val p = player ?: return
        val item = lastItem ?: return
        val at = p.currentPosition
        val next = item.buildUpon().setUri(url).setCustomCacheKey(if (extras.hq) "hq-" + (video?.id ?: "") else video?.id).apply { if (type.isNotEmpty()) setMimeType(type) }.build()
        lastItem = next
        p.setMediaItem(next, at); p.prepare(); p.play()
    }

    private fun load(id: String) {
        saveNow()
        val changed = video?.id != null && video?.id != id
        if (changed) extras.onVideoChanged()
        val lib = Net.library
        video = lib?.video(id); title = lib?.titleOf(id)
        val v = video ?: return finish()
        retried = false
        if (changed || player == null) { vp.onVideoChanged(); vp.loadSubs(v) }
        vp.showUi()
        // Đã tải về máy → phát từ bản tải (không cần mạng)
        val dl = Offline.download(this, id)?.takeIf { it.state == androidx.media3.exoplayer.offline.Download.STATE_COMPLETED }
        if (dl != null) {
            if (!Offline.allowed(this)) { Toast.makeText(this, "Quá 30 ngày chưa kiểm tra ChillX — kết nối mạng và mở lại ứng dụng", Toast.LENGTH_LONG).show(); finish(); return }
            start(v, dl.request.uri.toString(), dl.request.mimeType.orEmpty())
            return
        }
        lifecycleScope.launch {
            try {
                val r = api.play(id, lite = lite())
                if (r.optBoolean("nx")) vp.toastVp(if (BuildConfig.SWITCH) "Bản 720p cho màn cầm tay" else "Tiết kiệm dữ liệu · bản 720p")
                start(v, r.getString("url"), r.optString("type"))
            } catch (e: Exception) {
                Toast.makeText(this@PlayerActivity, e.message ?: "Không phát được phim", Toast.LENGTH_LONG).show()
                finish()
            }
        }
    }

    private fun start(v: Video, url: String, type: String) {
        player?.release()
        // Phụ đề không gắn vào ExoPlayer: Vp tải VTT và tự vẽ (cỡ chữ / kiểu / lệch giờ như web)
        val item = MediaItem.Builder().setUri(url).setMediaId(v.id).setCustomCacheKey(v.id)
            .apply { if (type.isNotEmpty()) setMimeType(type) }.build()
        val ds = Offline.playbackFactory(this)
        // Giải mã phần cứng lỗi (máy lạ: LineageOS cho Switch, TV box…) → tự thử bộ giải mã khác thay vì văng
        val renderers = androidx.media3.exoplayer.DefaultRenderersFactory(this).setEnableDecoderFallback(true)
        val b = ExoPlayer.Builder(this, renderers).setMediaSourceFactory(DefaultMediaSourceFactory(ds)).setSeekBackIncrementMs(10_000).setSeekForwardIncrementMs(10_000)
        // Bản Switch: đệm trước 30–60s cho Wi-Fi chập chờn, không giữ đệm lùi (tiết kiệm RAM)
        if (BuildConfig.SWITCH) b.setLoadControl(androidx.media3.exoplayer.DefaultLoadControl.Builder()
            .setBufferDurationsMs(30_000, 60_000, 2_000, 4_000).setBackBuffer(0, false).build())
        // Tiết kiệm dữ liệu trên 4G: chỉ đệm trước 15–30s (thoát giữa chừng không phí phần đã tải sẵn)
        else if (api.dataSaver && api.metered()) b.setLoadControl(androidx.media3.exoplayer.DefaultLoadControl.Builder()
            .setBufferDurationsMs(15_000, 30_000, 2_000, 4_000).build())
        val p = b.build()
        if (vp.upMode != "off") runCatching { vp.applyUpParams(); p.setVideoEffects(Sharpen.effects(this)) }.onFailure { vp.upscaleFailed() }
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true).build()
        p.setPlaybackSpeed(vp.speed)
        player = p
        capRes()
        view.player = p
        lastItem = item
        p.setMediaItem(item)
        val at = startOverride
        startOverride = null
        if (at != null) p.seekTo((at * 1000).toLong())
        else Net.progress[v.id]?.let { pr -> if (pr.time > 5 && pr.time < pr.duration - 5) { p.seekTo((pr.time * 1000).toLong()); vp.showResume(pr.time) } }
        p.addListener(object : Player.Listener {
            override fun onPlaybackStateChanged(state: Int) {
                vp.markBuffering(state == Player.STATE_BUFFERING && p.playWhenReady)
                if (state == Player.STATE_ENDED) { saveNow(); vp.playing = false; vp.showUi(); vp.onEnded() }
            }
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                vp.playing = isPlaying
                if (isPlaying) { vp.upNext?.takeIf { !it.atCredits }?.let { vp.cancelUpNext() } }
                vp.showUi()
                if (!isPlaying) saveNow()
            }
            override fun onVideoSizeChanged(size: androidx.media3.common.VideoSize) {
                if (size.width > 0 && size.height > 0) { vp.videoW = size.width; vp.videoH = size.height; vp.applyUpParams() }
            }
            override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
                if (reason == Player.PLAY_WHEN_READY_CHANGE_REASON_USER_REQUEST) extras.pushState()
            }
            override fun onPositionDiscontinuity(old: Player.PositionInfo, new: Player.PositionInfo, reason: Int) {
                if (reason == Player.DISCONTINUITY_REASON_SEEK) extras.pushState()
            }
            override fun onPlayerError(error: PlaybackException) {
                // Lần 1: link có chữ ký hết hạn / máy không tải được thẳng từ kho (Switch, mạng chặn tên miền kho…)
                // → xin link mới đi QUA máy chủ, phát tiếp từ chỗ cũ
                val local = item.localConfiguration?.uri?.scheme.let { it == "file" || it == "content" }
                if (!retried && !local) {
                    retried = true
                    val at = p.currentPosition
                    lifecycleScope.launch {
                        runCatching { api.play(v.id, proxy = true, lite = lite()) }.onSuccess { r ->
                            p.setMediaItem(item.buildUpon().setUri(r.getString("url")).build(), at); p.prepare(); p.play()
                        }.onFailure { Toast.makeText(this@PlayerActivity, it.message, Toast.LENGTH_LONG).show() }
                    }
                    return
                }
                // Máy không chạy được hiệu ứng làm nét → tắt và phát lại bình thường
                if (vp.upMode != "off" && error.errorCode == PlaybackException.ERROR_CODE_VIDEO_FRAME_PROCESSING_FAILED) {
                    vp.upscaleFailed(); vp.toastVp("Máy này chưa chạy được Nâng cấp hình ảnh — đã tắt")
                    startOverride = p.currentPosition / 1000.0; extras.hq = false; load(v.id)
                    return
                }
                vp.markBuffering(false)
                reportPlayback(error, v, p)
                extras.net = (if (offline()) "Mất kết nối mạng" else "Không phát được phim") to
                    (if (offline()) "Phim sẽ tự phát tiếp khi có mạng lại" else "Lỗi ${error.errorCodeName} — đã gửi báo lỗi, bấm Thử lại")
            }
        })
        p.prepare(); p.play()
        applyNight(p)
        ui.removeCallbacks(tick); ui.post(tick)
    }

    // Lỗi phát phim → gửi chi tiết về máy chủ (quản trị viên xem ở Cài đặt → Báo lỗi ứng dụng Android)
    private fun reportPlayback(e: PlaybackException, v: Video, p: ExoPlayer) {
        val causes = generateSequence(e.cause) { it.cause }.take(4).joinToString("\n") { "  ↳ ${it.javaClass.simpleName}: ${it.message?.take(300)}" }
        val f = p.videoFormat
        val text = "[Lỗi phát phim] ${e.errorCodeName} (${e.errorCode})\n${e.message}\n$causes\n" +
            "Phim: ${v.title} (${v.id}) · ${lastItem?.localConfiguration?.uri?.host ?: "?"}" +
            (f?.let { "\nHình: ${it.sampleMimeType} ${it.codecs ?: ""} ${it.width}×${it.height}" } ?: "")
        lifecycleScope.launch {
            runCatching { api.post("/api/account/app/crash", org.json.JSONObject().put("text", text.take(4000)).put("device", NetChillApp.deviceInfo())) }
        }
    }

    private fun toast(t: String) = vp.toastVp(t)

    fun introRange(): Pair<Double, Double>? = video?.intro ?: title?.introEnd?.let { 0.0 to it }
    fun nextEpisode(): Video? {
        val t = title ?: return null
        if (!t.isShow) return null
        val i = t.episodes.indexOfFirst { it.id == video?.id }
        return t.episodes.getOrNull(i + 1)
    }
    private fun playNext() { nextEpisode()?.let { load(it.id) } }
    fun prevEpisode(): Video? {
        val t = title?.takeIf { it.isShow } ?: return null
        return t.episodes.getOrNull(t.episodes.indexOfFirst { it.id == video?.id } - 1)
    }

    /** Xin bản 720p (nếu phim có): đang dùng 4G và bật Tiết kiệm dữ liệu, hoặc Switch đang cầm tay (màn 720p) */
    private fun lite(): Boolean {
        if (BuildConfig.SWITCH) { val (w, h) = Gamepad.screenPx(this); return minOf(w, h) <= 720 }
        return api.dataSaver && api.metered()
    }

    // Bản Switch: giới hạn độ phân giải theo màn đang xuất — cầm tay 720p (mát máy, đỡ tốn pin), cắm dock lên 1080p
    private fun capRes() {
        val p = player ?: return
        if (!BuildConfig.SWITCH) return
        val (w, h) = Gamepad.screenPx(this)
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().setMaxVideoSize(maxOf(w, h).coerceAtMost(1920), minOf(w, h).coerceAtMost(1080)).build()
    }
    override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
        super.onConfigurationChanged(newConfig)
        val before = player?.trackSelectionParameters?.maxVideoHeight
        capRes()
        val now = player?.trackSelectionParameters?.maxVideoHeight
        if (BuildConfig.SWITCH && before != null && now != null && before != now) vp.flash(if (now >= 1080) "Đã cắm dock · 1080p" else "Cầm tay · ${now}p")
    }

    private val tick = object : Runnable {
        override fun run() {
            val p = player ?: return
            vp.onTick(p.currentPosition / 1000.0)
            // Kích thước hình (có hiệu ứng thì có máy không báo onVideoSizeChanged) → nhãn Nâng cấp hình ảnh, phụ đề đúng chỗ
            if (vp.videoH == 0) p.videoFormat?.takeIf { it.height > 0 }?.let { vp.videoW = it.width; vp.videoH = it.height; vp.applyUpParams() }
            if (System.currentTimeMillis() - lastSave > 15_000 && p.isPlaying) saveNow()
            watchNetwork(p)
            ui.postDelayed(this, 500)
        }
    }

    private fun offline() = getSystemService(android.net.ConnectivityManager::class.java)?.activeNetwork == null

    // Báo khi phim dừng đột ngột: khựng > 5 giây → thông báo + Thử lại; > 20 giây → tự kết nối lại 1 lần;
    // mất mạng → báo, có mạng lại thì tự phát tiếp
    private fun watchNetwork(p: ExoPlayer) {
        val now = System.currentTimeMillis()
        val stuck = p.playWhenReady && (p.playbackState == Player.STATE_BUFFERING || (p.playbackState == Player.STATE_IDLE && p.playerError != null))
        if (!stuck) {
            // Phát tiếp → báo đã phát lại; người xem tự dừng → ẩn thông báo mạng (giống web)
            if (p.isPlaying || (!p.playWhenReady && p.playerError == null)) {
                if (p.isPlaying && extras.net != null && bufSince > 0) toast("Phim đã phát tiếp")
                extras.net = null; bufSince = 0; autoReconnected = false
            }
            return
        }
        if (bufSince == 0L) bufSince = now
        val sec = (now - bufSince) / 1000
        when {
            offline() -> extras.net = "Mất kết nối mạng" to "Phim sẽ tự phát tiếp khi có mạng lại"
            p.playerError != null && extras.net?.first == "Mất kết nối mạng" -> reconnect() // vừa có mạng lại
            p.playerError != null -> Unit // đang hiện lỗi, chờ bấm Thử lại
            sec >= 20 && !autoReconnected -> { autoReconnected = true; reconnect() }
            sec >= 5 -> extras.net = (if (sec >= 12) "Mạng rất yếu — phim đang dừng" else "Mạng yếu, đang tải phim…") to
                "Đã chờ $sec giây · bấm Thử lại hoặc chuyển Wi-Fi / 4G"
        }
    }

    /** Kết nối lại: xin link phát mới (link cũ có thể đã treo / hết hạn) rồi phát tiếp đúng chỗ đang xem */
    fun reconnect() {
        val p = player ?: return
        val v = video ?: return
        val item = lastItem ?: return
        val at = p.currentPosition
        extras.net = "Đang kết nối lại…" to "Phim sẽ phát tiếp ngay tại chỗ đang xem"
        bufSince = System.currentTimeMillis()
        val uri = item.localConfiguration?.uri
        if (uri?.scheme == "file" || uri?.scheme == "content") { p.prepare(); p.play(); return } // phim đã tải về máy
        lifecycleScope.launch {
            runCatching { api.play(v.id, lite = lite()) }.onSuccess { r ->
                p.setMediaItem(item.buildUpon().setUri(r.getString("url")).build(), at); p.prepare(); p.play()
            }.onFailure { extras.net = (if (offline()) "Mất kết nối mạng" else "Không kết nối được") to (it.message ?: "Kiểm tra mạng rồi bấm Thử lại") }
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
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && player?.isPlaying == true && !BuildConfig.SWITCH) enterPip()
    }

    override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean, newConfig: android.content.res.Configuration) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        if (isInPictureInPictureMode) { vp.closePanels(); vp.ui = false; vp.drawer = false } else vp.showUi()
    }

    override fun onStop() {
        super.onStop()
        saveNow()
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N || !isInPictureInPictureMode) player?.pause()
    }

    // ---------- Tay cầm / bàn phím / điều khiển TV ----------
    // A / Space / Play-Pause: phát – dừng · ◀ ▶ (khi đang ẩn nút): tua 10 giây · L / R: tua 30 giây · ZR: tập tiếp
    // Y / Menu: bảng chọn ⋯ · X: hiện nút điều khiển · B: thoát trình phát
    @android.annotation.SuppressLint("RestrictedApi") // lint báo nhầm khi ghi đè dispatchKeyEvent của ComponentActivity
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val p = player ?: return super.dispatchKeyEvent(event)
        // Đang gõ (báo lỗi phụ đề, chat xem chung) → phím để cho ô nhập
        if (::extras.isInitialized && extras.modal) return super.dispatchKeyEvent(event)
        if (event.action != KeyEvent.ACTION_DOWN) {
            return if (event.keyCode in HANDLED) true else super.dispatchKeyEvent(Gamepad.remap(event) ?: event)
        }
        val hidden = !vp.ui
        when (event.keyCode) {
            KeyEvent.KEYCODE_BUTTON_A, KeyEvent.KEYCODE_SPACE, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> {
                togglePlay(); vp.flash(if (p.playWhenReady) "Phát" else "Tạm dừng"); return true }
            KeyEvent.KEYCODE_DPAD_LEFT -> if (hidden) { seekBy(-10); return true }
            KeyEvent.KEYCODE_DPAD_RIGHT -> if (hidden) { seekBy(10); return true }
            KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER -> if (hidden) { vp.showUi(); return true }
            KeyEvent.KEYCODE_BUTTON_L1, KeyEvent.KEYCODE_MEDIA_REWIND -> { seekBy(-30); return true }
            KeyEvent.KEYCODE_BUTTON_R1, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> { seekBy(30); return true }
            KeyEvent.KEYCODE_BUTTON_R2, KeyEvent.KEYCODE_MEDIA_NEXT -> { if (nextEpisode() != null) playNext() else vp.flash("Đã là tập cuối"); return true }
            KeyEvent.KEYCODE_BUTTON_L2, KeyEvent.KEYCODE_MEDIA_PREVIOUS -> { prevEpisode()?.let { load(it.id) } ?: vp.flash("Đã là tập đầu"); return true }
            KeyEvent.KEYCODE_BUTTON_SELECT -> { Gamepad.help(this, player = true); return true }
            KeyEvent.KEYCODE_BUTTON_Y, KeyEvent.KEYCODE_MENU -> { val open = !vp.menu; vp.closePanels(); vp.menu = open; return true }
            KeyEvent.KEYCODE_BUTTON_X -> { vp.showUi(); return true }
        }
        return super.dispatchKeyEvent(Gamepad.remap(event) ?: event)
    }
    private val HANDLED = setOf(KeyEvent.KEYCODE_BUTTON_A, KeyEvent.KEYCODE_SPACE, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE, KeyEvent.KEYCODE_BUTTON_L1,
        KeyEvent.KEYCODE_BUTTON_R1, KeyEvent.KEYCODE_BUTTON_R2, KeyEvent.KEYCODE_BUTTON_Y, KeyEvent.KEYCODE_BUTTON_X, KeyEvent.KEYCODE_MENU,
        KeyEvent.KEYCODE_MEDIA_REWIND, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD, KeyEvent.KEYCODE_MEDIA_NEXT,
        KeyEvent.KEYCODE_BUTTON_L2, KeyEvent.KEYCODE_MEDIA_PREVIOUS, KeyEvent.KEYCODE_BUTTON_SELECT)

    // ---------- Chế độ đêm: nghe rõ lời thoại ----------
    // Nén âm (tiếng nói nhỏ to lên, tiếng nổ / nhạc lớn nhỏ lại) + giới hạn đỉnh; Android 9+ dùng DynamicsProcessing, máy cũ dùng LoudnessEnhancer
    private var nightFx: android.media.audiofx.AudioEffect? = null
    val nightOn get() = getSharedPreferences("app", MODE_PRIVATE).getBoolean("night", false)
    fun toggleNight(): Boolean {
        val on = !nightOn
        getSharedPreferences("app", MODE_PRIVATE).edit().putBoolean("night", on).apply()
        player?.let { applyNight(it) }
        return on
    }
    private fun applyNight(p: ExoPlayer) {
        runCatching { nightFx?.release() }; nightFx = null
        if (!nightOn) return
        runCatching {
            var sid = p.audioSessionId
            if (sid == C.AUDIO_SESSION_ID_UNSET) { sid = getSystemService(android.media.AudioManager::class.java).generateAudioSessionId(); p.setAudioSessionId(sid) }
            nightFx = if (android.os.Build.VERSION.SDK_INT >= 28) {
                val cfg = android.media.audiofx.DynamicsProcessing.Config.Builder(android.media.audiofx.DynamicsProcessing.VARIANT_FAVOR_FREQUENCY_RESOLUTION,
                    2, false, 0, true, 1, false, 0, true).build()
                android.media.audiofx.DynamicsProcessing(0, sid, cfg).apply {
                    setMbcBandAllChannelsTo(0, android.media.audiofx.DynamicsProcessing.MbcBand(true, 20000f, 3f, 220f, 6f, -36f, 10f, -90f, 1f, 0f, 14f))
                    setLimiterAllChannelsTo(android.media.audiofx.DynamicsProcessing.Limiter(true, true, 0, 1f, 60f, 10f, -2f, 0f))
                    enabled = true
                }
            } else android.media.audiofx.LoudnessEnhancer(sid).apply { setTargetGain(900); enabled = true }
        }
    }

    override fun onDestroy() {
        runCatching { nightFx?.release() }; nightFx = null
        ui.removeCallbacks(tick)
        if (isFinishing) extras.leave()
        player?.release(); player = null
        super.onDestroy()
    }
}
