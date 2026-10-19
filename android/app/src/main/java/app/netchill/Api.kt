package app.netchill

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

class ApiError(message: String, val status: Int) : IOException(message)

/** Cookie đăng nhập lưu bền trong SharedPreferences (mở lại ứng dụng vẫn còn đăng nhập). */
private class PrefsCookieJar(ctx: Context) : CookieJar {
    private val prefs = ctx.getSharedPreferences("cookies", Context.MODE_PRIVATE)
    private val mem = mutableMapOf<String, Cookie>()

    init {
        for ((k, v) in prefs.all) {
            val host = k.substringBefore('|')
            val c = Cookie.parse(HttpUrl.Builder().scheme("https").host(host).build(), v as? String ?: continue) ?: continue
            if (c.expiresAt > System.currentTimeMillis()) mem[k] = c
        }
        // Đổi tên miền (workers.dev → netchill.id.vn): chép phiên đăng nhập sang tên miền mới → không phải đăng nhập lại
        val to = HttpUrl.Builder().scheme("https").host(java.net.URI(BuildConfig.DEFAULT_SERVER).host).build().host
        for (old in OLD_HOSTS) if (old != to) for ((k, c) in mem.toMap()) {
            if (k.substringBefore('|') != old || mem.containsKey("$to|${c.name}")) continue
            val moved = Cookie.Builder().name(c.name).value(c.value).expiresAt(c.expiresAt).hostOnlyDomain(to).path(c.path)
                .apply { if (c.secure) secure(); if (c.httpOnly) httpOnly() }.build()
            mem["$to|${c.name}"] = moved
            prefs.edit().putString("$to|${c.name}", moved.toString()).apply()
        }
    }
    private companion object { val OLD_HOSTS = listOf("fimll.dov77471.workers.dev") }

    @Synchronized
    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        val e = prefs.edit()
        for (c in cookies) {
            val k = "${url.host}|${c.name}"
            if (c.expiresAt <= System.currentTimeMillis() || c.value.isEmpty()) { mem.remove(k); e.remove(k) }
            else { mem[k] = c; e.putString(k, c.toString()) }
        }
        e.apply()
    }

    @Synchronized
    override fun loadForRequest(url: HttpUrl): List<Cookie> =
        mem.filter { it.key.substringBefore('|') == url.host && it.value.expiresAt > System.currentTimeMillis() }.values.toList()

    @Synchronized
    fun clear() { mem.clear(); prefs.edit().clear().apply() }
}

/** Gọi API của web Net & Chill (cùng tài khoản, cùng thư viện phim). */
class Api(val ctx: Context) {
    private val prefs = ctx.getSharedPreferences("app", Context.MODE_PRIVATE)
    private val jar = PrefsCookieJar(ctx)
    val http: OkHttpClient = OkHttpClient.Builder()
        .cookieJar(jar)
        // Bộ nhớ đệm HTTP: thư viện phim / ảnh nhỏ chỉ tải lại khi máy chủ báo có thay đổi (ETag → 304), tiết kiệm dữ liệu
        .cache(okhttp3.Cache(java.io.File(ctx.cacheDir, "http"), 20L * 1024 * 1024))
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .addInterceptor { chain -> chain.proceed(chain.request().newBuilder().header("x-fimll-app", "android").build()) }
        .build()

    /** Địa chỉ máy chủ cố định (đóng gói sẵn trong ứng dụng, người dùng không đổi được) */
    val server: String = BuildConfig.DEFAULT_SERVER.trimEnd('/')
    var profileId: String?
        get() = prefs.getString("profile", null)
        set(v) { prefs.edit().putString("profile", v).apply() }

    fun abs(path: String?): String? = when {
        path.isNullOrEmpty() -> null
        path.startsWith("http") -> path
        else -> server + path
    }

    private val JSON_TYPE = "application/json; charset=utf-8".toMediaType()

    suspend fun get(path: String): String = call("GET", path)
    suspend fun post(path: String, body: JSONObject = JSONObject()): String = call("POST", path, body)
    suspend fun put(path: String, body: JSONObject): String = call("PUT", path, body)
    suspend fun delete(path: String): String = call("DELETE", path)
    suspend fun patch(path: String, body: JSONObject): String = call("PATCH", path, body)
    /** Gửi dữ liệu thô (ảnh bìa, phần phim khi tải lên, phụ đề) */
    suspend fun putBytes(path: String, bytes: ByteArray, type: String): String = withContext(Dispatchers.IO) {
        val req = Request.Builder().url(server + path).put(bytes.toRequestBody(type.toMediaType())).build()
        http.newCall(req).execute().use { res ->
            val text = res.body?.string().orEmpty()
            if (!res.isSuccessful) throw ApiError(runCatching { JSONObject(text).optString("error") }.getOrNull().orEmpty().ifEmpty { "Lỗi máy chủ (${res.code})" }, res.code)
            text
        }
    }
    suspend fun getObj(path: String) = JSONObject(get(path))
    suspend fun getArr(path: String) = JSONArray(get(path))

