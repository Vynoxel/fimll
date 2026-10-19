package app.netchill

import android.app.Application
import android.os.Build
import java.io.File

/**
 * Ghi lại lỗi văng ứng dụng (kèm máy, bản Android, phiên bản app) để lần mở sau gửi về máy chủ — quản trị viên xem ở
 * Cài đặt trên web. Giúp sửa lỗi trên máy lạ (LineageOS cho Nintendo Switch, Android TV…) mà không cần cắm máy tính.
 */
class NetChillApp : Application() {
    override fun onCreate() {
        super.onCreate()
        val prev = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { t, e ->
            runCatching {
                val trace = android.util.Log.getStackTraceString(e).take(12_000)
                File(filesDir, "crash.txt").writeText("${System.currentTimeMillis()}\n${deviceInfo()}\nthread=${t.name}\n$trace")
            }
            prev?.uncaughtException(t, e)
        }
    }

    companion object {
        fun deviceInfo() = "${Build.MANUFACTURER} ${Build.MODEL} (${Build.DEVICE}) · Android ${Build.VERSION.RELEASE} (SDK ${Build.VERSION.SDK_INT})" +
            " · ${Build.DISPLAY.take(60)} · app ${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})"
    }
}
