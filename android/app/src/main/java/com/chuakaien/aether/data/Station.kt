package com.chuakaien.aether.data

import kotlinx.serialization.Serializable

@Serializable
data class Station(
    val id: String,
    val name: String,
    val location: String,
    val country: String,
    val language: String,
    val genre: String,
    val format: String,
    val url: String,
    val custom: Boolean = false,
    val top40: Boolean = false,
) {
    val isTop40: Boolean
        get() = top40 || TOP40_REGEX.containsMatchIn(genre)

    companion object {
        private val TOP40_REGEX = Regex("\\btop\\s*40\\b|\\bchr\\b", RegexOption.IGNORE_CASE)
    }
}

@Serializable
data class StationsFile(
    val stations: List<Station> = emptyList(),
)

enum class StationScope(val key: String, val label: String) {
    ALL("all", "All"),
    TOP40("top40", "Top 40"),
    SINGAPORE("sg", "Singapore"),
    MALAYSIA("my", "Malaysia"),
    CHINA_HK_TW("cn", "China & HK/TW"),
    JP_KR("jpkr", "JP & KR"),
    WEST("west", "West"),
    FAVORITES("fav", "Favorites"),
    DISCOVER("explore", "Discover"),
    ;

    companion object {
        fun fromKey(key: String?): StationScope =
            entries.firstOrNull { it.key == key } ?: TOP40
    }
}

enum class QualityTier { HIGH, MID, LOW }

data class FormatMeta(
    val tier: QualityTier,
    val label: String,
    val raw: String,
)

object StationQuality {
    private val BITRATE_REGEX = Regex("(\\d+)\\s*k", RegexOption.IGNORE_CASE)

    fun parse(formatStr: String?): FormatMeta {
        val raw = formatStr?.trim().takeUnless { it.isNullOrEmpty() } ?: "Stream"
        val upper = raw.uppercase()
        val bitrate = BITRATE_REGEX.find(raw)?.groupValues?.getOrNull(1)?.toIntOrNull()
        val isAac = upper.contains("AAC") || upper.contains("HLS") || upper.contains("OPUS")
        val isFlac = upper.contains("FLAC")

        val tier = when {
            isFlac -> QualityTier.HIGH
            bitrate != null && isAac -> when {
                bitrate >= 96 -> QualityTier.HIGH
                bitrate >= 56 -> QualityTier.MID
                else -> QualityTier.LOW
            }
            bitrate != null -> when {
                bitrate >= 160 -> QualityTier.HIGH
                bitrate >= 96 -> QualityTier.MID
                else -> QualityTier.LOW
            }
            upper.contains("HLS") -> QualityTier.HIGH
            else -> QualityTier.MID
        }

        val label = when (tier) {
            QualityTier.HIGH -> "HD"
            QualityTier.MID -> "Std"
            QualityTier.LOW -> "Low"
        }
        return FormatMeta(tier = tier, label = label, raw = raw)
    }
}
