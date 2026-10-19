@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package app.netchill

import android.app.Notification
import android.content.Context
import androidx.compose.runtime.mutableStateMapOf
import androidx.media3.common.util.UnstableApi
import androidx.media3.database.StandaloneDatabaseProvider
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.datasource.cache.NoOpCacheEvictor
import androidx.media3.datasource.cache.SimpleCache
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.offline.Download
import androidx.media3.exoplayer.offline.DownloadManager
import androidx.media3.exoplayer.offline.DownloadNotificationHelper
import androidx.media3.exoplayer.offline.DownloadRequest
import androidx.media3.exoplayer.offline.DownloadService
import androidx.media3.exoplayer.scheduler.Scheduler
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Request
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

/** Trạng thái một phim đã / đang tải (để vẽ giao diện). */
data class DlState(val state: Int, val pct: Float, val bytes: Long, val meta: JSONObject) {
    val done get() = state == Download.STATE_COMPLETED
    val failed get() = state == Download.STATE_FAILED
}

/**
 * Tải phim xem offline (ChillX, chỉ có trên ứng dụng Android).
 * Phim lưu trong bộ nhớ riêng của ứng dụng (ứng dụng khác / trình quản lý file không mở được), chỉ phát được trong Net & Chill.
 * Phải mở ứng dụng có mạng với tài khoản ChillX còn hạn ít nhất 30 ngày một lần thì bản offline mới tiếp tục xem được.
 */
@UnstableApi
object Offline {
    const val CHANNEL = "downloads"
    const val OFFLINE_DAYS = 30L
    private var cache: SimpleCache? = null
    private var db: StandaloneDatabaseProvider? = null
    private var manager: DownloadManager? = null
    val states = mutableStateMapOf<String, DlState>()

    @Synchronized
    fun cache(ctx: Context): SimpleCache {
        cache?.let { return it }
        db = db ?: StandaloneDatabaseProvider(ctx.applicationContext)
        return SimpleCache(File(ctx.applicationContext.filesDir, "offline"), NoOpCacheEvictor(), db!!).also { cache = it }
    }

    private fun upstream(ctx: Context): DataSource.Factory = DefaultDataSource.Factory(ctx, OkHttpDataSource.Factory(Net.api(ctx).http))

    /** Nguồn dữ liệu khi phát: có sẵn trên máy thì đọc từ bản tải, chưa có thì phát qua mạng (không ghi thêm vào bộ nhớ). */
    fun playbackFactory(ctx: Context): DataSource.Factory = CacheDataSource.Factory()
        .setCache(cache(ctx)).setUpstreamDataSourceFactory(upstream(ctx)).setCacheWriteDataSinkFactory(null)
        .setFlags(CacheDataSource.FLAG_IGNORE_CACHE_ON_ERROR)

    @Synchronized
    fun manager(ctx: Context): DownloadManager {
        manager?.let { return it }
        val c = ctx.applicationContext
        val m = DownloadManager(c, db ?: StandaloneDatabaseProvider(c).also { db = it }, cache(c), upstream(c), Executors.newFixedThreadPool(2))
        m.maxParallelDownloads = 2
        m.addListener(object : DownloadManager.Listener {
            override fun onDownloadChanged(dm: DownloadManager, download: Download, finalException: Exception?) { put(download) }
            override fun onDownloadRemoved(dm: DownloadManager, download: Download) { states.remove(download.request.id) }
        })
        manager = m
        refresh(c)
        return m
    }

    private fun put(d: Download) {
        val meta = runCatching { JSONObject(String(d.request.data)) }.getOrDefault(JSONObject())
        states[d.request.id] = DlState(d.state, d.percentDownloaded.coerceAtLeast(0f), d.bytesDownloaded, meta)
    }

    /** Đọc lại tiến độ (DownloadManager chỉ báo khi đổi trạng thái, % thì phải hỏi). */
    fun refresh(ctx: Context) {
        val m = manager ?: return
        for (d in m.currentDownloads) put(d)
        m.downloadIndex.getDownloads().use { c -> while (c.moveToNext()) put(c.download) }
    }

    fun download(ctx: Context, id: String): Download? = runCatching { manager(ctx).downloadIndex.getDownload(id) }.getOrNull()
    fun isDone(ctx: Context, id: String) = download(ctx, id)?.state == Download.STATE_COMPLETED

