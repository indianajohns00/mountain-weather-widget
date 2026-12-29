'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { items, activities } = require('../renderer/packing-data');

function allItemIds(activity) {
  return [
    ...activity.essentials,
    ...activity.sections.flatMap((section) => section.items)
  ];
}

test('packing data has a complete set of labelled items with details', () => {
  for (const [id, item] of Object.entries(items)) {
    assert.equal(typeof item.label, 'string', `${id} has a label`);
    assert.ok(item.label.length > 0, `${id} label is not empty`);
    assert.equal(typeof item.detail, 'string', `${id} has details`);
    assert.ok(item.detail.length > 0, `${id} details are not empty`);
  }
});

test('both activity checklists only reference known items and have no duplicates', () => {
  for (const [activityId, activity] of Object.entries(activities)) {
    const ids = allItemIds(activity);
    assert.ok(activity.label, `${activityId} has a label`);
    assert.ok(activity.essentials.length > 0, `${activityId} has essentials`);
    assert.equal(new Set(ids).size, ids.length, `${activityId} has no duplicate items`);
    for (const id of ids) {
      assert.ok(items[id], `${activityId} references known item ${id}`);
    }
    for (const [id, detail] of Object.entries(activity.itemDetails || {})) {
      assert.ok(items[id], `${activityId} detail override references known item ${id}`);
      assert.equal(typeof detail, 'string', `${activityId} detail override ${id} is text`);
      assert.ok(detail.length > 0, `${activityId} detail override ${id} is not empty`);
    }
  }
});

test('the rescue trio opens both checklists and trip plan comes next', () => {
  for (const activity of Object.values(activities)) {
    assert.deepEqual(activity.essentials.slice(0, 3), ['transceiver', 'probe', 'shovel']);
    assert.equal(activity.essentials[3], 'trip-plan');
    for (const id of ['transceiver', 'probe', 'shovel']) {
      assert.equal(items[id].rescue, true);
    }
  }
});

test('the updated infos use the requested probe and battery wording', () => {
  assert.match(items.probe.detail, /300 cm or longer/);
  assert.doesNotMatch(items.probe.detail, /240 cm/);
  assert.doesNotMatch(items['spare-batteries'].detail, /rechargeable/i);

  assert.equal(
    activities.sled.itemDetails.helmet,
    'A helmet appropriate for the activity. Sled helmets should be DOT approved.'
  );
  assert.doesNotMatch(activities.sled.itemDetails['spare-gloves'], /optional/i);
  assert.doesNotMatch(activities.sled.itemDetails.goggles, /optional/i);
  assert.match(activities.sled.itemDetails.goggles, /Required eye protection for sledders/);
  assert.match(activities.sled.itemDetails['spare-gloves'], /dry pair/);
});

test('the snow study kit and parks pass are in the requested places', () => {
  const skiExtras = activities.ski.sections.find((section) => section.id === 'extras').items;
  const sledExtras = activities.sled.sections.find((section) => section.id === 'extras').items;
  const sledRecovery = activities.sled.sections.find((section) => section.id === 'sled-recovery').items;

  assert.ok(skiExtras.includes('snow-study-kit'));
  assert.ok(sledExtras.includes('snow-study-kit'));
  assert.ok(skiExtras.includes('parks-pass'));
  assert.equal(sledExtras.includes('parks-pass'), false);
  assert.ok(sledRecovery.includes('emergency-pulley'));

  for (const part of ['loupe', 'crystal screen', 'ruler', 'write-in-the-rain', 'saw']) {
    assert.match(items['snow-study-kit'].detail, new RegExp(part, 'i'));
  }
  assert.match(items['parks-pass'].detail, /park pass|day-use permit/i);
});

test('the sled glacier kit mentions the rope and harness that come with it', () => {
  assert.match(
    items['crevasse-rescue-kit-sled'].detail,
    /All glacier kits will include a rope and harness alongside your pulleys and carabiners\./
  );
});

test('the final ski and sled gear choices are reflected in the data', () => {
  const skiIds = allItemIds(activities.ski);
  const sledIds = allItemIds(activities.sled);

  assert.ok(skiIds.includes('crevasse-rescue-kit-ski'));
  assert.ok(skiIds.includes('snow-ice-anchors'));
  assert.ok(skiIds.includes('belay-rappel'));
  assert.ok(skiIds.includes('other-hardware'));
  assert.equal(skiIds.includes('ice-screws'), false);
  assert.ok(skiIds.includes('goggles'));
  assert.ok(skiIds.includes('spare-gloves'));

  assert.ok(sledIds.includes('tether'));
  assert.ok(sledIds.includes('goggles'));
  assert.ok(sledIds.includes('spare-gloves'));
  assert.ok(sledIds.includes('saw'));
  assert.ok(sledIds.includes('dig-out-shovel'));
  assert.ok(sledIds.includes('extra-fuel'));
  assert.ok(sledIds.includes('crevasse-rescue-kit-sled'));
  assert.equal(sledIds.includes('ski-crampons'), false);
  assert.equal(activities.sled.sections.some((section) => section.id === 'mountaineering'), false);
  assert.equal(activities.sled.sections[1].items[0], 'crevasse-rescue-kit-sled');
  assert.equal(skiIds.includes('spare-socks'), false);
  assert.equal(sledIds.includes('spare-socks'), false);
  assert.equal(skiIds.includes('gaiters'), false);
});
