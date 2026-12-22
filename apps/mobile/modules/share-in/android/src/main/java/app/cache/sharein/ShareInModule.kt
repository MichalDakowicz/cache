package app.cache.sharein

import android.content.Context
import android.content.Intent
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Runs `first` and ends the share window, on the main thread. A share that is waiting to be taken,
 * or that came after this was asked for (JS may have taken it since), keeps the window.
 */
private fun endWindow(first: (Context) -> Unit) {
  val asked = ShareInbox.accepted
  val waiting = ShareInbox.payload != null
  val window = ShareInbox.window.get() ?: return
  window.runOnUiThread {
    try {
      first(window.applicationContext)
    } finally {
      if (!waiting && ShareInbox.accepted == asked) window.finish()
    }
  }
}

class ShareInModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ShareIn")
    Events("onShare", "onBack", "onFront")

    OnStartObserving("onShare") { ShareInbox.onShare = { sendEvent("onShare") } }
    OnStopObserving("onShare") { ShareInbox.onShare = null }
    OnStartObserving("onBack") { ShareInbox.onBack = { sendEvent("onBack") } }
    OnStopObserving("onBack") { ShareInbox.onBack = null }
    OnStartObserving("onFront") {
      ShareInbox.onFront = { sendEvent("onFront", mapOf("front" to it)) }
    }
    OnStopObserving("onFront") { ShareInbox.onFront = null }

    Function("take") { ShareInbox.take() }

    // on its own threads: a slow sender must not hold the queue every module shares
    AsyncFunction("copy") Coroutine { address: String, max: Double, timeout: Double ->
      val context = appContext.reactContext?.applicationContext ?: return@Coroutine null
      withContext(Dispatchers.IO) { copyShared(context, address, max.toLong(), timeout.toLong()) }
    }

    // the toast is Android's to show: this window ends at once, so the sending app takes touches
    Function("closeWithToast") { text: String, look: ToastLook ->
      endWindow { showPill(it, text, look) }
    }

    Function("close") { endWindow {} }

    // our own launcher activity, never anything named by the shared intent
    AsyncFunction("openApp") {
      ShareInbox.window.get()?.let { window ->
        window.packageManager.getLaunchIntentForPackage(window.packageName)?.let {
          window.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
        window.finish()
      }
    }.runOnQueue(Queues.MAIN)
  }
}
