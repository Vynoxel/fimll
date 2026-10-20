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
    private lateinit var titleView: TextView
    private lateinit var skipBtn: TextView
    private lateinit var nextBtn: TextView
    var player: ExoPlayer? = null
        private set
    private lateinit var extras: PlayerExtras
    private var startOverride: Double? = null
    private var lastItem: MediaItem? = null
    private var video: Video? = null
    private var title: Title? = null
    private var retried = false
    // Khựng (đang tải) từ lúc nào; đã tự kết nối lại lần nào chưa — để báo mạng yếu / mất mạng
    private var bufSince = 0L
    private var autoReconnected = false
    private var nextShown = false
    private val ui = Handler(Looper.getMainLooper())
    private var lastSave = 0L
    private var locked = false
    private var sleepMode = 0 // 0 tắt · 1/2/3 = 15/30/60 phút · 4 = hết tập này
    private var sleepAt = 0L
    private lateinit var osd: TextView
    private lateinit var topRight: LinearLayout
    private lateinit var unlockBtn: TextView
    private lateinit var back: TextView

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
        back = TextView(this).apply {
            text = "✕"; setTextColor(Color.WHITE); textSize = 22f; setPadding(dp(18), dp(12), dp(18), dp(12))
            setOnClickListener { finish() }
        }
        // Cử chỉ gắn thẳng vào trình phát: nút điều khiển (phát, thanh tua…) vẫn nhận chạm trước; chỗ trống → chạm đúp tua,
        // vuốt dọc độ sáng / âm lượng, nhấn giữ 2x, chạm một lần ẩn / hiện nút
        attachGestures(view)
        root.addView(back, FrameLayout.LayoutParams(-2, -2, Gravity.TOP or Gravity.START))
        topRight = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        val icon = { t: String, f: (TextView) -> Unit -> TextView(this).apply { text = t; setTextColor(Color.WHITE); textSize = 19f; setPadding(dp(14), dp(12), dp(14), dp(12)); setOnClickListener { f(this) } } }
        topRight.addView(icon("⋯") { extras.menu = !extras.menu })
        topRight.addView(icon("⏾") { b -> cycleSleep(b) })
        topRight.addView(icon("🔒") { setLocked(true) })
        root.addView(topRight, FrameLayout.LayoutParams(-2, -2, Gravity.TOP or Gravity.END))
        unlockBtn = pill("🔓  Mở khoá") { setLocked(false) }.apply { setTextColor(Color.WHITE); background = GradientDrawable().apply { setColor(0x99000000.toInt()); cornerRadius = dp(24).toFloat() } }
        root.addView(unlockBtn, FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply { bottomMargin = dp(32) })
        osd = TextView(this).apply {
            setTextColor(Color.WHITE); textSize = 20f; setPadding(dp(18), dp(10), dp(18), dp(10)); visibility = View.GONE
            background = GradientDrawable().apply { setColor(0x99000000.toInt()); cornerRadius = dp(12).toFloat() }
        }
        root.addView(osd, FrameLayout.LayoutParams(-2, -2, Gravity.CENTER))
        // Lớp Compose: bảng ⋯, "Nãy giờ có gì?", học ngoại ngữ, xem chung (chỗ trống vẫn để chạm xuống trình phát)
        extras = PlayerExtras(this)
        root.addView(ComposeView(this).apply { setContent { PlayerOverlay(extras, this@PlayerActivity) } }, FrameLayout.LayoutParams(-1, -1))
        skipBtn = pill("⏭  Bỏ qua phần mở đầu") { skipIntro() }
        nextBtn = pill("Tập tiếp theo  ▶") { playNext() }
        val lp = { FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM or Gravity.END).apply { setMargins(0, 0, dp(28), dp(96)) } }
        root.addView(skipBtn, lp()); root.addView(nextBtn, lp())
        setContentView(root)
        view.setControllerVisibilityListener(PlayerView.ControllerVisibilityListener { v ->
            val show = if (locked) View.GONE else v
            titleView.visibility = show; back.visibility = show; topRight.visibility = show
        })
        intent.getDoubleExtra("t", -1.0).takeIf { it >= 0 }?.let { startOverride = it }
        load(intent.getStringExtra("id") ?: return finish())
        intent.getStringExtra("party")?.let { extras.join(it) }
    }

    fun currentVideo() = video
    fun scope() = lifecycleScope
    fun flashText(t: String) = flash(t)
    /** Xem chung: người khác chuyển tập → mở tập đó đúng giây */
    fun loadVideo(id: String, at: Double) { startOverride = at; load(id) }
    fun setSubtitlesHidden(hidden: Boolean) {
        player?.let { it.trackSelectionParameters = it.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_TEXT, hidden).build() }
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
        if (::extras.isInitialized && video?.id != null && video?.id != id) extras.onVideoChanged()
        val lib = Net.library
        video = lib?.video(id); title = lib?.titleOf(id)
        val v = video ?: return finish()
        val t = title
        titleView.text = if (t?.isShow == true) "${t.name} · Tập ${v.episode ?: "?"}" else v.title
        skipBtn.visibility = View.GONE; nextBtn.visibility = View.GONE; nextShown = false; retried = false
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
                if (r.optBoolean("nx")) Toast.makeText(this@PlayerActivity, if (BuildConfig.SWITCH) "Bản 720p cho màn cầm tay" else "Tiết kiệm dữ liệu 4G · đang phát bản 720p", Toast.LENGTH_SHORT).show()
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
        // Phụ đề đã tải kèm bản offline → đọc từ máy
        val local = { kind: String, url: String? -> Offline.subFile(this, v.id, kind).takeIf { it.exists() }?.let { Uri.fromFile(it).toString() } ?: api.abs(url) }
        // Phim 18+ chưa mở khoá phụ đề → máy chủ trả 402, không gắn phụ đề (tránh lỗi tải)
        val subOk = !v.adult || v.unlockSub
        val subs = if (!subOk) emptyList() else buildList {
            local("sub", v.subtitle)?.let { add(MediaItem.SubtitleConfiguration.Builder(Uri.parse(it)).setMimeType(MimeTypes.TEXT_VTT)
                .setLanguage("vi").setLabel("Tiếng Việt").setSelectionFlags(C.SELECTION_FLAG_DEFAULT).build()) }
            if (Net.user?.chillx == true) local("ai", v.aiSub)?.let { add(MediaItem.SubtitleConfiguration.Builder(Uri.parse(it)).setMimeType(MimeTypes.TEXT_VTT)
                .setLanguage("vi").setLabel("Phụ đề AI").setSelectionFlags(if (v.subtitle == null) C.SELECTION_FLAG_DEFAULT else 0).build()) }
        }
        val item = MediaItem.Builder().setUri(url).setMediaId(v.id).setCustomCacheKey(v.id).setSubtitleConfigurations(subs)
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
        if (sharpOn) runCatching { p.setVideoEffects(Sharpen.effects(this)) }.onFailure { setSharp(false) }
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().setPreferredTextLanguage("vi").build()
        player = p
        capRes()
        view.player = p
        lastItem = item
        p.setMediaItem(item)
        val at = startOverride
        startOverride = null
        if (at != null) p.seekTo((at * 1000).toLong())
        else Net.progress[v.id]?.let { pr -> if (pr.time > 5 && pr.time < pr.duration - 5) p.seekTo((pr.time * 1000).toLong()) }
        p.addListener(object : Player.Listener {
            override fun onPlaybackStateChanged(state: Int) {
                if (state == Player.STATE_ENDED) {
                    saveNow()
                    if (sleepMode == 4) { sleepMode = 0; toast("⏾ Hẹn giờ: đã dừng sau tập này"); return }
                    if (nextEpisode() != null) playNext() else finish()
                }
            }
            override fun onIsPlayingChanged(isPlaying: Boolean) { if (!isPlaying) saveNow() }
            override fun onCues(cueGroup: androidx.media3.common.text.CueGroup) {
                val text = cueGroup.cues.mapNotNull { it.text?.toString()?.trim() }.filter { it.isNotEmpty() }.joinToString(" ")
                val label = p.currentTracks.groups.firstOrNull { it.type == C.TRACK_TYPE_TEXT && it.isSelected }?.let { g -> (0 until g.length).firstOrNull { g.isTrackSelected(it) }?.let { g.getTrackFormat(it).label } }
                extras.onCues(text, p.currentPosition / 1000.0, if (label == "Phụ đề AI") "ai" else "sub")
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
                if (sharpOn && error.errorCode == PlaybackException.ERROR_CODE_VIDEO_FRAME_PROCESSING_FAILED) {
                    setSharp(false); toast("Máy không hỗ trợ làm nét — đã tắt")
                    startOverride = p.currentPosition / 1000.0; extras.hq = false; load(v.id)
                    return
                }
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

    private fun toast(t: String) = Toast.makeText(this, t, Toast.LENGTH_SHORT).show()
    private val hideOsd = Runnable { osd.visibility = View.GONE }
    private fun flash(t: String) { osd.text = t; osd.visibility = View.VISIBLE; ui.removeCallbacks(hideOsd); ui.postDelayed(hideOsd, 700) }

    // Hẹn giờ tắt: 15 / 30 / 60 phút hoặc hết tập này
    private fun cycleSleep(b: TextView) {
        sleepMode = (sleepMode + 1) % 5
        sleepAt = when (sleepMode) { 1 -> 15; 2 -> 30; 3 -> 60; else -> 0 }.let { if (it > 0) System.currentTimeMillis() + it * 60_000L else 0 }
        val label = when (sleepMode) { 1 -> "15 phút"; 2 -> "30 phút"; 3 -> "60 phút"; 4 -> "hết tập này"; else -> "" }
        b.text = if (sleepMode == 0) "⏾" else "⏾ $label"
        toast(if (sleepMode == 0) "Đã tắt hẹn giờ" else "Hẹn giờ tắt: $label")
    }

    // Khoá màn hình: chạm không còn tác dụng (tránh lỡ tay khi nằm xem), chỉ còn nút mở khoá
    private fun setLocked(on: Boolean) {
        locked = on
        view.useController = !on
        if (on) view.hideController()
        unlockBtn.visibility = if (on) View.VISIBLE else View.GONE
        titleView.visibility = if (on) View.GONE else View.VISIBLE; back.visibility = titleView.visibility; topRight.visibility = titleView.visibility
        if (on) { ui.postDelayed({ if (locked) unlockBtn.alpha = 0.35f }, 2500) } else unlockBtn.alpha = 1f
        flash(if (on) "🔒 Đã khoá" else "🔓 Đã mở khoá")
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun attachGestures(layer: View) {
        val audio = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val maxVol = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        var mode = 0 // 0 chưa rõ · 1 độ sáng · 2 âm lượng
        var startVal = 0f
        var holding = false
        var rateBefore = 1f
        val det = GestureDetector(this, object : GestureDetector.SimpleOnGestureListener() {
            override fun onDown(e: MotionEvent): Boolean { mode = 0; return true }
            override fun onSingleTapConfirmed(e: MotionEvent): Boolean {
                if (locked) { unlockBtn.alpha = 1f; ui.postDelayed({ if (locked) unlockBtn.alpha = 0.35f }, 2500); return true }
                if (view.isControllerFullyVisible) view.hideController() else view.showController()
                return true
            }
            override fun onDoubleTap(e: MotionEvent): Boolean {
                val p = player ?: return true
                if (locked) return true
                val third = layer.width / 3f
                when {
                    e.x < third -> { p.seekTo((p.currentPosition - 10_000).coerceAtLeast(0)); flash("⏪ 10 giây") }
                    e.x > third * 2 -> { p.seekTo(p.currentPosition + 10_000); flash("10 giây ⏩") }
                    else -> { if (p.isPlaying) p.pause() else p.play(); flash(if (p.isPlaying) "▶" else "⏸") }
                }
                return true
            }
            override fun onLongPress(e: MotionEvent) {
                val p = player ?: return
                if (locked || !p.isPlaying) return
                holding = true; rateBefore = p.playbackParameters.speed; p.setPlaybackSpeed(2f)
                osd.text = "⏩ 2x"; osd.visibility = View.VISIBLE; ui.removeCallbacks(hideOsd)
            }
            override fun onScroll(e1: MotionEvent?, e2: MotionEvent, dx: Float, dy: Float): Boolean {
                if (locked || e1 == null) return true
                val tdx = e2.x - e1.x; val tdy = e2.y - e1.y
                if (mode == 0) {
                    if (kotlin.math.abs(tdy) < dp(16) || kotlin.math.abs(tdy) < kotlin.math.abs(tdx)) return true
                    mode = if (e1.x < layer.width / 2f) 1 else 2
                    startVal = if (mode == 1) window.attributes.screenBrightness.let { if (it < 0) 0.5f else it }
                    else audio.getStreamVolume(AudioManager.STREAM_MUSIC).toFloat() / maxVol
                }
                val v = (startVal - tdy / (layer.height * 0.8f)).coerceIn(0.01f, 1f)
                if (mode == 1) { window.attributes = window.attributes.apply { screenBrightness = v }; flash("☀ ${(v * 100).toInt()}%") }
                else { audio.setStreamVolume(AudioManager.STREAM_MUSIC, (v * maxVol).toInt(), 0); flash("🔊 ${(v * 100).toInt()}%") }
                return true
            }
        })
        layer.setOnTouchListener { _, ev ->
            det.onTouchEvent(ev)
            if ((ev.action == MotionEvent.ACTION_UP || ev.action == MotionEvent.ACTION_CANCEL) && holding) {
                holding = false; player?.setPlaybackSpeed(rateBefore); osd.visibility = View.GONE
            }
            true
        }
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
    private fun prevEpisode(): Video? {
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
        if (BuildConfig.SWITCH && before != null && now != null && before != now) flash(if (now >= 1080) "📺 Đã cắm dock · 1080p" else "🎮 Cầm tay · ${now}p")
    }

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
            watchNetwork(p)
            if (sleepAt > 0 && System.currentTimeMillis() >= sleepAt) { sleepAt = 0; sleepMode = 0; p.pause(); toast("⏾ Hết giờ hẹn — đã dừng phim") }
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
            if (p.isPlaying) {
                if (extras.net != null && bufSince > 0) toast("Phim đã phát tiếp")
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
        val hidden = !view.isControllerFullyVisible
        when (event.keyCode) {
            KeyEvent.KEYCODE_BUTTON_A, KeyEvent.KEYCODE_SPACE, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> {
                if (p.isPlaying) { p.pause(); flash("⏸") } else { p.play(); flash("▶") }; return true }
            KeyEvent.KEYCODE_DPAD_LEFT -> if (hidden) { p.seekTo((p.currentPosition - 10_000).coerceAtLeast(0)); flash("⏪ 10 giây"); return true }
            KeyEvent.KEYCODE_DPAD_RIGHT -> if (hidden) { p.seekTo(p.currentPosition + 10_000); flash("10 giây ⏩"); return true }
            KeyEvent.KEYCODE_BUTTON_L1, KeyEvent.KEYCODE_MEDIA_REWIND -> { p.seekTo((p.currentPosition - 30_000).coerceAtLeast(0)); flash("⏪ 30 giây"); return true }
            KeyEvent.KEYCODE_BUTTON_R1, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> { p.seekTo(p.currentPosition + 30_000); flash("30 giây ⏩"); return true }
            KeyEvent.KEYCODE_BUTTON_R2, KeyEvent.KEYCODE_MEDIA_NEXT -> { if (nextEpisode() != null) playNext() else flash("Đã là tập cuối"); return true }
            KeyEvent.KEYCODE_BUTTON_L2, KeyEvent.KEYCODE_MEDIA_PREVIOUS -> { prevEpisode()?.let { load(it.id) } ?: flash("Đã là tập đầu"); return true }
            KeyEvent.KEYCODE_BUTTON_SELECT -> { Gamepad.help(this, player = true); return true }
            KeyEvent.KEYCODE_BUTTON_Y, KeyEvent.KEYCODE_MENU -> { extras.menu = !extras.menu; return true }
            KeyEvent.KEYCODE_BUTTON_X -> { view.showController(); return true }
        }
        return super.dispatchKeyEvent(Gamepad.remap(event) ?: event)
    }
    private val HANDLED = setOf(KeyEvent.KEYCODE_BUTTON_A, KeyEvent.KEYCODE_SPACE, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE, KeyEvent.KEYCODE_BUTTON_L1,
        KeyEvent.KEYCODE_BUTTON_R1, KeyEvent.KEYCODE_BUTTON_R2, KeyEvent.KEYCODE_BUTTON_Y, KeyEvent.KEYCODE_BUTTON_X, KeyEvent.KEYCODE_MENU,
        KeyEvent.KEYCODE_MEDIA_REWIND, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD, KeyEvent.KEYCODE_MEDIA_NEXT,
        KeyEvent.KEYCODE_BUTTON_L2, KeyEvent.KEYCODE_MEDIA_PREVIOUS, KeyEvent.KEYCODE_BUTTON_SELECT)

    // ---------- Làm nét hình ảnh (phim độ phân giải thấp / mờ) ----------
    val sharpOn get() = getSharedPreferences("app", MODE_PRIVATE).getBoolean("sharp", false)
    private fun setSharp(on: Boolean) = getSharedPreferences("app", MODE_PRIVATE).edit().putBoolean("sharp", on).apply()
    fun toggleSharp() {
        val v = video ?: return
        setSharp(!sharpOn)
        // Đổi chuỗi hiệu ứng → dựng lại trình phát ở đúng chỗ đang xem (xin link mới)
        startOverride = (player?.currentPosition ?: 0) / 1000.0
        extras.hq = false
        load(v.id)
        toast(if (sharpOn) "Đã bật làm nét hình ảnh" else "Đã tắt làm nét hình ảnh")
    }

    // ---------- Chế độ đêm: nghe rõ lời thoại ----------
    // Nén âm (tiếng nói nhỏ to lên, tiếng nổ / nhạc lớn nhỏ lại) + giới hạn đỉnh; Android 9+ dùng DynamicsProcessing, máy cũ dùng LoudnessEnhancer
    private var nightFx: android.media.audiofx.AudioEffect? = null
    val nightOn get() = getSharedPreferences("app", MODE_PRIVATE).getBoolean("night", false)
    fun toggleNight(): Boolean {
        val on = !nightOn
        getSharedPreferences("app", MODE_PRIVATE).edit().putBoolean("night", on).apply()
        player?.let { applyNight(it) }
        toast(if (on) "Chế độ đêm: bật — lời thoại rõ, tiếng ồn lớn nhỏ lại" else "Chế độ đêm: tắt")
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
