package app.cache.sharein

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.SystemClock
import android.util.TypedValue
import android.view.Gravity
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.Toast
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import kotlin.math.roundToInt

/** The theme's colours (ARGB) and the toast's place (dp from the bottom inset). */
class ToastLook : Record {
  @Field val panel: Int = 0
  @Field val line: Int = 0
  @Field val text: Int = 0
  @Field val bottom: Double = 0.0
}

/** How long Android keeps a LENGTH_LONG toast up; the drain bar runs over it. */
private const val SHOWN_MS = 3500L

/** The pill with its draining bar, as src/ui/Toast.tsx draws it. */
private class Pill(context: Context, private val ink: Int) : TextView(context) {
  private val bar = Paint().apply { color = ink; alpha = 102 }
  private var since = 0L

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    if (since == 0L) since = SystemClock.uptimeMillis()
    val left = 1f - (SystemClock.uptimeMillis() - since).toFloat() / SHOWN_MS
    if (left <= 0f) return
    val tall = 2 * resources.displayMetrics.density
    canvas.drawRect(0f, height - tall, width * left, height.toFloat(), bar)
    postInvalidateOnAnimation()
  }
}

/**
 * A system toast with Cache's own view: it takes no touches and outlives the share window. Android
 * allows a custom view only from the app in front, which the share window is when it calls this.
 */
@Suppress("DEPRECATION")
internal fun showPill(context: Context, text: String, look: ToastLook) {
  val density = context.resources.displayMetrics.density
  fun px(dp: Number) = (dp.toFloat() * density).roundToInt()
  val pill = Pill(context, look.text).apply {
    this.text = text
    setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
    setTextColor(look.text)
    typeface = runCatching { Typeface.createFromAsset(context.assets, "fonts/Geist-Regular.ttf") }
      .getOrDefault(Typeface.DEFAULT)
    gravity = Gravity.CENTER
    minHeight = px(44)
    setPadding(px(20), 0, px(20), 0)
    background = GradientDrawable().apply {
      setColor(look.panel)
      setStroke(px(1), look.line)
      cornerRadius = px(999).toFloat()
    }
    clipToOutline = true
    elevation = px(4).toFloat()
  }
  // room around the pill for its shadow, inside the toast's own window
  val room = px(8)
  val frame = FrameLayout(context).apply {
    setPadding(room, room, room, room)
    clipToPadding = false
    addView(pill)
  }
  Toast(context).apply {
    duration = Toast.LENGTH_LONG
    view = frame
    setGravity(Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL, 0, px(look.bottom) - room)
    show()
  }
}
