'use strict';

const { randomUUID } = require('node:crypto');
const { FishObservation, FishBatch, SortingUnit, Species, sequelize } = require('../models');

// Keep the original marker so the first longer run also replaces the old week.
const GENERATOR = 'aifishsort.generate-week';
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const HISTORY_DAYS = 63;
const TOTAL_OBSERVATIONS = 45000;
// Sunday first. The daily volume also varies independently of the weekday.
const WEEKDAY_WEIGHTS = [0.6, 1.05, 1.12, 1.18, 1.16, 1.06, 0.83];
const LOCAL_HOUR_WEIGHTS = [0, 0, 0, 0, 0, 1, 3, 5, 6, 8, 8, 6, 4, 7, 9, 8, 5, 3, 2, 1, 0, 0, 0, 0];
const localHour = new Intl.DateTimeFormat('fi-FI', {
  timeZone: 'Europe/Helsinki', hour: 'numeric', hourCycle: 'h23'
});

const FISH_SIZES = {
  Hauki: { lengthMm: 650, weightG: 2000 },
  Ahven: { lengthMm: 250, weightG: 240 },
  Kuha: { lengthMm: 450, weightG: 850 },
  Lohi: { lengthMm: 650, weightG: 3000 },
  Siika: { lengthMm: 350, weightG: 500 }
};

function weightedIndex(weights) {
  let choice = Math.random() * weights.reduce((sum, weight) => sum + weight, 0);
  return weights.findIndex((weight) => (choice -= weight) < 0);
}

function planDays(start, end) {
  // Match the dashboard's UTC date buckets, with working hours in Finnish time.
  const days = Array.from({ length: HISTORY_DAYS }, (_, day) => {
    const dayStart = start + day * DAY_MS;
    const hourWeights = LOCAL_HOUR_WEIGHTS.map((_, hour) => {
      const hourStart = dayStart + hour * HOUR_MS;
      const elapsed = Math.max(0, Math.min(1, (end - hourStart) / HOUR_MS));
      const local = Number(localHour.format(hourStart));
      return LOCAL_HOUR_WEIGHTS[local] * elapsed;
    });
    const weekday = new Date(dayStart).getUTCDay();
    const activity = hourWeights.reduce((sum, weight) => sum + weight, 0);
    const weight = activity * WEEKDAY_WEIGHTS[weekday] * (0.7 + Math.random() * 0.6);
    return { dayStart, hourWeights, weight };
  });

  // Round cumulative totals so partial days and rounding never change the total.
  const totalWeight = days.reduce((sum, day) => sum + day.weight, 0);
  let cumulative = 0;
  let allocated = 0;
  for (const day of days) {
    cumulative += day.weight;
    const target = Math.round(TOTAL_OBSERVATIONS * cumulative / totalWeight);
    day.count = target - allocated;
    allocated = target;
  }
  return days;
}

function* observationChunks(start, end, runId, { species, units, batches }) {
  let rows = [];
  let weeklyMix;
  for (const [day, { dayStart, hourWeights, count }] of planDays(start, end).entries()) {
    if (day % 7 === 0) weeklyMix = species.map(() => 1 + Math.random() * 3);
    const mainBatch = Math.floor(Math.random() * batches.length);
    const mainUnit = Math.floor(Math.random() * units.length);
    const batchWeights = batches.map((_, index) => index === mainBatch ? 6 : 1);
    const unitWeights = units.map((_, index) => index === mainUnit ? 4 : 1);
    const speciesWeightsByBatch = batches.map(() =>
      weeklyMix.map(weight => weight * (0.3 + Math.random() ** 2 * 3))
    );

    for (let i = 0; i < count; i++) {
      const hourStart = dayStart + weightedIndex(hourWeights) * HOUR_MS;
      const batch = weightedIndex(batchWeights);
      const fish = species[weightedIndex(speciesWeightsByBatch[batch])];
      const size = FISH_SIZES[fish.finnishName] || { lengthMm: 350, weightG: 500 };
      const lengthRatio = 0.6 + (Math.random() + Math.random()) * 0.45;
      const sexDraw = Math.random();
      const confidence = Math.random() < 0.12 ? 0.54 + Math.random() * 0.23 : 0.8 + Math.random() * 0.19;

      rows.push({
        observedAt: new Date(hourStart + Math.random() * Math.min(HOUR_MS, end - hourStart)),
        speciesId: fish.id,
        sortingUnitId: units[weightedIndex(unitWeights)].id,
        batchId: batches[batch].id,
        sex: sexDraw < 0.45 ? 'male' : sexDraw < 0.9 ? 'female' : 'unknown',
        lengthMm: Math.round(size.lengthMm * lengthRatio),
        weightG: Math.round(size.weightG * lengthRatio ** 3 * (0.85 + Math.random() * 0.3)),
        aiConfidence: confidence.toFixed(4),
        metadata: { source: 'demo', generator: GENERATOR, runId }
      });
      if (rows.length === 1000) {
        yield rows;
        rows = [];
      }
    }
  }
  if (rows.length) yield rows;
}

async function main() {
  for (const name of ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD']) {
    if (!process.env[name]) throw new Error(`Missing database setting ${name}.`);
  }

  const end = Date.now();
  const start = (Math.floor(end / DAY_MS) - (HISTORY_DAYS - 1)) * DAY_MS;
  const runId = randomUUID();

  const { removed, created } = await sequelize.transaction({ logging: false }, async (transaction) => {
    const lookup = { transaction, logging: false, attributes: ['id'], order: [['id', 'ASC']] };
    const [species, units, batches] = await Promise.all([
      Species.findAll({ ...lookup, attributes: ['id', 'finnishName'] }),
      SortingUnit.findAll(lookup),
      FishBatch.findAll({ ...lookup, where: { metadata: { source: 'demo' } } })
    ]);
    if (!species.length || !units.length || !batches.length) {
      throw new Error('Demo data requires species, sorting units and demo batches. Run kickstart locally or ops/seed.sh on the server first.');
    }

    const removed = await FishObservation.destroy({
      transaction,
      logging: false,
      where: { metadata: { source: 'demo', generator: GENERATOR } }
    });
    let created = 0;
    for (const rows of observationChunks(start, end, runId, { species, units, batches })) {
      await FishObservation.bulkCreate(rows, { transaction, logging: false, validate: true });
      created += rows.length;
    }
    return { removed, created };
  });

  console.log(`Created ${created} demo observations for ${HISTORY_DAYS} days and replaced ${removed} previous demo observations.`);
  console.log(`${new Date(start).toISOString()} – ${new Date(end).toISOString()} (${runId})`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => sequelize.close());
