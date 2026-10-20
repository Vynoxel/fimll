package app.netchill

import android.content.Context
import android.opengl.GLES20
import androidx.media3.common.Effect
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram
import androidx.media3.effect.Presentation

/**
 * Làm nét hình ảnh bằng GPU (chạy ngay trên máy, không tốn mạng / máy chủ):
 * phóng phim độ phân giải thấp lên đúng độ phân giải màn hình rồi làm nét thích ứng độ tương phản (kiểu CAS) —
 * viền chữ, tóc, mắt rõ hơn mà không làm nổi hạt nhiễu ở vùng phẳng.
 */
@UnstableApi
object Sharpen {
    fun effects(ctx: Context): List<Effect> {
        val dm = ctx.resources.displayMetrics
        val h = minOf(dm.widthPixels, dm.heightPixels).coerceIn(480, 1440)
        return listOf(Presentation.createForHeight(h), CasEffect(0.6f))
    }
}

@UnstableApi
private class CasEffect(private val amount: Float) : GlEffect {
    override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram = CasProgram(useHdr, amount)
}

@UnstableApi
private class CasProgram(useHdr: Boolean, private val amount: Float) : BaseGlShaderProgram(useHdr, 1) {
    private val program = GlProgram(VERTEX, FRAGMENT).apply {
        setBufferAttribute("aFramePosition", GlUtil.getNormalizedCoordinateBounds(), GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE)
    }
    private var texel = floatArrayOf(0f, 0f)

    override fun configure(inputWidth: Int, inputHeight: Int): Size {
        texel = floatArrayOf(1f / inputWidth, 1f / inputHeight)
        return Size(inputWidth, inputHeight)
    }

    override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
        program.use()
        program.setSamplerTexIdUniform("uTexSampler", inputTexId, 0)
        program.setFloatsUniform("uTexel", texel)
        program.setFloatUniform("uAmount", amount)
        program.bindAttributesAndUniforms()
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    }

    override fun release() {
        super.release()
        runCatching { program.delete() }
    }

    private companion object {
        const val VERTEX = """
attribute vec4 aFramePosition;
varying vec2 vTexSamplingCoord;
void main() {
  gl_Position = aFramePosition;
  vTexSamplingCoord = aFramePosition.xy * 0.5 + 0.5;
}"""
        // Contrast Adaptive Sharpening rút gọn: điểm càng "phẳng" càng làm nét ít, cạnh rõ được làm nét vừa phải
        const val FRAGMENT = """
precision mediump float;
uniform sampler2D uTexSampler;
uniform vec2 uTexel;
uniform float uAmount;
varying vec2 vTexSamplingCoord;
void main() {
  vec2 uv = vTexSamplingCoord;
  vec4 src = texture2D(uTexSampler, uv);
  vec3 c = src.rgb;
  vec3 n = texture2D(uTexSampler, uv + vec2(0.0, -uTexel.y)).rgb;
  vec3 s = texture2D(uTexSampler, uv + vec2(0.0, uTexel.y)).rgb;
  vec3 w = texture2D(uTexSampler, uv + vec2(-uTexel.x, 0.0)).rgb;
  vec3 e = texture2D(uTexSampler, uv + vec2(uTexel.x, 0.0)).rgb;
  vec3 mn = min(c, min(min(n, s), min(w, e)));
  vec3 mx = max(c, max(max(n, s), max(w, e)));
  vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(0.0001)), 0.0, 1.0));
  vec3 wgt = amp * (-1.0 / mix(8.0, 5.0, uAmount));
  vec3 res = (c + (n + s + w + e) * wgt) / (1.0 + 4.0 * wgt);
  gl_FragColor = vec4(clamp(res, 0.0, 1.0), src.a);
}"""
    }
}
