package app.cache.sharein

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Parcelable
import android.view.WindowManager
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.common.LifecycleState
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import java.lang.ref.WeakReference
import java.util.UUID

private const val TOKEN = "share"

/**
 * The share window: a second React surface ("share") on the app's one ReactHost, so it writes
 * through the same JS state as the app. Exported, so the intent is untrusted: only the text
 * extras and, for images, the listed content:// addresses of ACTION_SEND(_MULTIPLE) are read;
 * nothing in it is opened as an intent, started or forwarded.
 */
class ShareActivity : ReactActivity() {
  override fun getMainComponentName(): String = "share"

  // one ReactHost for both windows, and Recents resumes the new one before pausing the old: React asserts on that
  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {
      override fun onResume() {
        if (reactHost?.lifecycleState == LifecycleState.RESUMED) reactHost?.onHostPause()
        super.onResume()
      }

      override fun onPause() {
        val current = reactHost?.currentReactContext?.currentActivity
        // no window known yet: pause without naming one, so it cannot be the wrong one
        if (current == null) reactHost?.onHostPause() else if (current === plainActivity) super.onPause()
      }
    }

  // the same after Android builds this window again, when it delivers the first share again
  private var token = ""

  override fun onCreate(savedInstanceState: Bundle?) {
    val kept = savedInstanceState?.getString(TOKEN)
    token = kept ?: UUID.randomUUID().toString()
    ShareInbox.window = WeakReference(this)
    // the share is waiting before the surface that takes it starts
    val accepted = accept(intent, if (kept == null) "launch" else "replay")
    // React hears of a theme change only from windows open at the time: the phone may have turned dark since
    reactHost?.onConfigurationChanged(this)
    super.onCreate(null)
    // Recents shows no picture of what is on the card; before Android 13 only a secure window can
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) setRecentsScreenshotEnabled(false)
    else window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    if (!accepted) finish()
  }

  override fun onResume() {
    super.onResume()
    ShareInbox.onFront?.invoke(true)
  }

  override fun onPause() {
    ShareInbox.onFront?.invoke(false)
    super.onPause()
  }

  override fun onSaveInstanceState(outState: Bundle) {
    super.onSaveInstanceState(outState)
    outState.putString(TOKEN, token)
  }

  // not forwarded to React: another app's intent stays here
  override fun onNewIntent(intent: Intent) {
    if (!accept(intent, "new")) return
    ShareInbox.onShare?.invoke()
  }

  private fun accept(intent: Intent?, from: String): Boolean {
    val action = intent?.action
    val type = intent?.type ?: return false
    val images = type.startsWith("image/") &&
      (action == Intent.ACTION_SEND || action == Intent.ACTION_SEND_MULTIPLE)
    if (!images && !(type == "text/plain" && action == Intent.ACTION_SEND)) return false
    // a hostile Parcelable in the extras throws on the first read
    val payload = runCatching {
      var text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString() ?: ""
      var subject = intent.getCharSequenceExtra(Intent.EXTRA_SUBJECT)?.toString() ?: ""
      var uris = emptyList<String>()
      var refused = false
      if (images) {
        @Suppress("DEPRECATION")
        val listed: List<Any?> =
          if (action == Intent.ACTION_SEND) listOf(intent.getParcelableExtra<Parcelable>(Intent.EXTRA_STREAM))
          else intent.getParcelableArrayListExtra<Parcelable>(Intent.EXTRA_STREAM) ?: emptyList<Any?>()
        uris = listed.filterIsInstance<Uri>().filter { mayRead(this, it) }.map { it.toString() }
        refused = uris.size < listed.size || uris.isEmpty()
      } else if (text.isBlank() && intent.hasExtra(Intent.EXTRA_STREAM)) {
        // a file under a text type: there is nothing here Cache can take
        subject = ""
        refused = true
      }
      mapOf(
        "text" to text, "subject" to subject, "uris" to uris, "refused" to refused,
        "token" to token, "from" to from
      )
    }.getOrNull() ?: return false
    ShareInbox.payload = payload
    ShareInbox.accepted += 1
    return true
  }

  // Back is this window's alone: React's Back would reach the app's screens behind it
  @Deprecated("Deprecated in Java")
  override fun onBackPressed() {
    ShareInbox.onBack?.invoke() ?: finish()
  }
}
