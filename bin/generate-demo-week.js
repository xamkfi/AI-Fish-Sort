'use strict';

const { randomUUID } = require('node:crypto');
const { FishObservation, FishBatch, SortingUnit, Species, sequelize } = require('../models');

const GENERATOR = 'aifishsort.generate-week';
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const DAILY_COUNTS = [800, 420, 970, 520, 870, 560, 860];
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

function buildObservations(weekStart, runId, { species, units, batches }) {
  return DAILY_COUNTS.flatMap((count, day) => {
    const dayStart = weekStart + day * DAY_MS;
    const hourWeights = LOCAL_HOUR_WEIGHTS.map((_, hour) => {
      const midpoint = new Date(dayStart + (hour + 0.5) * HOUR_MS);
      return LOCAL_HOUR_WEIGHTS[Number(localHour.format(midpoint))];
    });
    const batchWeights = batches.map((_, index) => index === day % batches.length ? 6 : 1);
    const unitWeights = units.map((_, index) => index === day % units.length ? 4 : 1);
    const speciesWeightsByBatch = batches.map((_, batch) => species.map((_, index) => {
      const rank = (index + day + batch) % species.length;
      return rank === 0 ? 6 : rank === 1 ? 3 : 1;
    }));

    return Array.from({ length: count }, () => {
      const batch = weightedIndex(batchWeights);
      const fish = species[weightedIndex(speciesWeightsByBatch[batch])];
      const size = FISH_SIZES[fish.finnishName] || { lengthMm: 350, weightG: 500 };
      const lengthRatio = 0.6 + (Math.random() + Math.random()) * 0.45;
      const sexDraw = Math.random();
      const confidence = Math.random() < 0.12 ? 0.54 + Math.random() * 0.23 : 0.8 + Math.random() * 0.19;

      return {
        observedAt: new Date(dayStart + (weightedIndex(hourWeights) + Math.random()) * HOUR_MS),
        speciesId: fish.id,
        sortingUnitId: units[weightedIndex(unitWeights)].id,
        batchId: batches[batch].id,
        sex: sexDraw < 0.45 ? 'male' : sexDraw < 0.9 ? 'female' : 'unknown',
        lengthMm: Math.round(size.lengthMm * lengthRatio),
        weightG: Math.round(size.weightG * lengthRatio ** 3 * (0.85 + Math.random() * 0.3)),
        aiConfidence: confidence.toFixed(4),
        metadata: { source: 'demo', generator: GENERATOR, runId }
      };
    });
  });
}

async function main() {
  for (const name of ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD']) {
    if (!process.env[name]) throw new Error(`Missing database setting ${name}.`);
  }

  const weekEnd = Date.now();
  const weekStart = weekEnd - DAILY_COUNTS.length * DAY_MS;
  const runId = randomUUID();

  const { removed, created } = await sequelize.transaction({ logging: false }, async (transaction) => {
    const lookup = { transaction, logging: false, attributes: ['id'], order: [['id', 'ASC']] };
    const [species, units, batches] = await Promise.all([
      Species.findAll({ ...lookup, attributes: ['id', 'finnishName'] }),
      SortingUnit.findAll(lookup),
      FishBatch.findAll({ ...lookup, where: { metadata: { source: 'demo' } } })
    ]);
    if (!species.length || !units.length || !batches.length) {
      throw new Error('Demo data requires species, sorting units and demo batches. Run seed.sh first.');
    }

    const observations = buildObservations(weekStart, runId, { species, units, batches });
    const removed = await FishObservation.destroy({
      transaction,
      logging: false,
      where: { metadata: { source: 'demo', generator: GENERATOR } }
    });
    const batchSize = 1000;
    for (let offset = 0; offset < observations.length; offset += batchSize) {
      await FishObservation.bulkCreate(observations.slice(offset, offset + batchSize), {
        transaction, logging: false, validate: true
      });
    }
    return { removed, created: observations.length };
  });

  console.log(`Created ${created} demo observations and replaced ${removed} from the previous demo week.`);
  console.log(`${new Date(weekStart).toISOString()} – ${new Date(weekEnd).toISOString()} (${runId})`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => sequelize.close());
