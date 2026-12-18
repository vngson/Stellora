package com.faedra.stellora

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.ui.res.painterResource
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.withLock
import org.json.JSONObject
import java.text.DateFormat
import java.util.Date

class MainActivity : ComponentActivity() {
 override fun onCreate(savedInstanceState: Bundle?) {
  super.onCreate(savedInstanceState); SyncWorker.schedule(this)
  setContent { MaterialTheme(colorScheme = lightColorScheme(primary = Color(0xffa32c24), background = Color(0xfff7f2e9), surface = Color(0xfffffdf8), onBackground = Color(0xff342923))) { App() } }
 }
 @Composable private fun App() {
  val store = remember { Store(this) }; val api = remember { Api(this) }; val scope = rememberCoroutineScope()
  var logged by remember { mutableStateOf(store.session() != null) }; var profile by remember { mutableStateOf<JSONObject?>(null) }
  var email by remember { mutableStateOf("") }; var pass by remember { mutableStateOf("") }; var confirm by remember { mutableStateOf("") }
  var label by remember { mutableStateOf(Build.MODEL) }; var busy by remember { mutableStateOf(false) }; var error by remember { mutableStateOf("") }
  var status by remember { mutableStateOf(store.status) }; var pending by remember { mutableIntStateOf(0) }; var position by remember { mutableStateOf(store.lastPosition) }
  var enabled by remember { mutableStateOf(store.enabled) }; var interval by remember { mutableStateOf(store.interval.toString()) }; var distance by remember { mutableStateOf(store.distance.toString()) }; var high by remember { mutableStateOf(store.highAccuracy) }
  var consent by remember { mutableStateOf(false) }; var changePassword by remember { mutableStateOf(false) }; var showPass by remember { mutableStateOf(false) }
  fun work(block: suspend () -> Unit) { scope.launch { busy = true; error = ""; try { withContext(Dispatchers.IO) { block() } } catch (e: Exception) { error = e.message ?: "Không thực hiện được thao tác." } finally { busy = false } } }
  fun start() {
   if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) { error = "Hãy cho phép vị trí chính xác để bắt đầu."; return }
   val i = interval.toIntOrNull(); val d = distance.toIntOrNull()
   if (i == null || i !in 1..60 || d == null || d !in 0..1000) { error = "Chu kỳ cần từ 1–60 phút, khoảng cách từ 0–1000m."; return }
   store.interval = i; store.distance = d; store.highAccuracy = high
   work {
    if (store.stopPending && store.device.isNotBlank()) { api.sharing(false); store.stopPending = false }
    if (store.device.isBlank()) api.register(label.ifBlank { Build.MODEL })
    val remote = api.device(); if (!remote.isNull("revoked_at")) throw AccessDenied("Thiết bị đã bị thu hồi. Đăng xuất rồi đăng nhập để đăng ký lại.")
    store.enabled = true
    withContext(Dispatchers.Main) { ContextCompat.startForegroundService(this@MainActivity, Intent(this@MainActivity, TrackingService::class.java)); enabled = true }
   }
  }
  val permissions = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result -> if (result[Manifest.permission.ACCESS_FINE_LOCATION] == true) start() else { error = "Chưa được cấp quyền vị trí chính xác." } }
  LaunchedEffect(logged) {
   if (logged) {
    try { profile = withContext(Dispatchers.IO) { api.profile() } } catch (e: Exception) { error = e.message ?: "Không tải được tài khoản." }
    while (isActive) { status = store.status; enabled = store.enabled; position = store.lastPosition; pending = withContext(Dispatchers.IO) { Queue.get(this@MainActivity).points().count() }; delay(2000) }
   }
  }
  Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).verticalScroll(rememberScrollState()).padding(24.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
   Image(painterResource(R.drawable.brand), contentDescription = "Logo Stellora", modifier = Modifier.size(64.dp))
   Text("Stellora", fontSize = 38.sp, fontFamily = FontFamily.Serif, color = MaterialTheme.colorScheme.primary)
   Text("Kết nối gia đình", color = Color(0xff81766c))
   if (!logged) {
    Text("Chào mừng trở lại", fontSize = 24.sp, fontFamily = FontFamily.Serif)
    Text("Đăng nhập bằng tài khoản do quản trị viên cấp.")
    OutlinedTextField(email, { email = it }, label = { Text("Email") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth())
    OutlinedTextField(pass, { pass = it }, label = { Text("Mật khẩu") }, singleLine = true, visualTransformation = if (showPass) VisualTransformation.None else PasswordVisualTransformation(), trailingIcon = { TextButton(onClick = { showPass = !showPass }) { Text(if (showPass) "Ẩn" else "Hiện") } }, modifier = Modifier.fillMaxWidth())
    Button(onClick = { work { api.login(email, pass); val p = api.profile(); if (p.optString("status") != "active") { api.logout(); throw AccessDenied("Tài khoản đã bị khóa.") }; withContext(Dispatchers.Main) { pass = ""; profile = p; logged = true } } }, enabled = !busy && email.isNotBlank() && pass.isNotBlank()) { Text("Đăng nhập") }
   } else if (profile?.optBoolean("must_change_password") == true || changePassword) {
    Text("Đổi mật khẩu tạm thời", fontSize = 24.sp, fontFamily = FontFamily.Serif)
    OutlinedTextField(pass, { pass = it }, label = { Text("Mật khẩu mới (ít nhất 12 ký tự)") }, visualTransformation = PasswordVisualTransformation())
    OutlinedTextField(confirm, { confirm = it }, label = { Text("Nhập lại mật khẩu") }, visualTransformation = PasswordVisualTransformation())
    Button(onClick = { if (pass.length < 12 || pass != confirm) error = "Mật khẩu cần ít nhất 12 ký tự và phải khớp." else work { api.changePassword(pass); val p = api.profile(); withContext(Dispatchers.Main) { profile = p; pass = ""; confirm = ""; changePassword = false } } }, enabled = !busy) { Text("Lưu mật khẩu mới") }
   } else {
    Text(profile?.optString("name") ?: "Tài khoản Stellora", fontSize = 24.sp, fontFamily = FontFamily.Serif)
    Text(status)
    Text("Vị trí mới nhất: $position")
    Text("Đang chờ đồng bộ: $pending điểm")
    Text("Đồng bộ gần nhất: " + if (store.lastSync == 0L) "Chưa có" else DateFormat.getDateTimeInstance().format(Date(store.lastSync)))
    OutlinedTextField(label, { label = it.take(80) }, enabled = !enabled, label = { Text("Tên thiết bị") }, modifier = Modifier.fillMaxWidth())
    OutlinedTextField(interval, { interval = it }, enabled = !enabled, label = { Text("Chu kỳ lấy vị trí (phút)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
    OutlinedTextField(distance, { distance = it }, enabled = !enabled, label = { Text("Khoảng cách tối thiểu (m)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
    Row { Text("Ưu tiên độ chính xác cao", Modifier.weight(1f)); Switch(high, { high = it }, enabled = !enabled) }
    Text("Chia sẻ sẽ lấy vị trí kể cả khi khóa màn hình, lưu offline khi mất mạng, và đồng bộ lên tài khoản của bạn. Lịch sử lưu 90 ngày. Bạn có thể dừng bất kỳ lúc nào. Quyền xem của gia đình được bật riêng trên web.")
    Row { Checkbox(consent, { consent = it }, enabled = !enabled); Text("Tôi đồng ý thu thập và chia sẻ vị trí thiết bị này.") }
    Button(onClick = {
     if (enabled) { store.enabled = false; store.stopPending = true; startService(Intent(this@MainActivity, TrackingService::class.java).setAction("STOP")); enabled = false; store.status = "Đã dừng thu thập vị trí" }
     else {
      val permissionsToRequest = mutableListOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
      if (Build.VERSION.SDK_INT >= 33) permissionsToRequest.add(Manifest.permission.POST_NOTIFICATIONS)
      permissions.launch(permissionsToRequest.toTypedArray())
     }
    }, enabled = !busy && (enabled || consent)) { Text(if (enabled) "Dừng chia sẻ" else "Bắt đầu chia sẻ") }
    TextButton(onClick = { changePassword = true }) { Text("Đổi mật khẩu") }
    Text("Chu kỳ là mục tiêu; Android và chế độ tiết kiệm pin có thể làm chậm cập nhật. Ứng dụng không tự chạy lại sau Force Stop hoặc khởi động máy.")
   }
   if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error)
   if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
   if (logged) TextButton(onClick = { work {
    store.enabled = false; stopService(Intent(this@MainActivity, TrackingService::class.java))
    if (store.device.isNotBlank()) { try { api.sharing(false) } catch (_: Exception) { throw java.io.IOException("Đã dừng thu thập. Cần mạng để thu hồi chia sẻ trước khi đăng xuất.") } }
    Queue.syncLock.withLock { Queue.get(this@MainActivity).points().clear() }; api.logout(); store.device = ""; store.stopPending = false
    withContext(Dispatchers.Main) { logged = false; profile = null; consent = false }
   } }, enabled = !busy) { Text("Đăng xuất") }
  }
 }
}
