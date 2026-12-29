'use strict';

const fs = require('node:fs');
const path = require('node:path');

const CURRENT_CONFIG_VERSION = 2;
const THEME_VALUES = new Set(['system', 'light', 'dark']);
const WEATHER_PROVIDERS = new Set(['windy', 'spotwx']);
const ACTIVITY_VALUES = new Set(['ski', 'sled']);
const MAX_CHECKED_ITEMS = 80;
const MAX_CHECKLIST_ID_LENGTH = 64;
const CHECKLIST_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

const DEFAULT_CONFIG = {
  version: CURRENT_CONFIG_VERSION,
  placeName: 'Golden, British Columbia',
  latitude: 51.296,
  longitude: -116.963,
  avalancheAreaId: null,
  alwaysOnTop: true,
  theme: 'system',
  weatherProvider: 'windy',
  activity: 'ski',
  checklist: {
    ski: [],
    sled: []
  },
  windowPosition: null
};

const MAX_PLACE_LENGTH = 90;
const MAX_AREA_ID_LENGTH = 200;
const AREA_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

function defaultConfig() {
  return {
    ...DEFAULT_CONFIG,
    checklist: emptyChecklist(),
    windowPosition: null
  };
}

function emptyChecklist() {
  return { ski: [], sled: [] };
}

function cleanCheckedItems(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const checked = [];
  for (const raw of value) {
    if (typeof raw !== 'string') continue;
    const id = raw.trim();
    if (!id || id.length > MAX_CHECKLIST_ID_LENGTH || !CHECKLIST_ID_PATTERN.test(id)) {
      continue;
    }
    if (seen.has(id)) continue;
    seen.add(id);
    checked.push(id);
    if (checked.length >= MAX_CHECKED_ITEMS) break;
  }
  return checked;
}

function cleanChecklistState(value) {
  const checklist = emptyChecklist();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return checklist;
  checklist.ski = cleanCheckedItems(value.ski);
  checklist.sled = cleanCheckedItems(value.sled);
  return checklist;
}

function cleanActivity(value) {
  return ACTIVITY_VALUES.has(value) ? value : 'ski';
}

function isActivity(value) {
  return ACTIVITY_VALUES.has(value);
}

function cleanPlaceName(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PLACE_LENGTH);
}

function cleanAreaId(value) {
  if (value == null) return { value: null, valid: true };
  if (typeof value !== 'string') return { value: null, valid: false };
  const trimmed = value.trim();
  if (trimmed === '') return { value: null, valid: true };
  if (trimmed.length > MAX_AREA_ID_LENGTH || !AREA_ID_PATTERN.test(trimmed)) {
    return { value: null, valid: false };
  }
  return { value: trimmed, valid: true };
}

function parseCoordinate(value, minimum, maximum) {
  if (value === null || value === undefined || value === '') return null;
  const number = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(number) || number < minimum || number > maximum) return null;
  return number;
}

function cleanWindowPosition(value) {
  if (!value || typeof value !== 'object') return null;
  const x = Number(value.x);
  const y = Number(value.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    x: Math.round(x),
    y: Math.round(y)
  };
}

function cleanTheme(value) {
  return THEME_VALUES.has(value) ? value : 'system';
}

function cleanWeatherProvider(value) {
  return WEATHER_PROVIDERS.has(value) ? value : 'windy';
}

function isWeatherProvider(value) {
  return WEATHER_PROVIDERS.has(value);
}

function sanitizeConfig(raw) {
  const base = defaultConfig();
  if (!raw || typeof raw !== 'object') return base;

  const placeName = cleanPlaceName(raw.placeName);
  const latitude = parseCoordinate(raw.latitude, -90, 90);
  const longitude = parseCoordinate(raw.longitude, -180, 180);
  const area = cleanAreaId(raw.avalancheAreaId);
  const version = Number(raw.version) || 1;
  const storedTheme = cleanTheme(raw.theme);
  // Version 1 had no "follow system" choice. Its default light theme becomes
  // the system-following default; an explicit dark choice is kept.
  const theme = version < CURRENT_CONFIG_VERSION
    ? (storedTheme === 'dark' ? 'dark' : 'system')
    : storedTheme;

  return {
    ...base,
    placeName: placeName || base.placeName,
    latitude: latitude ?? base.latitude,
    longitude: longitude ?? base.longitude,
    avalancheAreaId: area.valid ? area.value : null,
    alwaysOnTop: typeof raw.alwaysOnTop === 'boolean' ? raw.alwaysOnTop : base.alwaysOnTop,
    theme,
    weatherProvider: cleanWeatherProvider(raw.weatherProvider),
    activity: cleanActivity(raw.activity),
    checklist: cleanChecklistState(raw.checklist),
    windowPosition: cleanWindowPosition(raw.windowPosition)
  };
}

/**
 * Validate the editable fields while keeping machine-owned fields such as the
 * window position from the existing configuration.
 */
function mergeSettings(current, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return { ok: false, error: 'Settings were not in the expected format.' };
  }

  const placeName = cleanPlaceName(patch.placeName);
  if (!placeName) {
    return { ok: false, error: 'Enter a location label, such as “Golden, British Columbia”.' };
  }

  const latitude = parseCoordinate(patch.latitude, -90, 90);
  if (latitude === null) {
    return { ok: false, error: 'Latitude must be a number between -90 and 90.' };
  }

  const longitude = parseCoordinate(patch.longitude, -180, 180);
  if (longitude === null) {
    return { ok: false, error: 'Longitude must be a number between -180 and 180.' };
  }

  const area = cleanAreaId(patch.avalancheAreaId);
  if (!area.valid) {
    return { ok: false, error: 'The selected avalanche region is not valid.' };
  }

  if (typeof patch.alwaysOnTop !== 'boolean') {
    return { ok: false, error: 'The pin setting was not valid.' };
  }

  if (!THEME_VALUES.has(patch.theme)) {
    return { ok: false, error: 'The appearance setting was not valid.' };
  }

  let activity = current.activity || 'ski';
  if (patch.activity !== undefined) {
    if (!ACTIVITY_VALUES.has(patch.activity)) {
      return { ok: false, error: 'The activity setting was not valid.' };
    }
    activity = patch.activity;
  }

  return {
    ok: true,
    config: {
      ...current,
      placeName,
      latitude,
      longitude,
      avalancheAreaId: area.value,
      alwaysOnTop: patch.alwaysOnTop,
      theme: patch.theme,
      activity
    }
  };
}

function readConfig(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return sanitizeConfig(JSON.parse(raw));
  } catch (error) {
    if (error && error.code !== 'ENOENT') {
      console.warn(`Could not read the saved settings: ${error.message}`);
    }
    return defaultConfig();
  }
}

function writeConfig(filePath, config) {
  const directory = path.dirname(filePath);
  fs.mkdirSync(directory, { recursive: true });
  const temporaryPath = `${filePath}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  fs.renameSync(temporaryPath, filePath);
}

module.exports = {
  DEFAULT_CONFIG,
  defaultConfig,
  cleanCheckedItems,
  sanitizeConfig,
  isActivity,
  isWeatherProvider,
  mergeSettings,
  readConfig,
  writeConfig
};
