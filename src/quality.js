(function (global) {
  function getFormatMeta(formatStr) {
    const raw = String(formatStr || "Stream").trim();
    const upper = raw.toUpperCase();

    const match = upper.match(/(\d+)\s*K/);
    const kbps = match ? parseInt(match[1], 10) : 0;

    let mult = 1.0;
    let codecDesc = "Audio stream";
    if (upper.includes("AAC+") || upper.includes("AACP") || upper.includes("HE-AAC")) {
      mult = 2.0;
      codecDesc = "HE-AAC (AAC+): high efficiency, ~2x MP3 fidelity at low bitrates";
    } else if (upper.includes("AAC")) {
      mult = 1.35;
      codecDesc = "AAC-LC: cleaner stereo detail than MP3 at the same bitrate";
    } else if (upper.includes("OPUS")) {
      mult = 2.1;
      codecDesc = "Opus: ultra-efficient modern codec";
    } else if (upper.includes("FLAC") || upper.includes("LOSSLESS")) {
      return {
        raw,
        score: 1000,
        tier: "hd",
        label: "HD",
        tooltip: `${raw} — Lossless studio-grade audio`,
      };
    } else if (upper.includes("MP3")) {
      mult = 1.0;
      codecDesc = "MP3: standard compatibility codec";
    }

    const score = kbps > 0 ? Math.round(kbps * mult) : 100;

    let tier = "std";
    let label = "Std";
    let summary = "Standard broadcast quality";

    if (score >= 220) {
      tier = "hd";
      label = "HD";
      summary = "Best — HD / near-transparent audio fidelity";
    } else if (score >= 140) {
      tier = "high";
      label = "High";
      summary = "High — crisp stereo music quality";
    } else if (score >= 85) {
      tier = "std";
      label = "Std";
      summary = "Standard — clean everyday FM stream";
    } else {
      tier = "low";
      label = "Low";
      summary = "Basic — speech-friendly / data-saver bitrate";
    }

    return {
      raw,
      score,
      tier,
      label,
      tooltip: `${summary} (${raw} • ${codecDesc})`,
    };
  }

  function formatBytes(bytes) {
    const b = Number(bytes || 0);
    if (b >= 1048576) return `${(b / 1048576).toFixed(1)} MB`;
    if (b >= 1024) return `${Math.round(b / 1024)} KB`;
    return `${b} B`;
  }

  function formatTelemetry(player, compact = false) {
    if (!player || player.status === "stopped" || player.status === "paused") {
      return null;
    }
    const kbs = typeof player.stream_kbs === "number" ? player.stream_kbs : null;
    const kbps = typeof player.stream_kbps === "number" ? player.stream_kbps : null;
    const total = formatBytes(player.read_bytes || 0);

    if (kbs === null && kbps === null) {
      return {
        text: compact ? "Syncing..." : "Syncing stream...",
        tooltip: "Measuring live stream transmission rate",
      };
    }

    const speedPart = kbs !== null ? `${kbs.toFixed(1)} KB/s` : "";
    const ratePart = kbps !== null ? (compact ? `${kbps}k` : `${kbps} kbps`) : "";
    const text = [speedPart, ratePart].filter(Boolean).join(" · ");
    const tooltip = [
      speedPart ? `Live speed: ${speedPart}` : "",
      kbps !== null ? `Audio bitrate: ${kbps} kbps` : "",
      player.read_bytes > 0 ? `Received: ${total}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    return { text, tooltip };
  }

  global.AetherQuality = { getFormatMeta, formatTelemetry };
})(window);
