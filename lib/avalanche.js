'use strict';

const API_BASE = 'https://api.avalanche.ca';
const USER_AGENT = 'MountainWeatherWidget/1.0 (personal desktop widget)';
const REQUEST_TIMEOUT_MS = 15000;
const REFERENCE_TTL_MS = 10 * 60 * 1000;

const EARTH_RADIUS_KM = 6371.0088;
const RADIANS = Math.PI / 180;

const RATING_META = {
  low: { number: '1', label: 'Low' },
  moderate: { number: '2', label: 'Moderate' },
  considerable: { number: '3', label: 'Considerable' },
  high: { number: '4', label: 'High' },
  extreme: { number: '5', label: 'Extreme' },
  earlyseason: { number: '', label: 'Early season' },
  norating: { number: '', label: 'No rating' }
};

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '\u2013',
  mdash: '\u2014',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201c',
  rdquo: '\u201d',
  hellip: '\u2026'
};

let referenceCache = {
  value: null,
  at: 0,
  promise: null
};

function decodeEntities(text) {
  return String(text).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith('#x')) {
      const code = Number.parseInt(lower.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }
    if (lower.startsWith('#')) {
      const code = Number.parseInt(lower.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }
    return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, lower)
      ? NAMED_ENTITIES[lower]
      : match;
  });
}

/**
 * Turn a small fragment of forecast HTML into readable plain text.
 * The renderer only ever inserts this with textContent, never innerHTML.
 */
