async function waitForTauri() {
  for (let i = 0; i < 40; i++) {
    if (window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.event) {
      return window.__TAURI__;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("Tauri runtime bridge (window.__TAURI__) failed to initialize.");
}

function showUiError(msg) {
  const alertEl = el("streamAlert");
  if (alertEl) {
    alertEl.style.display = "block";
    alertEl.textContent = msg;
  }
  const grid = el("stationGrid");
  if (grid && grid.children.length === 0) {
    grid.innerHTML = `<div class="empty-state">${escapeHtml(msg)}</div>`;
  }
}

let tauriInvoke = null;
let tauriListen = null;
const invoke = (cmd, args) => tauriInvoke(cmd, args);
const listen = (ev, cb) => tauriListen(ev, cb);

const PIN_SVG = `<svg class="pin-ico" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.5a4.5 4.5 0 0 0-4.5 4.5c0 3.25 4.5 8.5 4.5 8.5s4.5-5.25 4.5-8.5A4.5 4.5 0 0 0 8 1.5Zm0 6.2a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4Z"/></svg>`;

const state = {
  stations: [],
  exploreStations: [],
  favorites: new Set(),
  player: null,
  scope: "all",
  query: "",
  sort: "default",
};

const el = (id) => document.getElementById(id);

function locBadgeHtml(location) {
  return `${PIN_SVG}<span>${escapeHtml(location)}</span>`;
}

const ASIA_COUNTRIES = new Set(["SG", "MY", "CN", "HK", "TW", "JP", "KR"]);

function isTop40Station(s) {
  return Boolean(s.top40) || /\btop\s*40\b|\bchr\b/i.test(s.genre || "");
}

function scopedStations() {
  if (state.scope === "explore") return state.exploreStations;
  if (state.scope === "top40") return state.stations.filter(isTop40Station);
  if (state.scope === "sg") return state.stations.filter((s) => s.country === "SG");
  if (state.scope === "my") return state.stations.filter((s) => s.country === "MY");
  if (state.scope === "cn") {
    return state.stations.filter((s) => s.country === "CN" || s.country === "HK" || s.country === "TW");
  }
  if (state.scope === "jpkr") {
    return state.stations.filter((s) => s.country === "JP" || s.country === "KR");
  }
  if (state.scope === "west") {
    return state.stations.filter((s) => !ASIA_COUNTRIES.has(s.country));
  }
  if (state.scope === "fav") return state.stations.filter((s) => state.favorites.has(s.id));
  return state.stations;
}

function fmtBadgeHtml(formatStr, extraClass = "tag tag-fmt") {
  const m = window.AetherQuality.getFormatMeta(formatStr);
  return `<span class="${extraClass} tier-${m.tier}" title="${escapeHtml(m.tooltip)}"><span>${escapeHtml(m.label)} · ${escapeHtml(m.raw)}</span></span>`;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderNowPlaying() {
  const p = state.player;
  if (!p) return;

  const deck = el("nowDeck");
  const alertEl = el("streamAlert");
  if (p.error) {
    alertEl.style.display = "block";
    alertEl.textContent = p.error;
  } else {
    alertEl.style.display = "none";
  }

  if (window.AetherAudio) {
    window.AetherAudio.syncMediaSession(p);
  }

  const isPlaying = p.status === "playing" || p.status === "buffering";
  deck.classList.toggle("is-playing", isPlaying);

  const playBtn = el("playPauseBtn");
  playBtn.innerHTML = isPlaying ? "&#10074;&#10074;" : "&#9654;";

  const muteBtn = el("muteBtn");
  muteBtn.innerHTML = p.muted || p.volume === 0 ? "&#128263;" : "&#128266;";
  el("volumeSlider").value = p.volume;

  const statusBadge = el("nowStatus");
  const tagsEl = el("nowTags");
  const trackEl = el("nowTrack");
  const artBox = el("nowArtBox");
  const artImg = el("nowArtImg");

  const nextArt = p.artwork_url || "";
  if (artBox && artImg) {
    if (nextArt) {
      if (artImg.dataset.src !== nextArt) {
        artImg.dataset.src = nextArt;
        artImg.onload = () => {
          if (artImg.dataset.src === nextArt) {
            artImg.style.display = "block";
            artBox.classList.add("has-art");
          }
        };
        artImg.onerror = () => {
          artImg.style.display = "none";
          artBox.classList.remove("has-art");
        };
        artImg.src = nextArt;
      }
    } else {
      artImg.dataset.src = "";
      artImg.removeAttribute("src");
      artImg.style.display = "none";
      artBox.classList.remove("has-art");
    }
  }

  if (!p.station) {
    el("nowStation").textContent = "Pick a station to tune in";
    statusBadge.style.display = "none";
    tagsEl.innerHTML = "";
    trackEl.textContent =
      "Live track title appears automatically for stations that broadcast metadata";
    trackEl.classList.add("muted");
    return;
  }

  const st = p.station;
  el("nowStation").textContent = st.name;
  el("nowStation").title = st.name;

  statusBadge.style.display = "inline-flex";
  statusBadge.classList.remove("buffering");
  if (p.status === "buffering") {
    statusBadge.textContent = "CONNECTING";
    statusBadge.classList.add("buffering");
  } else if (p.status === "playing") {
    statusBadge.textContent = "LIVE";
  } else if (p.status === "paused") {
    statusBadge.textContent = "PAUSED";
  } else {
    statusBadge.textContent = "STOPPED";
  }

  const tel = window.AetherQuality.formatTelemetry(p, false);
  const speedHtml = tel
    ? `<span class="tag tag-speed" title="${escapeHtml(tel.tooltip)}"><span class="speed-dot"></span><span>${escapeHtml(tel.text)}</span></span>`
    : "";

  tagsEl.innerHTML = `
    <span class="tag tag-loc" title="${escapeHtml(st.location)}">${locBadgeHtml(st.location)}</span>
    <span class="tag tag-lang" title="${escapeHtml(st.language)}"><span>${escapeHtml(st.language)}</span></span>
    ${fmtBadgeHtml(st.format)}
    ${speedHtml}
  `;

  if (p.now_playing) {
    trackEl.textContent = `♪ ${p.now_playing}`;
    trackEl.title = p.now_playing;
    trackEl.classList.remove("muted");
  } else if (p.status === "buffering") {
    trackEl.textContent = "Connecting to stream...";
    trackEl.title = "";
    trackEl.classList.add("muted");
  } else if (p.status === "playing") {
    trackEl.textContent = `Live broadcast • ${st.genre}`;
    trackEl.title = st.genre;
    trackEl.classList.add("muted");
  } else {
    trackEl.textContent = st.genre;
    trackEl.title = st.genre;
    trackEl.classList.add("muted");
  }
}

function filteredStations() {
  let list = scopedStations();

  if (state.scope !== "explore") {
    const q = state.query.trim().toLowerCase();
    if (q) {
      list = list.filter((s) =>
        [s.name, s.location, s.language, s.genre, s.country, s.format]
          .join(" ")
          .toLowerCase()
          .includes(q)
      );
    }
  }

  if (state.sort === "quality-desc") {
    list = [...list].sort(
      (a, b) =>
        window.AetherQuality.getFormatMeta(b.format).score -
        window.AetherQuality.getFormatMeta(a.format).score
    );
  } else if (state.sort === "quality-asc") {
    list = [...list].sort(
      (a, b) =>
        window.AetherQuality.getFormatMeta(a.format).score -
        window.AetherQuality.getFormatMeta(b.format).score
    );
  }

  return list;
}

function renderStations() {
  const grid = el("stationGrid");
  const list = filteredStations();
  const activeId = state.player?.station?.id;
  const isExplore = state.scope === "explore";

  if (isExplore) {
    el("stationCountLabel").textContent = `${list.length} global results • ${state.stations.length} saved stations`;
  } else if (list.length !== state.stations.length) {
    el("stationCountLabel").textContent = `Showing ${list.length} of ${state.stations.length} stations • Singapore & World`;
  } else {
    el("stationCountLabel").textContent = `${state.stations.length} curated stations • Singapore & World`;
  }

  if (list.length === 0) {
    grid.innerHTML = `<div class="empty-state">${
      isExplore
        ? 'Search above or pick a country to discover thousands of live global stations.'
        : "No stations match the current filters."
    }</div>`;
    return;
  }

  const savedKeys = isExplore
    ? new Set(state.stations.flatMap((x) => [x.id, x.url]))
    : null;

  grid.innerHTML = list
    .map((st) => {
      const isActive = activeId === st.id && state.player?.status !== "stopped";
      const isFav = state.favorites.has(st.id);
      const isSaved = isExplore && (savedKeys.has(st.id) || savedKeys.has(st.url));

      return `
      <div class="card ${isActive ? "active" : ""}" data-id="${escapeHtml(st.id)}">
        <div class="card-head">
          <div class="card-title-wrap">
            <div class="card-name" title="${escapeHtml(st.name)}">${escapeHtml(st.name)}</div>
            <div class="card-genre" title="${escapeHtml(st.genre)}">${escapeHtml(st.genre)}</div>
          </div>
          <div class="card-actions">
            ${
              isExplore
                ? `<button class="mini-action save-btn ${isSaved ? "saved-on" : ""}" data-save="${escapeHtml(st.id)}" title="${
                    isSaved ? "Saved in My Stations" : "Save to My Stations"
                  }" ${isSaved ? "disabled" : ""}>${isSaved ? "✓" : "+"}</button>`
                : `<button class="mini-action fav-btn ${isFav ? "fav-on" : ""}" data-fav="${escapeHtml(st.id)}" title="${
                    isFav ? "Remove Favorite" : "Add Favorite"
                  }">${isFav ? "★" : "☆"}</button>`
            }
            ${
              st.custom
                ? `<button class="mini-action del-btn" data-del="${escapeHtml(st.id)}" title="Remove Custom Station">✕</button>`
                : ""
            }
          </div>
        </div>
        <div class="card-loc" title="${escapeHtml(st.location)}">
          ${locBadgeHtml(st.location)}
        </div>
        <div class="card-footer">
          <span class="tag tag-lang" title="${escapeHtml(st.language)}"><span>${escapeHtml(st.language)}</span></span>
          ${fmtBadgeHtml(st.format)}
        </div>
      </div>`;
    })
    .join("");

  grid.querySelectorAll(".card").forEach((card) => {
    card.addEventListener("click", async (e) => {
      if (e.target.closest(".mini-action")) return;
      const id = card.dataset.id;
      try {
        if (isExplore) {
          const st = state.exploreStations.find((x) => x.id === id);
          if (st) await invoke("play_external_station", { station: st });
        } else {
          await invoke("play_station", { stationId: id });
        }
      } catch (err) {
        showUiError(String(err));
      }
    });
  });

  grid.querySelectorAll(".fav-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const favs = await invoke("toggle_favorite", { stationId: btn.dataset.fav });
      state.favorites = new Set(favs);
      renderStations();
    });
  });

  grid.querySelectorAll(".save-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (btn.disabled) return;
      const st = state.exploreStations.find((x) => x.id === btn.dataset.save);
      if (!st) return;
      state.stations = await invoke("add_custom_station", { station: st });
      renderStations();
    });
  });

  grid.querySelectorAll(".del-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      state.stations = await invoke("remove_custom_station", {
        stationId: btn.dataset.del,
      });
      renderStations();
    });
  });
}

async function runExploreSearch() {
  const country = el("discoverCountry").value;
  const query = el("discoverInput").value;
  el("discoverStatus").textContent = "Searching...";
  try {
    const rows = await invoke("search_world_stations", {
      query: query || null,
      country: country || null,
    });
    state.exploreStations = rows;
    el("discoverStatus").textContent = `${rows.length} live stations`;
    renderStations();
  } catch (err) {
    el("discoverStatus").textContent = `Error: ${err}`;
  }
}

async function init() {
  window.addEventListener("error", (e) => showUiError(`UI Error: ${e.message}`));
  window.addEventListener("unhandledrejection", (e) => showUiError(`Error: ${e.reason}`));
  try {
    const tauri = await waitForTauri();
    tauriInvoke = tauri.core.invoke;
    tauriListen = tauri.event.listen;

    if (window.AetherAudio) {
      await window.AetherAudio.init(invoke, listen);
    }

    const boot = await invoke("get_bootstrap");
    state.stations = Array.isArray(boot?.stations) ? boot.stations : [];
    state.favorites = new Set(Array.isArray(boot?.favorites) ? boot.favorites : []);
    state.player = boot.player;
    el("widgetOnMinToggle").checked = Boolean(boot?.settings?.widget_on_minimize);

    renderNowPlaying();
    renderStations();

  await listen("player-state", (event) => {
    const prevId = state.player?.station?.id;
    const prevStopped = state.player?.status === "stopped";
    state.player = event.payload;
    renderNowPlaying();
    const nextId = state.player?.station?.id;
    const nextStopped = state.player?.status === "stopped";
    if (prevId !== nextId || prevStopped !== nextStopped) {
      renderStations();
    }
  });

  await listen("favorites-updated", (event) => {
    state.favorites = new Set(event.payload);
    renderStations();
  });

  await listen("stations-updated", (event) => {
    state.stations = event.payload;
    renderStations();
  });

  el("scopeTabs").querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      el("scopeTabs")
        .querySelectorAll(".tab-btn")
        .forEach((b) => {
          b.classList.remove("active");
          b.setAttribute("aria-selected", "false");
        });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      state.scope = btn.dataset.scope;
      const isExplore = state.scope === "explore";
      el("curatedControls").style.display = isExplore ? "none" : "flex";
      el("discoverBar").style.display = isExplore ? "flex" : "none";
      if (isExplore && state.exploreStations.length === 0) {
        runExploreSearch();
      } else {
        renderStations();
      }
    });
  });

  el("searchInput").addEventListener("input", (e) => {
    state.query = e.target.value;
    renderStations();
  });

  const syncSort = (val) => {
    state.sort = val;
    el("sortSelect").value = val;
    el("discoverSortSelect").value = val;
    renderStations();
  };
  el("sortSelect").addEventListener("change", (e) => syncSort(e.target.value));
  el("discoverSortSelect").addEventListener("change", (e) => syncSort(e.target.value));

  el("discoverInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") runExploreSearch();
  });
  el("discoverCountry").addEventListener("change", runExploreSearch);
  el("discoverSearchBtn").addEventListener("click", runExploreSearch);

  el("playPauseBtn").addEventListener("click", () => invoke("toggle_play_pause"));
  el("stopBtn").addEventListener("click", () => invoke("stop_playback"));
  el("prevBtn").addEventListener("click", () => invoke("step_station", { direction: -1 }));
  el("nextBtn").addEventListener("click", () => invoke("step_station", { direction: 1 }));

  el("volumeSlider").addEventListener("input", (e) => {
    invoke("set_volume", { volume: Number(e.target.value) });
  });

  el("muteBtn").addEventListener("click", () => {
    const muted = !(state.player?.muted ?? false);
    invoke("set_mute", { muted });
  });

  el("popWidgetBtn").addEventListener("click", () => invoke("show_widget"));

  el("widgetOnMinToggle").addEventListener("change", (e) => {
    invoke("update_settings", { widgetOnMinimize: e.target.checked });
  });

  // Add Station Modal
  const modal = el("addModal");
  const closeModal = () => modal.classList.remove("open");
  el("addStationBtn").addEventListener("click", () => {
    modal.classList.add("open");
    el("fName")?.focus();
  });
  el("cancelModalBtn").addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.classList.contains("open")) {
      closeModal();
    }
  });

  el("addStationForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = el("fName").value.trim();
    const location = el("fLocation").value.trim();
    const country = el("fCountry").value.trim().toUpperCase();
    const language = el("fLanguage").value.trim();
    const genre = el("fGenre").value.trim() || "Custom Radio";
    const url = el("fUrl").value.trim();
    const station = {
      id: `custom-${Date.now()}`,
      name,
      location,
      country,
      language,
      genre,
      format: "Stream",
      url,
      custom: true,
      top40: /\btop\s*40\b|\bchr\b/i.test(genre),
    };
    state.stations = await invoke("add_custom_station", { station });
    el("addStationForm").reset();
    modal.classList.remove("open");
    renderStations();
  });
  } catch (err) {
    showUiError(`Failed to load stations: ${err && err.message ? err.message : err}`);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
