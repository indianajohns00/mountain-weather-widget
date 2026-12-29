'use strict';

(() => {
  const api = window.widget;

  const RISK_VALUES = new Set([
    'low',
    'moderate',
    'considerable',
    'high',
    'extreme',
    'earlyseason',
    'norating'
  ]);

  const ELEVATIONS = [
    { key: 'alp', label: 'Alpine' },
    { key: 'tln', label: 'Treeline' },
    { key: 'btl', label: 'Below treeline' }
  ];

  const AUTO_REFRESH_MS = 30 * 60 * 1000;
  const WEATHER_POPULATE_DELAY_MS = 900;
  const WEATHER_LOAD_TIMEOUT_MS = 9000;
  const SPOTWX_POPULATE_DELAY_MS = 1500;
  const SPOTWX_LOAD_TIMEOUT_MS = 15000;
  const PLACE_SEARCH_DELAY_MS = 500;
  const MIN_PLACE_QUERY_LENGTH = 2;
  const MAP_DEFAULT_ZOOM = 10;
  const PLACE_SEARCH_DEFAULT = 'Type a place name and choose a suggestion to fill the coordinates. You can also type your own label.';
  const WEATHER_PROVIDER_META = {
    windy: {
      label: 'Windy.com',
      shortLabel: 'Windy',
      loading: 'Loading Windy forecast…'
    },
    spotwx: {
      label: 'SpotWx',
      shortLabel: 'SpotWx',
      loading: 'Loading SpotWx forecast…'
    }
  };
  const PACKING_DATA = window.PACKING_CHECKLIST_DATA;
  const darkSchemeMedia = window.matchMedia('(prefers-color-scheme: dark)');

  const state = {
    config: null,
    regions: null,
    regionsLoading: false,
    regionsError: null,
    avalanche: null,
    avalancheLoading: true,
    avalancheError: null,
    refreshWarning: null,
    selectedDay: 0,
    avalancheSeq: 0,
    weatherSeq: 0,
    weatherLoading: true,
    weatherFallbackTimer: null,
    settingsOpen: false,
    settingsSaving: false,
    providerSaving: false,
    placeSearchResults: [],
    placeSearchActiveIndex: -1,
    placeSearchSeq: 0,
    placeSearchLoading: false,
    placeSearchTimer: null,
    mapOpen: false,
    mapLookupSeq: 0,
    activeView: 'conditions',
    packSections: {},
    packTooltip: {
      pinned: null,
      hovered: null,
      focused: null,
      shownButton: null
    },
    pinSupported: false,
    resizeFrame: null
  };

  const els = {
    shell: document.getElementById('shell'),
    panel: document.getElementById('panel'),
    hero: document.getElementById('hero'),
    content: document.getElementById('content'),
    viewSwitch: document.getElementById('view-switch'),
    conditionsTab: document.getElementById('conditions-tab'),
    packingTab: document.getElementById('packing-tab'),
    conditionsView: document.getElementById('conditions-view'),
    packingView: document.getElementById('packing-view'),
    packingActivityLabel: document.getElementById('packing-activity-label'),
    packingClear: document.getElementById('packing-clear'),
    packingIntro: document.getElementById('packing-intro'),
    packingContent: document.getElementById('packing-content'),
    packingNote: document.getElementById('packing-note'),
    packTooltip: document.getElementById('pack-tooltip'),
    placePrimary: document.getElementById('place-primary'),
    placeSecondary: document.getElementById('place-secondary'),
    pinButton: document.getElementById('pin-button'),
    themeButton: document.getElementById('theme-button'),
    refreshButton: document.getElementById('refresh-button'),
    settingsButton: document.getElementById('settings-button'),
    closeButton: document.getElementById('close-button'),
    weatherFrame: document.getElementById('weather-frame'),
    weatherLoadingText: document.getElementById('weather-loading-text'),
    weatherProviderLink: document.getElementById('weather-provider-link'),
    weatherMapCredit: document.getElementById('weather-map-credit'),
    weatherProviderButtons: Array.from(document.querySelectorAll('[data-weather-provider]')),
    weatherWrap: document.getElementById('weather-wrap'),
    avalancheCard: document.getElementById('avalanche-card'),
    avalancheLoading: document.getElementById('avalanche-loading'),
    avalancheError: document.getElementById('avalanche-error'),
    avalancheErrorMessage: document.getElementById('avalanche-error-message'),
    avalancheRetry: document.getElementById('avalanche-retry'),
    avalancheSettings: document.getElementById('avalanche-settings'),
    avalancheData: document.getElementById('avalanche-data'),
    avalancheSource: document.getElementById('avalanche-source'),
    avalancheTitle: document.getElementById('avalanche-title'),
    autoPill: document.getElementById('auto-pill'),
    spawBanner: document.getElementById('spaw-banner'),
    dayTabs: document.getElementById('day-tabs'),
    dangerGrid: document.getElementById('danger-grid'),
    noRatings: document.getElementById('no-ratings'),
    problemRow: document.getElementById('problem-row'),
    problemChips: document.getElementById('problem-chips'),
    highlight: document.getElementById('avalanche-highlight'),
    issued: document.getElementById('avalanche-issued'),
    avalancheLink: document.getElementById('avalanche-link'),
    avalancheWarning: document.getElementById('avalanche-warning'),
    settingsBackdrop: document.getElementById('settings-backdrop'),
    sheet: document.getElementById('settings-sheet'),
    settingsClose: document.getElementById('settings-close'),
    settingsForm: document.getElementById('settings-form'),
    themeSelect: document.getElementById('theme-select'),
    activitySelect: document.getElementById('activity-select'),
    placeInput: document.getElementById('place-input'),
    placeSuggestions: document.getElementById('place-suggestions'),
    placeSearchStatus: document.getElementById('place-search-status'),
    latitudeInput: document.getElementById('latitude-input'),
    longitudeInput: document.getElementById('longitude-input'),
    mapPickRow: document.getElementById('map-pick-row'),
    mapPickButton: document.getElementById('map-pick-button'),
    mapPicker: document.getElementById('map-picker'),
    mapCanvas: document.getElementById('map-canvas'),
    mapStatus: document.getElementById('map-status'),
    mapCancel: document.getElementById('map-cancel'),
    mapApply: document.getElementById('map-apply'),
    regionSelect: document.getElementById('region-select'),
    regionHelp: document.getElementById('region-help'),
    pinCheckbox: document.getElementById('pin-checkbox'),
    pinRow: document.getElementById('pin-row'),
    pinUnavailable: document.getElementById('pin-unavailable'),
    settingsError: document.getElementById('settings-error'),
    settingsCancel: document.getElementById('settings-cancel'),
    settingsSave: document.getElementById('settings-save'),
    liveStatus: document.getElementById('live-status')
  };

  let leafletMap = null;
  let leafletMarker = null;
  let mapSelection = null;
  let mapLookupInFlight = false;
  let packingSaveChain = Promise.resolve();

  init();

  async function init() {
    if (!api) {
      showFatalError('This page needs to be opened inside the desktop widget.');
      return;
    }

    bindEvents();
    setupResizeObserver();
    updateRefreshButton();

    try {
      state.config = await api.getConfig();
    } catch {
      showFatalError('The widget settings could not be read.');
      return;
    }

    applyConfigToUi();
    updatePinButton();
    api.getCapabilities()
      .then((result) => applyCapabilities(result && result.ok ? result : null))
      .catch(() => applyCapabilities(null));
    loadWeather();
    loadAvalanche({ reset: true });
    loadRegions({ silent: true });

    window.setInterval(() => {
      if (!state.config || document.hidden || state.settingsOpen || state.settingsSaving) return;
      if (state.avalancheLoading || state.weatherLoading) return;
      loadWeather();
      loadAvalanche();
    }, AUTO_REFRESH_MS);
  }

  function bindEvents() {
    els.pinButton.addEventListener('click', togglePin);
    els.themeButton.addEventListener('click', toggleTheme);
    els.weatherProviderButtons.forEach((button) => {
      button.addEventListener('click', () => setWeatherProvider(button.dataset.weatherProvider));
    });
    els.refreshButton.addEventListener('click', manualRefresh);
    els.settingsButton.addEventListener('click', openSettings);
    els.closeButton.addEventListener('click', closeWidget);
    els.avalancheRetry.addEventListener('click', () => loadAvalanche({ reset: true }));
    els.avalancheSettings.addEventListener('click', openSettings);
    els.dayTabs.addEventListener('click', handleDayClick);
    els.settingsClose.addEventListener('click', closeSettings);
    els.settingsCancel.addEventListener('click', closeSettings);
    els.settingsForm.addEventListener('submit', saveSettings);
    els.settingsForm.addEventListener('input', hideSettingsError);
    els.placeInput.addEventListener('input', handlePlaceInput);
    els.placeInput.addEventListener('keydown', handlePlaceKeydown);
    els.placeInput.addEventListener('blur', handlePlaceBlur);
    els.placeSuggestions.addEventListener('pointerdown', handlePlaceSuggestionPointerDown);
    els.mapPickButton.addEventListener('click', openMapPicker);
    els.mapCancel.addEventListener('click', () => closeMapPicker());
    els.mapApply.addEventListener('click', useMapSpot);
    els.conditionsTab.addEventListener('click', () => setActiveView('conditions'));
    els.packingTab.addEventListener('click', () => setActiveView('packing'));
    els.viewSwitch.addEventListener('keydown', handleViewKeydown);
    els.packingClear.addEventListener('click', clearPackingChecklist);
    els.packingContent.addEventListener('change', handlePackingChange);
    darkSchemeMedia.addEventListener('change', updateThemeButton);
    document.addEventListener('click', handleExternalClick);
    document.addEventListener('click', handlePackingOutsideClick);
    document.addEventListener('keydown', handleKeydown);
    window.addEventListener('resize', () => hidePackTooltip({ clear: true }));
  }

  function setupResizeObserver() {
    const sendHeight = () => {
      if (state.resizeFrame !== null) return;
      state.resizeFrame = requestAnimationFrame(() => {
        state.resizeFrame = null;
        if (!api) return;
        const height = Math.ceil(els.shell.getBoundingClientRect().height);
        if (Number.isFinite(height) && height > 0) api.setHeight(height);
      });
    };

    const observer = new ResizeObserver(sendHeight);
    observer.observe(els.shell);
    window.addEventListener('load', sendHeight);
  }

  function splitPlaceName(value) {
    const parts = String(value || '').split(',');
    const primary = (parts.shift() || '').trim() || 'Local forecast';
    const secondary = parts.join(',').trim();
    return { primary, secondary };
  }

  function formatCoordinate(value) {
    return Number(Number(value).toFixed(5)).toString();
  }

  function getWeatherProvider() {
    return state.config?.weatherProvider === 'spotwx' ? 'spotwx' : 'windy';
  }

  function getWeatherProviderMeta(provider = getWeatherProvider()) {
    return WEATHER_PROVIDER_META[provider] || WEATHER_PROVIDER_META.windy;
  }

  function buildWindyMapUrl() {
    const latitude = formatCoordinate(state.config.latitude);
    const longitude = formatCoordinate(state.config.longitude);
    return `https://www.windy.com/${latitude}/${longitude}?temp,${latitude},${longitude},8`;
  }

  function buildWindyEmbedUrl() {
    const latitude = String(state.config.latitude);
    const longitude = String(state.config.longitude);
    const params = new URLSearchParams({
      type: 'forecast',
      lat: latitude,
      lon: longitude,
      detailLat: latitude,
      detailLon: longitude,
      zoom: '7',
      level: 'surface',
      overlay: 'temp',
      product: 'ecmwf',
      calendar: 'now',
      metricWind: 'km/h',
      metricTemp: '°C',
      metricRain: 'mm'
    });
    params.set('refresh', String(Date.now()));
    return `https://embed.windy.com/embed2.html?${params.toString()}`;
  }

  function buildSpotWxUrl({ refresh = false } = {}) {
    const latitude = Number(state.config.latitude);
    const longitude = Number(state.config.longitude);
    // HRDPS Continental gives a higher-resolution North American forecast;
    // GDPS covers the rest of the world.
    const model = latitude >= 15 && latitude <= 75 && longitude >= -170 && longitude <= -40
      ? 'hrdps_continental'
      : 'gdps_15km';
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const params = new URLSearchParams({
      model,
      lat: String(latitude),
      lon: String(longitude),
      tz: timezone
    });
    if (refresh) params.set('refresh', String(Date.now()));
    return `https://spotwx.com/products/grib_index.php?${params.toString()}`;
  }

  function buildWeatherEmbedUrl(provider = getWeatherProvider()) {
    return provider === 'spotwx'
      ? buildSpotWxUrl({ refresh: true })
      : buildWindyEmbedUrl();
  }

  function updateWeatherProviderUi() {
    if (!state.config) return;
    const provider = getWeatherProvider();
    const meta = getWeatherProviderMeta(provider);
    els.weatherProviderButtons.forEach((button) => {
      const active = button.dataset.weatherProvider === provider;
      button.setAttribute('aria-pressed', String(active));
      button.disabled = state.providerSaving;
    });

    const providerUrl = provider === 'spotwx' ? buildSpotWxUrl() : buildWindyMapUrl();
    els.weatherProviderLink.textContent = meta.label;
    els.weatherProviderLink.href = providerUrl;
    els.weatherProviderLink.setAttribute('aria-label', `Open the ${meta.label} forecast for ${state.config.placeName}`);
    els.weatherMapCredit.hidden = provider !== 'windy';
    els.weatherFrame.title = `${meta.shortLabel} weather forecast for ${state.config.placeName}`;
    els.weatherLoadingText.textContent = meta.loading;
    els.weatherWrap.classList.toggle('is-spotwx', provider === 'spotwx');
  }

  function setPlaceSearchStatus(message, isError = false) {
    els.placeSearchStatus.textContent = message;
    els.placeSearchStatus.classList.toggle('is-error', Boolean(isError));
  }

  function hidePlaceSuggestions() {
    els.placeSuggestions.hidden = true;
    els.placeSuggestions.replaceChildren();
    els.placeInput.setAttribute('aria-expanded', 'false');
    els.placeInput.removeAttribute('aria-activedescendant');
    state.placeSearchResults = [];
    state.placeSearchActiveIndex = -1;
  }

  function resetPlaceSearch() {
    if (state.placeSearchTimer) {
      clearTimeout(state.placeSearchTimer);
      state.placeSearchTimer = null;
    }
    state.placeSearchSeq += 1;
    state.placeSearchLoading = false;
    hidePlaceSuggestions();
    setPlaceSearchStatus(PLACE_SEARCH_DEFAULT);
  }

  function updatePlaceSearchActiveOption() {
    const options = [...els.placeSuggestions.querySelectorAll('[role="option"]')];
    options.forEach((option, index) => {
      option.setAttribute('aria-selected', String(index === state.placeSearchActiveIndex));
    });
    const active = state.placeSearchActiveIndex;
    if (active >= 0 && options[active]) {
      els.placeInput.setAttribute('aria-activedescendant', options[active].id);
      options[active].scrollIntoView({ block: 'nearest' });
    } else {
      els.placeInput.removeAttribute('aria-activedescendant');
    }
  }

  function renderPlaceSuggestions() {
    const fragment = document.createDocumentFragment();
    state.placeSearchResults.forEach((place, index) => {
      const option = document.createElement('div');
      option.className = 'place-suggestion';
      option.id = `place-option-${index}`;
      option.dataset.placeIndex = String(index);
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', String(index === state.placeSearchActiveIndex));
      option.setAttribute('aria-label', place.label);
      option.tabIndex = -1;

      const name = document.createElement('span');
      name.className = 'place-suggestion-name';
      name.textContent = place.name;
      option.append(name);

      if (place.detail) {
        const detail = document.createElement('span');
        detail.className = 'place-suggestion-detail';
        detail.textContent = place.detail;
        option.append(detail);
      }

      fragment.append(option);
    });
    els.placeSuggestions.replaceChildren(fragment);
    els.placeSuggestions.hidden = false;
    els.placeInput.setAttribute('aria-expanded', 'true');
    updatePlaceSearchActiveOption();
  }

  function handlePlaceInput() {
    if (state.placeSearchTimer) {
      clearTimeout(state.placeSearchTimer);
      state.placeSearchTimer = null;
    }
    const seq = ++state.placeSearchSeq;
    state.placeSearchLoading = false;
    hidePlaceSuggestions();

    const query = els.placeInput.value.trim();
    if (query.length < MIN_PLACE_QUERY_LENGTH) {
      setPlaceSearchStatus(PLACE_SEARCH_DEFAULT);
      return;
    }

    setPlaceSearchStatus('Searching places…');
    state.placeSearchLoading = true;
    state.placeSearchTimer = setTimeout(async () => {
      state.placeSearchTimer = null;
      const latitude = els.latitudeInput.valueAsNumber;
      const longitude = els.longitudeInput.valueAsNumber;
      const near = Number.isFinite(latitude) && Number.isFinite(longitude)
        ? { latitude, longitude }
        : null;

      let result;
      try {
        result = await api.searchPlaces(query, near);
      } catch {
        result = null;
      }
      if (seq !== state.placeSearchSeq || !state.settingsOpen) return;

      if (!result || !result.ok) {
        state.placeSearchLoading = false;
        setPlaceSearchStatus(
          result?.error || 'Place search is unavailable. You can still enter coordinates manually.',
          true
        );
        return;
      }

      const results = Array.isArray(result.results) ? result.results : [];
      if (results.length === 0) {
        state.placeSearchLoading = false;
        setPlaceSearchStatus('No matching places found. You can still type your own label and coordinates.');
        return;
      }
      state.placeSearchLoading = false;
      if (document.activeElement !== els.placeInput) return;

      state.placeSearchResults = results;
      state.placeSearchActiveIndex = 0;
      renderPlaceSuggestions();
      setPlaceSearchStatus('Select a place to fill the coordinates.');
    }, PLACE_SEARCH_DELAY_MS);
  }

  function handlePlaceKeydown(event) {
    if (els.placeSuggestions.hidden || state.placeSearchResults.length === 0) {
      if (event.key === 'Enter' && state.placeSearchLoading) {
        event.preventDefault();
      }
      return;
    }
    const count = state.placeSearchResults.length;

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const current = state.placeSearchActiveIndex;
      const next = current < 0
        ? (direction > 0 ? 0 : count - 1)
        : (current + direction + count) % count;
      state.placeSearchActiveIndex = next;
      updatePlaceSearchActiveOption();
      return;
    }

    if (event.key === 'Enter') {
      if (state.placeSearchActiveIndex < 0) return;
      event.preventDefault();
      event.stopPropagation();
      selectPlace(state.placeSearchActiveIndex);
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      hidePlaceSuggestions();
      setPlaceSearchStatus(PLACE_SEARCH_DEFAULT);
      return;
    }

    if (event.key === 'Tab') {
      hidePlaceSuggestions();
    }
  }

  function handlePlaceBlur() {
    window.setTimeout(() => {
      if (document.activeElement === els.placeInput) return;
      if (state.placeSearchTimer) {
        clearTimeout(state.placeSearchTimer);
        state.placeSearchTimer = null;
      }
      state.placeSearchSeq += 1;
      state.placeSearchLoading = false;
      hidePlaceSuggestions();
      setPlaceSearchStatus(PLACE_SEARCH_DEFAULT);
    }, 120);
  }

  function handlePlaceSuggestionPointerDown(event) {
    const option = event.target.closest('[data-place-index]');
    if (!option) return;
    event.preventDefault();
    const index = Number(option.dataset.placeIndex);
    if (!Number.isInteger(index)) return;
    selectPlace(index);
  }

  function selectPlace(index) {
    const place = state.placeSearchResults[index];
    if (!place) return;
    els.placeInput.value = place.label;
    els.latitudeInput.value = formatCoordinate(place.latitude);
    els.longitudeInput.value = formatCoordinate(place.longitude);
    hidePlaceSuggestions();
    hideSettingsError();
    setPlaceSearchStatus('Coordinates filled from the selected place.');
    if (state.mapOpen) closeMapPicker({ restoreFocus: false });
    els.placeInput.focus();
    announce(`Selected ${place.label}.`);
  }

  function normalizeLongitude(value) {
    const longitude = Number(value);
    if (!Number.isFinite(longitude)) return null;
    return ((longitude + 180) % 360 + 360) % 360 - 180;
  }

  function fallbackMapLabel(latitude, longitude) {
    return `Map location, ${formatCoordinate(latitude)}, ${formatCoordinate(longitude)}`;
  }

  function initializeMap() {
    if (leafletMap) return true;
    if (!window.L || typeof window.L.map !== 'function') return false;

    const L = window.L;
    L.Icon.Default.imagePath = 'vendor/leaflet/images/';
    leafletMap = L.map(els.mapCanvas, {
      attributionControl: false,
      minZoom: 2,
      maxZoom: 18,
      worldCopyJump: true
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19
    }).addTo(leafletMap);
    leafletMap.on('click', (event) => {
      if (!state.mapOpen || mapLookupInFlight) return;
      setMapSelection(event.latlng.lat, event.latlng.lng);
    });
    return true;
  }

  function setMapSelection(rawLatitude, rawLongitude) {
    const latitude = Number(rawLatitude);
    const longitude = normalizeLongitude(rawLongitude);
    if (!Number.isFinite(latitude) || longitude === null) return;
    const roundedLatitude = Number(latitude.toFixed(5));
    mapSelection = {
      latitude: roundedLatitude,
      longitude: Number(longitude.toFixed(5))
    };
    if (!leafletMap) return;

    const point = [mapSelection.latitude, mapSelection.longitude];
    if (!leafletMarker) {
      leafletMarker = window.L.marker(point, { interactive: false }).addTo(leafletMap);
    } else {
      leafletMarker.setLatLng(point);
    }
    els.mapStatus.textContent = `Selected ${formatCoordinate(mapSelection.latitude)}, ${formatCoordinate(mapSelection.longitude)}`;
  }

  function openMapPicker() {
    if (!state.settingsOpen || state.mapOpen) return;
    resetPlaceSearch();

    const inputLatitude = els.latitudeInput.valueAsNumber;
    const inputLongitude = els.longitudeInput.valueAsNumber;
    const configuredLatitude = Number(state.config?.latitude);
    const configuredLongitude = Number(state.config?.longitude);
    const hasInput = Number.isFinite(inputLatitude)
      && Number.isFinite(inputLongitude)
      && inputLatitude >= -90
      && inputLatitude <= 90
      && inputLongitude >= -180
      && inputLongitude <= 180;
    const hasConfigured = Number.isFinite(configuredLatitude)
      && Number.isFinite(configuredLongitude)
      && configuredLatitude >= -90
      && configuredLatitude <= 90
      && configuredLongitude >= -180
      && configuredLongitude <= 180;
    if (!hasInput && !hasConfigured) {
      setPlaceSearchStatus('Enter valid coordinates or choose a place before using the map.', true);
      return;
    }

    const startLatitude = Math.max(-85, Math.min(85, hasInput ? inputLatitude : configuredLatitude));
    const startLongitude = hasInput ? inputLongitude : configuredLongitude;
    state.mapOpen = true;
    state.mapLookupSeq += 1;
    mapLookupInFlight = false;
    els.mapPickRow.hidden = true;
    els.mapPicker.hidden = false;
    els.mapPickButton.setAttribute('aria-expanded', 'true');
    els.mapApply.disabled = false;
    els.mapCancel.disabled = false;

    if (!initializeMap()) {
      state.mapOpen = false;
      els.mapPicker.hidden = true;
      els.mapPickRow.hidden = false;
      els.mapPickButton.setAttribute('aria-expanded', 'false');
      setPlaceSearchStatus('The map could not be loaded. Enter coordinates manually.', true);
      return;
    }

    leafletMap.setView([startLatitude, startLongitude], MAP_DEFAULT_ZOOM, { animate: false });
    setMapSelection(startLatitude, startLongitude);
    requestAnimationFrame(() => {
      if (!leafletMap) return;
      leafletMap.invalidateSize();
      els.mapCanvas.focus();
      els.mapPicker.scrollIntoView({ block: 'nearest' });
    });
  }

  function closeMapPicker({ restoreFocus = true } = {}) {
    state.mapLookupSeq += 1;
    state.mapOpen = false;
    mapLookupInFlight = false;
    mapSelection = null;
    els.mapPicker.hidden = true;
    els.mapPickRow.hidden = false;
    els.mapPickButton.setAttribute('aria-expanded', 'false');
    els.mapApply.disabled = false;
    els.mapCancel.disabled = false;
    els.mapStatus.textContent = 'Selected point';
    hideSettingsError();
    if (restoreFocus) els.mapPickButton.focus({ preventScroll: true });
  }

  async function useMapSpot() {
    if (!state.mapOpen || !mapSelection || mapLookupInFlight) return;
    const selection = { ...mapSelection };
    const seq = ++state.mapLookupSeq;
    mapLookupInFlight = true;
    els.mapApply.disabled = true;
    els.mapCancel.disabled = true;
    els.mapStatus.textContent = 'Looking up the place name…';

    let label = fallbackMapLabel(selection.latitude, selection.longitude);
    let lookupError = null;
    try {
      const result = await api.reverseGeocode(selection.latitude, selection.longitude);
      if (seq !== state.mapLookupSeq || !state.mapOpen) return;
      if (result?.ok && result.place?.label) {
        label = result.place.label;
      } else {
        lookupError = result?.error || 'The place name could not be looked up.';
      }
    } catch {
      if (seq !== state.mapLookupSeq || !state.mapOpen) return;
      lookupError = 'The place name could not be looked up.';
    }

    if (seq !== state.mapLookupSeq || !state.mapOpen) return;
    mapLookupInFlight = false;
    els.latitudeInput.value = formatCoordinate(selection.latitude);
    els.longitudeInput.value = formatCoordinate(selection.longitude);
    els.placeInput.value = label;
    setPlaceSearchStatus(
      lookupError
        ? `Coordinates filled from the map. ${lookupError} You can edit the label if needed.`
        : 'Coordinates filled from the map.',
      Boolean(lookupError)
    );
    closeMapPicker({ restoreFocus: false });
    els.placeInput.focus();
    announce(`Map location set to ${label}.`);
  }

  function getPackingActivity() {
    return state.config?.activity === 'sled' ? 'sled' : 'ski';
  }

  function getPackingActivityData(activity = getPackingActivity()) {
    if (!PACKING_DATA || !PACKING_DATA.activities) return null;
    return PACKING_DATA.activities[activity] || null;
  }

  function getPackingItem(activity, itemId) {
    const item = PACKING_DATA?.items?.[itemId];
    if (!item) return null;
    const detail = PACKING_DATA?.activities?.[activity]?.itemDetails?.[itemId];
    return detail ? { ...item, detail } : item;
  }

  function getPackingItemIds(activity = getPackingActivity()) {
    const data = getPackingActivityData(activity);
    if (!data) return [];
    return [
      ...data.essentials,
      ...data.sections.flatMap((section) => section.items)
    ];
  }

  function getPackingCheckedSet(activity = getPackingActivity()) {
    const validIds = new Set(getPackingItemIds(activity));
    const stored = state.config?.checklist?.[activity];
    return new Set(
      Array.isArray(stored) ? stored.filter((id) => validIds.has(id)) : []
    );
  }

  function packingCheckedInOrder(activity, checkedSet) {
    return getPackingItemIds(activity).filter((id) => checkedSet.has(id));
  }

  function isPackingSectionOpen(activity, sectionId) {
    return Boolean(state.packSections?.[activity]?.[sectionId]);
  }

  function setPackingSectionOpen(activity, sectionId, open) {
    if (!state.packSections[activity]) state.packSections[activity] = {};
    state.packSections[activity][sectionId] = Boolean(open);
  }

  function createPackChevron() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon pack-chevron');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#icon-chevron');
    svg.append(use);
    return svg;
  }

  function renderPackingChecklist() {
    if (!els.packingContent) return;
    hidePackTooltip({ clear: true });
    const activity = getPackingActivity();
    const data = getPackingActivityData(activity);
    if (!data) {
      els.packingContent.replaceChildren();
      return;
    }

    const checked = getPackingCheckedSet(activity);
    els.packingActivityLabel.textContent = data.label;
    els.packingIntro.textContent = data.intro;
    els.packingNote.textContent = data.note;

    const fragment = document.createDocumentFragment();
    fragment.append(createPackSection(activity, {
      id: 'essentials',
      label: 'Essentials',
      items: data.essentials
    }, checked, false));
    for (const section of data.sections) {
      fragment.append(createPackSection(activity, section, checked, true));
    }

    els.packingContent.replaceChildren(fragment);
    updatePackingCounts();
  }

  function createPackSection(activity, section, checked, collapsible) {
    const sectionEl = document.createElement('section');
    sectionEl.className = 'pack-section';
    sectionEl.dataset.packSection = `${activity}-${section.id}`;

    const body = document.createElement('div');
    body.className = 'pack-section-body';
    body.id = `pack-section-${activity}-${section.id}`;

    if (collapsible) {
      const open = isPackingSectionOpen(activity, section.id);
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'pack-section-toggle';
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-controls', body.id);

      const heading = document.createElement('span');
      heading.className = 'pack-section-heading';
      const title = document.createElement('span');
      title.className = 'pack-section-title';
      title.textContent = section.label;
      const count = document.createElement('span');
      count.className = 'pack-section-count';
      heading.append(title, count);
      toggle.append(heading, createPackChevron());
      toggle.addEventListener('click', () => {
        const next = !isPackingSectionOpen(activity, section.id);
        setPackingSectionOpen(activity, section.id, next);
        toggle.setAttribute('aria-expanded', String(next));
        body.hidden = !next;
        hidePackTooltip({ clear: true });
        updatePackingCounts();
      });

      body.hidden = !open;
      sectionEl.append(toggle, body);
    } else {
      const heading = document.createElement('div');
      heading.className = 'pack-section-head';
      const title = document.createElement('h3');
      title.className = 'pack-section-title';
      title.textContent = section.label;
      const count = document.createElement('span');
      count.className = 'pack-section-count';
      heading.append(title, count);
      sectionEl.append(heading, body);
    }

    if (section.note) {
      const note = document.createElement('p');
      note.className = 'pack-section-note';
      note.textContent = section.note;
      body.append(note);
    }

    const items = Array.isArray(section.items) ? section.items : [];
    const rescueIds = items.filter((id) => PACKING_DATA.items[id]?.rescue);
    const otherIds = items.filter((id) => !PACKING_DATA.items[id]?.rescue);

    if (rescueIds.length > 0) {
      const rescueList = document.createElement('div');
      rescueList.className = 'pack-rescue-list';
      for (const id of rescueIds) {
        const item = createPackItem(activity, id, checked);
        if (item) rescueList.append(item);
      }
      body.append(rescueList);
    }

    if (otherIds.length > 0) {
      const grid = document.createElement('div');
      grid.className = 'pack-grid';
      for (const id of otherIds) {
        const item = createPackItem(activity, id, checked);
        if (item) grid.append(item);
      }
      body.append(grid);
    }

    return sectionEl;
  }

  function createPackItem(activity, itemId, checked) {
    const item = getPackingItem(activity, itemId);
    if (!item) return null;

    const inputId = `pack-${activity}-${itemId}`;
    const detailId = `pack-detail-${activity}-${itemId}`;
    const isChecked = checked.has(itemId);
    const wrapper = document.createElement('div');
    wrapper.className = 'pack-item';
    if (item.rescue) wrapper.classList.add('is-rescue');
    if (isChecked) wrapper.classList.add('is-checked');

    const label = document.createElement('label');
    label.className = 'pack-item-main';
    label.htmlFor = inputId;

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = inputId;
    input.checked = isChecked;
    input.dataset.packActivity = activity;
    input.dataset.packItem = itemId;

    const itemLabel = document.createElement('span');
    itemLabel.className = 'pack-item-label';
    itemLabel.textContent = item.label;
    label.append(input, itemLabel);

    if (item.rescue) {
      const tag = document.createElement('span');
      tag.className = 'pack-rescue-tag';
      tag.textContent = 'Rescue';
      label.append(tag);
    }

    const infoButton = document.createElement('button');
    infoButton.type = 'button';
    infoButton.className = 'pack-info-button';
    infoButton.setAttribute('aria-label', `More information about ${item.label}`);
    infoButton.setAttribute('aria-expanded', 'false');
    infoButton.setAttribute('aria-controls', 'pack-tooltip');
    infoButton.setAttribute('aria-describedby', detailId);
    infoButton.dataset.packActivity = activity;
    infoButton.dataset.packItem = itemId;
    infoButton.dataset.packLabel = item.label;
    infoButton.dataset.packDetail = item.detail;
    const glyph = document.createElement('span');
    glyph.setAttribute('aria-hidden', 'true');
    glyph.textContent = 'i';
    infoButton.append(glyph);
    bindPackInfoButton(infoButton);

    const detail = document.createElement('span');
    detail.className = 'sr-only';
    detail.id = detailId;
    detail.textContent = item.detail;

    wrapper.append(label, infoButton, detail);
    return wrapper;
  }

  function bindPackInfoButton(button) {
    button.addEventListener('pointerenter', () => {
      state.packTooltip.hovered = button;
      refreshPackTooltip();
    });
    button.addEventListener('pointerleave', () => {
      if (state.packTooltip.hovered === button) state.packTooltip.hovered = null;
      refreshPackTooltip();
    });
    button.addEventListener('focus', () => {
      state.packTooltip.focused = button;
      refreshPackTooltip();
    });
    button.addEventListener('blur', () => {
      if (state.packTooltip.focused === button) state.packTooltip.focused = null;
      refreshPackTooltip();
    });
    button.addEventListener('click', () => {
      if (state.packTooltip.pinned === button) {
        hidePackTooltip({ clear: true });
        if (document.activeElement === button) button.blur();
        return;
      }
      state.packTooltip.pinned = button;
      refreshPackTooltip();
    });
  }

  function refreshPackTooltip() {
    if (!els.packTooltip) return;
    const active = state.packTooltip.hovered
      || state.packTooltip.focused
      || state.packTooltip.pinned;
    const previous = state.packTooltip.shownButton;

    if (!active || !active.isConnected || state.activeView !== 'packing' || state.settingsOpen) {
      if (previous) previous.setAttribute('aria-expanded', 'false');
      state.packTooltip.shownButton = null;
      els.packTooltip.hidden = true;
      els.packTooltip.textContent = '';
      return;
    }

    if (previous && previous !== active) {
      previous.setAttribute('aria-expanded', 'false');
    }
    state.packTooltip.shownButton = active;
    active.setAttribute('aria-expanded', 'true');
    els.packTooltip.textContent = active.dataset.packDetail || '';
    els.packTooltip.hidden = false;

    const rect = active.getBoundingClientRect();
    const tooltipRect = els.packTooltip.getBoundingClientRect();
    const gap = 6;
    const margin = 8;
    let left = rect.left + (rect.width / 2) - (tooltipRect.width / 2);
    left = Math.max(margin, Math.min(left, window.innerWidth - margin - tooltipRect.width));
    let top = rect.top - tooltipRect.height - gap;
    if (top < margin) top = rect.bottom + gap;
    if (top + tooltipRect.height > window.innerHeight - margin) {
      top = Math.max(margin, window.innerHeight - margin - tooltipRect.height);
    }
    els.packTooltip.style.left = `${Math.round(left)}px`;
    els.packTooltip.style.top = `${Math.round(top)}px`;
  }

  function hidePackTooltip({ clear = true } = {}) {
    if (clear) {
      state.packTooltip.pinned = null;
      state.packTooltip.hovered = null;
      state.packTooltip.focused = null;
    }
    const previous = state.packTooltip.shownButton;
    if (previous) previous.setAttribute('aria-expanded', 'false');
    state.packTooltip.shownButton = null;
    if (els.packTooltip) {
      els.packTooltip.hidden = true;
      els.packTooltip.textContent = '';
    }
  }

  function handlePackingOutsideClick(event) {
    if (event.target.closest('.pack-info-button')) return;
    if (!state.packTooltip.pinned && !state.packTooltip.shownButton) return;
    hidePackTooltip({ clear: true });
  }

  function updatePackingCounts() {
    if (!els.packingContent) return;
    for (const section of els.packingContent.querySelectorAll('.pack-section')) {
      const inputs = section.querySelectorAll('input[type="checkbox"][data-pack-item]');
      const checked = section.querySelectorAll('input[type="checkbox"][data-pack-item]:checked').length;
      const count = section.querySelector('.pack-section-count');
      if (count) count.textContent = `${checked} / ${inputs.length}`;
    }
    updatePackingClearButton();
  }

  function updatePackingClearButton() {
    if (!els.packingClear) return;
    const anyChecked = Boolean(
      els.packingContent?.querySelector('input[type="checkbox"][data-pack-item]:checked')
    );
    const data = getPackingActivityData();
    els.packingClear.disabled = !anyChecked;
    els.packingClear.setAttribute(
      'aria-label',
      `Clear all checked items for ${data?.label || 'this activity'}`
    );
  }

  function handlePackingChange(event) {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.type !== 'checkbox') return;
    if (!input.dataset.packItem || !input.dataset.packActivity) return;
    const activity = input.dataset.packActivity;
    if (activity !== getPackingActivity()) return;

    const checked = getPackingCheckedSet(activity);
    if (input.checked) {
      checked.add(input.dataset.packItem);
    } else {
      checked.delete(input.dataset.packItem);
    }
    state.config.checklist = state.config.checklist || { ski: [], sled: [] };
    state.config.checklist[activity] = packingCheckedInOrder(activity, checked);

    const row = input.closest('.pack-item');
    if (row) row.classList.toggle('is-checked', input.checked);
    updatePackingCounts();
    queuePackingSave(activity);
  }

  function queuePackingSave(activity) {
    const checked = packingCheckedInOrder(activity, getPackingCheckedSet(activity));
    packingSaveChain = packingSaveChain.then(async () => {
      try {
        const result = await api.saveChecklist(activity, checked);
        if (!result || !result.ok) {
          announce(result?.error || 'The packing checklist could not be saved.');
        }
      } catch {
        announce('The packing checklist could not be saved.');
      }
    });
  }

  function clearPackingChecklist() {
    if (!state.config) return;
    const activity = getPackingActivity();
    const data = getPackingActivityData(activity);
    if (!data) return;
    hidePackTooltip({ clear: true });
    state.config.checklist = state.config.checklist || { ski: [], sled: [] };
    state.config.checklist[activity] = [];
    renderPackingChecklist();
    queuePackingSave(activity);
    announce(`Packing Checklist cleared for ${data.label}.`);
  }

  function setActiveView(view) {
    const nextView = view === 'packing' ? 'packing' : 'conditions';
    state.activeView = nextView;
    const conditionsActive = nextView === 'conditions';
    els.conditionsTab.setAttribute('aria-selected', String(conditionsActive));
    els.conditionsTab.tabIndex = conditionsActive ? 0 : -1;
    els.packingTab.setAttribute('aria-selected', String(!conditionsActive));
    els.packingTab.tabIndex = conditionsActive ? -1 : 0;
    els.conditionsView.hidden = !conditionsActive;
    els.packingView.hidden = conditionsActive;
    hidePackTooltip({ clear: true });
  }

  function handleViewKeydown(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    let next;
    if (event.key === 'Home') {
      next = 'conditions';
    } else if (event.key === 'End') {
      next = 'packing';
    } else {
      next = state.activeView === 'conditions' ? 'packing' : 'conditions';
    }
    setActiveView(next);
    (next === 'conditions' ? els.conditionsTab : els.packingTab).focus();
  }

  function applyConfigToUi() {
    if (!state.config) return;
    const { primary, secondary } = splitPlaceName(state.config.placeName);
    els.placePrimary.textContent = primary;
    els.placePrimary.title = state.config.placeName;
    els.placeSecondary.textContent = secondary;
    els.placeSecondary.hidden = !secondary;

    updateWeatherProviderUi();
    renderPackingChecklist();
    setActiveView(state.activeView);
    document.title = 'Mountain Weather Widget';
    updateThemeButton();
  }

  function updatePinButton() {
    if (!state.pinSupported) {
      els.pinButton.hidden = true;
      return;
    }
    const pinned = Boolean(state.config && state.config.alwaysOnTop);
    const label = pinned ? 'Unpin widget from the top' : 'Pin widget on top';
    els.pinButton.setAttribute('aria-pressed', String(pinned));
    els.pinButton.setAttribute('aria-label', label);
    els.pinButton.title = label;
  }

  function updateThemeButton() {
    const dark = darkSchemeMedia.matches;
    const icon = els.themeButton.querySelector('use');
    if (icon) icon.setAttribute('href', dark ? '#icon-sun' : '#icon-moon');
    const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
    els.themeButton.setAttribute('aria-label', label);
    els.themeButton.title = label;
  }

  function applyCapabilities(result) {
    state.pinSupported = Boolean(result && result.pinSupported);
    if (state.config && result && typeof result.alwaysOnTop === 'boolean') {
      state.config.alwaysOnTop = result.alwaysOnTop;
    }

    els.pinButton.hidden = !state.pinSupported;
    els.pinRow.hidden = !state.pinSupported;
    els.pinUnavailable.hidden = state.pinSupported;
    els.pinCheckbox.checked = state.pinSupported ? Boolean(state.config?.alwaysOnTop) : false;

    if (state.pinSupported) updatePinButton();
  }

  async function togglePin() {
    if (!state.config || !state.pinSupported) return;
    els.pinButton.disabled = true;
    try {
      const result = await api.togglePin();
      if (!result || !result.ok) {
        announce(result?.error || 'Could not change the pin setting.');
        return;
      }
      state.config.alwaysOnTop = result.alwaysOnTop;
      updatePinButton();
    } catch {
      announce('Could not change the pin setting.');
    } finally {
      els.pinButton.disabled = false;
    }
  }

  async function toggleTheme() {
    if (!state.config) return;
    els.themeButton.disabled = true;
    try {
      const result = await api.toggleTheme();
      if (!result || !result.ok) {
        announce(result?.error || 'Could not change the theme.');
        return;
      }
      state.config.theme = result.theme;
      updateThemeButton();
      announce(result.theme === 'dark' ? 'Dark mode enabled.' : 'Light mode enabled.');
    } catch {
      announce('Could not change the theme.');
    } finally {
      els.themeButton.disabled = false;
    }
  }

  async function setWeatherProvider(provider) {
    if (!state.config || state.providerSaving) return;
    if (!WEATHER_PROVIDER_META[provider] || provider === getWeatherProvider()) return;

    state.providerSaving = true;
    els.weatherProviderButtons.forEach((button) => {
      button.disabled = true;
    });
    try {
      const result = await api.setWeatherProvider(provider);
      if (!result || !result.ok) {
        announce(result?.error || 'Could not change the forecast source.');
        return;
      }
      state.config.weatherProvider = result.weatherProvider;
      updateWeatherProviderUi();
      loadWeather();
      const meta = getWeatherProviderMeta(result.weatherProvider);
      announce(`Forecast source set to ${meta.shortLabel}.`);
    } catch {
      announce('Could not change the forecast source.');
    } finally {
      state.providerSaving = false;
      updateWeatherProviderUi();
    }
  }

  function updateRefreshButton() {
    const busy = state.avalancheLoading || state.weatherLoading;
    els.refreshButton.disabled = busy || state.settingsSaving;
    els.refreshButton.classList.toggle('is-spinning', busy);
    const label = busy ? 'Refreshing conditions…' : 'Refresh weather and avalanche data';
    els.refreshButton.setAttribute('aria-label', label);
    els.refreshButton.title = label;
  }

  function manualRefresh() {
    if (!state.config || state.avalancheLoading || state.weatherLoading) return;
    announce('Refreshing weather and avalanche conditions.');
    loadWeather();
    loadAvalanche();
  }

  async function closeWidget() {
    try {
      await packingSaveChain;
    } catch {
      // Closing should still work if a checklist save failed.
    }
    api.close();
  }

  function loadWeather() {
    if (!state.config) return;
    const provider = getWeatherProvider();
    const meta = getWeatherProviderMeta(provider);
    const populateDelay = provider === 'spotwx'
      ? SPOTWX_POPULATE_DELAY_MS
      : WEATHER_POPULATE_DELAY_MS;
    const loadTimeout = provider === 'spotwx'
      ? SPOTWX_LOAD_TIMEOUT_MS
      : WEATHER_LOAD_TIMEOUT_MS;
    const token = ++state.weatherSeq;
    if (state.weatherFallbackTimer) {
      clearTimeout(state.weatherFallbackTimer);
      state.weatherFallbackTimer = null;
    }

    els.weatherWrap.classList.toggle('is-spotwx', provider === 'spotwx');
    els.weatherFrame.setAttribute('scrolling', provider === 'spotwx' ? 'yes' : 'no');
    els.weatherFrame.title = `${meta.shortLabel} weather forecast for ${state.config.placeName}`;
    els.weatherLoadingText.textContent = meta.loading;
    els.weatherWrap.classList.add('is-loading');
    state.weatherLoading = true;
    updateRefreshButton();

    let settled = false;
    const finish = () => {
      if (settled || token !== state.weatherSeq) return;
      settled = true;
      if (state.weatherFallbackTimer) {
        clearTimeout(state.weatherFallbackTimer);
        state.weatherFallbackTimer = null;
      }
      // The forecast page fills asynchronously after the frame itself has loaded.
      window.setTimeout(() => {
        if (token !== state.weatherSeq) return;
        els.weatherWrap.classList.remove('is-loading');
        state.weatherLoading = false;
        updateRefreshButton();
      }, populateDelay);
    };

    els.weatherFrame.onload = finish;
    state.weatherFallbackTimer = setTimeout(finish, loadTimeout);
    els.weatherFrame.src = buildWeatherEmbedUrl(provider);
  }

  async function loadAvalanche({ reset = false } = {}) {
    if (!state.config) return;
    const seq = ++state.avalancheSeq;

    if (reset) {
      state.avalanche = null;
      state.avalancheError = null;
      state.selectedDay = 0;
    }
    state.avalancheLoading = true;
    state.refreshWarning = null;
    if (els.avalancheWarning) els.avalancheWarning.hidden = true;
    renderAvalanche();
    updateRefreshButton();

    let result;
    try {
      result = await api.getAvalanche();
    } catch {
      result = {
        ok: false,
        error: 'Could not reach Avalanche Canada. Check your internet connection and try again.'
      };
    }

    if (seq !== state.avalancheSeq) return;

    state.avalancheLoading = false;
    if (result && result.ok && result.data) {
      state.avalanche = result.data;
      state.avalancheError = null;
      state.refreshWarning = null;
      state.selectedDay = chooseInitialDay(state.avalanche.days);
    } else if (state.avalanche) {
      state.refreshWarning = result?.error || 'The latest update failed. Showing the previous forecast.';
    } else {
      state.avalancheError = result?.error || 'The avalanche forecast could not be loaded.';
    }

    renderAvalanche();
    updateRefreshButton();
  }

  async function loadRegions({ silent = false } = {}) {
    if (state.regionsLoading) return;
    state.regionsLoading = true;
    if (state.settingsOpen) updateRegionMeta();

    try {
      const result = await api.getRegions();
      if (result && result.ok && Array.isArray(result.regions)) {
        state.regions = result.regions;
        state.regionsError = null;
      } else {
        state.regionsError = result?.error || 'Could not load the avalanche region list.';
      }
    } catch {
      state.regionsError = 'Could not load the avalanche region list.';
    }

    state.regionsLoading = false;
    if (state.settingsOpen) {
      if (silent && !state.regions) {
        // Keep the helper text informative; a later settings open will retry.
      }
      populateRegionSelect(els.regionSelect.value);
      updateRegionMeta();
    }
  }

  function populateRegionSelect(selectedValue = state.config?.avalancheAreaId || '') {
    if (!els.regionSelect) return;
    const regions = Array.isArray(state.regions) ? state.regions : [];
    const wanted = selectedValue == null ? '' : String(selectedValue);

    els.regionSelect.replaceChildren();
    els.regionSelect.append(new Option('Nearest forecast region (automatic)', ''));
    for (const region of regions) {
      els.regionSelect.append(new Option(region.name, region.areaId));
    }

    if (wanted && !regions.some((region) => region.areaId === wanted)) {
      const savedName = state.avalanche?.regionId === wanted
        ? state.avalanche.regionName
        : 'Saved region';
      const suffix = regions.length ? ' (not currently listed)' : '';
      els.regionSelect.append(new Option(`${savedName}${suffix}`, wanted));
    }

    els.regionSelect.value = wanted;
  }

  function updateRegionMeta() {
    if (!els.regionHelp) return;
    if (state.regionsLoading) {
      els.regionHelp.textContent = 'Loading the latest list of Avalanche Canada forecast regions…';
      return;
    }
    if (state.regionsError) {
      els.regionHelp.textContent = `${state.regionsError} Automatic selection still works, and the saved choice is kept.`;
      return;
    }
    els.regionHelp.textContent = 'Automatic picks Avalanche Canada’s closest forecast area to the weather coordinates. You can choose a specific mountain region instead.';
  }

  function openSettings() {
    if (!state.config || state.settingsOpen) return;
    state.settingsOpen = true;
    state.settingsSaving = false;
    hidePackTooltip({ clear: true });
    resetPlaceSearch();
    closeMapPicker({ restoreFocus: false });

    els.placeInput.value = state.config.placeName;
    els.latitudeInput.value = state.config.latitude;
    els.longitudeInput.value = state.config.longitude;
    els.themeSelect.value = state.config.theme;
    els.activitySelect.value = getPackingActivity();
    els.pinCheckbox.checked = state.pinSupported ? Boolean(state.config.alwaysOnTop) : false;
    hideSettingsError();
    populateRegionSelect(state.config.avalancheAreaId || '');
    updateRegionMeta();
    setSettingsSaving(false);

    els.settingsBackdrop.hidden = false;
    els.panel.classList.add('settings-open');
    els.hero.setAttribute('inert', '');
    els.content.setAttribute('inert', '');
    els.sheet.scrollTop = 0;
    updateRefreshButton();

    requestAnimationFrame(() => {
      els.placeInput.focus();
      els.placeInput.select();
    });

    loadRegions({ silent: true });
  }

  function closeSettings() {
    if (!state.settingsOpen) return;
    if (state.settingsSaving) return;
    resetPlaceSearch();
    closeMapPicker({ restoreFocus: false });
    state.settingsOpen = false;
    els.settingsBackdrop.hidden = true;
    els.panel.classList.remove('settings-open');
    els.hero.removeAttribute('inert');
    els.content.removeAttribute('inert');
    updateRefreshButton();
    els.settingsButton.focus({ preventScroll: true });
  }

  function setSettingsSaving(saving) {
    state.settingsSaving = saving;
    els.settingsSave.disabled = saving;
    els.settingsCancel.disabled = saving;
    els.settingsClose.disabled = saving;
    els.settingsSave.textContent = saving ? 'Saving…' : 'Save changes';
    updateRefreshButton();
  }

  function hideSettingsError() {
    els.settingsError.hidden = true;
    els.settingsError.textContent = '';
  }

  function showSettingsError(message) {
    els.settingsError.textContent = message;
    els.settingsError.hidden = false;
    els.settingsError.scrollIntoView({ block: 'nearest' });
  }

  async function saveSettings(event) {
    event.preventDefault();
    if (!state.config || state.settingsSaving) return;
    if (state.mapOpen) {
      showSettingsError('Apply the map point with “Use this spot”, or cancel the map first.');
      els.mapApply.focus();
      return;
    }
    hideSettingsError();

    const placeName = els.placeInput.value.trim();
    const latitude = els.latitudeInput.valueAsNumber;
    const longitude = els.longitudeInput.valueAsNumber;

    if (!placeName) {
      showSettingsError('Enter a short location label, such as “Golden, British Columbia”.');
      els.placeInput.focus();
      return;
    }
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      showSettingsError('Latitude must be a number between -90 and 90.');
      els.latitudeInput.focus();
      return;
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      showSettingsError('Longitude must be a number between -180 and 180.');
      els.longitudeInput.focus();
      return;
    }

    const patch = {
      placeName,
      latitude,
      longitude,
      avalancheAreaId: els.regionSelect.value || null,
      alwaysOnTop: state.pinSupported ? els.pinCheckbox.checked : false,
      theme: els.themeSelect.value,
      activity: els.activitySelect.value
    };

    setSettingsSaving(true);
    try {
      // Let any pending checklist saves land first so this settings write
      // cannot replace the latest checkbox state with an older copy.
      await packingSaveChain;
      const result = await api.saveConfig(patch);
      if (!result || !result.ok) {
        showSettingsError(result?.error || 'The settings could not be saved. Try again.');
        return;
      }

      const previous = state.config;
      state.config = result.config;
      const locationChanged = previous.latitude !== state.config.latitude
        || previous.longitude !== state.config.longitude;
      const regionChanged = previous.avalancheAreaId !== state.config.avalancheAreaId;

      applyConfigToUi();
      updatePinButton();
      setSettingsSaving(false);
      closeSettings();

      if (locationChanged) loadWeather();
      if (locationChanged || regionChanged) {
        loadAvalanche({ reset: true });
        announce('Settings saved. Refreshing the local forecast.');
      } else {
        renderAvalanche();
        announce('Settings saved.');
      }
    } catch {
      showSettingsError('The settings could not be saved. Try again.');
    } finally {
      if (state.settingsOpen) setSettingsSaving(false);
    }
  }

  function handleKeydown(event) {
    if (
      event.key === 'Escape'
      && (state.packTooltip.pinned || state.packTooltip.hovered || state.packTooltip.focused)
    ) {
      event.preventDefault();
      hidePackTooltip({ clear: true });
      return;
    }
    if (!state.settingsOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (state.mapOpen) {
        closeMapPicker();
        return;
      }
      if (!state.settingsSaving) closeSettings();
      return;
    }
    if (event.key !== 'Tab') return;

    const focusable = [...els.sheet.querySelectorAll(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
    )].filter((element) => element.offsetParent !== null);

    if (focusable.length === 0) {
      event.preventDefault();
      els.sheet.focus();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (active === els.sheet) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
      return;
    }
    if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function handleExternalClick(event) {
    const link = event.target.closest('[data-external]');
    if (!link) return;
    event.preventDefault();
    const url = link.getAttribute('href');
    if (!url) return;
    api.openExternal(url).then((result) => {
      if (result && result.ok === false) {
        announce(result.error || 'That link could not be opened.');
      }
    }).catch(() => {
      announce('That link could not be opened.');
    });
  }

  function handleDayClick(event) {
    const button = event.target.closest('button[data-day-index]');
    if (!button || !state.avalanche) return;
    const index = Number(button.dataset.dayIndex);
    if (!Number.isInteger(index)) return;
    if (index === state.selectedDay) return;
    state.selectedDay = index;
    renderAvalancheData();
    const nextButton = els.dayTabs.querySelector(`button[data-day-index="${index}"]`);
    if (nextButton) nextButton.focus();
  }

  function renderAvalanche() {
    const hasData = Boolean(state.avalanche);

    if (!hasData) {
      els.avalancheData.hidden = true;
      els.avalancheLoading.hidden = !state.avalancheLoading;
      els.avalancheError.hidden = !(state.avalancheError && !state.avalancheLoading);
      if (state.avalancheError) {
        els.avalancheErrorMessage.textContent = state.avalancheError;
      }
      return;
    }

    els.avalancheLoading.hidden = true;
    els.avalancheError.hidden = true;
    els.avalancheData.hidden = false;
    renderAvalancheData();
  }

  function chooseInitialDay(days) {
    if (!Array.isArray(days) || days.length === 0) return 0;
    const today = localDateKey(new Date());
    const todayIndex = days.findIndex((day) => day.date && localDateKey(new Date(day.date)) === today);
    return todayIndex >= 0 ? todayIndex : 0;
  }

  function localDateKey(date) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-');
  }

  function formatDayLabel(day) {
    const date = day?.date ? new Date(day.date) : null;
    const validDate = date instanceof Date && !Number.isNaN(date.getTime());
    const weekday = day?.name
      ? day.name.slice(0, 3)
      : validDate
        ? new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(date)
        : 'Day';
    const monthDay = validDate
      ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date)
      : '';
    return monthDay ? `${weekday}, ${monthDay}` : weekday;
  }

  function formatDateTime(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    }).format(date);
  }

  function safeAvalancheUrl(rawUrl) {
    try {
      const url = new URL(rawUrl);
      if (url.protocol !== 'https:') return null;
      const host = url.hostname.toLowerCase();
      if (host === 'avalanche.ca' || host.endsWith('.avalanche.ca')) return url.toString();
    } catch {
      // Fall through to the generic forecasts page.
    }
    return null;
  }

  function renderAvalancheData() {
    const data = state.avalanche;
    if (!data) return;

    els.avalancheSource.textContent = data.owner || 'Avalanche Canada';
    els.avalancheTitle.textContent = data.regionName || 'Avalanche forecast';
    els.autoPill.hidden = !data.autoSelected;
    if (data.autoSelected) {
      els.autoPill.title = `The nearest Avalanche Canada forecast region to ${state.config.placeName}.`;
    }
    els.spawBanner.hidden = !data.spaw;

    const days = Array.isArray(data.days) ? data.days : [];
    if (days.length === 0) {
      els.dayTabs.hidden = true;
      els.dayTabs.replaceChildren();
      els.dangerGrid.hidden = true;
      els.dangerGrid.replaceChildren();
      els.noRatings.hidden = false;
    } else {
      if (state.selectedDay < 0 || state.selectedDay >= days.length) state.selectedDay = 0;
      els.dayTabs.hidden = false;
      els.dangerGrid.hidden = false;
      els.noRatings.hidden = true;
      renderDayTabs(days);
      renderDangerGrid(days[state.selectedDay].ratings);
    }

    renderProblems(data.problems);
    els.highlight.textContent = data.highlight || 'No summary was provided with this forecast.';
    els.highlight.title = data.highlight || '';

    const issued = formatDateTime(data.issuedAt);
    const valid = formatDateTime(data.validUntil);
    let issuedText = issued ? `Issued ${issued}` : '';
    const stale = data.validUntil && Date.parse(data.validUntil) < Date.now();
    if (stale) {
      issuedText = issuedText ? `${issuedText} · may be out of date` : 'Forecast may be out of date';
    }
    els.issued.textContent = issuedText;
    els.issued.title = valid ? `Valid until ${valid}` : '';
    els.issued.classList.toggle('is-stale', Boolean(stale));

    els.avalancheLink.href = safeAvalancheUrl(data.sourceUrl) || 'https://avalanche.ca/forecasts';
    els.avalancheWarning.hidden = !state.refreshWarning;
    els.avalancheWarning.textContent = state.refreshWarning || '';
  }

  function renderDayTabs(days) {
    const fragment = document.createDocumentFragment();
    days.forEach((day, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'day-tab';
      button.dataset.dayIndex = String(index);
      button.setAttribute('aria-pressed', String(index === state.selectedDay));
      button.textContent = formatDayLabel(day);
      button.title = day.name ? `${day.name} danger ratings` : 'Danger ratings';
      fragment.append(button);
    });
    els.dayTabs.replaceChildren(fragment);
  }

  function renderDangerGrid(ratings) {
    const fragment = document.createDocumentFragment();

    for (const elevation of ELEVATIONS) {
      const rating = ratings?.[elevation.key] || {
        value: 'norating',
        number: '',
        label: 'No rating'
      };
      const tile = document.createElement('div');
      tile.className = 'danger-tile';
      tile.dataset.risk = RISK_VALUES.has(rating.value) ? rating.value : 'norating';
      tile.setAttribute('role', 'listitem');
      tile.setAttribute(
        'aria-label',
        `${elevation.label}: ${rating.number ? `${rating.number} - ` : ''}${rating.label}`
      );

      const elevationLabel = document.createElement('span');
      elevationLabel.className = 'danger-elevation';
      elevationLabel.textContent = elevation.label;

      const ratingRow = document.createElement('div');
      ratingRow.className = 'danger-rating';

      const number = document.createElement('span');
      number.className = 'danger-number';
      number.textContent = rating.number || '—';

      const word = document.createElement('span');
      word.className = 'danger-word';
      word.textContent = rating.label || 'No rating';

      ratingRow.append(number, word);
      tile.append(elevationLabel, ratingRow);
      fragment.append(tile);
    }

    els.dangerGrid.replaceChildren(fragment);
  }

  function renderProblems(problems) {
    const list = Array.isArray(problems) ? problems.filter(Boolean) : [];
    if (list.length === 0) {
      els.problemRow.hidden = true;
      els.problemChips.replaceChildren();
      return;
    }

    els.problemRow.hidden = false;
    const fragment = document.createDocumentFragment();
    for (const problem of list) {
      const chip = document.createElement('span');
      chip.className = 'problem-chip';
      chip.textContent = problem;
      fragment.append(chip);
    }
    els.problemChips.replaceChildren(fragment);
  }

  function announce(message) {
    els.liveStatus.textContent = '';
    window.setTimeout(() => {
      els.liveStatus.textContent = message;
    }, 30);
  }

  function showFatalError(message) {
    state.avalancheLoading = false;
    state.weatherLoading = false;
    state.avalancheError = message;
    els.weatherWrap.classList.remove('is-loading');
    els.avalancheLoading.hidden = true;
    els.avalancheData.hidden = true;
    els.avalancheError.hidden = false;
    els.avalancheErrorMessage.textContent = message;
    updateRefreshButton();
  }
})();
