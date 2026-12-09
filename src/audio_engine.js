(function (global) {
  let invokeFn = null;
  let audioEl = null;
  let hls = null;
  let activeSessionId = 0;
  let activeProxyUrl = "";
  let activeIsHls = false;
  let triedFallback = false;
  let recoverAttempts = 0;
  let lastReportedStatus = "";
  let lastReportedBitrate = null;

  function ensureAudioElement() {
    if (audioEl) return audioEl;
    audioEl = document.createElement("audio");
    audioEl.id = "aetherAudio";
    audioEl.preload = "none";
    audioEl.crossOrigin = "anonymous";
    audioEl.style.display = "none";
    document.body.appendChild(audioEl);

    audioEl.addEventListener("playing", () => {
      recoverAttempts = 0;
      reportState("playing", null, lastReportedBitrate);
    });

    audioEl.addEventListener("waiting", () => {
      if (activeSessionId > 0 && !audioEl.paused) {
        reportState("buffering", null, lastReportedBitrate);
      }
    });

    audioEl.addEventListener("error", () => {
      if (activeSessionId === 0 || !activeProxyUrl) return;
      // If direct playback failed, try HLS once in case the stream redirected to .m3u8
      if (!activeIsHls && !triedFallback && global.Hls && global.Hls.isSupported()) {
        triedFallback = true;
        startHls(activeSessionId, activeProxyUrl);
        return;
      }
      const code = audioEl.error ? audioEl.error.code : 0;
      const msg =
        code === 4
          ? "Stream format not supported or station is offline."
          : "Unable to connect to stream. The station may be temporarily offline.";
      reportState("stopped", msg, null);
    });

    return audioEl;
  }

  function reportState(status, error, bitrateKbps) {
    if (!invokeFn || activeSessionId === 0) return;
    if (status === lastReportedStatus && !error && bitrateKbps === lastReportedBitrate) {
      return;
    }
    lastReportedStatus = status;
    if (typeof bitrateKbps === "number" && bitrateKbps > 0) {
      lastReportedBitrate = bitrateKbps;
    }
    invokeFn("report_audio_state", {
      sessionId: activeSessionId,
      status,
      error: error || null,
      bitrateKbps: lastReportedBitrate,
    }).catch(() => {});
  }

  function reportNowPlaying(rawTitle) {
    if (!invokeFn || activeSessionId === 0 || !rawTitle) return;
    invokeFn("report_now_playing", {
      sessionId: activeSessionId,
      rawTitle: String(rawTitle),
    }).catch(() => {});
  }

  function teardownPlayback() {
    if (hls) {
      try {
        hls.destroy();
      } catch (_) {}
      hls = null;
    }
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.removeAttribute("src");
        audioEl.load();
      } catch (_) {}
    }
  }

  function decodeId3Text(bytes) {
    if (!bytes || bytes.length < 2) return "";
    const enc = bytes[0];
    const payload = bytes.slice(1);
    try {
      if (enc === 1 || enc === 2) {
        return new TextDecoder("utf-16").decode(payload).replace(/\0+$/, "").trim();
      }
      return new TextDecoder(enc === 3 ? "utf-8" : "iso-8859-1")
        .decode(payload)
        .replace(/\0+$/, "")
        .trim();
    } catch (_) {
      return "";
    }
  }

  function extractId3FromSample(data) {
    if (!data || data.length < 10) return;
    // Check ID3v2 header
    if (data[0] !== 0x49 || data[1] !== 0x44 || data[2] !== 0x33) return;
    const major = data[3];
    const tagSize =
      ((data[6] & 0x7f) << 21) |
      ((data[7] & 0x7f) << 14) |
      ((data[8] & 0x7f) << 7) |
      (data[9] & 0x7f);
    let offset = 10;
    const end = Math.min(data.length, 10 + tagSize);

    let title = "";
    let artist = "";
    let rawFallback = "";

    while (offset + 10 <= end) {
      const frameId = String.fromCharCode(
        data[offset],
        data[offset + 1],
        data[offset + 2],
        data[offset + 3]
      );
      if (!/^[A-Z0-9]{4}$/.test(frameId)) break;
      const frameSize =
        major >= 4
          ? ((data[offset + 4] & 0x7f) << 21) |
            ((data[offset + 5] & 0x7f) << 14) |
            ((data[offset + 6] & 0x7f) << 7) |
            (data[offset + 7] & 0x7f)
          : (data[offset + 4] << 24) |
            (data[offset + 5] << 16) |
            (data[offset + 6] << 8) |
            data[offset + 7];
      offset += 10;
      if (frameSize <= 0 || offset + frameSize > end) break;
      const body = data.slice(offset, offset + frameSize);
      offset += frameSize;

      if (frameId === "TIT2") {
        title = decodeId3Text(body);
      } else if (frameId === "TPE1") {
        artist = decodeId3Text(body);
      } else if (frameId === "TXXX") {
        const text = decodeId3Text(body).replace(/\0/g, " ").trim();
        if (text && !rawFallback) rawFallback = text;
      } else if (frameId === "PRIV") {
        try {
          const text = new TextDecoder("utf-8").decode(body).replace(/\0/g, " ").trim();
          if (text.includes("text=\"") || text.includes("song_spot=\"")) {
            rawFallback = text;
          }
        } catch (_) {}
      }
    }

    if (artist && title) {
      reportNowPlaying(`${artist} - ${title}`);
    } else if (title) {
      reportNowPlaying(title);
    } else if (rawFallback) {
      reportNowPlaying(rawFallback);
    }
  }

  function startDirect(sessionId, proxyUrl) {
    teardownPlayback();
    activeIsHls = false;
    const el = ensureAudioElement();
    el.src = proxyUrl;
    el.play().catch((err) => {
      if (activeSessionId !== sessionId) return;
      if (!triedFallback && global.Hls && global.Hls.isSupported()) {
        triedFallback = true;
        startHls(sessionId, proxyUrl);
        return;
      }
      reportState("stopped", `Playback failed: ${err && err.message ? err.message : err}`, null);
    });
  }

  const isAppleWebKit =
    typeof navigator !== "undefined" &&
    /Apple/i.test(navigator.vendor || "") &&
    !/Chrome|Edg/i.test(navigator.userAgent || "");

  function supportsNativeHls(el) {
    if (!el || typeof el.canPlayType !== "function") return false;
    return Boolean(
      el.canPlayType("application/vnd.apple.mpegurl") ||
        el.canPlayType("audio/mpegurl")
    );
  }

  function startHls(sessionId, proxyUrl) {
    teardownPlayback();
    activeIsHls = true;
    const el = ensureAudioElement();
    const HlsCtor = global.Hls;
    if (!HlsCtor || !HlsCtor.isSupported()) {
      startDirect(sessionId, proxyUrl);
      return;
    }

    const instance = new HlsCtor({
      enableWorker: !isAppleWebKit,
      lowLatencyMode: false,
      backBufferLength: 30,
      liveSyncDurationCount: 3,
      manifestLoadingMaxRetry: 3,
      levelLoadingMaxRetry: 3,
      fragLoadingMaxRetry: 4,
    });
    hls = instance;

    instance.on(HlsCtor.Events.MANIFEST_PARSED, (_evt, data) => {
      if (activeSessionId !== sessionId) return;
      if (data && Array.isArray(data.levels) && data.levels.length > 0) {
        const br = data.levels[0].bitrate;
        if (br > 0) {
          lastReportedBitrate = Math.round(br / 1000);
        }
      }
      el.play().catch((err) => {
        if (activeSessionId !== sessionId) return;
        reportState("stopped", `Playback failed: ${err && err.message ? err.message : err}`, null);
      });
    });

    instance.on(HlsCtor.Events.LEVEL_SWITCHED, (_evt, data) => {
      if (activeSessionId !== sessionId) return;
      const lvl = instance.levels && instance.levels[data.level];
      if (lvl && lvl.bitrate > 0) {
        reportState(lastReportedStatus || "playing", null, Math.round(lvl.bitrate / 1000));
      }
    });

    instance.on(HlsCtor.Events.FRAG_PARSING_METADATA, (_evt, data) => {
      if (activeSessionId !== sessionId || !data || !Array.isArray(data.samples)) return;
      for (const sample of data.samples) {
        if (sample && sample.data) {
          extractId3FromSample(sample.data);
        }
      }
    });

    instance.on(HlsCtor.Events.ERROR, (_evt, data) => {
      if (activeSessionId !== sessionId || !data || !data.fatal) return;

      // If manifest failed because the URL was actually a raw AAC/MP3 stream, fall back once
      if (
        !triedFallback &&
        (data.details === HlsCtor.ErrorDetails.MANIFEST_PARSING_ERROR ||
          data.details === HlsCtor.ErrorDetails.MANIFEST_INCOMPATIBLE_CODECS_ERROR)
      ) {
        triedFallback = true;
        startDirect(sessionId, proxyUrl);
        return;
      }

      if (recoverAttempts < 3) {
        recoverAttempts += 1;
        reportState("buffering", null, lastReportedBitrate);
        if (data.type === HlsCtor.ErrorTypes.NETWORK_ERROR) {
          instance.startLoad();
          return;
        }
        if (data.type === HlsCtor.ErrorTypes.MEDIA_ERROR) {
          instance.recoverMediaError();
          return;
        }
      }

      // On macOS WKWebView / Safari, fall back once to native AVFoundation HLS if hls.js fails
      if (!triedFallback && supportsNativeHls(el)) {
        triedFallback = true;
        startDirect(sessionId, proxyUrl);
        return;
      }

      teardownPlayback();
      reportState("stopped", "Stream interrupted or station is temporarily offline.", null);
    });

    instance.loadSource(proxyUrl);
    instance.attachMedia(el);
  }

  function applyVolume(volume, muted) {
    const el = ensureAudioElement();
    const v = Math.max(0, Math.min(100, Number(volume) || 0));
    el.volume = v / 100;
    el.muted = Boolean(muted);
  }

  function handleCommand(cmd) {
    if (!cmd || !cmd.cmd) return;
    switch (cmd.cmd) {
      case "play":
      case "resume": {
        activeSessionId = cmd.session_id;
        activeProxyUrl = cmd.proxy_url;
        triedFallback = false;
        recoverAttempts = 0;
        lastReportedStatus = "buffering";
        lastReportedBitrate = null;
        applyVolume(cmd.volume, cmd.muted);
        if (cmd.is_hls && global.Hls && global.Hls.isSupported()) {
          startHls(cmd.session_id, cmd.proxy_url);
        } else {
          startDirect(cmd.session_id, cmd.proxy_url);
        }
        break;
      }
      case "pause": {
        activeSessionId = 0;
        activeProxyUrl = "";
        lastReportedStatus = "paused";
        teardownPlayback();
        break;
      }
      case "stop": {
        activeSessionId = 0;
        activeProxyUrl = "";
        lastReportedStatus = "stopped";
        lastReportedBitrate = null;
        teardownPlayback();
        break;
      }
      case "volume": {
        applyVolume(cmd.volume, cmd.muted);
        break;
      }
    }
  }

  function syncMediaSession(player) {
    if (!("mediaSession" in navigator) || !player) return;
    const st = player.station;
    if (st) {
      const artwork = player.artwork_url
        ? [{ src: player.artwork_url, sizes: "600x600", type: "image/jpeg" }]
        : [];
      navigator.mediaSession.metadata = new MediaMetadata({
        title: player.now_playing || st.name,
        artist: player.now_playing ? st.name : st.location,
        album: "Aether",
        artwork,
      });
    }
    navigator.mediaSession.playbackState =
      player.status === "playing" || player.status === "buffering"
        ? "playing"
        : player.status === "paused"
          ? "paused"
          : "none";
  }

  function init(invoke, listen) {
    invokeFn = invoke;
    ensureAudioElement();

    if ("mediaSession" in navigator) {
      const bind = (action, fn) => {
        try {
          navigator.mediaSession.setActionHandler(action, fn);
        } catch (_) {}
      };
      bind("play", () => invokeFn("toggle_play_pause").catch(() => {}));
      bind("pause", () => invokeFn("toggle_play_pause").catch(() => {}));
      bind("stop", () => invokeFn("stop_playback").catch(() => {}));
      bind("previoustrack", () => invokeFn("step_station", { direction: -1 }).catch(() => {}));
      bind("nexttrack", () => invokeFn("step_station", { direction: 1 }).catch(() => {}));
    }

    return listen("audio-cmd", (event) => handleCommand(event.payload));
  }

  global.AetherAudio = { init, syncMediaSession };
})(window);
