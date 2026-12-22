package app.cache.secretguard

import android.app.Service
import android.content.Intent
import android.os.IBinder

/**
 * A plain started service: while it runs, Android does not freeze the process, so the timer fires
 * in the background. Android stops it about a minute after Cache leaves the screen, which is as
 * long as the longest clear setting; being stopped clears at once.
 */
class ClipClearService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int) = START_NOT_STICKY

  override fun onTaskRemoved(rootIntent: Intent?) = SecretClip.clear(applicationContext)

  override fun onDestroy() = SecretClip.clear(applicationContext)
}