    /** Dữ liệu hồ sơ (đồng bộ với web): progress, favs, ratings, marks, watched — mỗi khoá { value, updated } */
    suspend fun state(pid: String): JSONObject = getObj("/api/profiles/$pid/state")
    suspend fun putState(pid: String, key: String, value: Any): JSONObject {
        val now = System.currentTimeMillis()
        return JSONObject(put("/api/profiles/$pid/state", JSONObject().put("key", key).put("value", value).put("updated", now)))
    }

    private suspend fun call(method: String, path: String, body: JSONObject? = null): String = withContext(Dispatchers.IO) {
        val req = Request.Builder().url(server + path)
            .method(method, body?.toString()?.toRequestBody(JSON_TYPE) ?: if (method == "GET") null else "{}".toRequestBody(JSON_TYPE))
            .build()
        http.newCall(req).execute().use { res ->
            val text = res.body?.string().orEmpty()
            if (!res.isSuccessful) {
                val msg = runCatching { JSONObject(text).optString("error") }.getOrNull().orEmpty()
                throw ApiError(msg.ifEmpty { "Lỗi máy chủ (${res.code})" }, res.code)
            }
            text
        }
    }

    suspend fun login(user: String, pass: String): JSONObject =
        JSONObject(call("POST", "/api/login", JSONObject().put("username", user).put("password", pass)))

    suspend fun logout() {
        runCatching { call("POST", "/api/logout") }
        jar.clear(); profileId = null
    }

    /** Trạng thái đăng nhập + toàn bộ thư viện (phim, bộ phim, hồ sơ) trong một lượt gọi. */
    suspend fun boot(): Pair<JSONObject, Library?> {
        val text = call("GET", "/api/status?boot=1")
        val j = JSONObject(text)
        val b = j.optJSONObject("boot") ?: return j to null
        // Bản sao thư viện trên máy → mở ứng dụng khi không có mạng vẫn xem được phim đã tải
        withContext(Dispatchers.IO) { runCatching { java.io.File(ctx.filesDir, "library.json").writeText(text) } }
        return j to Library.parse(b)
    }

    /** Thư viện lần gần nhất (khi không có mạng). */
    fun cachedBoot(): Pair<JSONObject, Library>? = runCatching {
        val j = JSONObject(java.io.File(ctx.filesDir, "library.json").readText())
        j to Library.parse(j.getJSONObject("boot"))
    }.getOrNull()

    /** Link phát: thẳng từ kho lưu trữ (link có chữ ký) hoặc qua máy chủ kèm vé phát. */
    suspend fun play(id: String, proxy: Boolean = false, lite: Boolean = false): JSONObject =
        JSONObject(call("GET", "/api/account/app/play/$id" + listOfNotNull("proxy=1".takeIf { proxy }, "lite=1".takeIf { lite }).joinToString("&").let { if (it.isEmpty()) "" else "?$it" }))

    /** Tiết kiệm dữ liệu: bật sẵn — đang dùng 4G / mạng tính phí thì phát bản 720p (nếu phim có) và đệm trước ít hơn */
    var dataSaver: Boolean
        get() = prefs.getBoolean("dataSaver", true)
        set(v) { prefs.edit().putBoolean("dataSaver", v).apply() }
    fun metered(): Boolean = runCatching {
        (ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager).isActiveNetworkMetered
    }.getOrDefault(false)

    /** Tiến độ xem của hồ sơ (đồng bộ với web): { "u-<id>": { time, duration, updated } } */
    suspend fun progress(pid: String): Map<String, Progress> {
        val st = JSONObject(call("GET", "/api/profiles/$pid/state"))
        val v = st.optJSONObject("progress")?.optJSONObject("value") ?: return emptyMap()
        val out = mutableMapOf<String, Progress>()
        for (k in v.keys()) {
            val e = v.optJSONObject(k) ?: continue
            if (e.optBoolean("deleted") || e.optDouble("duration", 0.0) <= 0) continue
            out[k.removePrefix("u-")] = Progress(e.optDouble("time"), e.optDouble("duration"), e.optLong("updated"))
        }
        return out
    }

    suspend fun saveProgress(pid: String, id: String, time: Double, duration: Double) {
        val now = System.currentTimeMillis()
        val e = if (time / duration > 0.95 || time < 5) JSONObject().put("deleted", true).put("updated", now)
        else JSONObject().put("time", time).put("duration", duration).put("updated", now)
        call("PUT", "/api/profiles/$pid/state", JSONObject().put("key", "progress").put("value", JSONObject().put("u-$id", e)).put("updated", now))
        if (time / duration > 0.95) call("PUT", "/api/profiles/$pid/state",
            JSONObject().put("key", "watched").put("value", JSONArray().put("u-$id")).put("updated", now))
    }
}

data class Progress(val time: Double, val duration: Double, val updated: Long) {
    val pct: Float get() = if (duration > 0) (time / duration).toFloat().coerceIn(0f, 1f) else 0f
}
