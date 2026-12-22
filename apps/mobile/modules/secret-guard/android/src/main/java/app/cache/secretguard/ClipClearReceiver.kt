package app.cache.secretguard

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** The alarm. It is cancelled whenever nothing waits, so a new process clears what it finds. */
class ClipClearReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    SecretClip.wipe(context.applicationContext)
    SecretClip.disarm(context.applicationContext)
  }
}
