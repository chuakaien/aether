package com.chuakaien.aether.ui

import android.app.Application
import android.content.ComponentName
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.chuakaien.aether.data.AppSettings
import com.chuakaien.aether.data.Station
import com.chuakaien.aether.data.StationRepository
import com.chuakaien.aether.data.StationScope
import com.chuakaien.aether.player.PlaybackBus
import com.chuakaien.aether.player.PlaybackUiState
import com.chuakaien.aether.player.RadioPlaybackService
import com.google.common.util.concurrent.ListenableFuture
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.guava.await
import kotlinx.coroutines.launch

data class DiscoverState(
    val query: String = "",
    val countryCode: String = "ALL",
    val stations: List<Station> = emptyList(),
    val loading: Boolean = false,
    val error: String? = null,
    val hasLoaded: Boolean = false,
)

data class MainUiState(
    val selectedScope: StationScope = StationScope.TOP40,
    val searchQuery: String = "",
    val visibleStations: List<Station> = emptyList(),
    val totalStations: Int = 0,
    val top40Count: Int = 0,
    val favorites: Set<String> = emptySet(),
    val settings: AppSettings = AppSettings(),
    val playback: PlaybackUiState = PlaybackUiState(),
    val discover: DiscoverState = DiscoverState(),
)

class RadioViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = StationRepository.getInstance(application)

    private val _selectedScope = MutableStateFlow(repository.settings.value.lastScope)
    private val _searchQuery = MutableStateFlow("")
    private val _discover = MutableStateFlow(DiscoverState())

    private var controllerFuture: ListenableFuture<MediaController>? = null
    private var mediaController: MediaController? = null
    private var autoResumeAttempted = false

    private data class BrowserInputs(
        val stations: List<Station>,
        val favorites: Set<String>,
        val scope: StationScope,
        val query: String,
        val discover: DiscoverState,
    )

    private val browserInputs = combine(
        repository.stations,
        repository.favorites,
        _selectedScope,
        _searchQuery,
        _discover,
    ) { stations, favs, scope, query, discover ->
        BrowserInputs(stations, favs, scope, query, discover)
    }

    val uiState: StateFlow<MainUiState> = combine(
        browserInputs,
        repository.settings,
        PlaybackBus.state,
    ) { inputs, settings, playback ->
        val scoped = StationRepository.filterByScope(
            scope = inputs.scope,
            allStations = inputs.stations,
            favorites = inputs.favorites,
            exploreStations = inputs.discover.stations,
        )
        val q = inputs.query.trim().lowercase()
        val filtered = if (q.isEmpty() || inputs.scope == StationScope.DISCOVER) {
            scoped
        } else {
            scoped.filter { st ->
                st.name.lowercase().contains(q) ||
                    st.location.lowercase().contains(q) ||
                    st.genre.lowercase().contains(q) ||
                    st.language.lowercase().contains(q)
            }
        }
        MainUiState(
            selectedScope = inputs.scope,
            searchQuery = inputs.query,
            visibleStations = filtered,
            totalStations = inputs.stations.size,
            top40Count = inputs.stations.count { it.isTop40 },
            favorites = inputs.favorites,
            settings = settings,
            playback = playback,
            discover = inputs.discover,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = MainUiState(selectedScope = repository.settings.value.lastScope),
    )

    init {
        connectMediaController()
    }

    private fun connectMediaController() {
        val app = getApplication<Application>()
        val token = SessionToken(app, ComponentName(app, RadioPlaybackService::class.java))
        val future = MediaController.Builder(app, token).buildAsync()
        controllerFuture = future
        viewModelScope.launch {
            runCatching {
                val controller = future.await()
                mediaController = controller
                maybeAutoResume(controller)
            }
        }
    }

    private fun maybeAutoResume(controller: MediaController) {
        if (autoResumeAttempted) return
        autoResumeAttempted = true
        val settings = repository.settings.value
        if (!settings.autoResumeOnOpen) return
        if (controller.isPlaying || controller.mediaItemCount > 0) return

        val lastId = settings.lastStationId ?: return
        val lastStation = repository.findStationById(lastId) ?: return
        val scopeList = repository.stationsForScope(settings.lastScope)
            .takeIf { list -> list.any { it.id == lastStation.id } }
            ?: repository.stations.value

        playStationFromList(lastStation, scopeList)
    }

    fun selectScope(scope: StationScope) {
        _selectedScope.value = scope
        if (scope != StationScope.DISCOVER) {
            repository.updateSettings { it.copy(lastScope = scope) }
        } else if (!_discover.value.hasLoaded && !_discover.value.loading) {
            runDiscoverSearch()
        }
    }

    fun setSearchQuery(query: String) {
        _searchQuery.value = query
    }

    fun setDiscoverQuery(query: String) {
        _discover.value = _discover.value.copy(query = query)
    }

    fun setDiscoverCountry(countryCode: String) {
        _discover.value = _discover.value.copy(countryCode = countryCode)
        runDiscoverSearch()
    }

    fun runDiscoverSearch() {
        val current = _discover.value
        _discover.value = current.copy(loading = true, error = null)
        viewModelScope.launch {
            val result = repository.searchRadioBrowser(
                query = current.query,
                countryCode = current.countryCode,
            )
            result.onSuccess { list ->
                _discover.value = _discover.value.copy(
                    stations = list,
                    loading = false,
                    error = null,
                    hasLoaded = true,
                )
            }.onFailure { err ->
                _discover.value = _discover.value.copy(
                    loading = false,
                    error = err.message ?: "Failed to load global stations",
                    hasLoaded = true,
                )
            }
        }
    }

    fun playStation(station: Station) {
        val list = uiState.value.visibleStations.ifEmpty { listOf(station) }
        playStationFromList(station, list)
    }

    private fun playStationFromList(station: Station, list: List<Station>) {
        val controller = mediaController ?: return
        val queue = if (list.any { it.id == station.id }) list else listOf(station) + list
        val startIndex = queue.indexOfFirst { it.id == station.id }.coerceAtLeast(0)
        val items = queue.map { RadioPlaybackService.stationToMediaItem(it) }
        controller.setMediaItems(items, startIndex, 0L)
        controller.prepare()
        controller.play()
        repository.recordLastPlayed(station.id)
    }

    fun togglePlayPause() {
        val controller = mediaController ?: return
        val state = PlaybackBus.state.value
        if (state.isActive) {
            controller.pause()
        } else if (controller.mediaItemCount > 0) {
            controller.prepare()
            controller.play()
        } else {
            // Start last station or first visible station
            val fallback = repository.settings.value.lastStationId?.let { repository.findStationById(it) }
                ?: uiState.value.visibleStations.firstOrNull()
                ?: repository.stations.value.firstOrNull()
            if (fallback != null) {
                playStation(fallback)
            }
        }
    }

    fun skipNext() {
        val controller = mediaController ?: return
        if (controller.mediaItemCount > 1) {
            controller.seekToNext()
            controller.prepare()
            controller.play()
        } else {
            val list = uiState.value.visibleStations
            if (list.isNotEmpty()) {
                val curId = PlaybackBus.state.value.station?.id
                val idx = list.indexOfFirst { it.id == curId }
                val next = list[(idx + 1) % list.size]
                playStationFromList(next, list)
            }
        }
    }

    fun skipPrevious() {
        val controller = mediaController ?: return
        if (controller.mediaItemCount > 1) {
            controller.seekToPrevious()
            controller.prepare()
            controller.play()
        } else {
            val list = uiState.value.visibleStations
            if (list.isNotEmpty()) {
                val curId = PlaybackBus.state.value.station?.id
                val idx = list.indexOfFirst { it.id == curId }
                val prev = if (idx <= 0) list.last() else list[idx - 1]
                playStationFromList(prev, list)
            }
        }
    }

    fun toggleFavorite(station: Station) {
        if (repository.findStationById(station.id) == null) {
            repository.saveDiscoverStationToLibrary(station)
        }
        repository.toggleFavorite(station.id)
    }

    fun addCustomStation(
        name: String,
        url: String,
        location: String,
        country: String,
        language: String,
        genre: String,
        format: String,
    ) {
        val added = repository.addCustomStation(
            name = name,
            url = url,
            location = location,
            country = country,
            language = language,
            genre = genre,
            format = format,
        )
        playStation(added)
    }

    fun deleteCustomStation(stationId: String) {
        repository.deleteCustomStation(stationId)
    }

    fun setAutoResume(enabled: Boolean) {
        repository.updateSettings { it.copy(autoResumeOnOpen = enabled) }
    }

    fun setKeepScreenOn(enabled: Boolean) {
        repository.updateSettings { it.copy(keepScreenOn = enabled) }
    }

    fun setAutoOverlayOnLeave(enabled: Boolean) {
        repository.updateSettings { it.copy(autoOverlayOnLeave = enabled) }
    }

    override fun onCleared() {
        controllerFuture?.let { MediaController.releaseFuture(it) }
        controllerFuture = null
        mediaController = null
        super.onCleared()
    }
}
