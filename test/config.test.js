'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  cleanCheckedItems,
  defaultConfig,
  sanitizeConfig,
  mergeSettings,
  readConfig,
  writeConfig
} = require('../lib/config');

test('defaultConfig starts in Golden, British Columbia with no fixed region', () => {
  const config = defaultConfig();
  assert.equal(config.placeName, 'Golden, British Columbia');
  assert.equal(config.latitude, 51.296);
  assert.equal(config.longitude, -116.963);
  assert.equal(config.avalancheAreaId, null);
  assert.equal(config.alwaysOnTop, true);
  assert.equal(config.theme, 'system');
  assert.equal(config.weatherProvider, 'windy');
  assert.equal(config.activity, 'ski');
  assert.deepEqual(config.checklist, { ski: [], sled: [] });
  assert.equal(config.version, 2);
});

test('sanitizeConfig fills defaults and rejects unsafe values', () => {
  const config = sanitizeConfig({
    placeName: '  <Golden>\n BC  ',
    latitude: 'not a latitude',
    longitude: 250,
    avalancheAreaId: 'a-region-id',
    alwaysOnTop: 'yes',
    theme: 'dark',
    weatherProvider: 'spotwx',
    activity: 'sled',
    checklist: {
      ski: ['transceiver', 'transceiver', 'Bad ID', 42],
      sled: ['tether', 'crevasse-kit-sled']
    },
    windowPosition: { x: 730.4, y: 129.7 }
  });

  assert.equal(config.placeName, '<Golden> BC');
  assert.equal(config.latitude, 51.296);
  assert.equal(config.longitude, -116.963);
  assert.equal(config.avalancheAreaId, 'a-region-id');
  assert.equal(config.alwaysOnTop, true);
  assert.equal(config.theme, 'dark');
  assert.equal(config.weatherProvider, 'spotwx');
  assert.equal(config.activity, 'sled');
  assert.deepEqual(config.checklist.ski, ['transceiver']);
  assert.deepEqual(config.checklist.sled, ['tether', 'crevasse-kit-sled']);
  assert.deepEqual(config.windowPosition, { x: 730, y: 130 });
});

test('sanitizeConfig removes an area ID with unsafe characters', () => {
  const config = sanitizeConfig({ avalancheAreaId: 'bad id"><script>' });
  assert.equal(config.avalancheAreaId, null);
});

test('sanitizeConfig falls back to following the system for unknown themes', () => {
  assert.equal(sanitizeConfig({ theme: 'neon' }).theme, 'system');
});

test('sanitizeConfig migrates version 1 light defaults to following the system', () => {
  assert.equal(sanitizeConfig({ version: 1, theme: 'light' }).theme, 'system');
  assert.equal(sanitizeConfig({ version: 1, theme: 'dark' }).theme, 'dark');
  assert.equal(sanitizeConfig({ version: 2, theme: 'light' }).theme, 'light');
});

test('sanitizeConfig falls back to Windy for an unknown weather provider', () => {
  assert.equal(sanitizeConfig({ weatherProvider: 'nope' }).weatherProvider, 'windy');
});

test('sanitizeConfig falls back to the ski activity and drops invalid checklist entries', () => {
  const config = sanitizeConfig({
    activity: 'snowshoeing',
    checklist: {
      ski: ['transceiver', 'not a valid id', '<script>'],
      sled: 'tether'
    }
  });

  assert.equal(config.activity, 'ski');
  assert.deepEqual(config.checklist, { ski: ['transceiver'], sled: [] });
});

test('cleanCheckedItems removes duplicates and unsupported values', () => {
  assert.deepEqual(
    cleanCheckedItems(['transceiver', 'transceiver', 'probe', null, 'Bad ID', '../x']),
    ['transceiver', 'probe']
  );
  assert.deepEqual(cleanCheckedItems('not an array'), []);
});

