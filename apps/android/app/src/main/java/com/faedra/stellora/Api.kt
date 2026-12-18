package com.faedra.stellora

import android.content.Context
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

class AccessDenied(message: String) : IOException(message)
class Api(context: Context) {
 private val store = Store(context)
 companion object { private val http = OkHttpClient.Builder().connectTimeout(15, TimeUnit.SECONDS).readTimeout(25, TimeUnit.SECONDS).build(); private val lock = Any() }
 private fun request(path: String, data: JSONObject? = null, token: String? = null, method: String = if (data == null) "GET" else "POST"): String {
  if (!BuildConfig.SUPABASE_URL.startsWith("https://") || BuildConfig.SUPABASE_KEY.isBlank()) throw IOException("Chưa cấu hình Supabase trong local.properties.")
  val builder = Request.Builder().url(BuildConfig.SUPABASE_URL.trimEnd('/') + path).header("apikey", BuildConfig.SUPABASE_KEY)
  token?.let { builder.header("Authorization", "Bearer $it") }
  builder.method(method, if (method == "GET") null else (data ?: JSONObject()).toString().toRequestBody("application/json".toMediaType()))
  http.newCall(builder.build()).execute().use { response ->
   val text = response.body?.string() ?: ""
   if (response.code in listOf(401, 403)) throw AccessDenied("Phiên hết hạn hoặc tài khoản không có quyền. Đăng nhập lại.")
   if (!response.isSuccessful) {
    val message = runCatching { JSONObject(text).optString("message") }.getOrDefault("")
    if (message.contains("không có quyền") || message.contains("thu hồi") || message.contains("dừng chia sẻ")) throw AccessDenied(message)
    throw IOException("Không đồng bộ được dữ liệu (${response.code}). Kiểm tra kết nối và thử lại.")
   }
   return text
  }
 }
 fun login(email: String, pass: String) = synchronized(lock) { store.saveSession(JSONObject(request("/auth/v1/token?grant_type=password", JSONObject().put("email", email.trim()).put("password", pass)))) }
 private fun token(): String = synchronized(lock) {
  var session = store.session() ?: throw AccessDenied("Vui lòng đăng nhập.")
  // GoTrue responses may omit expires_at; derive it from expires_in when saving a refresh.
  if (session.optLong("expires_at", 0) < System.currentTimeMillis() / 1000 + 90) {
   try {
    session = JSONObject(request("/auth/v1/token?grant_type=refresh_token", JSONObject().put("refresh_token", session.getString("refresh_token"))))
    if (!session.has("expires_at")) session.put("expires_at", System.currentTimeMillis() / 1000 + session.optLong("expires_in", 3600))
    store.saveSession(session)
   } catch (e: AccessDenied) { store.clear(); throw e }
  }
  session.getString("access_token")
 }
 fun profile(): JSONObject {
  val user = store.session()?.getJSONObject("user")?.getString("id") ?: throw AccessDenied("Vui lòng đăng nhập.")
  return JSONArray(request("/rest/v1/profiles?id=eq.$user&select=*", token = token())).optJSONObject(0) ?: throw AccessDenied("Tài khoản không khả dụng.")
 }
 fun rpc(name: String, data: JSONObject): String = request("/rest/v1/rpc/$name", data, token())
 fun device(): JSONObject = JSONArray(request("/rest/v1/devices?id=eq.${store.device}&select=*", token = token())).optJSONObject(0) ?: throw AccessDenied("Thiết bị không khả dụng.")
 fun register(label: String) { store.device = rpc("device_action", JSONObject().put("operation", "register").put("label", label)).trim('"') }
 fun sharing(on: Boolean) { rpc("device_action", JSONObject().put("operation", "sharing").put("did", store.device).put("enabled", on)) }
 fun changePassword(pass: String) { request("/auth/v1/user", JSONObject().put("password", pass), token(), "PUT"); rpc("complete_password_change", JSONObject()) }
 fun logout() { runCatching { request("/auth/v1/logout?scope=local", JSONObject(), token()) }; store.clear() }
}
