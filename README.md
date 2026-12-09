<div align="center">

<img src="src-tauri/icons/128x128.png" alt="Aether icon" width="88" height="88" />

# Aether

**A sleek, lightweight internet radio player for Windows, Android Car Head Units, Android Auto & Phones.**

[![CI](https://github.com/chuakaien/aether/actions/workflows/ci.yml/badge.svg)](https://github.com/chuakaien/aether/actions/workflows/ci.yml)
[![Latest Release](https://img.shields.io/github/v/release/chuakaien/aether?color=fa233b&label=release)](https://github.com/chuakaien/aether/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Platforms](https://img.shields.io/badge/platforms-Android%20%7C%20Android%20Auto%20%7C%20Windows-1c1c1e)](#downloads)
[![Stations](https://img.shields.io/badge/catalog-108%20verified%20stations-30d158)](docs/STATIONS.md)

[Downloads](#downloads) · [Features](#features) · [Station Catalog](docs/STATIONS.md) · [Android Car & Auto](docs/ANDROID_CAR.md) · [Building](docs/BUILDING.md) · [Contributing](CONTRIBUTING.md)

</div>

---

## Overview

**Aether** brings a refined **Apple Music Dark** listening experience to both your desktop and your car dashboard—powered by a single, live-verified **108-station** global catalog ([`stations.json`](stations.json)) plus on-demand access to **45,000+ stations** via [Radio Browser](https://www.radio-browser.info/).

- **Android (`android/`):** Native **Kotlin + Jetpack Compose + Media3 ExoPlayer** app built specifically for aftermarket Android car head units, Android Auto, and phones. Zero external dependencies required.
- **Desktop (`src/` + `src-tauri/`):** Fast, minimal **Rust + Tauri v2 + libVLC** desktop app for Windows *(macOS planned)* with a floating always-on-top mini widget and system tray quick-tune menu.

---

## Downloads

Grab the latest builds from [**GitHub Releases**](https://github.com/chuakaien/aether/releases/latest):

| Platform | Package | Requirements & Quick Install |
| --- | --- | --- |
| **Android** *(Car Head Unit, Phone & Android Auto)* | `Aether-v0.4.0-android.apk` | **Android 8.0+ (API 26+)**. Download on your head unit or transfer via USB, allow *Install unknown apps*, and tap to install. See the [Android Car & Auto Guide](docs/ANDROID_CAR.md). |
| **Windows** *(Portable x64)* | `Aether-v0.4.0-windows-x64-portable.zip` | Install [**VLC Media Player**](https://www.videolan.org/vlc/), extract the `.zip`, and run **`Aether.exe`** *(keep `WebView2Loader.dll` beside it if included)*. |

---

## Features

| Capability | Android *(Car, Phone & Auto)* | Desktop *(Windows)* |
| --- | --- | --- |
| **Curated Catalog** | 108 live-verified stations auto-synced from `stations.json` + **Top 40** tab (22 global CHR stations) | Identical 108-station catalog + **Top 40** tab + quality-tier sorting (`HD` / `High` / `Std` / `Low`) |
| **Global Discovery** | Search **45,000+ stations** via Radio Browser with country filters & one-tap save | Search **45,000+ stations** via Radio Browser with country filters & one-tap save |
| **Audio Engine** | **Media3 ExoPlayer** + HLS + OkHttp *(fully self-contained)* | **`libVLC`** *(HLS, AAC/AAC+, MP3, Icecast/ICY)* with live `KB/s` & `kbps` telemetry |
| **Interface** | Landscape **Car Split Dashboard**, adaptive portrait phone UI, **Android Auto** browse tree | **Apple Music Dark** UI, floating always-on-top mini widget, system tray quick-tune |
| **Clean Metadata** | ICY / ID3 / HLS `Now Playing` parsing with iHeartRadio/Revma promo & ad filtering | ICY & `libVLC` `Now Playing` parsing with identical iHeartRadio/Revma ad filtering |
| **Driving Ergonomics** | Auto-resume on launch, steering-wheel Next/Prev station zapping, Waze/Maps audio ducking, tunnel auto-reconnect, keep-screen-awake toggle | Global tray controls, minimize-to-mini-widget option, single-instance protection |
| **Custom Stations** | Add custom HTTP/HTTPS/M3U8 streams & favorites *(persisted across APK upgrades)* | Add custom HTTP/HTTPS/M3U8 streams & favorites *(saved in `%APPDATA%\com.chuakaien.aether`)* |

---

## Architecture

```text
aether/
├── stations.json          # Single source of truth for all 108 curated stations
├── android/               # Native Android app (Kotlin, Jetpack Compose, Media3 ExoPlayer)
│   └── app/               # Auto-syncs ../stations.json into assets on build
├── src/                   # Desktop frontend (HTML / CSS / JS, Apple Music Dark theme & mini widget)
├── src-tauri/             # Desktop Rust + Tauri v2 backend (libVLC loader, ICY watcher, tray)
└── docs/                  # Station catalog, Android Car/Auto guide, build docs, changelog
```

---

## Building from Source

### Android

```bash
cd android
./gradlew testDebugUnitTest assembleDebug
```

### Desktop (Windows / macOS)

```bash
npm install
npm run dev      # Development mode
npm run build    # Production bundle
```

For full prerequisites, release signing (`keystore.properties` / `AETHER_*` environment variables), and portable Windows builds, see [**`docs/BUILDING.md`**](docs/BUILDING.md).

---

## Documentation

| Document | Description |
| --- | --- |
| [**Station Catalog**](docs/STATIONS.md) | Full regional breakdown of all 108 curated stations, Top 40 slice, and Discover search |
| [**Android Car & Auto Guide**](docs/ANDROID_CAR.md) | Sideloading on car head units, Android Auto developer setup, steering-wheel controls & car settings |
| [**Build & Architecture**](docs/BUILDING.md) | Repository layout, toolchain prerequisites, signing, and build commands |
| [**Changelog**](docs/CHANGELOG.md) | Release history from `v0.4.0` back to `v0.1.0` |

---

## Contributing

Contributions are welcome—especially **station catalog updates**, broken stream fixes, and platform improvements!

- Spot a dead stream or want a station added? Open a [**Station Request / Fix**](https://github.com/chuakaien/aether/issues/new?template=station_request.yml) issue or edit [`stations.json`](stations.json) directly.
- Read [**`CONTRIBUTING.md`**](CONTRIBUTING.md) for development guidelines and pull request checks.

---

## License

Aether is open-source software licensed under the [**MIT License**](LICENSE).
