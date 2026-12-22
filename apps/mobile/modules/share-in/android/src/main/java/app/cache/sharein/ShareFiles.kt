package app.cache.sharein

import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.CancellationSignal
import android.provider.OpenableColumns
import java.io.File
import java.io.InputStream
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

private var own: Set<String>? = null

/** Every provider of the merged manifest, looked up once: it cannot change while the app runs. */
private fun ownAuthorities(context: Context): Set<String> =
  own ?: (context.packageManager
    .getPackageInfo(context.packageName, PackageManager.GET_PROVIDERS)
    .providers
    ?.flatMap { it.authority?.split(';') ?: emptyList() }
    ?.toSet() ?: emptySet())
    .also { own = it }

/** Stops a copy whose sender never answers. */
private val watchdog = Executors.newSingleThreadScheduledExecutor()

internal fun mayRead(context: Context, uri: Uri): Boolean =
  acceptableShare(uri.scheme, uri.authority, context.packageName, ownAuthorities(context))

private fun nameOf(context: Context, uri: Uri): String? =
  runCatching {
    context.contentResolver
      .query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
      ?.use { if (it.moveToFirst()) it.getString(0)?.take(255) else null }
  }.getOrNull()

/**
 * A shared picture as a file of our own, since the right to read it ends with the share window.
 * Stops reading past `max` bytes ("tooBig"); null when it cannot be read, or not within `timeout`
 * ms: the open is cancelled and the stream closed, which frees a thread blocked on it.
 */
internal fun copyShared(context: Context, address: String, max: Long, timeout: Long): Map<String, Any?>? {
  val dir = File(context.cacheDir, "share-in").apply { mkdirs() }
  val out = File(dir, UUID.randomUUID().toString())
  var size = 0L
  var kept = false
  val cancel = CancellationSignal()
  val open = AtomicReference<InputStream?>()
  val timer = watchdog.schedule({
    runCatching { cancel.cancel() }
    runCatching { open.get()?.close() }
  }, timeout, TimeUnit.MILLISECONDS)
  return try {
    val uri = Uri.parse(address)
    if (!mayRead(context, uri)) return null
    val input = context.contentResolver.openAssetFileDescriptor(uri, "r", cancel)?.createInputStream()
      ?: return null
    open.set(input)
    // the watchdog may have run while this opened
    if (cancel.isCanceled) input.close()
    input.use {
      out.outputStream().use { file ->
        val buffer = ByteArray(64 * 1024)
        while (true) {
          val read = it.read(buffer)
          if (read < 0) break
          size += read
          if (size > max) return mapOf("tooBig" to true)
          file.write(buffer, 0, read)
        }
      }
    }
    kept = true
    mapOf("uri" to Uri.fromFile(out).toString(), "size" to size, "name" to nameOf(context, uri))
  } catch (e: Exception) {
    // never logged: the message would hold the address
    null
  } finally {
    timer.cancel(false)
    if (!kept) out.delete()
  }
}
