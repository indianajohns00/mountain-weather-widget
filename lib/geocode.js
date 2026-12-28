'use strict';

const { version } = require('../package.json');

const SEARCH_ENDPOINT = 'https://photon.komoot.io/api/';
const REVERSE_ENDPOINT = 'https://nominatim.openstreetmap.org/reverse';
const USER_AGENT = `MountainWeatherWidget/${version} (https://github.com/indianajohns00/mountain-weather-widget)`;
const REQUEST_TIMEOUT_MS = 8000;
const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 120;
const MAX_RESULTS = 6;
const MIN_REQUEST_INTERVAL_MS = 1000;
const CACHE_TTL_MS = 15 * 60 * 1000;
const CACHE_LIMIT = 50;
const MAX_LABEL_LENGTH = 90;

const cache = new Map();
let lastRequestStartedAt = 0;
let requestQueue = Promise.resolve();

function delay(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function cleanText(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanQuery(value) {
  if (typeof value !== 'string') return '';
  return cleanText(value).slice(0, MAX_QUERY_LENGTH);
}

function parseCoordinate(value, minimum, maximum) {
  if (value === null || value === undefined || value === '') return null;
  const number = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(number) || number < minimum || number > maximum) return null;
  return number;
}

function roundCoordinate(value) {
  return Number(Number(value).toFixed(5));
}

function uniqueParts(parts) {
  const seen = new Set();
  const result = [];
  for (const part of parts) {
    const cleaned = cleanText(part);
    if (!cleaned) continue;
    const key = cleaned.toLocaleLowerCase('en');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

function buildLabel(parts) {
  return uniqueParts(parts).join(', ').slice(0, MAX_LABEL_LENGTH);
}

function featureProperties(feature) {
  return feature && feature.properties && typeof feature.properties === 'object'
    ? feature.properties
    : {};
}

function featureId(feature) {
  const properties = featureProperties(feature);
  if (properties.osm_type && properties.osm_id) {
    return `${properties.osm_type}${properties.osm_id}`;
  }
  return null;
}

function buildPlace(feature, { coordinates = null } = {}) {
  const properties = featureProperties(feature);
  const sourceCoordinates = feature?.geometry?.coordinates;
  const longitude = coordinates?.longitude ?? Number(sourceCoordinates?.[0]);
  const latitude = coordinates?.latitude ?? Number(sourceCoordinates?.[1]);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;

  const placeName = cleanText(properties.name);
  const city = cleanText(properties.city);
  const town = cleanText(properties.town);
  const village = cleanText(properties.village);
  const municipality = cleanText(properties.municipality);
  const county = cleanText(properties.county);
  const state = cleanText(properties.state);
  const country = cleanText(properties.country);

  const primary = placeName || city || town || village || municipality || county;
  if (!primary) return null;

  const region = state || county;
  const label = buildLabel([primary, region, country]);
  if (!label) return null;

  const detail = buildLabel(
    [region, country].filter((part) => part.toLocaleLowerCase('en') !== primary.toLocaleLowerCase('en'))
  );

  return {
    id: featureId(feature) || `${primary}:${latitude}:${longitude}`,
    name: primary,
    detail,
    label,
    latitude: roundCoordinate(latitude),
    longitude: roundCoordinate(longitude)
  };
}

function buildSearchResults(features) {
  const results = [];
  const seen = new Set();
  for (const feature of Array.isArray(features) ? features : []) {
    const place = buildPlace(feature);
    if (!place) continue;
    const key = place.label.toLocaleLowerCase('en');
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(place);
    if (results.length >= MAX_RESULTS) break;
  }
  return results;
}

function buildReversePlace(response, coordinates) {
  if (!response || typeof response !== 'object') return null;
  const address = response.address && typeof response.address === 'object'
    ? response.address
    : {};
  const city = cleanText(address.city);
  const town = cleanText(address.town);
  const village = cleanText(address.village);
  const hamlet = cleanText(address.hamlet);
  const municipality = cleanText(address.municipality);
  const county = cleanText(address.county);
  const state = cleanText(address.state);
  const country = cleanText(address.country);
  const placeName = cleanText(response.name);
  const primary = city
    || town
    || village
    || hamlet
    || municipality
    || county
    || placeName
    || state
    || country;

  if (!primary) {
    const display = cleanText(response.display_name).slice(0, MAX_LABEL_LENGTH);
    if (!display) return null;
    return {
      id: response.place_id ? `N${response.place_id}` : display,
      name: display,
      detail: '',
      label: display,
      latitude: roundCoordinate(coordinates.latitude),
      longitude: roundCoordinate(coordinates.longitude)
    };
  }

  const region = state && state !== primary
    ? state
    : (county && county !== primary ? county : '');
  const label = buildLabel([primary, region, country]);
  if (!label) return null;

  return {
    id: response.place_id ? `N${response.place_id}` : `${primary}:${coordinates.latitude}:${coordinates.longitude}`,
    name: primary,
    detail: buildLabel([region, country]),
    label,
    latitude: roundCoordinate(coordinates.latitude),
    longitude: roundCoordinate(coordinates.longitude)
  };
}

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value) {
  cache.delete(key);
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  while (cache.size > CACHE_LIMIT) {
    cache.delete(cache.keys().next().value);
  }
}

async function requestJson(url) {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': USER_AGENT
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  if (!response.ok) {
    throw new Error(`Geocoding request failed (${response.status})`);
  }
  const data = await response.json();
  if (!data || typeof data !== 'object') {
    throw new Error('Geocoding service returned an unexpected response.');
  }
  return data;
}

/**
 * The public geocoding services ask users to be gentle. Requests are
 * serialized and spaced at least a second apart; repeated lookups in one
 * session use the short-lived cache above.
 */
function scheduleRequest(task) {
  const run = requestQueue.then(async () => {
    const wait = Math.max(0, lastRequestStartedAt + MIN_REQUEST_INTERVAL_MS - Date.now());
    if (wait > 0) await delay(wait);
    lastRequestStartedAt = Date.now();
    return task();
  });
  requestQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function searchPlaces(rawQuery, near = null) {
  const query = cleanQuery(rawQuery);
  if (query.length < MIN_QUERY_LENGTH) return [];

  const nearLatitude = parseCoordinate(near?.latitude, -90, 90);
  const nearLongitude = parseCoordinate(near?.longitude, -180, 180);
  const bias = nearLatitude !== null && nearLongitude !== null
    ? `${nearLatitude.toFixed(1)}:${nearLongitude.toFixed(1)}`
    : '';
  const cacheKey = `search:${query.toLocaleLowerCase('en')}:${bias}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const parameters = new URLSearchParams({
    q: query,
    limit: String(MAX_RESULTS),
    lang: 'en'
  });
  if (nearLatitude !== null && nearLongitude !== null) {
    parameters.set('lat', String(nearLatitude));
    parameters.set('lon', String(nearLongitude));
  }

  const data = await scheduleRequest(() => requestJson(`${SEARCH_ENDPOINT}?${parameters}`));
  const results = buildSearchResults(data.features);
  setCached(cacheKey, results);
  return results;
}

async function reverseGeocode(rawLatitude, rawLongitude) {
  const latitude = parseCoordinate(rawLatitude, -90, 90);
  const longitude = parseCoordinate(rawLongitude, -180, 180);
  if (latitude === null || longitude === null) {
    const error = new Error('The map point needs valid coordinates.');
    error.code = 'GEOCODE_INVALID_COORDINATES';
    throw error;
  }

  const roundedLatitude = roundCoordinate(latitude);
  const roundedLongitude = roundCoordinate(longitude);
  const cacheKey = `reverse:${roundedLatitude}:${roundedLongitude}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const parameters = new URLSearchParams({
    lat: String(roundedLatitude),
    lon: String(roundedLongitude),
    format: 'jsonv2',
    zoom: '10',
    addressdetails: '1',
    'accept-language': 'en'
  });
  const data = await scheduleRequest(() => requestJson(`${REVERSE_ENDPOINT}?${parameters}`));
  const place = buildReversePlace(data, {
    latitude: roundedLatitude,
    longitude: roundedLongitude
  });
  if (!place) {
    const error = new Error('No place name was found for that point.');
    error.code = 'GEOCODE_NOT_FOUND';
    throw error;
  }

  setCached(cacheKey, place);
  return place;
}

function clearGeocodeCacheForTests() {
  cache.clear();
  lastRequestStartedAt = 0;
  requestQueue = Promise.resolve();
}

module.exports = {
  cleanQuery,
  buildSearchResults,
  buildReversePlace,
  searchPlaces,
  reverseGeocode,
  clearGeocodeCacheForTests
};
