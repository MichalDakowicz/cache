package app.cache.sharein

import java.lang.ref.WeakReference

/** What passes between the share window and JS. Memory only: shared text is never stored or logged. */
internal object ShareInbox {
  var window = WeakReference<ShareActivity>(null)
  var payload: Map<String, String>? = null
  var onShare: (() -> Unit)? = null
  var onBack: (() -> Unit)? = null

  fun take(): Map<String, String>? = payload.also { payload = null }
}
