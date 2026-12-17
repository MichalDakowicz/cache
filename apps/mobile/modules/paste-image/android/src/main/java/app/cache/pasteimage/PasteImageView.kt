package app.cache.pasteimage

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.View
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import androidx.core.view.ContentInfoCompat
import androidx.core.view.OnReceiveContentListener
import androidx.core.view.ViewCompat
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.io.File
import java.util.Collections
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/** Pictures copied at once (one running, the rest queued); more in one paste are refused. */
private const val MAX_PENDING = 4
private const val TAG = "PasteImage"
private val IMAGE_TYPES = arrayOf("image/*")
private val copier = Executors.newSingleThreadExecutor()

/** Wraps a TextInput (its direct child) and reports images pasted or sent by the keyboard. */
class PasteImageView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onImage by EventDispatcher()
  private val onImageError by EventDispatcher()

  private val main = Handler(Looper.getMainLooper())
  private val waiting = AtomicInteger(0)
  /** Copies made but not yet reported to JS; they are deleted if the view goes first. */
  private val undelivered = Collections.synchronizedSet(mutableSetOf<File>())
  @Volatile private var closed = false

  // Nothing here touches a content provider: whether a shared item is an image is only known once
  // the copier has asked its provider off the UI thread, so every item with a uri goes there.
  private val listener = OnReceiveContentListener { _, payload ->
    val split = payload.partition { item -> item.uri != null }
    split.first?.let { receive(it) }
    // What is left (text) goes on to the input's default paste.
    split.second
  }

  private fun fail(reason: String) = main.post { if (!closed) onImageError(mapOf("reason" to reason)) }

  private fun receive(images: ContentInfoCompat) {
    for (index in 0 until images.clip.itemCount) {
      val uri = images.clip.getItemAt(index).uri ?: continue
      if (waiting.incrementAndGet() > MAX_PENDING) {
        waiting.decrementAndGet()
        Log.w(TAG, "image rejected: queue full")
        fail("unreadable")
        continue
      }
      copier.execute {
        // `images` stays referenced until the copies end: it holds the keyboard's read grant.
        try {
          if (closed) return@execute
          val image = copyToCache(context, uri)
          val file = File(requireNotNull(Uri.parse(image.uri).path))
          undelivered.add(file)
          Log.i(TAG, "image ${image.mimeType} ${image.size} bytes ${image.uri}")
          main.post {
            // a delivery that finds the view gone, or another one's already cleaned up, deletes its file
            if (closed || !undelivered.remove(file)) {
              file.delete()
              return@post
            }
            onImage(mapOf("uri" to image.uri, "mimeType" to image.mimeType, "size" to image.size))
          }
        } catch (error: Exception) {
          val reason = if (error is ImageTooLarge) "too-large" else "unreadable"
          Log.w(TAG, "image rejected: $reason", error)
          fail(reason)
        } finally {
          waiting.decrementAndGet()
        }
      }
    }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    closed = false
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    closed = true
    synchronized(undelivered) { undelivered.forEach { it.delete() }; undelivered.clear() }
  }

  // React Native sizes and places the child from Yoga; LinearLayout must neither measure nor move it.
  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) =
    setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), MeasureSpec.getSize(heightMeasureSpec))

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) = Unit

  override fun onViewAdded(child: View) {
    super.onViewAdded(child)
    if (child !is EditText) return
    ViewCompat.setOnReceiveContentListener(child, IMAGE_TYPES, listener)
    // A keyboard already connected read the old (empty) list of accepted types.
    if (child.hasFocus()) {
      context.getSystemService(InputMethodManager::class.java)?.restartInput(child)
    }
    Log.i(TAG, "listener attached")
  }

  override fun onViewRemoved(child: View) {
    super.onViewRemoved(child)
    if (child !is EditText) return
    // Fabric may recycle the input elsewhere.
    ViewCompat.setOnReceiveContentListener(child, null, null)
    Log.i(TAG, "listener removed")
  }
}
