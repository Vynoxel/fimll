@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package app.netchill

import android.content.Context
import android.graphics.Bitmap
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.PowerManager
import android.provider.OpenableColumns
import android.util.Base64
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.FileInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/** Một việc quản trị đang chạy (tải phim lên / làm phụ đề) — hiện ở mục Quản trị với thanh tiến độ */
class AdminJob(val title: String, val kind: String, val videoId: String? = null) {
    /** Kết quả dò quảng cáo: các đoạn nghi là quảng cáo (giây) để quản trị viên xem lại & cắt */
    val segments = mutableStateListOf<AdSeg>()
    var pct by mutableStateOf(0f)
    var state by mutableStateOf("Đang chờ…")
    var done by mutableStateOf(false)
    var error by mutableStateOf<String?>(null)
    var job: Job? = null
}

/** Việc chạy nền của quản trị viên: vẫn chạy khi chuyển màn hình (giữ ứng dụng mở, màn hình có thể tắt). */
object AdminJobs {
    val list = mutableStateListOf<AdminJob>()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private fun run(ctx: Context, j: AdminJob, block: suspend (AdminJob) -> Unit) {
        list.add(0, j)
        j.job = scope.launch {
            val wl = (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "netchill:admin").apply { acquire(6 * 3600_000L) }
            try { block(j); j.done = true; j.pct = 100f }
            catch (e: kotlinx.coroutines.CancellationException) { j.error = "Đã huỷ" }
            catch (e: Exception) { j.error = e.message ?: "Lỗi" }
            finally { runCatching { wl.release() } }
        }
    }

    // ======================= Chuyển kho =======================
    // Máy chủ tự chép từng đoạn từ kho cũ sang kho mới (không tốn mạng điện thoại), xong thì đổi file và xoá bản ở kho cũ
    private val moveLock = kotlinx.coroutines.sync.Mutex() // chuyển lần lượt từng phim (cả bộ không chạy dồn một lúc)
    fun move(ctx: Context, videoId: String, to: String, title: String) = run(ctx, AdminJob("Chuyển kho · $title", "move", videoId)) { j ->
        j.state = "Chờ chuyển kho…"
        moveLock.lock()
        try { moveOne(ctx, j, videoId, to) } finally { moveLock.unlock() }
    }
    private suspend fun moveOne(ctx: Context, j: AdminJob, videoId: String, to: String) {
        val api = Net.api(ctx)
        j.state = "Chuẩn bị chuyển kho…"
        val r = JSONObject(api.post("/api/videos/$videoId/move", JSONObject().put("to", to)))
        val uploadId = r.getString("uploadId"); val total = r.getInt("total")
        try {
            val sem = Semaphore(if (r.optBoolean("parallel")) 3 else 1)
            var done = 0
            kotlinx.coroutines.coroutineScope {
                (1..total).map { n ->
                    async {
                        sem.withPermit {
                            ensureActive()
                            for (attempt in 0..3) {
                                try { api.post("/api/upload/$uploadId/copy?n=$n"); break }
                                catch (e: ApiError) { if (e.status in listOf(400, 404, 409) || attempt == 3) throw e; delay(2000L * (attempt + 1)) }
                                catch (e: java.io.IOException) { if (attempt == 3) throw e; delay(2000L * (attempt + 1)) }
                            }
                            synchronized(j) { done++ }
                            j.pct = done * 97f / total
                            j.state = "Chuyển sang ${r.optString("to")} · ${"%.0f".format(j.pct)}%"
                        }
                    }
                }.awaitAll()
            }
            j.state = "Đổi sang kho mới, xoá bản ở kho cũ…"
            api.post("/api/upload/$uploadId/complete")
            api.post("/api/videos/$videoId/swap", JSONObject().put("with", r.getString("copyId")).put("dropOriginal", true))
            j.state = "Đã chuyển sang ${r.optString("to")}"
        } catch (e: Throwable) {
            withContext(kotlinx.coroutines.NonCancellable) { runCatching { api.post("/api/upload/$uploadId/abort") } } // phim vẫn nằm ở kho cũ
            throw e
        }
    }

    // ======================= Tải phim lên =======================
    data class UploadInfo(val uri: Uri, val title: String, val series: String?, val episode: Int?, val description: String?,
                          val publishAt: Long? = null, val vip: Boolean = false)

