package app.cache.sharein

import java.lang.ref.WeakReference

/** What passes between the share window and JS. Memory only: what is shared is never logged. */
internal object ShareInbox {
  var window = WeakReference<ShareActivity>(null)
  var payload: Map<String, Any>? = null
  var onShare: (() -> Unit)? = null
  var onBack: (() -> Unit)? = null

  fun take(): Map<String, Any>? = payload.also { payload = null }
}
