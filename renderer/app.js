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
    pinSupported: false,
    resizeFrame: null
  };

  const els = {
    shell: document.getElementById('shell'),
    panel: document.getElementById('panel'),
    hero: document.getElementById('hero'),
    content: document.getElementById('content'),
    placePrimary: document.getElementById('place-primary'),
    placeSecondary: document.getElementById('place-secondary'),
    pinButton: document.getElementById('pin-button'),
    themeButton: document.getElementById('theme-button'),
    refreshButton: document.getElementById('refresh-button'),
    settingsButton: document.getElementById('settings-button'),
    closeButton: document.getElementById('close-button'),
    windyFrame: document.getElementById('windy-frame'),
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
    placeInput: document.getElementById('place-input'),
    latitudeInput: document.getElementById('latitude-input'),
    longitudeInput: document.getElementById('longitude-input'),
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
    els.refreshButton.addEventListener('click', manualRefresh);
    els.settingsButton.addEventListener('click', openSettings);
    els.closeButton.addEventListener('click', () => api.close());
    els.avalancheRetry.addEventListener('click', () => loadAvalanche({ reset: true }));
    els.avalancheSettings.addEventListener('click', openSettings);
    els.dayTabs.addEventListener('click', handleDayClick);
    els.settingsClose.addEventListener('click', closeSettings);
    els.settingsCancel.addEventListener('click', closeSettings);
    els.settingsForm.addEventListener('submit', saveSettings);
    els.settingsForm.addEventListener('input', hideSettingsError);
    darkSchemeMedia.addEventListener('change', updateThemeButton);
    document.addEventListener('click', handleExternalClick);
    document.addEventListener('keydown', handleKeydown);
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

  function applyConfigToUi() {
    if (!state.config) return;
    const { primary, secondary } = splitPlaceName(state.config.placeName);
    els.placePrimary.textContent = primary;
    els.placePrimary.title = state.config.placeName;
    els.placeSecondary.textContent = secondary;
    els.placeSecondary.hidden = !secondary;

    const mapUrl = buildWindyMapUrl();
    document.querySelectorAll('[data-windy-link]').forEach((link) => {
      link.href = mapUrl;
      link.setAttribute('aria-label', `Open the forecast for ${state.config.placeName} on Windy.com`);
    });

    els.windyFrame.title = `Windy weather forecast for ${state.config.placeName}`;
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

  function loadWeather() {
    if (!state.config) return;
    const token = ++state.weatherSeq;
    if (state.weatherFallbackTimer) {
      clearTimeout(state.weatherFallbackTimer);
      state.weatherFallbackTimer = null;
    }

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
      // Windy fills its table asynchronously after the frame itself has loaded.
      window.setTimeout(() => {
        if (token !== state.weatherSeq) return;
        els.weatherWrap.classList.remove('is-loading');
        state.weatherLoading = false;
        updateRefreshButton();
      }, WEATHER_POPULATE_DELAY_MS);
    };

    els.windyFrame.onload = finish;
    state.weatherFallbackTimer = setTimeout(finish, WEATHER_LOAD_TIMEOUT_MS);
    els.windyFrame.src = buildWindyEmbedUrl();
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

    els.placeInput.value = state.config.placeName;
    els.latitudeInput.value = state.config.latitude;
    els.longitudeInput.value = state.config.longitude;
    els.themeSelect.value = state.config.theme;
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
      theme: els.themeSelect.value
    };

    setSettingsSaving(true);
    try {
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
    if (!state.settingsOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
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
