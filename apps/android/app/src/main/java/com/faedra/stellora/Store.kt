package com.faedra.stellora

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class Store(context: Context) {
 private val prefs = context.getSharedPreferences("stellora", Context.MODE_PRIVATE)
 private fun key(): SecretKey {
  val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
  (ks.getKey("stellora-session", null) as? SecretKey)?.let { return it }
  return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
   init(KeyGenParameterSpec.Builder("stellora-session", KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
  }.generateKey()
 }
 @Synchronized fun session(): JSONObject? = try {
  prefs.getString("session", null)?.let {
   val bytes = Base64.decode(it, Base64.NO_WRAP)
   val cipher = Cipher.getInstance("AES/GCM/NoPadding")
   cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes.copyOfRange(0, 12)))
   JSONObject(String(cipher.doFinal(bytes.copyOfRange(12, bytes.size)), Charsets.UTF_8))
  }
 } catch (_: Exception) { clear(); null }
 @Synchronized fun saveSession(value: JSONObject) {
  val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }
  prefs.edit().putString("session", Base64.encodeToString(cipher.iv + cipher.doFinal(value.toString().toByteArray(Charsets.UTF_8)), Base64.NO_WRAP)).commit()
 }
 fun clear() { prefs.edit().remove("session").putBoolean("enabled", false).commit() }
 var device: String
  get() = prefs.getString("device", "")!!
  set(v) { prefs.edit().putString("device", v).commit() }
 var enabled: Boolean
  get() = prefs.getBoolean("enabled", false)
  set(v) { prefs.edit().putBoolean("enabled", v).commit() }
 var interval: Int
  get() = prefs.getInt("interval", 5)
  set(v) { prefs.edit().putInt("interval", v.coerceIn(1, 60)).apply() }
 var distance: Int
  get() = prefs.getInt("distance", 10)
  set(v) { prefs.edit().putInt("distance", v.coerceIn(0, 1000)).apply() }
 var highAccuracy: Boolean
  get() = prefs.getBoolean("highAccuracy", true)
  set(v) { prefs.edit().putBoolean("highAccuracy", v).apply() }
 var status: String
  get() = prefs.getString("status", "Chưa bật chia sẻ")!!
  set(v) { prefs.edit().putString("status", v).apply() }
 var lastSync: Long
  get() = prefs.getLong("lastSync", 0)
  set(v) { prefs.edit().putLong("lastSync", v).apply() }
 var lastPosition: String
  get() = prefs.getString("lastPosition", "Chưa có")!!
  set(v) { prefs.edit().putString("lastPosition", v).apply() }
 var stopPending: Boolean
  get() = prefs.getBoolean("stopPending", false)
  set(v) { prefs.edit().putBoolean("stopPending", v).commit() }
}