    fun upload(ctx: Context, info: UploadInfo) = run(ctx, AdminJob(info.title, "upload")) { j ->
        val api = Net.api(ctx)
        val cr = ctx.contentResolver
        var name = "video.mp4"; var size = 0L
        cr.query(info.uri, null, null, null, null)?.use { c -> if (c.moveToFirst()) {
            c.getColumnIndex(OpenableColumns.DISPLAY_NAME).takeIf { it >= 0 }?.let { name = c.getString(it) ?: name }
            c.getColumnIndex(OpenableColumns.SIZE).takeIf { it >= 0 }?.let { size = c.getLong(it) }
        } }
        if (size <= 0) throw Exception("Không đọc được kích thước file")
        val type = cr.getType(info.uri) ?: "video/mp4"
        val ext = name.substringAfterLast('.', "mp4").lowercase().takeIf { it.length in 2..5 } ?: "mp4"
        // Thời lượng, độ phân giải, ảnh bìa (khung hình ở 12% phim)
        j.state = "Đọc thông tin phim…"
        var duration = 0.0; var res = 0; var thumb: ByteArray? = null
        runCatching {
            val mr = MediaMetadataRetriever()
            try {
                mr.setDataSource(ctx, info.uri)
                duration = (mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0) / 1000.0
                val w = mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: 0
                val h = mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: 0
                res = min(w, h)
                val at = (duration * 0.12 * 1_000_000).toLong()
                (if (android.os.Build.VERSION.SDK_INT >= 27) mr.getScaledFrameAtTime(at, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 640, 360)
                 else mr.getFrameAtTime(at, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)?.let { f -> Bitmap.createScaledBitmap(f, 640, (f.height * 640f / f.width).toInt().coerceAtLeast(1), true) })?.let { bm ->
                    thumb = ByteArrayOutputStream().also { bm.compress(Bitmap.CompressFormat.JPEG, 82, it) }.toByteArray()
                }
            } finally { mr.release() }
        }
        val start = JSONObject(api.post("/api/upload/start", JSONObject().put("ext", ext).put("size", size).put("type", type).put("title", info.title)
            .put("series", info.series ?: "").put("episode", info.episode ?: JSONObject.NULL).put("duration", duration).put("filename", name).put("res", res)
            .apply { info.publishAt?.let { put("publishAt", it) } }))
        val uploadId = start.getString("uploadId"); val vid = start.getString("id"); val chunk = start.getLong("chunkSize")
        val total = ((size + chunk - 1) / chunk).toInt()
        val parallel = if (start.optBoolean("parallel")) 3 else 1 // R2 / S3 tải song song được, Google Drive phải tuần tự
        var sent = 0L
        val t0 = System.currentTimeMillis()
        val sem = Semaphore(parallel)
        cr.openFileDescriptor(info.uri, "r")!!.use { pfd ->
            kotlinx.coroutines.coroutineScope {
                (1..total).map { n ->
                    async {
                        sem.withPermit {
                            ensureActive()
                            val offset = (n - 1) * chunk
                            val len = min(chunk, size - offset).toInt()
                            val buf = ByteArray(len)
                            synchronized(pfd) {
                                FileInputStream(pfd.fileDescriptor).channel.let { ch -> ch.position(offset); var r = 0; while (r < len) { val k = ch.read(ByteBuffer.wrap(buf, r, len - r)); if (k < 0) break; r += k } }
                            }
                            for (attempt in 0..3) {
                                try { api.putBytes("/api/upload/$uploadId/part?n=$n", buf, "application/octet-stream"); break }
                                catch (e: ApiError) { if (e.status in 400..499 || attempt == 3) throw e; delay(2000L * (attempt + 1)) }
                                catch (e: java.io.IOException) { if (attempt == 3) throw e; delay(2000L * (attempt + 1)) }
                            }
                            synchronized(j) { sent += len }
                            val spent = (System.currentTimeMillis() - t0) / 1000.0
                            j.pct = sent * 100f / size
                            j.state = "Đang tải lên ${"%.0f".format(j.pct)}% · ${"%.1f".format(sent / 1e6 / max(spent, 0.5))} MB/s"
                        }
                    }
                }.awaitAll()
            }
        }
        j.state = "Hoàn tất…"
        api.post("/api/upload/$uploadId/complete")
        thumb?.let { runCatching { api.putBytes("/api/videos/$vid/thumb", it, "image/jpeg") } }
        if (!info.description.isNullOrBlank()) runCatching {
            api.patch("/api/videos/$vid", JSONObject().put("title", info.title).put("series", info.series ?: "").put("episode", info.episode ?: JSONObject.NULL).put("description", info.description))
        }
        if (info.vip) runCatching { api.put("/api/videos/$vid/publish", JSONObject().put("at", info.publishAt ?: JSONObject.NULL).put("vip", "chillx")) }
        j.state = info.publishAt?.takeIf { it > System.currentTimeMillis() }
            ?.let { "Đã tải lên — công chiếu lúc " + java.text.SimpleDateFormat("HH:mm dd/MM", java.util.Locale("vi")).format(java.util.Date(it)) }
            ?: "Đã tải lên — phim đã có trong thư viện"
    }

