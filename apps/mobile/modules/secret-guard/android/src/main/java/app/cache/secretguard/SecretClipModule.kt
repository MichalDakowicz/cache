package app.cache.secretguard

import android.content.Context
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SecretClipModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("SecretClip")

    AsyncFunction("copy") { text: String, after: Double ->
      SecretClip.copy(context, text, after.toLong())
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("clearNow") { SecretClip.clear(context) }.runOnQueue(Queues.MAIN)

    OnActivityEntersForeground {
      appContext.reactContext?.applicationContext?.let { SecretClip.clearIfDue(it) }
    }
  }
}
