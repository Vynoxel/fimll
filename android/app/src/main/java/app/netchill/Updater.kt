package app.netchill

import android.annotation.SuppressLint
import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.widget.Toast
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.Request
import org.json.JSONObject
import java.io.File

/**
 * Cập nhật ngay trong ứng dụng: đọc app/version.json trên máy chủ → tải đúng APK (bản thường / bản Switch)
 * → cài đè bằng PackageInstaller. Không cần mở web, không mất đăng nhập.
 */
object Updater {
    data class Info(val version: String, val code: Int, val notes: String, val size: String?, val bytes: Long)

    var info by mutableStateOf<Info?>(null)          // bản mới hơn bản đang chạy (null = đang mới nhất)
    var show by mutableStateOf(false)                // hiện hộp cập nhật
    var progress by mutableStateOf<Float?>(null)     // đang tải 0..1
    var status by mutableStateOf<String?>(null)      // dòng trạng thái / lỗi
    private var ready: File? = null                  // APK đã tải xong, chờ cài (vd. đang đi cấp quyền)

    val file get() = if (BuildConfig.SWITCH) "NetChill-Switch.apk" else "NetChill.apk"
    private fun prefs(ctx: Context) = ctx.getSharedPreferences("app", Context.MODE_PRIVATE)

    suspend fun check(api: Api): Info? = withContext(Dispatchers.IO) {
        val j = runCatching {
            api.http.newCall(Request.Builder().url("${api.server}/app/version.json?t=${System.currentTimeMillis() / 60_000}").build())
                .execute().use { JSONObject(it.body!!.string()) }
        }.getOrNull() ?: return@withContext null
        val i = Info(j.optString("version"), j.optInt("code"), j.optString("notes"), j.optJSONObject("size")?.optString(file)?.ifBlank { null },
            j.optJSONObject("bytes")?.optLong(file) ?: 0L)
        (if (i.code > BuildConfig.VERSION_CODE) i else null).also { withContext(Dispatchers.Main) { info = it } }
    }

    /** Lúc mở ứng dụng: có bản mới (và chưa bấm "Bỏ qua bản này") → hiện hộp */
    suspend fun autoCheck(ctx: Context, api: Api) {
        val i = check(api) ?: return
        if (prefs(ctx).getInt("skipUpdate", 0) != i.code) show = true
    }
    fun skip(ctx: Context) { info?.let { prefs(ctx).edit().putInt("skipUpdate", it.code).apply() }; show = false }

    suspend fun downloadAndInstall(act: Activity, api: Api) {
        val i = info ?: return
        status = null; progress = 0f
        val dir = File(act.cacheDir, "update").apply { mkdirs(); listFiles()?.forEach { it.delete() } }
        val out = File(dir, "${i.code}.apk")
        val ok = withContext(Dispatchers.IO) {
            runCatching {
                api.http.newCall(Request.Builder().url("${api.server}/app/$file?v=${i.code}").build()).execute().use { r ->
                    if (!r.isSuccessful) error("Máy chủ trả lỗi ${r.code}")
                    val body = r.body!!
                    // Máy chủ tĩnh có thể không gửi Content-Length → dùng số byte ghi trong version.json
                    val total = body.contentLength().takeIf { it > 0 } ?: i.bytes.takeIf { it > 0 }
                    var got = 0L; var last = 0L
                    body.byteStream().use { inp -> out.outputStream().use { o ->
                        val buf = ByteArray(64 * 1024)
                        while (true) {
                            val n = inp.read(buf); if (n < 0) break
                            o.write(buf, 0, n); got += n
                            if (got - last > 128 * 1024) { last = got; val p = total?.let { (got.toFloat() / it).coerceAtMost(1f) } ?: -1f; withContext(Dispatchers.Main) { progress = p } }
                        }
                    } }
                }
            }.onFailure { withContext(Dispatchers.Main) { status = "Tải bản mới thất bại: ${it.message ?: "mất mạng"} — thử lại nhé" } }.isSuccess
        }
        progress = null
        if (!ok) return
        ready = out
        install(act)
    }

