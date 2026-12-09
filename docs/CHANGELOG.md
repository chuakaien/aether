# Changelog

All notable changes to **Aether** across Windows Desktop and Android are documented here.

| Version | Date | Highlights |
| --- | :---: | --- |
| **[`v0.4.0`](https://github.com/chuakaien/aether/releases/tag/v0.4.0)** | 2026-12-09 | **Aether Rebrand & Public Open-Source Release:** Renamed the project across Desktop and Android to **Aether** (`com.chuakaien.aether`); hardened Android release signing to use `keystore.properties` / `AETHER_*` environment variables with no hardcoded defaults; added MIT license, contributor & security docs, structured GitHub issue/PR templates, and GitHub Actions CI/CD workflows for automated catalog validation, testing, and multi-platform releases |
| **`v0.3.0`** | 2026-12-08 | **Android Car Head Unit & Android Auto Edition:** Added native Kotlin + Jetpack Compose + Media3 ExoPlayer app in `android/` sharing `stations.json`; landscape car split-dashboard UI (Apple Music Dark), portrait phone mode, auto-resume on launch, steering-wheel Next/Prev station zapping, Waze/Google Maps audio ducking, tunnel auto-reconnect, cleaned iHeartRadio metadata, and Android Auto `MediaLibraryService` browse tree |
| **`v0.2.1`** | 2026-12-08 | **Metadata & Docs Polish:** Cleaned iHeartRadio / Revma raw attribute strings (`text="..." song_spot="..." MediaBaseId="..."`) into `Artist - Song` titles while filtering out station promos/ads across ICY and `libVLC` fallback; added structured tables and version tracking to documentation |
| **`v0.2.0`** | 2026-12-08 | **Catalog Expansion & Apple Music Dark Redesign:** Expanded catalog from 42 → **108 `libVLC`-verified stations** (added 8 flagship Shanghai SMG channels, Malaysia, HK/TW, JP/KR, AU/US/UK majors); added dedicated **Top 40** tab (22 global CHR stations); applied **Apple Music Dark** colour scheme, CSS subgrid-aligned cards, single-row segmented tabs, and simplified **Discover** search |
| **`v0.1.0`** | 2026-12-07 | **Initial Desktop Release:** Rust + Tauri v2 + `libVLC` internet radio player with 42 Singapore & global stations, audio quality tiers, live stream telemetry, floating always-on-top mini widget, and system tray controls |