    // ======================= Gửi một file lên nguồn lưu (dùng chung: bản nén / bản đã cắt) =======================
    private suspend fun sendFile(ctx: Context, j: AdminJob, file: java.io.File, body: JSONObject, label: String): String {
        val api = Net.api(ctx)
        val size = file.length()
        val start = JSONObject(api.post("/api/upload/start", body.put("ext", "mp4").put("size", size).put("type", "video/mp4")))
        val uploadId = start.getString("uploadId"); val chunk = start.getLong("chunkSize")
        val total = ((size + chunk - 1) / chunk).toInt()
        val sem = Semaphore(if (start.optBoolean("parallel")) 3 else 1)
        var sent = 0L
        java.io.RandomAccessFile(file, "r").use { raf ->
            kotlinx.coroutines.coroutineScope {
                (1..total).map { n -> async { sem.withPermit {
                    val off = (n - 1) * chunk; val len = min(chunk, size - off).toInt(); val buf = ByteArray(len)
                    synchronized(raf) { raf.seek(off); raf.readFully(buf) }
                    for (attempt in 0..3) {
                        try { api.putBytes("/api/upload/$uploadId/part?n=$n", buf, "application/octet-stream"); break }
                        catch (e: ApiError) { if (e.status in 400..499 || attempt == 3) throw e; delay(2000L * (attempt + 1)) }
                        catch (e: java.io.IOException) { if (attempt == 3) throw e; delay(2000L * (attempt + 1)) }
                    }
                    synchronized(j) { sent += len }
                    j.pct = 70f + sent * 28f / size; j.state = "$label ${(sent * 100 / size)}%"
                } } }.awaitAll()
            }
        }
        api.post("/api/upload/$uploadId/complete")
        return start.getString("id")
    }

    /** Chạy Media3 Transformer (phải ở luồng chính), trả về khi xong; tiến độ 0–70% */
    private suspend fun transform(ctx: Context, j: AdminJob, item: Any, out: java.io.File, height: Int?, bitrate: Int?, label: String) =
        withContext(Dispatchers.Main) {
            val enc = androidx.media3.transformer.DefaultEncoderFactory.Builder(ctx).apply {
                if (bitrate != null) setRequestedVideoEncoderSettings(androidx.media3.transformer.VideoEncoderSettings.Builder().setBitrate(bitrate).build())
            }.build()
            kotlinx.coroutines.suspendCancellableCoroutine<Unit> { cont ->
                val t = androidx.media3.transformer.Transformer.Builder(ctx)
                    .setVideoMimeType(androidx.media3.common.MimeTypes.VIDEO_H264).setAudioMimeType(androidx.media3.common.MimeTypes.AUDIO_AAC)
                    .setEncoderFactory(enc)
                    .addListener(object : androidx.media3.transformer.Transformer.Listener {
                        override fun onCompleted(c: androidx.media3.transformer.Composition, r: androidx.media3.transformer.ExportResult) { if (cont.isActive) cont.resumeWith(Result.success(Unit)) }
                        override fun onError(c: androidx.media3.transformer.Composition, r: androidx.media3.transformer.ExportResult, e: androidx.media3.transformer.ExportException) {
                            if (cont.isActive) cont.resumeWith(Result.failure(Exception("Xử lý video lỗi: ${e.errorCodeName}")))
                        }
                    }).build()
                when (item) {
                    is androidx.media3.transformer.Composition -> t.start(item, out.absolutePath)
                    is androidx.media3.common.MediaItem -> t.start(androidx.media3.transformer.EditedMediaItem.Builder(item).apply {
                        if (height != null) setEffects(androidx.media3.transformer.Effects(emptyList(), listOf(androidx.media3.effect.Presentation.createForHeight(height))))
                    }.build(), out.absolutePath)
                }
                cont.invokeOnCancellation { t.cancel() }
                val ph = androidx.media3.transformer.ProgressHolder()
                val ui = android.os.Handler(android.os.Looper.getMainLooper())
                ui.post(object : Runnable { override fun run() {
                    if (!cont.isActive) return
                    if (t.getProgress(ph) == androidx.media3.transformer.Transformer.PROGRESS_STATE_AVAILABLE) { j.pct = ph.progress * 0.7f; j.state = "$label ${ph.progress}%" }
                    ui.postDelayed(this, 500)
                } })
            }
        }