test('mergeSettings accepts valid changes and preserves window position', () => {
  const current = {
    ...defaultConfig(),
    theme: 'dark',
    weatherProvider: 'spotwx',
    activity: 'ski',
    checklist: { ski: ['transceiver'], sled: ['tether'] },
    windowPosition: { x: 100, y: 200 }
  };
  const result = mergeSettings(current, {
    placeName: 'Banff, Alberta',
    latitude: 51.1784,
    longitude: -115.5708,
    avalancheAreaId: 'abcdef123456',
    alwaysOnTop: false,
    theme: 'system',
    activity: 'sled'
  });

  assert.equal(result.ok, true);
  assert.equal(result.config.placeName, 'Banff, Alberta');
  assert.equal(result.config.latitude, 51.1784);
  assert.equal(result.config.longitude, -115.5708);
  assert.equal(result.config.avalancheAreaId, 'abcdef123456');
  assert.equal(result.config.alwaysOnTop, false);
  assert.equal(result.config.theme, 'system');
  assert.equal(result.config.weatherProvider, 'spotwx');
  assert.equal(result.config.activity, 'sled');
  assert.deepEqual(result.config.checklist, { ski: ['transceiver'], sled: ['tether'] });
  assert.deepEqual(result.config.windowPosition, { x: 100, y: 200 });
});

test('mergeSettings rejects bad input', () => {
  const current = defaultConfig();
  const base = {
    placeName: 'Golden, British Columbia',
    latitude: 51.296,
    longitude: -116.963,
    avalancheAreaId: null,
    alwaysOnTop: true,
    theme: 'system'
  };

  assert.equal(mergeSettings(current, { ...base, placeName: '   ' }).ok, false);
  assert.equal(mergeSettings(current, { ...base, latitude: 91 }).ok, false);
  assert.equal(mergeSettings(current, { ...base, latitude: '' }).ok, false);
  assert.equal(mergeSettings(current, { ...base, longitude: -181 }).ok, false);
  assert.equal(mergeSettings(current, { ...base, avalancheAreaId: 'bad id' }).ok, false);
  assert.equal(mergeSettings(current, { ...base, alwaysOnTop: 'yes' }).ok, false);
  assert.equal(mergeSettings(current, { ...base, theme: 'neon' }).ok, false);
  assert.equal(mergeSettings(current, { ...base, activity: 'snowshoeing' }).ok, false);
  assert.equal(mergeSettings(current, null).ok, false);
});

test('an automatic region can be selected with null or an empty string', () => {
  const current = {
    ...defaultConfig(),
    avalancheAreaId: 'abcdef123456'
  };
  const base = {
    placeName: 'Golden, British Columbia',
    latitude: 51.296,
    longitude: -116.963,
    alwaysOnTop: true,
    theme: 'system'
  };
  assert.equal(mergeSettings(current, { ...base, avalancheAreaId: null }).config.avalancheAreaId, null);
  assert.equal(mergeSettings(current, { ...base, avalancheAreaId: '' }).config.avalancheAreaId, null);
});

test('readConfig and writeConfig round-trip in a temporary folder', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mountain-widget-'));
  const filePath = path.join(directory, 'config.json');
  const saved = {
    ...defaultConfig(),
    placeName: 'Revelstoke, British Columbia',
    latitude: 50.9981,
    longitude: -118.1957,
    alwaysOnTop: false,
    theme: 'dark',
    windowPosition: { x: 42, y: 84 }
  };

  writeConfig(filePath, saved);
  assert.deepEqual(readConfig(filePath), saved);

  fs.rmSync(directory, { recursive: true, force: true });
});

test('readConfig falls back to defaults for missing or bad files', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mountain-widget-'));
  const filePath = path.join(directory, 'config.json');

  assert.equal(readConfig(filePath).placeName, 'Golden, British Columbia');
  fs.writeFileSync(filePath, '{ this is not JSON', 'utf8');
  assert.equal(readConfig(filePath).placeName, 'Golden, British Columbia');

  fs.rmSync(directory, { recursive: true, force: true });
});
