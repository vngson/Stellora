package com.faedra.stellora

import android.content.Context
import androidx.room.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONArray
import org.json.JSONObject

@Entity(tableName = "pending_locations")
data class PendingPoint(@PrimaryKey val id: String, val userId: String, val payload: String, val recordedAt: Long)
@Dao interface PointDao {
 @Insert(onConflict = OnConflictStrategy.IGNORE) suspend fun add(point: PendingPoint)
 @Query("SELECT * FROM pending_locations WHERE userId=:user ORDER BY rowid LIMIT 250") suspend fun batch(user: String): List<PendingPoint>
 @Query("DELETE FROM pending_locations WHERE id IN (:ids)") suspend fun remove(ids: List<String>)
 @Query("DELETE FROM pending_locations WHERE recordedAt < :before") suspend fun expire(before: Long)
 @Query("DELETE FROM pending_locations") suspend fun clear()
 @Query("SELECT COUNT(*) FROM pending_locations") suspend fun count(): Int
}
@Database(entities = [PendingPoint::class], version = 1, exportSchema = false)
abstract class Queue : RoomDatabase() {
 abstract fun points(): PointDao
 companion object {
  @Volatile private var db: Queue? = null
  fun get(context: Context): Queue = db ?: synchronized(this) { db ?: Room.databaseBuilder(context.applicationContext, Queue::class.java, "stellora-queue").build().also { db = it } }
  val syncLock = Mutex()
 }
}
suspend fun synchronize(context: Context) = Queue.syncLock.withLock {
 val store = Store(context); val api = Api(context); val dao = Queue.get(context).points()
 if (store.stopPending && store.device.isNotBlank()) { api.sharing(false); store.stopPending = false }
 if (!store.enabled) return@withLock
 val profile = api.profile()
 if (profile.optString("status") != "active" || profile.optBoolean("must_change_password")) throw AccessDenied("Tài khoản bị khóa hoặc cần đổi mật khẩu.")
 val device = api.device()
 if (!device.isNull("revoked_at") || !device.optBoolean("sharing")) throw AccessDenied("Thiết bị đã bị thu hồi hoặc dừng chia sẻ.")
 dao.expire(System.currentTimeMillis() - 90L * 86400000)
 val user = profile.getString("id")
 repeat(8) {
  val batch = dao.batch(user)
  if (batch.isEmpty()) return@withLock
  val points = JSONArray(); batch.forEach { points.put(JSONObject(it.payload)) }
  api.rpc("upload_locations", JSONObject().put("points", points))
  dao.remove(batch.map { it.id }); store.lastSync = System.currentTimeMillis()
 }
}