function stripHtml(html) {
  if (typeof html !== 'string') return '';
  return decodeEntities(
    html
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(p|div|li|h[1-6])>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function projectPoint(lon, lat, originLon, originLat) {
  return [
    (lon - originLon) * RADIANS * EARTH_RADIUS_KM * Math.cos(originLat * RADIANS),
    (lat - originLat) * RADIANS * EARTH_RADIUS_KM
  ];
}

function pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const crosses = (yi > y) !== (yj > y);
    if (crosses && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function pointInPolygon(x, y, rings) {
  if (!rings || rings.length === 0 || !pointInRing(x, y, rings[0])) return false;
  for (let i = 1; i < rings.length; i += 1) {
    if (pointInRing(x, y, rings[i])) return false;
  }
  return true;
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function distanceToRings(x, y, rings) {
  let closest = Infinity;
  for (const ring of rings) {
    if (!Array.isArray(ring) || ring.length === 0) continue;
    for (let i = 0; i < ring.length; i += 1) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[(i + 1) % ring.length];
      closest = Math.min(closest, distanceToSegment(x, y, ax, ay, bx, by));
    }
  }
  return closest;
}

function centroidDistanceKm(lat, lon, centroid) {
  if (!Array.isArray(centroid) || centroid.length < 2) return Infinity;
  const [centroidLon, centroidLat] = centroid;
  if (!Number.isFinite(centroidLon) || !Number.isFinite(centroidLat)) return Infinity;
  const dLat = (centroidLat - lat) * RADIANS;
  const dLon = (centroidLon - lon) * RADIANS;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat * RADIANS) * Math.cos(centroidLat * RADIANS) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Find the Avalanche Canada forecast area nearest a weather location.
 * Areas use simplified boundary polygons, often with holes around towns and
 * valleys. A point inside a hole counts as distance from that hole's edge, not
 * as inside the forecast area; this is why the point lookup can be empty while
 * a nearby forecast region still applies.
 *
 * @param {object} areasGeoJson GeoJSON FeatureCollection from Avalanche Canada.
 * @param {number} latitude
 * @param {number} longitude
 * @param {Iterable<string>|null} eligibleIds Only consider these area IDs.
 * @returns {string|null} The nearest area ID.
 */
function findNearestArea(areasGeoJson, latitude, longitude, eligibleIds = null) {
  if (!areasGeoJson || !Array.isArray(areasGeoJson.features)) return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

  const eligible = eligibleIds == null
    ? null
    : eligibleIds instanceof Set
      ? eligibleIds
      : new Set(eligibleIds);

  let nearest = null;
  let nearestDistance = Infinity;

  for (const feature of areasGeoJson.features) {
    const id = feature?.properties?.id || feature?.id;
    if (!id || (eligible && !eligible.has(id))) continue;

    const geometry = feature.geometry || {};
    let polygons = [];
    if (geometry.type === 'Polygon') polygons = [geometry.coordinates];
    else if (geometry.type === 'MultiPolygon') polygons = geometry.coordinates;

    let distance = Infinity;
    let foundGeometry = false;

    for (const rings of polygons) {
      if (!Array.isArray(rings) || rings.length === 0) continue;
      foundGeometry = true;
      const projected = rings
        .filter((ring) => Array.isArray(ring) && ring.length > 0)
        .map((ring) => ring.map(([lon, lat]) => projectPoint(lon, lat, longitude, latitude)));
      if (projected.length === 0) continue;
      const [x, y] = [0, 0];
      if (pointInPolygon(x, y, projected)) {
        distance = 0;
        break;
      }
      distance = Math.min(distance, distanceToRings(x, y, projected));
    }

    if (!foundGeometry) {
      distance = centroidDistanceKm(
        latitude,
        longitude,
        feature?.properties?.centroid
      );
    }

    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = id;
    }
  }

  return nearest;
}

function normalizeRating(entry) {
  const value = entry?.rating?.value || 'norating';
  const meta = RATING_META[value] || { number: '', label: 'No rating' };
  return {
    value,
    number: meta.number,
    label: meta.label,
    display: entry?.rating?.display || (meta.number ? `${meta.number} - ${meta.label}` : meta.label),
    elevation: entry?.display || ''
  };
}

function uniqueStrings(values) {
  return [...new Set(values.filter(Boolean))];
}

/**
 * Convert an Avalanche Canada product into the compact shape the widget uses.
 */
function normalizeForecast(product, options = {}) {
  const report = product?.report || {};
  const notifications = Array.isArray(product?.notifications)
    ? product.notifications
        .filter((notification) => notification && notification.type)
        .map((notification) => ({
          type: String(notification.type),
          text: stripHtml(notification.content)
        }))
    : [];

  const days = Array.isArray(report.dangerRatings)
    ? report.dangerRatings
        .filter((day) => day && day.ratings)
        .map((day) => ({
          date: day.date?.value || null,
          name: day.date?.display || '',
          ratings: {
            alp: normalizeRating(day.ratings.alp),
            tln: normalizeRating(day.ratings.tln),
            btl: normalizeRating(day.ratings.btl)
          }
        }))
    : [];

  const problems = uniqueStrings(
    (Array.isArray(report.problems) ? report.problems : [])
      .map((problem) => problem?.type?.display)
  );

  const owner = product?.owner?.display || report.forecaster || 'Avalanche Canada';

  return {
    regionId: product?.area?.id || options.regionId || null,
    regionName: stripHtml(report.title) || stripHtml(options.areaName) || 'Avalanche forecast',
    autoSelected: Boolean(options.autoSelected),
    issuedAt: report.dateIssued || null,
    validUntil: report.validUntil || null,
    forecaster: report.forecaster || owner,
    owner,
    sourceUrl: product?.url || null,
    highlight: stripHtml(report.highlights) || 'No summary was provided with this forecast.',
    problems,
    spaw: notifications.some((notification) => notification.type === 'spaw'),
    notifications,
    days,
    fetchedAt: new Date().toISOString()
  };
}

async function requestJson(path) {
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': USER_AGENT
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  if (!response.ok) {
    throw new Error(`Avalanche Canada request failed (${response.status})`);
  }
  return response.json();
}

async function getProduct(slug) {
  const product = await requestJson(`/forecasts/en/products/${encodeURIComponent(slug)}`);
  if (!product || typeof product !== 'object' || !product.report) {
    throw new Error('Avalanche Canada returned an unexpected forecast.');
  }
  return product;
}

async function getReference(force = false) {
  const now = Date.now();
  if (!force && referenceCache.value && now - referenceCache.at < REFERENCE_TTL_MS) {
    return referenceCache.value;
  }
  if (referenceCache.promise) return referenceCache.promise;

  const promise = (async () => {
    const [metadata, areas] = await Promise.all([
      requestJson('/forecasts/en/metadata'),
      requestJson('/forecasts/en/areas')
    ]);

    if (!Array.isArray(metadata)) {
      throw new Error('Avalanche Canada returned unexpected region metadata.');
    }

    const regions = metadata
      .filter((item) => item?.area?.id && item?.product?.slug)
      .map((item) => ({
        areaId: item.area.id,
        name: stripHtml(item.area.name) || stripHtml(item.product.title) || 'Avalanche region',
        slug: item.product.slug,
        owner: item.owner?.display || 'Avalanche Canada',
        url: item.url || null
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en'));

    const value = { metadata, areas, regions };
    referenceCache.value = value;
    referenceCache.at = Date.now();
    return value;
  })();

  referenceCache.promise = promise;
  try {
    return await promise;
  } finally {
    referenceCache.promise = null;
  }
}

async function getAvalancheRegions() {
  const reference = await getReference();
  return reference.regions.map(({ areaId, name, owner, url }) => ({
    areaId,
    name,
    owner,
    url
  }));
}

/**
 * Fetch the current forecast for a location. If no explicit region is chosen,
 * try Avalanche Canada's point lookup first, then fall back to the nearest
 * forecast area. The fallback matters for towns such as Golden, which sit in a
 * mapped hole between mountain forecast areas.
 */
async function fetchAvalanche({ latitude, longitude, areaId = null }) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error('The weather location needs valid coordinates.');
  }

  if (areaId) {
    const reference = await getReference();
    const region = reference.regions.find((item) => item.areaId === areaId);
    if (!region) {
      const error = new Error('That avalanche forecast region is no longer available. Pick another one in settings.');
      error.code = 'AVALANCHE_UNKNOWN_REGION';
      throw error;
    }
    const product = await getProduct(region.slug);
    return normalizeForecast(product, {
      regionId: region.areaId,
      areaName: region.name,
      autoSelected: false
    });
  }

  try {
    const product = await requestJson(
      `/forecasts/en/products/point?lat=${encodeURIComponent(latitude)}&long=${encodeURIComponent(longitude)}`
    );
    if (product?.report?.title) {
      return normalizeForecast(product, { autoSelected: true });
    }
  } catch {
    // Fall back to the nearest mapped forecast area below.
  }

  const reference = await getReference();
  const eligible = new Set(reference.regions.map((region) => region.areaId));
  const nearestId = findNearestArea(reference.areas, latitude, longitude, eligible);
  if (!nearestId) {
    const error = new Error('No Avalanche Canada forecast region was found near this location.');
    error.code = 'AVALANCHE_NO_REGION';
    throw error;
  }

  const region = reference.regions.find((item) => item.areaId === nearestId);
  if (!region) {
    const error = new Error('No Avalanche Canada forecast region was found near this location.');
    error.code = 'AVALANCHE_NO_REGION';
    throw error;
  }

  const product = await getProduct(region.slug);
  return normalizeForecast(product, {
    regionId: region.areaId,
    areaName: region.name,
    autoSelected: true
  });
}

function clearReferenceCacheForTests() {
  referenceCache = { value: null, at: 0, promise: null };
}

module.exports = {
  API_BASE,
  findNearestArea,
  normalizeForecast,
  normalizeRating,
  stripHtml,
  decodeEntities,
  fetchAvalanche,
  getAvalancheRegions,
  clearReferenceCacheForTests
};