    // ======================= Nén phim (ngay trên điện thoại) =======================
    /** Nén về H.264 (720p mặc định) → tải bản nén lên → đổi file: phim phát bản nén; bản gốc thành bản chất lượng cao (hoặc xoá) */
    fun compress(ctx: Context, v: Video, height: Int, dropOriginal: Boolean) = run(ctx, AdminJob("Nén ${height}p · ${v.title}", "compress", v.id)) { j ->
        val api = Net.api(ctx)
        val url = api.play(v.id).getString("url")
        val out = java.io.File(ctx.cacheDir, "nen-${v.id}.mp4")
        try {
            val bitrate = when { height >= 1080 -> 4_500_000; height >= 720 -> 2_200_000; else -> 1_100_000 }
            transform(ctx, j, androidx.media3.common.MediaItem.fromUri(url), out, height, bitrate, "Đang nén")
            if (v.duration > 0 && out.length() > 0) j.state = "Bản nén ${"%.0f".format(out.length() / 1e6)} MB"
            val newId = sendFile(ctx, j, out, JSONObject().put("title", v.title + " (bản nén)").put("hqOf", v.id).put("duration", v.duration).put("res", height).put("filename", "nen.mp4"), "Đang tải bản nén lên")
            api.post("/api/videos/${v.id}/swap", JSONObject().put("with", newId).put("dropOriginal", dropOriginal))
            j.state = "Đã nén — phim phát bản ${height}p" + if (dropOriginal) ", bản gốc đã xoá" else ", bản gốc thành bản chất lượng cao (ChillX)"
        } finally { out.delete() }
    }

    // ======================= Dò quảng cáo (ngay trên điện thoại) =======================
    /** Lấy khung hình khắp phim (mỗi ~20 giây), ghép lưới 3×3 có đánh số → AI đọc chữ quảng cáo → gom thành đoạn để xem lại & cắt */
    fun adScan(ctx: Context, v: Video) = run(ctx, AdminJob("Dò quảng cáo · ${v.title}", "adscan", v.id)) { j ->
        val api = Net.api(ctx)
        val url = api.play(v.id).getString("url")
        val dur = if (v.duration > 0) v.duration else 0.0
        if (dur <= 0) error("Không rõ thời lượng phim")
        val step = when { dur > 5400 -> 30.0; dur > 1800 -> 20.0; else -> 10.0 }
        val times = generateSequence(min(3.0, dur / 2)) { it + step }.takeWhile { it < dur - 1 }.toList()
        val flagged = mutableListOf<Pair<Double, String>>()
        val mr = MediaMetadataRetriever()
        try {
            mr.setDataSource(url, HashMap())
            for ((gi, group) in times.chunked(9).withIndex()) {
                kotlinx.coroutines.currentCoroutineContext().ensureActive()
                j.state = "Đọc khung hình ${min((gi + 1) * 9, times.size)}/${times.size}"; j.pct = gi * 9f * 100f / times.size
                val frames = group.map { t -> frameAt(mr, t) }
                val grid = Bitmap.createBitmap(960, 540, Bitmap.Config.ARGB_8888)
                val cv = android.graphics.Canvas(grid); cv.drawColor(android.graphics.Color.BLACK)
                val paint = android.graphics.Paint().apply { color = android.graphics.Color.YELLOW; textSize = 34f; isFakeBoldText = true; setShadowLayer(4f, 0f, 0f, android.graphics.Color.BLACK) }
                frames.forEachIndexed { k, f -> if (f != null) {
                    val x = (k % 3) * 320f; val y = (k / 3) * 180f
                    cv.drawBitmap(f, null, android.graphics.RectF(x, y, x + 320, y + 180), null); cv.drawText("${k + 1}", x + 8, y + 36, paint)
                } }
                val jpg = ByteArrayOutputStream().also { grid.compress(Bitmap.CompressFormat.JPEG, 80, it) }.toByteArray()
                val r = JSONObject(api.post("/api/ai/adscan", JSONObject().put("image", Base64.encodeToString(jpg, Base64.NO_WRAP)).put("count", group.size)))
                r.optJSONArray("ads")?.let { a -> for (i in 0 until a.length()) a.getJSONObject(i).let { ad -> group.getOrNull(ad.optInt("tile") - 1)?.let { flagged += it to ad.optString("text") } } }
            }
        } finally { mr.release() }
        // Gom các khung liền nhau thành đoạn, nới thêm biên để cắt trọn
        val segs = mutableListOf<AdSeg>()
        for ((t, text) in flagged.sortedBy { it.first }) {
            val last = segs.lastOrNull()
            if (last != null && t - last.b <= step * 1.6) { last.b = min(dur, t + step * 0.6); if (last.text.isEmpty()) last.text = text }
            else segs += AdSeg(max(0.0, t - step * 0.6), min(dur, t + step * 0.6), text)
        }
        j.segments.addAll(segs)
        j.state = if (segs.isEmpty()) "Không thấy quảng cáo" else "Tìm thấy ${segs.size} đoạn nghi là quảng cáo — bấm Xem & cắt"
    }

