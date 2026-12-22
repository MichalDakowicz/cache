package app.cache.sharein

import java.lang.ref.WeakReference

/** What passes between the share window and JS. Memory only: what is shared is never logged. */
internal object ShareInbox {
  var window = WeakReference<ShareActivity>(null)
  @Volatile var payload: Map<String, Any>? = null
  /** How many shares the window took in: a close asked for before the last one is void. */
  @Volatile var accepted = 0
  var onShare: (() -> Unit)? = null
  var onBack: (() -> Unit)? = null
  /** This window, and no other of the app, came to the front or left it. */
  var onFront: ((Boolean) -> Unit)? = null

  fun take(): Map<String, Any>? = payload.also { payload = null }
}
