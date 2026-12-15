'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../bin/generate-demo-week.js'), 'utf8');

// Run the same standalone script used by both wrappers, without a real database.
async function generateAt(iso) {
  const now = Date.parse(iso);
  const transaction = {};
  const days = new Map();
  const lookup = { findAll: async () => [{ id: 'one', finnishName: 'Ahven' }] };
  const models = {
    Species: lookup, SortingUnit: lookup, FishBatch: lookup,
    sequelize: {
      transaction: (_, work) => work(transaction),
      close() {}
    },
    FishObservation: {
      async destroy(options) {
        assert.equal(options.transaction, transaction);
        assert.deepEqual(structuredClone(options.where), {
          metadata: { source: 'demo', generator: 'aifishsort.generate-week' }
        });
        return 5000;
      },
      async bulkCreate(rows, options) {
        assert.equal(options.transaction, transaction);
        assert.ok(rows.length > 0 && rows.length <= 1000);
        for (const row of rows) {
          assert.equal(row.metadata.source, 'demo');
          assert.equal(row.metadata.generator, 'aifishsort.generate-week');
          assert.ok(row.observedAt.getTime() <= now);
          const date = row.observedAt.toISOString().slice(0, 10);
          days.set(date, (days.get(date) || 0) + 1);
        }
      }
    }
  };
  await vm.runInNewContext(script, {
    Date: class extends Date { static now() { return now; } },
    process: { env: { DB_HOST: 'test', DB_NAME: 'test', DB_USER: 'test', DB_PASSWORD: 'test' } },
    console: { log() {}, error(message) { assert.fail(message); } },
    require: name => name === '../models' ? models : require(name)
  });
  assert.equal(Array.from(days.values()).reduce((sum, count) => sum + count, 0), 45000);
  return days;
}

test('demo covers 63 UTC dates across the autumn clock change, including the partial last day', async () => {
  const days = await generateAt('2026-12-14T13:15:26Z');
  assert.equal(days.size, 63);
  assert.equal(Array.from(days.keys())[0], '2026-10-13');
  assert.ok(days.has('2026-12-14'));
});

test('a run before the first shift never creates observations for later today', async () => {
  const days = await generateAt('2026-01-01T00:15:00Z');
  assert.equal(days.size, 62);
  assert.ok(days.has('2025-12-31'));
  assert.ok(!days.has('2026-01-01'));
});