    /** Còn được xem offline không (đã kiểm tra tài khoản ChillX trong 30 ngày gần nhất). */
    fun allowed(ctx: Context): Boolean {
        val last = ctx.getSharedPreferences("app", Context.MODE_PRIVATE).getLong("chillxCheck", 0)
        return System.currentTimeMillis() - last < OFFLINE_DAYS * 86_400_000
    }

    fun markChecked(ctx: Context, chillx: Boolean) {
        ctx.getSharedPreferences("app", Context.MODE_PRIVATE).edit().putLong("chillxCheck", if (chillx) System.currentTimeMillis() else 0).apply()
    }

    fun subFile(ctx: Context, id: String, kind: String) = File(File(ctx.filesDir, "subs").apply { mkdirs() }, "$id-$kind.vtt")

    /** Bắt đầu tải: xin link phát (thẳng từ kho nếu được), tải kèm phụ đề để xem offline có chữ. */
    suspend fun start(ctx: Context, v: Video, title: Title?) {
        val api = Net.api(ctx)
        val r = api.play(v.id)
        withContext(Dispatchers.IO) {
            for ((kind, url) in listOf("sub" to v.subtitle, "ai" to v.aiSub.takeIf { Net.user?.chillx == true })) {
                val abs = api.abs(url) ?: continue
                runCatching {
                    api.http.newCall(Request.Builder().url(abs).build()).execute().use { res -> if (res.isSuccessful) subFile(ctx, v.id, kind).writeText(res.body!!.string()) }
                }
            }
        }
        val meta = JSONObject().put("title", if (title?.isShow == true) "${title.name} · Tập ${v.episode ?: "?"}" else v.title)
            .put("key", title?.key).put("thumb", v.thumb ?: title?.backdrop).put("type", r.optString("type")).put("at", System.currentTimeMillis())
        val req = DownloadRequest.Builder(v.id, android.net.Uri.parse(r.getString("url"))).setCustomCacheKey(v.id)
            .setMimeType(r.optString("type").ifEmpty { null }).setData(meta.toString().toByteArray()).build()
        manager(ctx)
        DownloadService.sendAddDownload(ctx, NcDownloadService::class.java, req, false)
    }

    /** Link tải hết hạn giữa chừng (6 giờ) → xin link mới, tải tiếp phần còn lại (cùng khoá bộ nhớ, không tải lại từ đầu). */
    suspend fun resumeFailed(ctx: Context) {
        val m = manager(ctx)
        val stuck = buildList { m.downloadIndex.getDownloads(Download.STATE_FAILED, Download.STATE_STOPPED).use { c -> while (c.moveToNext()) add(c.download) } }
        for (d in stuck) {
            val r = runCatching { Net.api(ctx).play(d.request.id) }.getOrNull() ?: continue
            val req = DownloadRequest.Builder(d.request.id, android.net.Uri.parse(r.getString("url"))).setCustomCacheKey(d.request.id)
                .setMimeType(d.request.mimeType).setData(d.request.data).build()
            DownloadService.sendAddDownload(ctx, NcDownloadService::class.java, req, false)
        }
    }

    fun remove(ctx: Context, id: String) {
        DownloadService.sendRemoveDownload(ctx, NcDownloadService::class.java, id, false)
        subFile(ctx, id, "sub").delete(); subFile(ctx, id, "ai").delete()
    }
}

@UnstableApi
class NcDownloadService : DownloadService(1, DEFAULT_FOREGROUND_NOTIFICATION_UPDATE_INTERVAL, Offline.CHANNEL, R.string.dl_channel, 0) {
    override fun getDownloadManager(): DownloadManager = Offline.manager(this)
    override fun getScheduler(): Scheduler? = null
    override fun getForegroundNotification(downloads: MutableList<Download>, notMetRequirements: Int): Notification =
        DownloadNotificationHelper(this, Offline.CHANNEL).buildProgressNotification(this, R.drawable.ic_launcher_foreground, null,
            if (downloads.size == 1) "Đang tải để xem offline" else "Đang tải ${downloads.size} phim để xem offline", downloads, notMetRequirements)
}
