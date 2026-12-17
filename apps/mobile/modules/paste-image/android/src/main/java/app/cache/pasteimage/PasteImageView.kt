package app.cache.pasteimage

import android.content.Context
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
import java.util.concurrent.Executors

private const val TAG = "PasteImage"
private val IMAGE_TYPES = arrayOf("image/*")
private val copier = Executors.newSingleThreadExecutor()

/** Wraps a TextInput (its direct child) and reports images pasted or sent by the keyboard. */
class PasteImageView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onImage by EventDispatcher()
  private val onImageError by EventDispatcher()

  private val listener = OnReceiveContentListener { _, payload ->
    val resolver = context.contentResolver
    val split = payload.partition { item ->
      item.uri?.let { resolver.getType(it)?.startsWith("image/") } == true
    }
    split.first?.let { receive(it) }
    // What is left (text) goes on to the input's default paste.
    split.second
  }

  private fun receive(images: ContentInfoCompat) {
    copier.execute {
      // `images` stays referenced until the copies end: it holds the keyboard's read grant.
      for (index in 0 until images.clip.itemCount) {
        val uri = images.clip.getItemAt(index).uri ?: continue
        try {
          val image = copyToCache(context, uri)
          Log.i(TAG, "image ${image.mimeType} ${image.size} bytes ${image.uri}")
          post {
            onImage(mapOf("uri" to image.uri, "mimeType" to image.mimeType, "size" to image.size))
          }
        } catch (error: Exception) {
          val reason = if (error is ImageTooLarge) "too-large" else "unreadable"
          Log.w(TAG, "image rejected: $reason", error)
          post { onImageError(mapOf("reason" to reason)) }
        }
      }
    }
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
