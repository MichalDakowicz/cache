package app.cache.secretguard

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PersistableBundle
import android.os.SystemClock

private const val LABEL = "Cache secret"
// Android 13 hides the text of a clip flagged so; the name works on older versions too
private const val SENSITIVE = "android.content.extra.IS_SENSITIVE"
/** The alarm is only the net under the timer: it comes a little after. */
private const val ALARM_SLACK_MS = 2000L

/**
 * One secret waiting on the clipboard. Cleared by a timer while the process lives, by an alarm
 * when it does not. Main thread only.
 *
 * Android 10+ lets only the focused app read the clipboard, so from the background it cannot be
 * known whether something else was copied since: the clear happens anyway.
 */
internal object SecretClip {
  private val main = Handler(Looper.getMainLooper())
  private var due = 0L
  private var app: Context? = null

  private val expire = Runnable { app?.let { clear(it) } }

  private val changed = ClipboardManager.OnPrimaryClipChangedListener {
    val context = app ?: return@OnPrimaryClipChangedListener
    val description = board(context).primaryClipDescription
    // only heard while focused: another copy, Cache's own or not, took the secret's place
    if (description != null && description.label?.toString() != LABEL) disarm(context)
  }

  private fun board(context: Context) = context.getSystemService(ClipboardManager::class.java)

  private fun alarm(context: Context) = PendingIntent.getBroadcast(
    context,
    0,
    Intent(context, ClipClearReceiver::class.java),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )

  fun copy(context: Context, text: String, afterMs: Long): Boolean {
    val clip = ClipData.newPlainText(LABEL, text)
    clip.description.extras = PersistableBundle().apply { putBoolean(SENSITIVE, true) }
    try {
      board(context).setPrimaryClip(clip)
    } catch (e: RuntimeException) {
      return false
    }
    app = context
    due = SystemClock.elapsedRealtime() + afterMs
    board(context).removePrimaryClipChangedListener(changed)
    board(context).addPrimaryClipChangedListener(changed)
    main.removeCallbacks(expire)
    main.postDelayed(expire, afterMs)
    context.getSystemService(AlarmManager::class.java).setAndAllowWhileIdle(
      AlarmManager.ELAPSED_REALTIME_WAKEUP,
      due + ALARM_SLACK_MS,
      alarm(context),
    )
    try {
      context.startService(Intent(context, ClipClearService::class.java))
    } catch (e: IllegalStateException) {
      // copied from the background, which Cache does not do: the alarm still clears
    }
    return true
  }

  /** Forgets the pending secret without touching the clipboard. */
  fun disarm(context: Context) {
    // unconditionally: an earlier process's alarm may still be set
    due = 0L
    main.removeCallbacks(expire)
    board(context).removePrimaryClipChangedListener(changed)
    context.getSystemService(AlarmManager::class.java).cancel(alarm(context))
    context.stopService(Intent(context, ClipClearService::class.java))
  }

  fun clear(context: Context) {
    if (due == 0L) return
    wipe(context)
    disarm(context)
  }

  /** The timer stands still while the phone sleeps: a return to Cache catches up. */
  fun clearIfDue(context: Context) {
    if (due != 0L && SystemClock.elapsedRealtime() >= due) clear(context)
  }

  /** Empties the clipboard unless it can be seen to hold something that is not Cache's secret. */
  fun wipe(context: Context) {
    val board = board(context)
    val description = board.primaryClipDescription
    if (description != null && description.label?.toString() != LABEL) return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) board.clearPrimaryClip()
    else board.setPrimaryClip(ClipData.newPlainText("", ""))
  }
}
