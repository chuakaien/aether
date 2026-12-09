package com.chuakaien.aether.data

/**
 * Cleans live radio stream metadata (ICY StreamTitle, ID3, HLS timed metadata).
 * Mirrors src-tauri/src/icy_watcher.rs so iHeartRadio / Revma attribute-packed strings
 * are turned into clean "Artist - Song" titles and promos/ads are dropped cleanly.
 */
object NowPlayingCleaner {

    private val STRAY_MARKERS = listOf(
        "MediaBaseId=",
        "itunesTrackId=",
        "amgTrackId=",
        "amgArtistId=",
        "adw_ad=",
        "durationMilliseconds=",
    )

    private val JUNK_TITLES = setOf(
        "-",
        "unknown",
        "null",
        "ad",
        "commercial",
        "advertisement",
    )

    private fun extractQuotedAttr(s: String, key: String): String? {
        val needle = "$key=\""
        val start = s.indexOf(needle)
        if (start < 0) return null
        val restStart = start + needle.length
        val end = s.indexOf('"', restStart)
        if (end < 0) return null
        return s.substring(restStart, end).trim()
    }

    fun clean(raw: String?): String? {
        val s = raw?.trim() ?: return null
        if (s.isEmpty()) return null
        if (s.contains("adw_ad='true'", ignoreCase = true) ||
            s.contains("adw_ad=\"true\"", ignoreCase = true)
        ) {
            return null
        }

        // Handle iHeartRadio / Revma attribute-packed metadata:
        // e.g. `Sabrina Carpenter - text="Espresso" song_spot="M" MediaBaseId="123" ...`
        //      `DFW's Hit Music - text="106.1 Kiss FM" song_spot="T" MediaBaseId="0" ...`
        if (s.contains("text=\"") || s.contains("song_spot=\"")) {
            val spot = extractQuotedAttr(s, "song_spot")
            if (spot != null && !spot.equals("M", ignoreCase = true)) {
                return null
            }

            val title = extractQuotedAttr(s, "text")?.trim().orEmpty()
            val markerIdx = listOf(s.indexOf("text=\""), s.indexOf("song_spot=\""))
                .filter { it >= 0 }
                .minOrNull()
            val artistRaw = if (markerIdx != null) s.substring(0, markerIdx).trim() else ""
            val artist = artistRaw.trimEnd { ch ->
                ch.isWhitespace() || ch == '-' || ch == '–' || ch == '—' || ch == ':' || ch == '|'
            }.trim()

            val combined = when {
                artist.isNotEmpty() && title.isNotEmpty() && !artist.equals(title, ignoreCase = true) ->
                    "$artist - $title"
                title.isNotEmpty() -> title
                artist.isNotEmpty() -> artist
                else -> return null
            }
            return finalizeTitle(combined)
        }

        // Strip any stray trailing metadata attributes from other broadcasters
        val cut = STRAY_MARKERS
            .map { s.indexOf(it) }
            .filter { it >= 0 }
            .minOrNull()

        val cleaned = if (cut != null) {
            s.substring(0, cut).trim().trimEnd { ch ->
                ch.isWhitespace() || ch == '-' || ch == ';' || ch == '|'
            }
        } else {
            s
        }

        return finalizeTitle(cleaned)
    }

    private fun finalizeTitle(title: String): String? {
        val t = title.trim()
        if (t.isEmpty() || JUNK_TITLES.contains(t.lowercase())) {
            return null
        }
        return t
    }
}
