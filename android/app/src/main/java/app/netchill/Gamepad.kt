package app.netchill

import android.view.KeyEvent
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.dp

/**
 * Tay cầm (Joy-Con / Pro Controller trên Nintendo Switch chạy LineageOS, tay cầm Android TV…):
 * A = chọn, B = quay lại, X = tìm kiếm; Compose chỉ hiểu Enter / D-pad nên đổi phím trước khi giao xuống.
 */
object Gamepad {
    /** Trả về phím thay thế (hoặc null nếu giữ nguyên) */
    fun remap(e: KeyEvent): KeyEvent? {
        val to = when (e.keyCode) {
            KeyEvent.KEYCODE_BUTTON_A, KeyEvent.KEYCODE_BUTTON_START -> KeyEvent.KEYCODE_DPAD_CENTER
            KeyEvent.KEYCODE_BUTTON_B -> KeyEvent.KEYCODE_BACK
            else -> return null
        }
        return KeyEvent(e.downTime, e.eventTime, e.action, to, e.repeatCount, e.metaState, e.deviceId, e.scanCode, e.flags, e.source)
    }
}

/** Viền sáng + phóng nhẹ khi được chọn bằng tay cầm / bàn phím (đặt TRƯỚC .clickable trong chuỗi Modifier) */
fun Modifier.focusRing(radius: Int = 8): Modifier = composed {
    var focused by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(if (focused) 1.06f else 1f, label = "focus")
    this.graphicsLayer { scaleX = scale; scaleY = scale }
        .onFocusChanged { focused = it.isFocused || it.hasFocus }
        .border(if (focused) 3.dp else 0.dp, if (focused) Color.White else Color.Transparent, RoundedCornerShape(radius.dp))
}