    /** Cài APK đã tải; chưa được phép cài ứng dụng → mở trang cấp quyền, quay lại sẽ tự cài tiếp (onResume) */
    fun install(act: Activity) {
        val f = ready ?: return
        if (Build.VERSION.SDK_INT >= 26 && !act.packageManager.canRequestPackageInstalls()) {
            status = "Bật “Cho phép từ nguồn này” cho Net & Chill rồi quay lại — ứng dụng sẽ tự cài tiếp"
            runCatching { act.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${act.packageName}"))) }
            return
        }
        status = "Đang cài đặt…"
        runCatching {
            val pi = act.packageManager.packageInstaller
            val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
                setAppPackageName(act.packageName); setSize(f.length())
                if (Build.VERSION.SDK_INT >= 31) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
            }
            val id = pi.createSession(params)
            pi.openSession(id).use { s ->
                s.openWrite("base.apk", 0, f.length()).use { o -> f.inputStream().use { it.copyTo(o) }; s.fsync(o) }
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
                s.commit(PendingIntent.getBroadcast(act, id, Intent(act, UpdateReceiver::class.java).setPackage(act.packageName), flags).intentSender)
            }
        }.onFailure { status = "Không cài được: ${it.message}" }
    }
    fun resume(act: Activity) {
        if (ready != null && status?.startsWith("Bật") == true && (Build.VERSION.SDK_INT < 26 || act.packageManager.canRequestPackageInstalls())) install(act)
    }
    internal fun result(ctx: Context, st: Int, msg: String?) {
        ready?.takeIf { st == PackageInstaller.STATUS_SUCCESS }?.delete()
        status = when (st) {
            PackageInstaller.STATUS_SUCCESS -> "Đã cập nhật xong"
            PackageInstaller.STATUS_FAILURE_ABORTED -> "Đã huỷ cài đặt"
            PackageInstaller.STATUS_FAILURE_STORAGE -> "Máy hết dung lượng — xoá bớt phim đã tải rồi thử lại"
            PackageInstaller.STATUS_FAILURE_CONFLICT, PackageInstaller.STATUS_FAILURE_INCOMPATIBLE -> "Bản trên máy khác chữ ký — gỡ ứng dụng cũ rồi cài lại"
            else -> "Không cài được${msg?.let { ": $it" } ?: ""}"
        }
        if (st != PackageInstaller.STATUS_SUCCESS) Toast.makeText(ctx, status, Toast.LENGTH_LONG).show()
    }
}

/** Kết quả cài đặt từ hệ thống; cần người dùng xác nhận → mở hộp xác nhận cài của Android */
class UpdateReceiver : BroadcastReceiver() {
    @SuppressLint("UnsafeIntentLaunch") // intent xác nhận do chính PackageInstaller của hệ thống gửi về
    override fun onReceive(ctx: Context, intent: Intent) {
        val st = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            @Suppress("DEPRECATION")
            val confirm = if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java) else intent.getParcelableExtra(Intent.EXTRA_INTENT)
            confirm?.let { runCatching { ctx.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } }
            return
        }
        Updater.result(ctx, st, intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE))
    }
}

@Composable
fun UpdateDialog(api: Api) {
    val ctx = LocalContext.current
    val act = ctx as? Activity
    val scope = rememberCoroutineScope()
    val i = Updater.info
    val busy = Updater.progress != null || Updater.status == "Đang cài đặt…"
    AlertDialog(onDismissRequest = { if (!busy) Updater.show = false },
        title = { Text(if (i != null) "Có bản mới ${i.version}" else "Bạn đang dùng bản mới nhất") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Text("Bản đang dùng: ${BuildConfig.VERSION_NAME}" + (if (BuildConfig.SWITCH) " · Nintendo Switch" else ""), color = Color.Gray, fontSize = 13.sp)
                if (i != null) {
                    if (i.notes.isNotBlank()) Text(i.notes, Modifier.padding(top = 10.dp), lineHeight = 20.sp)
                    i.size?.let { Text("Dung lượng: $it · cài đè, không mất đăng nhập", Modifier.padding(top = 10.dp), color = Color.Gray, fontSize = 12.sp) }
                }
                Updater.progress?.let { p ->
                    Spacer(Modifier.height(14.dp))
                    if (p >= 0) LinearProgressIndicator(progress = { p }, Modifier.fillMaxWidth(), color = Red, trackColor = Color(0x33FFFFFF))
                    else LinearProgressIndicator(Modifier.fillMaxWidth(), color = Red, trackColor = Color(0x33FFFFFF))
                    Text(if (p >= 0) "Đang tải ${(p * 100).toInt()}%" else "Đang tải…", Modifier.padding(top = 6.dp), fontSize = 13.sp)
                }
                Updater.status?.let { Text(it, Modifier.padding(top = 12.dp), color = Gold, fontSize = 13.sp) }
            }
        },
        confirmButton = {
            if (i != null) TextButton(enabled = !busy && act != null, onClick = { scope.launch { Updater.downloadAndInstall(act!!, api) } }) {
                Text(if (Updater.status != null && Updater.status != "Đang cài đặt…") "Thử lại" else "Cập nhật ngay") }
            else TextButton(onClick = { Updater.show = false }) { Text("Đóng") }
        },
        dismissButton = {
            if (i != null && !busy) Row {
                TextButton(onClick = { Updater.skip(ctx) }) { Text("Bỏ qua bản này", color = Color.Gray) }
                TextButton(onClick = { Updater.show = false }) { Text("Để sau") }
            }
        })
}
