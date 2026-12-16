package app.cache.pasteimage

import android.content.Context
import android.net.Uri
import android.webkit.MimeTypeMap
import java.io.File
import java.io.IOException
import java.util.UUID

private const val MAX_BYTES = 25L * 1024 * 1024

class CopiedImage(val uri: String, val mimeType: String, val size: Long)

class ImageTooLarge : IOException("image over $MAX_BYTES bytes")

/** Copies a shared image into the app cache while the temporary read grant still holds. */
fun copyToCache(context: Context, source: Uri): CopiedImage {
  val mimeType = context.contentResolver.getType(source) ?: throw IOException("no type")
  val extension = MimeTypeMap.getSingleton().getExtensionFromMimeType(mimeType) ?: "img"
  val directory = File(context.cacheDir, "pasted-images").apply { mkdirs() }
  val target = File(directory, "${UUID.randomUUID()}.$extension")
  var size = 0L
  var complete = false
  try {
    val input = context.contentResolver.openInputStream(source) ?: throw IOException("no stream")
    input.use {
      target.outputStream().use { output ->
        val buffer = ByteArray(64 * 1024)
        while (true) {
          val read = input.read(buffer)
          if (read < 0) break
          size += read
          if (size > MAX_BYTES) throw ImageTooLarge()
          output.write(buffer, 0, read)
        }
      }
    }
    complete = true
  } finally {
    if (!complete) target.delete()
  }
  return CopiedImage(Uri.fromFile(target).toString(), mimeType, size)
}
