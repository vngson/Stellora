package com.faedra.stellora

import android.content.Context
import androidx.work.*
import kotlinx.coroutines.sync.withLock
import java.util.concurrent.TimeUnit

class SyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
 override suspend fun doWork(): Result = try {
  synchronize(applicationContext); Result.success()
 } catch (e: AccessDenied) {
  Store(applicationContext).apply { enabled = false; status = e.message ?: "Vui lòng đăng nhập lại." }
  applicationContext.stopService(android.content.Intent(applicationContext, TrackingService::class.java))
  Queue.syncLock.withLock { Queue.get(applicationContext).points().clear() }; Result.success()
 } catch (_: Exception) { Result.retry() }
 companion object {
  fun schedule(context: Context) {
   val constraints = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
   val task = PeriodicWorkRequestBuilder<SyncWorker>(15, TimeUnit.MINUTES).setConstraints(constraints).setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS).build()
   WorkManager.getInstance(context).enqueueUniquePeriodicWork("stellora-sync", ExistingPeriodicWorkPolicy.KEEP, task)
  }
 }
}
