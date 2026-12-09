package com.chuakaien.aether.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AppUpdaterTest {

    @Test
    fun comparesSemverVersionsCorrectly() {
        assertTrue(AppUpdater.isNewerVersion("0.7.1", "0.8.0"))
        assertTrue(AppUpdater.isNewerVersion("0.7.1", "v0.8.0"))
        assertTrue(AppUpdater.isNewerVersion("0.9.9", "0.10.0"))
        assertTrue(AppUpdater.isNewerVersion("0.9.9", "1.0.0"))
        assertFalse(AppUpdater.isNewerVersion("0.8.0", "0.8.0"))
        assertFalse(AppUpdater.isNewerVersion("0.8.0", "v0.8.0"))
        assertFalse(AppUpdater.isNewerVersion("0.8.0", "0.7.1"))
    }

    @Test
    fun parsesSha256SumsEntries() {
        val sums = """
            92778d4230f1f4967ccb958492dd2857449e5ba9f196e0f13635a5f85cb27492  Aether-v0.7.1-android.apk
            2538765a519d18a9f5b73c4ea01a0ce0ce55cfc110648c97656784f5b6e0d56b *Aether-v0.7.1-macos-universal.dmg
        """.trimIndent()

        assertEquals(
            "92778d4230f1f4967ccb958492dd2857449e5ba9f196e0f13635a5f85cb27492",
            AppUpdater.parseSha256Sums(sums, "Aether-v0.7.1-android.apk"),
        )
        assertNull(AppUpdater.parseSha256Sums(sums, "missing.apk"))
    }

    @Test
    fun validatesTrustedGithubUrls() {
        assertTrue(
            AppUpdater.isTrustedDownloadUrl(
                "https://github.com/chuakaien/aether/releases/download/v0.8.0/Aether-v0.8.0-android.apk"
            )
        )
        assertTrue(
            AppUpdater.isTrustedDownloadUrl(
                "https://objects.githubusercontent.com/github-production-release-asset/apk"
            )
        )
        assertFalse(AppUpdater.isTrustedDownloadUrl("http://github.com/chuakaien/aether/app.apk"))
        assertFalse(AppUpdater.isTrustedDownloadUrl("https://evil.example.com/app.apk"))
    }
}
