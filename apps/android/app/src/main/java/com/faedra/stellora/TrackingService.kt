package com.faedra.stellora

import android.Manifest
import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.location.Geocoder
import android.location.Location
import android.os.*
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.google.android.gms.location.*
import kotlinx.coroutines.*
import org.json.JSONObject
import java.time.Instant
import java.util.UUID

class TrackingService : Service() {
 private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
 private lateinit var store: Store
 private val fused by lazy { LocationServices.getFusedLocationProviderClient(this) }
 private var last: Location? = null
 private var lastHeartbeat = 0L
 private var loop: Job? = null
 private val callback = object : LocationCallback() {
  override fun onLocationResult(result: LocationResult) { result.lastLocation?.let { point -> scope.launch { record(point) } } }
 }
 override fun onBind(intent: Intent?): IBinder? = null
 override fun onCreate() {
  super.onCreate(); store = Store(this)
  getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("sharing", "Chia sẻ vị trí", NotificationManager.IMPORTANCE_LOW))
 }
 private fun notification(text: String): Notification {
  val stop = PendingIntent.getService(this, 2, Intent(this, TrackingService::class.java).setAction("STOP"), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  val open = PendingIntent.getActivity(this, 1, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
  return NotificationCompat.Builder(this, "sharing").setSmallIcon(com.faedra.stellora.R.drawable.ic_location).setContentTitle("Stellora đang chia sẻ vị trí").setContentText(text).setContentIntent(open).setOngoing(true).addAction(0, "Dừng chia sẻ", stop).build()
 }
 override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
  if (intent?.action == "STOP") { stopSharing(); return START_NOT_STICKY }
  if (!store.enabled) { stopSelf(); return START_NOT_STICKY }
  try { startForeground(71, notification("Bạn có thể dừng chia sẻ bất kỳ lúc nào.")) } catch (_: SecurityException) { store.enabled = false; store.status = "Cần cấp quyền vị trí để chia sẻ."; stopSelf(); return START_NOT_STICKY }
  if (loop?.isActive == true) return START_NOT_STICKY
  loop = scope.launch {
   try {
    if (ContextCompat.checkSelfPermission(this@TrackingService, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) throw AccessDenied("Cần quyền vị trí chính xác.")
    val api = Api(this@TrackingService)
    api.sharing(true)
    val request = LocationRequest.Builder(if (store.highAccuracy) Priority.PRIORITY_HIGH_ACCURACY else Priority.PRIORITY_BALANCED_POWER_ACCURACY, store.interval * 60000L).setMinUpdateIntervalMillis(30000).setWaitForAccurateLocation(false).build()
    fused.requestLocationUpdates(request, callback, Looper.getMainLooper())
    while (isActive && store.enabled) {
     try {
      val p = api.profile(); val d = api.device()
      if (p.optString("status") != "active" || p.optBoolean("must_change_password") || !d.isNull("revoked_at") || !d.optBoolean("sharing")) throw AccessDenied("Tài khoản hoặc thiết bị đã dừng chia sẻ.")
      synchronize(this@TrackingService)
      if (System.currentTimeMillis() - lastHeartbeat >= 1800000L) {
       api.rpc("device_action", JSONObject().put("operation", "heartbeat").put("did", store.device).put("battery", battery()))
       lastHeartbeat = System.currentTimeMillis()
      }
      store.status = if (getSystemService(android.location.LocationManager::class.java).isProviderEnabled(android.location.LocationManager.GPS_PROVIDER)) "Đang chia sẻ vị trí" else "GPS đang tắt. Hãy bật vị trí trên điện thoại."
     } catch (e: AccessDenied) { store.status = e.message ?: "Đã dừng chia sẻ"; stopSharing(); break }
     catch (_: Exception) { store.status = "Chưa có mạng. Đang lưu vị trí offline." }
     delay(60000)
    }
   } catch (e: Exception) { store.status = if (e is AccessDenied) e.message!! else "Không khởi động được chia sẻ. Kiểm tra mạng, GPS và quyền vị trí."; store.enabled = false; stopSelf() }
  }
  return START_NOT_STICKY
 }
 private fun battery(): Int = getSystemService(BatteryManager::class.java).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY).coerceIn(0, 100)
 private suspend fun record(point: Location) {
  if (!store.enabled) return
  if (!point.hasAccuracy() || !point.accuracy.isFinite() || point.accuracy > 100 || point.time < System.currentTimeMillis() - 600000L) return
  if (!acceptPoint(last?.distanceTo(point), point.accuracy, store.distance)) return
  val user = store.session()?.getJSONObject("user")?.getString("id") ?: return
  val id = UUID.randomUUID().toString()
  val payload = JSONObject().put("id", id).put("device_id", store.device).put("latitude", point.latitude).put("longitude", point.longitude).put("accuracy", point.accuracy).put("battery_level", battery()).put("recorded_at", Instant.ofEpochMilli(point.time).toString())
  @Suppress("DEPRECATION")
  val address = runCatching { if (Geocoder.isPresent()) Geocoder(this, java.util.Locale("vi", "VN")).getFromLocation(point.latitude, point.longitude, 1)?.firstOrNull()?.getAddressLine(0) else null }.getOrNull()
  address?.let { payload.put("address", it.take(500)) }
  if (point.hasSpeed()) payload.put("speed", point.speed.coerceAtLeast(0f)); if (point.hasAltitude()) payload.put("altitude", point.altitude)
  Queue.syncLock.withLockCompat {
   if (!store.enabled) return@withLockCompat
   Queue.get(this).points().add(PendingPoint(id, user, payload.toString(), point.time))
  }
  last = point; store.lastPosition = "${point.latitude}, ${point.longitude} · GPS ±${point.accuracy.toInt()}m · ${Instant.ofEpochMilli(point.time)}"
  try { synchronize(this) } catch (e: AccessDenied) { store.status = e.message ?: "Không có quyền chia sẻ"; stopSharing() } catch (_: Exception) { store.status = "Đã lưu offline, chờ đồng bộ." }
 }
 private fun stopSharing() {
  store.enabled = false; store.stopPending = true
  fused.removeLocationUpdates(callback)
  scope.launch {
   Queue.syncLock.withLockCompat { Queue.get(this@TrackingService).points().clear() }
   runCatching { Api(this@TrackingService).sharing(false); store.stopPending = false }
   stopForeground(STOP_FOREGROUND_REMOVE); stopSelf()
  }
 }
 override fun onDestroy() { fused.removeLocationUpdates(callback); scope.cancel(); super.onDestroy() }
}
private suspend fun <T> kotlinx.coroutines.sync.Mutex.withLockCompat(block: suspend () -> T): T { lock(); return try { block() } finally { unlock() } }
