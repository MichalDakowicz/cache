package app.cache.sharein

import android.content.Intent
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import java.lang.ref.WeakReference

/**
 * The share window: a second React surface ("share") on the app's one ReactHost, so it writes
 * through the same JS state as the app. Exported, so the intent is untrusted: only the two text
 * extras of ACTION_SEND text/plain are read; nothing in it is opened, started or forwarded.
 */
class ShareActivity : ReactActivity() {
  override fun getMainComponentName(): String = "share"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
    ShareInbox.window = WeakReference(this)
    if (!accept(intent)) finish()
  }

  // not forwarded to React: another app's intent stays here
  override fun onNewIntent(intent: Intent) {
    if (!accept(intent)) return
    ShareInbox.onShare?.invoke()
  }

  private fun accept(intent: Intent?): Boolean {
    if (intent?.action != Intent.ACTION_SEND || intent.type != "text/plain") return false
    // a hostile Parcelable in the extras throws on the first read
    val payload = runCatching {
      mapOf(
        "text" to (intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString() ?: ""),
        "subject" to (intent.getCharSequenceExtra(Intent.EXTRA_SUBJECT)?.toString() ?: "")
      )
    }.getOrNull() ?: return false
    ShareInbox.payload = payload
    return true
  }

  // Back is this window's alone: React's Back would reach the app's screens behind it
  @Deprecated("Deprecated in Java")
  override fun onBackPressed() {
    ShareInbox.onBack?.invoke() ?: finish()
  }
}
