package app.cache.sharein

import android.content.Intent
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class ShareInModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ShareIn")
    Events("onShare", "onBack")

    OnStartObserving("onShare") { ShareInbox.onShare = { sendEvent("onShare") } }
    OnStopObserving("onShare") { ShareInbox.onShare = null }
    OnStartObserving("onBack") { ShareInbox.onBack = { sendEvent("onBack") } }
    OnStopObserving("onBack") { ShareInbox.onBack = null }

    Function("take") { ShareInbox.take() }

    // on its own threads: a slow sender must not hold the queue every module shares
    AsyncFunction("copy") Coroutine { address: String, max: Double, timeout: Double ->
      val context = appContext.reactContext?.applicationContext ?: return@Coroutine null
      withContext(Dispatchers.IO) { copyShared(context, address, max.toLong(), timeout.toLong()) }
    }

    // the toast is Android's to show: this window ends at once, so the sending app takes touches.
    // A share that is still waiting to be taken keeps the window.
    AsyncFunction("closeWithToast") { text: String, look: ToastLook ->
      ShareInbox.window.get()?.let {
        try {
          showPill(it.applicationContext, text, look)
        } finally {
          if (ShareInbox.payload == null) it.finish()
        }
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("close") {
      if (ShareInbox.payload == null) ShareInbox.window.get()?.finish()
    }.runOnQueue(Queues.MAIN)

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
