'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  cleanQuery,
  buildSearchResults,
  buildReversePlace
} = require('../lib/geocode');

const goldenSearchFeature = {
  type: 'Feature',
  properties: {
    osm_type: 'R',
    osm_id: 2238685,
    name: 'Golden',
    city: 'Golden',
    state: 'British Columbia',
    country: 'Canada'
  },
  geometry: { type: 'Point', coordinates: [-116.9642955, 51.2992217] }
};

test('cleanQuery normalizes whitespace and limits length', () => {
  assert.equal(cleanQuery('  Golden,\n British   Columbia  '), 'Golden, British Columbia');
  assert.equal(cleanQuery('a'.repeat(200)).length, 120);
});

test('buildSearchResults turns Photon features into place suggestions', () => {
  const results = buildSearchResults([
    goldenSearchFeature,
    {
      properties: { name: 'Golden Hinde', state: 'British Columbia', country: 'Canada' },
      geometry: { type: 'Point', coordinates: [-125.74668, 49.66207] }
    }
  ]);

  assert.equal(results.length, 2);
  assert.deepEqual(results[0], {
    id: 'R2238685',
    name: 'Golden',
    detail: 'British Columbia, Canada',
    label: 'Golden, British Columbia, Canada',
    latitude: 51.29922,
    longitude: -116.9643
  });
  assert.equal(results[1].label, 'Golden Hinde, British Columbia, Canada');
});

test('buildSearchResults drops invalid coordinates and duplicate places', () => {
  const invalid = {
    properties: { name: 'Nowhere', state: 'BC', country: 'Canada' },
    geometry: { type: 'Point', coordinates: [-116, 200] }
  };
  const samePlace = {
    properties: { name: 'Golden', state: 'British Columbia', country: 'Canada' },
    geometry: { type: 'Point', coordinates: [-116.9643, 51.29922] }
  };
  const results = buildSearchResults([invalid, goldenSearchFeature, samePlace]);

  assert.equal(results.length, 1);
  assert.equal(results[0].name, 'Golden');
});

test('buildReversePlace builds a short label from a Nominatim response', () => {
  const clicked = { latitude: 51.296, longitude: -116.963 };
  const place = buildReversePlace({
    name: 'Golden',
    place_id: 123,
    address: {
      town: 'Golden',
      county: 'Columbia-Shuswap Regional District',
      state: 'British Columbia',
      country: 'Canada'
    }
  }, clicked);

  assert.equal(place.label, 'Golden, British Columbia, Canada');
  assert.equal(place.detail, 'British Columbia, Canada');
  assert.equal(place.latitude, 51.296);
  assert.equal(place.longitude, -116.963);
});

test('buildReversePlace falls back to a rural electoral area', () => {
  const place = buildReversePlace({
    address: {
      city: 'Area A (Kicking Horse/Kinbasket Lake)',
      county: 'Columbia-Shuswap Regional District',
      state: 'British Columbia',
      country: 'Canada'
    }
  }, { latitude: 51.3, longitude: -116.9 });

  assert.equal(place.label, 'Area A (Kicking Horse/Kinbasket Lake), British Columbia, Canada');
});

test('buildReversePlace can use the display name when structured fields are missing', () => {
  const place = buildReversePlace({
    display_name: 'Somewhere, British Columbia, Canada'
  }, { latitude: 51.3, longitude: -116.9 });

  assert.equal(place.label, 'Somewhere, British Columbia, Canada');
});

test('buildReversePlace returns null when no usable place is present', () => {
  assert.equal(buildReversePlace({}, { latitude: 51.3, longitude: -116.9 }), null);
});
