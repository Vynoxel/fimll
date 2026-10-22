package app.netchill

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LogicTest {
    @Test fun slugGiongWeb() {
        // Web: s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-")
        assertEquals("tham-tu-mau-muc", slug("Thám Tử Mẫu Mực"))
        assertEquals("dao-hai-tac-2", slug("  Đảo Hải Tặc (2) "))
        assertEquals("bo-phim", slug("!!!"))
    }

    @Test fun docVtt() {
        val c = parseVtt("WEBVTT\n\n00:00:01.000 --> 00:00:03.500\nXin <i>chào</i>\n\n1\n00:01:02,250 --> 00:01:04,000 align:start\nDòng 1\nDòng 2\n")
        assertEquals(2, c.size)
        assertEquals(1.0, c[0].s, 1e-9); assertEquals(3.5, c[0].e, 1e-9); assertEquals("Xin chào", c[0].t)
        assertEquals(62.25, c[1].s, 1e-9); assertEquals(64.0, c[1].e, 1e-9); assertEquals("Dòng 1 Dòng 2", c[1].t)
    }

    @Test fun canhGioPhuDe() {
        val out = AdminJobs.fitTiming(listOf(
            Triple(1.0, 1.5, "Tớ nhớ cậu lắm đấy, biết không? Nhớ cậu cực kỳ luôn, đồ ngốc."),
            Triple(5.0, 5.4, "Ừ."),
            Triple(5.5, 9.0, "Đi thôi."),
        ))
        // Câu dài: ngắt 2 dòng ở chỗ tự nhiên (sau dấu câu gần giữa), kéo dài đủ thời gian đọc nhưng không đè câu sau
        assertTrue(out[0].third.contains("\n"))
        assertEquals("Tớ nhớ cậu lắm đấy, biết không?", out[0].third.substringBefore("\n"))
        assertTrue(out[0].second > 4.0 && out[0].second <= 5.0 - 0.08 + 1e-9)
        // Câu ngắn sát câu sau: không đè lên
        assertTrue(out[1].second <= 5.5 - 0.05 + 1e-9)
        assertEquals(9.0, out[2].second, 1e-9)
    }

    @Test fun dungVttTrenMay() {
        val cues = listOf(Cue(1.0, 3.5, "Xin chào"), Cue(62.25, 62.3, "<c.fx-shout>Đi!</c>"), Cue(70.0, 72.0, "  "))
        val vtt = buildVtt(cues)
        assertTrue(vtt.startsWith("WEBVTT\n\n00:00:01.000 --> 00:00:03.500\nXin chào\n"))
        val back = parseVtt(vtt, keepTags = true)
        assertEquals(2, back.size) // câu trống bị bỏ
        assertEquals("<c.fx-shout>Đi!</c>", back[1].t)
        assertEquals(62.75, back[1].e, 1e-9) // câu quá ngắn kéo đủ 0,5 giây
        assertEquals("Đi!", parseVtt(vtt)[1].t)
    }

    @Test fun phim18KhongLanVaoDanhSachThuong() {
        val b = org.json.JSONObject("""{"videos":[
            {"id":"a1","title":"Phim thường","created":2},
            {"id":"b2","title":"ABC-123","created":3,"adult":true,"unlock":{"watch":false,"sub":true},"price":{"watch":5000,"sub":2000},"excl":"coin"}
        ],"series":[],"profiles":[{"id":"p","name":"Bé","kids":true}]}""")
        val lib = Library.parse(b)
        assertEquals(listOf("Phim thường"), lib.forProfile(null).map { it.name })
        assertEquals(listOf("Phim thường"), lib.forProfile(lib.profiles[0]).map { it.name })
        if (ADULT_ZONE) {
            val x = lib.adultTitles.single().first
            assertTrue(x.adult && !x.unlockWatch && x.unlockSub)
            assertEquals(5000, x.priceWatch); assertEquals("coin", x.excl)
        } else {
            // Góc 18+ đang tắt: phim 18+ bị bỏ hẳn khỏi thư viện (không mở được cả khi biết mã)
            assertTrue(lib.adultTitles.isEmpty()); assertEquals(null, lib.video("b2"))
        }
        assertTrue(lib.video("a1")!!.unlockWatch)
    }
}
