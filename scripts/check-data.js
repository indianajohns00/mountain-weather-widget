#!/usr/bin/env node
'use strict';

const { fetchAvalanche, getAvalancheRegions } = require('../lib/avalanche');

async function main() {
  const latitude = Number(process.argv[2] ?? 51.296);
  const longitude = Number(process.argv[3] ?? -116.963);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error('Usage: npm run check:data -- <latitude> <longitude>');
  }

  const regions = await getAvalancheRegions();
  const forecast = await fetchAvalanche({ latitude, longitude, areaId: null });

  console.log(`Avalanche Canada regions available: ${regions.length}`);
  console.log(`Forecast region: ${forecast.regionName}${forecast.autoSelected ? ' (nearest)' : ''}`);
  console.log(`Source: ${forecast.owner}`);
  console.log(`Issued: ${forecast.issuedAt}`);
  console.log(`Valid until: ${forecast.validUntil}`);
  console.log(`Special avalanche warning: ${forecast.spaw ? 'yes' : 'no'}`);
  console.log(`Problems: ${forecast.problems.join(', ') || 'none listed'}`);
  console.log('Danger ratings:');

  for (const day of forecast.days) {
    const parts = ['alp', 'tln', 'btl'].map((key) => {
      const rating = day.ratings[key];
      return `${rating.display || rating.label}`;
    });
    console.log(`  ${day.name || day.date}: ${parts.join(' | ')}`);
  }

  console.log(`Highlight: ${forecast.highlight}`);
  console.log(`Forecast URL: ${forecast.sourceUrl}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
