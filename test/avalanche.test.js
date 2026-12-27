'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  findNearestArea,
  normalizeForecast,
  stripHtml
} = require('../lib/avalanche');

function feature(id, coordinates, centroid = null) {
  return {
    id,
    type: 'Feature',
    properties: { id, centroid },
    geometry: {
      type: 'Polygon',
      coordinates
    }
  };
}

test('stripHtml removes tags and decodes common entities', () => {
  const input = '<p>Watch for <strong>wind slabs</strong> &amp; lose snow.</p><p>Check the&nbsp;forecast.</p>';
  assert.equal(stripHtml(input), 'Watch for wind slabs & lose snow. Check the forecast.');
});

test('stripHtml drops script and style content', () => {
  const input = '<style>.x{color:red}</style><script>alert(1)</script><p>Safe text</p>';
  assert.equal(stripHtml(input), 'Safe text');
});

test('stripHtml decodes numeric entities and leaves unknown entities alone', () => {
  assert.equal(stripHtml('A &#8211; B &#x2019; C &notanentity;'), 'A \u2013 B \u2019 C &notanentity;');
});

test('findNearestArea returns the containing forecast area', () => {
  const areas = {
    type: 'FeatureCollection',
    features: [
      feature('A', [[[-1, 0], [1, 0], [1, 2], [-1, 2], [-1, 0]]]),
      feature('B', [[[2, 0], [4, 0], [4, 2], [2, 2], [2, 0]]])
    ]
  };
  assert.equal(findNearestArea(areas, 1, 0.25), 'A');
  assert.equal(findNearestArea(areas, 1, 3), 'B');
});

test('findNearestArea treats a town in a polygon hole as outside, not inside', () => {
  const outer = [[-1, 0], [1, 0], [1, 2], [-1, 2], [-1, 0]];
  const hole = [[-0.2, 0.8], [0.2, 0.8], [0.2, 1.2], [-0.2, 1.2], [-0.2, 0.8]];
  const areas = {
    type: 'FeatureCollection',
    features: [feature('A', [outer, hole])]
  };
  // The point is in the hole but still closest to A's boundary.
  assert.equal(findNearestArea(areas, 1, 0), 'A');
});

test('findNearestArea respects the eligible area filter', () => {
  const areas = {
    type: 'FeatureCollection',
    features: [
      feature('A', [[[-1, 0], [1, 0], [1, 2], [-1, 2], [-1, 0]]]),
      feature('B', [[[2, 0], [4, 0], [4, 2], [2, 2], [2, 0]]])
    ]
  };
  assert.equal(findNearestArea(areas, 1, 0.25, ['B']), 'B');
  assert.equal(findNearestArea(areas, 1, 0.25, new Set(['B'])), 'B');
  assert.equal(findNearestArea(areas, 1, 0.25, []), null);
});

test('findNearestArea uses the centroid when an area has no polygon', () => {
  const areas = {
    type: 'FeatureCollection',
    features: [
      {
        id: 'C',
        type: 'Feature',
        properties: { id: 'C', centroid: [-116.16, 51.38] },
        geometry: null
      }
    ]
  };
  assert.equal(findNearestArea(areas, 51.3, -116.9), 'C');
});

test('findNearestArea returns null for invalid input', () => {
  const areas = { type: 'FeatureCollection', features: [] };
  assert.equal(findNearestArea(areas, 51, -116), null);
  assert.equal(findNearestArea(null, 51, -116), null);
});

function sampleProduct(overrides = {}) {
  return {
    id: 'product-id',
    slug: 'product-slug',
    url: 'https://avalanche.ca/forecasts/product-slug',
    type: 'avalancheforecast',
    area: { id: 'area-id' },
    owner: { display: 'Avalanche Canada' },
    notifications: [{ type: 'spaw', content: '<a href="/spaw">SPAW In Effect</a>' }],
    report: {
      forecaster: 'Avalanche Canada',
      dateIssued: '2026-12-26T23:00:00Z',
      validUntil: '2026-12-27T23:00:00Z',
      title: 'Bull-Dogtooth-East Purcell',
      highlights: '<p>Seek out sheltered slopes.</p><p>Wind is loading weak layers.</p>',
      dangerRatings: [
        {
          date: { value: '2026-12-27T23:00:00Z', display: 'Sunday' },
          ratings: {
            alp: { display: 'Alpine', rating: { value: 'considerable', display: '3 - Considerable' } },
            tln: { display: 'Treeline', rating: { value: 'considerable', display: '3 - Considerable' } },
            btl: { display: 'Below Treeline', rating: { value: 'moderate', display: '2 - Moderate' } }
          }
        }
      ],
      problems: [
        { type: { display: 'Wind Slab' }, comment: '<p>New snow.</p>' },
        { type: { display: 'Deep Persistent Slab' }, comment: '' }
      ]
    },
    ...overrides
  };
}

test('normalizeForecast builds the compact widget forecast shape', () => {
  const product = sampleProduct();
  const result = normalizeForecast(product, { autoSelected: true });

  assert.equal(result.regionId, 'area-id');
  assert.equal(result.regionName, 'Bull-Dogtooth-East Purcell');
  assert.equal(result.autoSelected, true);
  assert.equal(result.owner, 'Avalanche Canada');
  assert.equal(result.spaw, true);
  assert.equal(result.highlight, 'Seek out sheltered slopes. Wind is loading weak layers.');
  assert.deepEqual(result.problems, ['Wind Slab', 'Deep Persistent Slab']);
  assert.equal(result.days.length, 1);
  assert.deepEqual(result.days[0].ratings.alp, {
    value: 'considerable',
    number: '3',
    label: 'Considerable',
    display: '3 - Considerable',
    elevation: 'Alpine'
  });
  assert.equal(result.days[0].ratings.btl.label, 'Moderate');
  assert.equal(result.days[0].ratings.btl.number, '2');
});

test('normalizeForecast handles missing optional data', () => {
  const product = sampleProduct({
    notifications: undefined,
    area: undefined,
    owner: undefined,
    report: {
      title: '',
      dangerRatings: [],
      problems: [],
      highlights: ''
    }
  });
  const result = normalizeForecast(product, { areaName: 'Fallback Region' });

  assert.equal(result.regionName, 'Fallback Region');
  assert.equal(result.owner, 'Avalanche Canada');
  assert.equal(result.spaw, false);
  assert.deepEqual(result.days, []);
  assert.deepEqual(result.problems, []);
  assert.equal(result.highlight, 'No summary was provided with this forecast.');
});

test('normalizeForecast keeps special rating types readable', () => {
  const product = sampleProduct();
  product.report.dangerRatings[0].ratings.alp.rating = {
    value: 'earlyseason',
    display: 'Early Season'
  };
  product.report.dangerRatings[0].ratings.tln.rating = {
    value: 'norating',
    display: 'No Rating'
  };
  const result = normalizeForecast(product);
  assert.equal(result.days[0].ratings.alp.label, 'Early season');
  assert.equal(result.days[0].ratings.alp.number, '');
  assert.equal(result.days[0].ratings.tln.label, 'No rating');
  assert.equal(result.days[0].ratings.tln.number, '');
});
