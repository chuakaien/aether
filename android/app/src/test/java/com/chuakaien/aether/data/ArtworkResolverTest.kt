package com.chuakaien.aether.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ArtworkResolverTest {

    @Test
    fun normalizesAndFiltersTrackQueries() {
        assertEquals(
            "Ariana Grande hate that i made you love me",
            ArtworkResolver.normalizeTrackQuery("Ariana Grande - hate that i made you love me (Radio Edit)"),
        )
        assertEquals(
            "Jay Chou 晴天",
            ArtworkResolver.normalizeTrackQuery("Jay Chou - 晴天 [Official]"),
        )
        assertNull(ArtworkResolver.normalizeTrackQuery("YES933"))
        assertNull(ArtworkResolver.normalizeTrackQuery("https://example.com"))
    }

    @Test
    fun validatesPlausibleMatchesAndUpgradesResolution() {
        assertTrue(
            ArtworkResolver.isPlausibleMatch(
                "Ariana Grande hate that i made you love me",
                "Ariana Grande",
                "hate that i made you love me",
            )
        )
        assertFalse(
            ArtworkResolver.isPlausibleMatch(
                "Traffic Update Highway One",
                "Taylor Swift",
                "Cruel Summer",
            )
        )
        assertEquals(
            "https://is1-ssl.mzstatic.com/image/thumb/600x600bb.jpg",
            ArtworkResolver.upgradeItunesArtwork("https://is1-ssl.mzstatic.com/image/thumb/100x100bb.jpg"),
        )
    }
}
