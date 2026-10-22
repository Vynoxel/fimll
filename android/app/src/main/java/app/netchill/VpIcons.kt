package app.netchill

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

/** Bộ biểu tượng của trình phát web (cùng nét vẽ SVG 24×24) → trình phát ứng dụng nhìn y hệt bản web */
object VpIcons {
    private fun ic(name: String, vararg d: String): ImageVector = ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f).apply {
        for (p in d) addPath(addPathNodes(p), fill = SolidColor(Color.White))
    }.build()
    val down by lazy { ic("down", "M12 15.6 L5 8.6 L6.4 7.2 L12 12.8 L17.6 7.2 L19 8.6 Z") }
    val play by lazy { ic("play", "M6 3.5 L6 20.5 L20 12 Z") }
    val pause by lazy { ic("pause", "M6 4 L10 4 L10 20 L6 20 Z M14 4 L18 4 L18 20 L14 20 Z") }
    val rew by lazy { ic("rew", "M11 6.5 L11 17.5 L3 12 Z M20 6.5 L20 17.5 L12 12 Z") }
    val fwd by lazy { ic("fwd", "M13 6.5 L13 17.5 L21 12 Z M4 6.5 L4 17.5 L12 12 Z") }
    val check by lazy { ic("check", "M9 16.2 L4.8 12 L3.4 13.4 L9 19 L21 7 L19.6 5.6 Z") }
    val info by lazy { ic("info", "M12 2 A10 10 0 1 0 12 22 A10 10 0 0 0 12 2 Z M12 4 A8 8 0 1 1 12 20 A8 8 0 0 1 12 4 Z M11 10 L13 10 L13 18 L11 18 Z M11 6 L13 6 L13 8 L11 8 Z") }
    val close by lazy { ic("close", "M6.4 5 L5 6.4 L10.6 12 L5 17.6 L6.4 19 L12 13.4 L17.6 19 L19 17.6 L13.4 12 L19 6.4 L17.6 5 L12 10.6 Z") }
    val more by lazy { ic("more", "M12 7 A2 2 0 1 0 12 3 A2 2 0 0 0 12 7 Z M12 14 A2 2 0 1 0 12 10 A2 2 0 0 0 12 14 Z M12 21 A2 2 0 1 0 12 17 A2 2 0 0 0 12 21 Z") }
    val pip by lazy { ic("pip", "M3 5 L21 5 A1 1 0 0 1 22 6 L22 18 A1 1 0 0 1 21 19 L3 19 A1 1 0 0 1 2 18 L2 6 A1 1 0 0 1 3 5 Z M4 7 L4 17 L20 17 L20 7 Z M12 12 L19 12 L19 16 L12 16 Z") }
    val lock by lazy { ic("lock", "M17 9 L17 7 A5 5 0 0 0 7 7 L7 9 L5 9 L5 22 L19 22 L19 9 Z M9 7 A3 3 0 0 1 15 7 L15 9 L9 9 Z M12 13 A2 2 0 0 1 13 16.7 L13 19 L11 19 L11 16.7 A2 2 0 0 1 12 13 Z") }
    val rotate by lazy { ic("rotate", "M7.3 4.3 L9.4 2.2 L10.8 3.6 L9.8 4.6 A8 8 0 0 1 20 12 L18 12 A6 6 0 0 0 9.7 6.5 L10.8 7.6 L9.4 9 Z M16.7 19.7 L14.6 21.8 L13.2 20.4 L14.2 19.4 A8 8 0 0 1 4 12 L6 12 A6 6 0 0 0 14.3 17.5 L13.2 16.4 L14.6 15 Z M9 9 L15 15 L13.5 16.5 L7.5 10.5 Z") }
    val aspect by lazy { ic("aspect", "M3 5 L21 5 A1 1 0 0 1 22 6 L22 18 A1 1 0 0 1 21 19 L3 19 A1 1 0 0 1 2 18 L2 6 A1 1 0 0 1 3 5 Z M4 7 L4 17 L20 17 L20 7 Z M6 12 L9 9 L9 11 L15 11 L15 9 L18 12 L15 15 L15 13 L9 13 L9 15 Z") }
    val speed by lazy { ic("speed", "M12 4 A9 9 0 0 0 4.2 17.5 L5.9 16.5 A7 7 0 1 1 19 12 L21 12 A9 9 0 0 0 12 4 Z M10 9 L10 15 L15 12 Z") }
    val list by lazy { ic("list", "M3 6 L21 6 L21 8 L3 8 Z M3 11 L15 11 L15 13 L3 13 Z M3 16 L21 16 L21 18 L3 18 Z") }
    val gear by lazy { ic("gear", "M19.4 13 A7.5 7.5 0 0 0 19.4 11 L21.5 9.4 L19.5 5.9 L17 6.9 A7.4 7.4 0 0 0 15.3 5.9 L15 3.3 L11 3.3 L10.6 5.9 A7.4 7.4 0 0 0 8.9 6.9 L6.4 5.9 L4.4 9.4 L6.6 11 A7.5 7.5 0 0 0 6.6 13 L4.5 14.6 L6.5 18.1 L9 17.1 A7.4 7.4 0 0 0 10.7 18.1 L11.1 20.7 L15.1 20.7 L15.5 18.1 A7.4 7.4 0 0 0 17.2 17.1 L19.7 18.1 L21.7 14.6 Z M12 15.5 A3.5 3.5 0 1 1 12 8.5 A3.5 3.5 0 0 1 12 15.5 Z") }
    val timer by lazy { ic("timer", "M9 1 L15 1 L15 3 L9 3 Z M12 4 A9 9 0 1 0 12 22 A9 9 0 0 0 12 4 Z M12 6 A7 7 0 1 1 12 20 A7 7 0 0 1 12 6 Z M11 8 L11 13.4 L15 15.8 L16 14.1 L13 12.3 L13 8 Z") }
    val moon by lazy { ic("moon", "M12.3 2 A10 10 0 1 0 22 14.6 A8 8 0 0 1 12.3 2 Z") }
    val spark by lazy { ic("spark", "M10 3 L11.9 8.1 L17 10 L11.9 11.9 L10 17 L8.1 11.9 L3 10 L8.1 8.1 Z M18 13 L18.9 15.1 L21 16 L18.9 16.9 L18 19 L17.1 16.9 L15 16 L17.1 15.1 Z M18 2 L18.7 3.3 L20 4 L18.7 4.7 L18 6 L17.3 4.7 L16 4 L17.3 3.3 Z") }
    val gesture by lazy { ic("gesture", "M10 9.5 L10 5 A2 2 0 0 1 14 5 L14 9.6 L17.9 10.6 A2.5 2.5 0 0 1 19.7 13.5 L18.6 20 A2 2 0 0 1 16.6 21.7 L11 21.7 A2 2 0 0 1 9.4 20.9 L5.3 15 A1.6 1.6 0 0 1 7.6 12.8 L10 15 Z M5 3 L9 3 L9 5 L6.4 5 L7.7 6.3 L6.3 7.7 L3 4.4 L3 3 Z M19 3 L19 4.4 L15.7 7.7 L14.3 6.3 L15.6 5 L15 5 L15 3 Z") }
    val link by lazy { ic("link", "M10.6 13.4 A1 1 0 0 1 10.6 12 L13.6 9 A1 1 0 1 1 15 10.4 L12 13.4 A1 1 0 0 1 10.6 13.4 Z M7 17 A3 3 0 0 1 4.9 11.9 L7.4 9.4 L8.8 10.8 L6.3 13.3 A1 1 0 0 0 7.7 14.7 L10.2 12.2 L11.6 13.6 L9.1 16.1 A3 3 0 0 1 7 17 Z M15.6 14.4 L14.2 13 L16.7 10.5 A1 1 0 0 0 15.3 9.1 L12.8 11.6 L11.4 10.2 L13.9 7.7 A3 3 0 1 1 18.1 11.9 Z") }
    val cc by lazy { ic("cc", "M19 4 L5 4 A2 2 0 0 0 3 6 L3 18 A2 2 0 0 0 5 20 L19 20 A2 2 0 0 0 21 18 L21 6 A2 2 0 0 0 19 4 Z M11 11 L9.5 11 L9.5 10.5 L7.5 10.5 L7.5 13.5 L9.5 13.5 L9.5 13 L11 13 L11 14 A1 1 0 0 1 10 15 L7 15 A1 1 0 0 1 6 14 L6 10 A1 1 0 0 1 7 9 L10 9 A1 1 0 0 1 11 10 Z M18 11 L16.5 11 L16.5 10.5 L14.5 10.5 L14.5 13.5 L16.5 13.5 L16.5 13 L18 13 L18 14 A1 1 0 0 1 17 15 L14 15 A1 1 0 0 1 13 14 L13 10 A1 1 0 0 1 14 9 L17 9 A1 1 0 0 1 18 10 Z") }
    val users by lazy { ic("users", "M16 11 A3 3 0 1 0 13 8 A3 3 0 0 0 16 11 Z M8 11 A3 3 0 1 0 5 8 A3 3 0 0 0 8 11 Z M8 13 C5.7 13 1 14.2 1 16.5 L1 19 L15 19 L15 16.5 C15 14.2 10.3 13 8 13 Z M16 13 C15.7 13 15.4 13 15 13.1 C16.2 13.9 17 15.1 17 16.5 L17 19 L23 19 L23 16.5 C23 14.2 18.3 13 16 13 Z") }
    val star by lazy { ic("star", "M12 17.3 L18.2 21 L16.6 14 L22 9.2 L14.8 8.6 L12 2 L9.2 8.6 L2 9.2 L7.5 14 L5.8 21 Z") }
    val skip by lazy { ic("skip", "M5 5 L5 19 L14 12 Z M14 12 L14 19 L16 19 L16 5 L14 5 Z") }
    val volOn by lazy { ic("volOn", "M3 9 L3 15 L7 15 L12 20 L12 4 L7 9 Z M16.5 12 A4.5 4.5 0 0 0 14 8 L14 16 A4.5 4.5 0 0 0 16.5 12 Z M14 3.2 L14 5.3 A7 7 0 0 1 14 18.7 L14 20.8 A9 9 0 0 0 14 3.2 Z") }
    val volOff by lazy { ic("volOff", "M3 9 L3 15 L7 15 L12 20 L12 4 L7 9 Z M16.6 12 L19.3 9.3 L17.9 7.9 L15.2 10.6 L12.5 7.9 L11.1 9.3 L13.8 12 L11.1 14.7 L12.5 16.1 L15.2 13.4 L17.9 16.1 L19.3 14.7 Z") }
    val sun by lazy { ic("sun", "M12 7 A5 5 0 1 0 12 17 A5 5 0 0 0 12 7 Z M11 1 L13 1 L13 4 L11 4 Z M11 20 L13 20 L13 23 L11 23 Z M1 11 L4 11 L4 13 L1 13 Z M20 11 L23 11 L23 13 L20 13 Z M4.2 5.6 L5.6 4.2 L7.7 6.3 L6.3 7.7 Z M16.3 17.7 L17.7 16.3 L19.8 18.4 L18.4 19.8 Z M4.2 18.4 L6.3 16.3 L7.7 17.7 L5.6 19.8 Z M16.3 6.3 L18.4 4.2 L19.8 5.6 L17.7 7.7 Z") }
    val left by lazy { ic("left", "M15.4 5.4 L14 4 L6 12 L14 20 L15.4 18.6 L8.8 12 Z") }
    val right by lazy { ic("right", "M8.6 5.4 L10 4 L18 12 L10 20 L8.6 18.6 L15.2 12 Z") }
    val expand by lazy { ic("expand", "M4 4 L10 4 L10 6 L6 6 L6 10 L4 10 Z M14 4 L20 4 L20 10 L18 10 L18 6 L14 6 Z M4 14 L6 14 L6 18 L10 18 L10 20 L4 20 Z M18 14 L20 14 L20 20 L14 20 L14 18 L18 18 Z") }
}
