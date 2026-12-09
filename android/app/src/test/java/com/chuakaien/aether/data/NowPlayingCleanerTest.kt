package com.chuakaien.aether.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NowPlayingCleanerTest {

    @Test
    fun parsesIheartMusicTracks() {
        val raw = "Sabrina Carpenter - text=\"Espresso\" song_spot=\"M\" MediaBaseId=\"2948102\" itunesTrackId=\"12345\""
        assertEquals("Sabrina Carpenter - Espresso", NowPlayingCleaner.clean(raw))
    }

    @Test
    fun filtersIheartStationPromosAndAds() {
        val promo = "DFW's Hit Music - text=\"106.1 Kiss FM\" song_spot=\"T\" MediaBaseId=\"0\" itunesTrackId=\"0\" amgTrackId=\"0\" amgArtistId=\"0\""
        assertNull(NowPlayingCleaner.clean(promo))

        val ad = "Sponsor - text=\"Commercial\" song_spot=\"O\" MediaBaseId=\"0\""
        assertNull(NowPlayingCleaner.clean(ad))
    }

    @Test
    fun keepsNormalArtistSongTitles() {
        assertEquals("Dua Lipa - Levitating", NowPlayingCleaner.clean("Dua Lipa - Levitating"))
    }

    @Test
    fun stripsStrayTrailingAttributes() {
        val raw = "The Weeknd - Blinding Lights MediaBaseId=\"0\" itunesTrackId=\"0\""
        assertEquals("The Weeknd - Blinding Lights", NowPlayingCleaner.clean(raw))
    }

    @Test
    fun rejectsJunkPlaceholders() {
        assertNull(NowPlayingCleaner.clean(""))
        assertNull(NowPlayingCleaner.clean("-"))
        assertNull(NowPlayingCleaner.clean("Unknown"))
        assertNull(NowPlayingCleaner.clean("Advertisement"))
    }
}
