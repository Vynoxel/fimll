package app.netchill

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * Thông báo tập mới về máy: cứ khoảng 1 giờ (khi có mạng) hỏi máy chủ tin mới của các bộ đang theo dõi
 * (cùng danh sách "Theo dõi" / "Nhắc tôi" với web) rồi hiện thông báo; bấm vào mở thẳng tập đó.
 */
object Notify {
    private const val CHANNEL = "new-episodes"
    private const val WORK = "netchill-new-episodes"
    private fun prefs(ctx: Context) = ctx.getSharedPreferences("app", Context.MODE_PRIVATE)

    fun enabled(ctx: Context) = prefs(ctx).getBoolean("notify", true)
    fun allowed(ctx: Context) = Build.VERSION.SDK_INT < 33 ||
        ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    fun set(ctx: Context, on: Boolean) {
        prefs(ctx).edit().putBoolean("notify", on).apply()
        schedule(ctx)
    }

    /** Bật / tắt lịch hỏi định kỳ theo cài đặt (gọi mỗi lần mở ứng dụng) */
    fun schedule(ctx: Context) {
        val wm = WorkManager.getInstance(ctx)
        if (!enabled(ctx)) { wm.cancelUniqueWork(WORK); return }
        if (prefs(ctx).getLong("notifySince", 0) == 0L) prefs(ctx).edit().putLong("notifySince", System.currentTimeMillis()).apply()
        val req = PeriodicWorkRequestBuilder<NewEpisodeWorker>(1, TimeUnit.HOURS)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build()
        wm.enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, req)
    }

    private fun channel(ctx: Context) {
        if (Build.VERSION.SDK_INT >= 26) ctx.getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel(CHANNEL, "Tập mới", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "Báo khi bộ phim bạn theo dõi có tập mới / phim tới giờ công chiếu"
            })
    }

    suspend fun check(ctx: Context) {
        if (!enabled(ctx) || !allowed(ctx)) return
        val api = Net.api(ctx)
        val since = prefs(ctx).getLong("notifySince", System.currentTimeMillis())
        val r = JSONObject(api.get("/api/account/announces?since=$since"))
        prefs(ctx).edit().putLong("notifySince", r.optLong("now", System.currentTimeMillis())).apply()
        val items = r.optJSONArray("items") ?: return
        if (items.length() == 0) return
        channel(ctx)
        val nm = NotificationManagerCompat.from(ctx)
        for (i in (0 until items.length()).reversed()) {
            val a = items.getJSONObject(i)
            val video = a.optString("video").takeIf { it.isNotEmpty() && it != "null" }
            val open = Intent(ctx, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                video?.let { putExtra("openVideo", it) }
            }
            val pi = PendingIntent.getActivity(ctx, a.optInt("id"), open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val n = NotificationCompat.Builder(ctx, CHANNEL).setSmallIcon(R.drawable.ic_launcher_monochrome)
                .setContentTitle(a.optString("title")).setContentText("Bấm để xem ngay trên Net & Chill")
                .setContentIntent(pi).setAutoCancel(true).setPriority(NotificationCompat.PRIORITY_DEFAULT).build()
            try { nm.notify(a.optInt("id"), n) } catch (_: SecurityException) {}
        }
    }
}

class NewEpisodeWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result = try { Notify.check(applicationContext); Result.success() } catch (_: Exception) { Result.retry() }
}