    private fun frameAt(mr: MediaMetadataRetriever, t: Double): Bitmap? = runCatching {
        val us = (t * 1_000_000).toLong()
        if (android.os.Build.VERSION.SDK_INT >= 27) mr.getScaledFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 320, 180)
        else mr.getFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)?.let { Bitmap.createScaledBitmap(it, 320, 180, true) }
    }.getOrNull()

    // ======================= Cắt quảng cáo =======================
    /** Ghép các đoạn GIỮ LẠI thành phim mới → tải lên → thay file (bản gốc giữ 7 ngày, ghi vào Lịch sử cắt) */
    fun cut(ctx: Context, v: Video, cuts: List<Pair<Double, Double>>, mode: String, notes: List<String>) = run(ctx, AdminJob("Cắt quảng cáo · ${v.title}", "cut", v.id)) { j ->
        val api = Net.api(ctx)
        val url = api.play(v.id).getString("url")
        val sorted = cuts.sortedBy { it.first }
        val keep = mutableListOf<Pair<Double, Double>>()
        var at = 0.0
        for ((a, b) in sorted) { if (a > at + 0.3) keep += at to a; at = max(at, b) }
        if (v.duration - at > 0.3) keep += at to v.duration
        if (keep.isEmpty()) error("Không còn đoạn nào để giữ lại")
        val items = keep.map { (a, b) ->
            androidx.media3.transformer.EditedMediaItem.Builder(androidx.media3.common.MediaItem.Builder().setUri(url).setClippingConfiguration(
                androidx.media3.common.MediaItem.ClippingConfiguration.Builder().setStartPositionMs((a * 1000).toLong()).setEndPositionMs((b * 1000).toLong()).build()).build()).build()
        }
        val comp = androidx.media3.transformer.Composition.Builder(androidx.media3.transformer.EditedMediaItemSequence(items)).build()
        val out = java.io.File(ctx.cacheDir, "cat-${v.id}.mp4")
        try {
            transform(ctx, j, comp, out, null, null, "Đang cắt & ghép")
            val newDur = keep.sumOf { it.second - it.first }
            val newId = sendFile(ctx, j, out, JSONObject().put("title", v.title + " (đã cắt quảng cáo)").put("hqOf", v.id).put("replace", true).put("duration", newDur).put("filename", "cat.mp4"), "Đang tải bản đã cắt lên")
            api.post("/api/videos/${v.id}/replace", JSONObject().put("with", newId).put("duration", newDur).put("mode", mode)
                .put("cuts", JSONArray(sorted.map { JSONArray(listOf(it.first, it.second)) })).put("notes", JSONArray(notes)))
            j.state = "Đã cắt ${sorted.size} đoạn (bớt ${fmtTime(v.duration - newDur)}) — bản gốc giữ 7 ngày để khôi phục"
        } finally { out.delete() }
    }

    // ======================= Phụ đề studio (Kho sub) =======================
    // Cùng quy trình với web: nghe → hồ sơ phim → dịch nháp + biên tập → tổng biên tập đọc lại → canh giờ → Kho sub chờ duyệt.
    // Lưu tiến độ sau mỗi bước: hết lượt AI / tắt ứng dụng thì "Làm tiếp" chạy tiếp đúng chỗ (cả trên web lẫn ứng dụng).
    fun subtitle(ctx: Context, v: Video, kind: String, best: Boolean = true, engine: String? = null) = run(ctx, AdminJob((if (kind == "upgrade") "Nâng cấp phụ đề · " else if (kind == "retr") "Dịch lại · " else "Phụ đề studio · ") + v.title, "sub")) { j ->
        val api = Net.api(ctx)
        val open = JSONObject(api.post("/api/subs", JSONObject().put("video", v.id).put("kind", kind).put("best", best)))
        val sid = open.getString("id")
        val good = if (open.optBoolean("resumed")) open.optBoolean("best", best) else best
        val st = open.optJSONObject("state") ?: JSONObject().put("phase", if (kind == "studio") "listen" else "load").put("until", 0).put("src", JSONArray()).put("out", JSONArray())
        // Model dịch chọn lúc bắt đầu được lưu cùng tiến độ → "Làm tiếp" vẫn dịch bằng đúng model đó
        if (engine != null && !st.has("engine")) st.put("engine", engine)
        var lastSave = 0L
        suspend fun save(force: Boolean = false, status: String? = null, note: String? = null) {
            if (!force && System.currentTimeMillis() - lastSave < 4000) return
            lastSave = System.currentTimeMillis()
            runCatching { api.put("/api/subs/$sid/state", JSONObject().put("state", st).put("pct", j.pct).put("lang", st.optString("lang")).apply { status?.let { put("status", it) }; note?.let { put("note", it) } }) }
        }
        suspend fun ai(body: JSONObject, path: String = "/api/ai/studio"): JSONObject {
            for (attempt in 0..2) {
                try { return JSONObject(api.post(path, body.put("id", v.id).apply { st.optString("engine").ifEmpty { null }?.let { put("engine", it) } })) }
                catch (e: ApiError) { if (e.status == 429 || e.status in 400..404 || e.status == 422 || attempt == 2) throw e; delay(3000L * (attempt + 1)) }
            }
            error("unreachable")
        }
        try {
            if (st.optString("phase") == "listen") { listen(ctx, v, st, j) { save() }; st.put("phase", if (st.optString("lang").startsWith("vi")) "done" else "bible"); save(true) }
            if (st.optString("phase") == "load") {
                val text = { u: String? -> api.http.newCall(okhttp3.Request.Builder().url(api.abs(u) ?: error("Phim chưa có phụ đề / lời gốc")).build()).execute().use { it.body!!.string() } }
                val cues = withContext(Dispatchers.IO) { parseVtt(if (kind == "retr") text(v.aiSrc) else text(v.subtitle ?: v.aiSub)) }
                if (cues.isEmpty()) error("Phim chưa có phụ đề / lời gốc để làm")
                st.put("src", JSONArray(cues.map { JSONObject().put("s", it.s).put("e", it.e).put("t", it.t) }))
                if (kind == "upgrade") { st.put("old", JSONArray(cues.map { it.t })); st.put("lang", "vi") } else st.put("lang", v.aiLang ?: "en")
                st.put("phase", "bible"); save(true)
            }
            val src = st.getJSONArray("src"); val lines = (0 until src.length()).map { src.getJSONObject(it).optString("t") }
            val lang = st.optString("lang")
            if (st.optString("phase") == "bible") {
                j.state = "Đọc cả phim để nắm nhân vật, xưng hô, thuật ngữ…"; j.pct = 41f
                st.put("bible", ai(JSONObject().put("lang", lang).put("lines", JSONArray(lines)), "/api/ai/bible").optString("bible"))
                st.put("phase", "translate"); save(true)
            }
            val bible = st.optString("bible")
            val out = st.optJSONArray("out") ?: JSONArray().also { st.put("out", it) }
            fun tail(a: JSONArray, n: Int) = JSONArray((max(0, a.length() - n) until a.length()).map { a.optString(it) })
            if (st.optString("phase") == "translate") {
                var i = out.length()
                while (i < lines.size) {
                    val part = lines.subList(i, min(lines.size, i + 30))
                    val ctxj = { JSONObject().put("lang", lang).put("bible", bible).put("before", tail(out, 10)).put("after", JSONArray(lines.subList(min(lines.size, i + 30), min(lines.size, i + 34)))) }
                    j.pct = 43f + (i + part.size) * 45f / lines.size
                    val fin: JSONArray = if (kind == "upgrade") {
                        j.state = "Biên tập ${i + part.size}/${lines.size} câu"
                        ai(ctxj().put("step", "upgrade").put("lines", JSONArray(part))).getJSONArray("lines")
                    } else {
                        j.state = "Dịch ${i + part.size}/${lines.size} câu"
                        val draft = ai(ctxj().put("lines", JSONArray(part))).getJSONArray("lines")
                        if (good) { j.state = "Biên tập soát lại ${i + part.size}/${lines.size} câu"; ai(ctxj().put("step", "polish").put("lines", JSONArray(part)).put("draft", draft)).getJSONArray("lines") } else draft
                    }
                    for (k in 0 until fin.length()) out.put(fin.optString(k))
                    i += part.size
                    save(true)
                }
                st.put("phase", if (good) "review" else "done"); st.put("rev", JSONArray()); save(true)
            }
            if (st.optString("phase") == "review") {
                val rev = st.optJSONArray("rev") ?: JSONArray().also { st.put("rev", it) }
                var i = rev.length()
                while (i < out.length()) {
                    val viPart = (i until min(out.length(), i + 40)).map { out.optString(it) }
                    j.state = "Đọc lại toàn phim ${i + viPart.size}/${out.length()} câu"; j.pct = 88f + (i + viPart.size) * 11f / out.length()
                    val r = ai(JSONObject().put("lang", lang).put("bible", bible).put("step", "review").put("before", tail(rev, 8)).put("vi", JSONArray(viPart))
                        .put("lines", JSONArray(if (kind == "upgrade") emptyList() else lines.subList(i, min(lines.size, i + 40))))).optJSONArray("lines")
                    for (k in viPart.indices) rev.put(if (r != null && r.length() == viPart.size) r.optString(k) else viPart[k])
                    i += viPart.size
                    save(true)
                }
                st.put("out", rev); st.remove("rev"); st.put("phase", "done")
            }
            // Canh giờ & gửi vào Kho sub
            j.state = "Canh giờ & lưu vào Kho sub…"
            val fin = st.getJSONArray("out"); val old = st.optJSONArray("old")
            val cues = fitTiming((0 until src.length()).map { k -> val c = src.getJSONObject(k); Triple(c.optDouble("s"), c.optDouble("e"), if (fin.length() == src.length()) fin.optString(k) else c.optString("t")) })
            val arr = JSONArray(cues.mapIndexed { k, (s, e, t) -> JSONObject().put("s", s).put("e", e).put("t", t).apply {
                if (kind != "upgrade") put("src", lines[k]); old?.let { put("old", it.optString(k)) } } })
            api.put("/api/subs/$sid/result", JSONObject().put("cues", arr).put("lang", if (kind == "upgrade") JSONObject.NULL else lang))
            j.state = "Xong — ${arr.length()} câu đã vào Kho sub, chờ duyệt"
        } catch (e: Exception) {
            val quota = e is ApiError && e.status == 429
            save(true, "paused", if (quota) "Hết lượt AI — làm tiếp sau 7:00 sáng" else (e.message ?: "Lỗi").take(200))
            throw Exception((if (quota) "Hết lượt AI — đã lưu ${j.pct.toInt()}%, làm tiếp sau 7:00 sáng" else "Đã lưu ${j.pct.toInt()}%: ${e.message}"))
        }
    }

    /** Canh giờ kiểu phụ đề rạp: đủ thời gian đọc (~15 ký tự / giây, 1–7 giây), không đè câu sau; câu dài ngắt 2 dòng ở chỗ tự nhiên */
    fun fitTiming(cues: List<Triple<Double, Double, String>>): List<Triple<Double, Double, String>> = cues.mapIndexed { i, (s, e0, t0) ->
        var t = t0.trim()
        if (t.length > 42 && '\n' !in t) {
            val mid = t.length / 2.0
            val best = t.indices.filter { it in 1 until t.length - 1 && t[it] == ' ' }.minByOrNull { abs(it - mid) * (if (t[it - 1] in ",.;:!?…–-") 0.6 else 1.0) }
            if (best != null) t = t.substring(0, best) + "\n" + t.substring(best + 1)
        }
        val need = min(7.0, max(1.0, t.replace('\n', ' ').length / 15.0))
        val next = cues.getOrNull(i + 1)?.first ?: Double.MAX_VALUE
        var e = max(e0, s + need)
        if (e > next - 0.08) e = max(e0, min(e, next - 0.08))
        Triple(s, max(e, max(min(s + 0.5, next - 0.05), s + 0.2)), t)
    }

    /**
     * Nghe lời thoại ngay trên điện thoại: giải mã tiếng phim (MediaCodec) → đơn kênh 16 kHz → cắt ~30 giây ở chỗ lặng nhất
     * → máy chủ chép lời (Whisper). Đoạn quá lặng bỏ qua (không tốn lượt AI). Lưu sau mỗi đoạn để làm tiếp được.
     */
    private suspend fun listen(ctx: Context, v: Video, st: JSONObject, j: AdminJob, save: suspend () -> Unit) = withContext(Dispatchers.IO) {
        val api = Net.api(ctx)
        val url = api.play(v.id).getString("url")
        val ex = MediaExtractor()
        ex.setDataSource(url, emptyMap())
        val ti = (0 until ex.trackCount).firstOrNull { ex.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true } ?: error("Phim không có tiếng")
        ex.selectTrack(ti)
        val fmt = ex.getTrackFormat(ti)
        val total = if (fmt.containsKey(MediaFormat.KEY_DURATION)) fmt.getLong(MediaFormat.KEY_DURATION) / 1e6 else v.duration
        val startAt = st.optDouble("until", 0.0)
        if (startAt > 0) ex.seekTo((startAt * 1e6).toLong(), MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
        val codec = MediaCodec.createDecoderByType(fmt.getString(MediaFormat.KEY_MIME)!!)
        codec.configure(fmt, null, null, 0); codec.start()
        val RATE = 16000; val CHUNK = 30; val LOOK = 4
        var pcm = FloatArray((CHUNK + LOOK) * RATE * 2); var used = 0
        var pcmStart = -1.0
        var inRate = fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE); var ch = fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        var pos = 0.0 // vị trí đọc (giây, theo mẫu 16 kHz) để nội suy
        val srcArr = st.getJSONArray("src")
        suspend fun flush(samples: FloatArray, start: Double) {
            var en = 0.0; var k = 0; while (k < samples.size) { en += samples[k] * samples[k]; k += 8 }
            val end = start + samples.size.toDouble() / RATE
            if (en / (samples.size / 8.0) >= 1e-6) {
                val ctxLines = JSONArray((max(0, srcArr.length() - 3) until srcArr.length()).map { srcArr.getJSONObject(it).optString("t") })
                val body = JSONObject().put("id", v.id).put("audio", Base64.encodeToString(wav(samples, RATE), Base64.NO_WRAP)).put("start", start)
                    .put("translate", false).put("context", ctxLines).apply { st.optString("lang").takeIf { it.isNotEmpty() }?.let { put("lang", it) } }
                var r: JSONObject? = null
                for (attempt in 0..3) {
                    try { r = JSONObject(api.post("/api/ai/transcribe", body)); break }
                    catch (e: ApiError) { if (e.status == 429 || e.status in 400..413 || attempt == 3) throw e; delay(3000L * (attempt + 1)) }
                }
                val res = r!!
                if (st.optString("lang").isEmpty() && res.optJSONArray("cues")?.length() ?: 0 > 0) st.put("lang", res.optString("lang"))
                res.optJSONArray("cues")?.let { a -> for (i in 0 until a.length()) a.getJSONObject(i).let { c -> srcArr.put(JSONObject().put("s", c.optDouble("s")).put("e", c.optDouble("e")).put("t", c.optString("src").ifEmpty { c.optString("t") })) } }
            }
            st.put("until", end)
            j.pct = (end / max(total, 1.0) * 40).toFloat().coerceAtMost(40f)
            j.state = "Nghe lời thoại ${(end / max(total, 1.0) * 100).toInt()}%"
            save()
        }
        fun quietest(a: FloatArray, from: Int, to: Int): Int {
            val w = RATE / 5; var best = to; var minE = Double.MAX_VALUE; var i = from
            while (i + w <= to) { var e = 0.0; var k = i; while (k < i + w) { e += a[k] * a[k]; k += 4 }; if (e < minE) { minE = e; best = i + w / 2 }; i += w / 2 }
            return best
        }
        val info = MediaCodec.BufferInfo()
        var inputDone = false
        try {
            while (true) {
                coroutineContext.ensureActive()
                if (!inputDone) {
                    val ib = codec.dequeueInputBuffer(10_000)
                    if (ib >= 0) {
                        val n = ex.readSampleData(codec.getInputBuffer(ib)!!, 0)
                        if (n < 0) { codec.queueInputBuffer(ib, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM); inputDone = true }
                        else { codec.queueInputBuffer(ib, 0, n, ex.sampleTime, 0); ex.advance() }
                    }
                }
                val ob = codec.dequeueOutputBuffer(info, 10_000)
                if (ob == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { codec.outputFormat.let { inRate = it.getInteger(MediaFormat.KEY_SAMPLE_RATE); ch = it.getInteger(MediaFormat.KEY_CHANNEL_COUNT) }; continue }
                if (ob < 0) continue
                val t = info.presentationTimeUs / 1e6
                if (info.size > 0 && t + 0.05 >= startAt) {
                    val bb = codec.getOutputBuffer(ob)!!.order(ByteOrder.LITTLE_ENDIAN)
                    bb.position(info.offset); bb.limit(info.offset + info.size)
                    val s16 = bb.asShortBuffer()
                    val frames = s16.remaining() / ch
                    val mono = FloatArray(frames) { f -> var sum = 0f; for (c in 0 until ch) sum += s16.get(f * ch + c) / 32768f; sum / ch }
                    if (pcmStart < 0) pcmStart = t
                    // Đổi về 16 kHz (nội suy tuyến tính)
                    val ratio = inRate.toDouble() / RATE
                    while (pos < frames - 1) {
                        val i0 = pos.toInt(); val fr = (pos - i0).toFloat()
                        if (used >= pcm.size) pcm = pcm.copyOf(pcm.size * 2)
                        pcm[used++] = mono[i0] * (1 - fr) + mono[i0 + 1] * fr
                        pos += ratio
                    }
                    pos -= frames
                    while (used >= (CHUNK + LOOK) * RATE) {
                        val cut = quietest(pcm, CHUNK * RATE, (CHUNK + LOOK) * RATE)
                        flush(pcm.copyOfRange(0, cut), pcmStart)
                        System.arraycopy(pcm, cut, pcm, 0, used - cut); used -= cut
                        pcmStart += cut.toDouble() / RATE
                    }
                }
                codec.releaseOutputBuffer(ob, false)
                if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) break
            }
            if (used > RATE / 2) flush(pcm.copyOfRange(0, used), max(pcmStart, startAt))
        } finally { runCatching { codec.stop() }; codec.release(); ex.release() }
        if (srcArr.length() == 0) error("Không nghe được lời thoại nào trong phim")
    }

    private fun wav(x: FloatArray, rate: Int): ByteArray {
        var peak = 0f; for (i in x.indices step 4) peak = max(peak, abs(x[i]))
        val g = if (peak > 0.01f) min(4f, 0.9f / peak) else 1f
        val bb = ByteBuffer.allocate(44 + x.size * 2).order(ByteOrder.LITTLE_ENDIAN)
        bb.put("RIFF".toByteArray()); bb.putInt(36 + x.size * 2); bb.put("WAVEfmt ".toByteArray()); bb.putInt(16); bb.putShort(1); bb.putShort(1)
        bb.putInt(rate); bb.putInt(rate * 2); bb.putShort(2); bb.putShort(16); bb.put("data".toByteArray()); bb.putInt(x.size * 2)
        for (s in x) bb.putShort((max(-1f, min(1f, s * g)) * 32767).toInt().toShort())
        return bb.array()
    }
}


/** Một đoạn nghi là quảng cáo (giây) */
class AdSeg(a: Double, b: Double, var text: String) {
    var a by mutableStateOf(a)
    var b by mutableStateOf(b)
    var on by mutableStateOf(true)
}
