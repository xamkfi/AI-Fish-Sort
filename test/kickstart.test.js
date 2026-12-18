'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../bin/kickstart-db'), 'utf8');

// Keep the CLI and the database outside the unit tests.
async function kickstart({ env = {}, demo = false, generated = 0, missing = false, failMigration = false, check = false } = {}) {
  const calls = [];
  const process = {
    argv: demo ? ['node', 'kickstart-db.js', '--demo'] : ['node', 'kickstart-db.js'],
    env: {
      NODE_ENV: 'development', DB_HOST: 'aifishsort_mysql', DB_NAME: 'fish_test',
      DB_USER: 'root', DB_PASSWORD: 'local-test', ...env
    }
  };
  if (check) process.argv.push('--check');
  const modules = {
    'mysql2/promise': {
      createConnection: async () => ({
        async query(sql) {
          calls.push(sql.startsWith('SELECT') ? 'check' : 'database');
          return [missing ? [] : [{}]];
        },
        end() {}
      })
    },
    'node:child_process': {
      execFileSync(_, args) {
        calls.push(args.at(-1));
        if (failMigration && args.includes('db:migrate')) throw new Error('Migration failed');
      }
    },
    '../models': {
      Admin: {
        count: async () => missing ? 0 : 1,
        findOne: async () => ({ passwordHash: 'changed' })
      },
      FishObservation: { count: async () => generated },
      sequelize: { close() {}, getQueryInterface() {} }
    },
    '../seeders/20260420001004-admin-user': { up: async () => calls.push('restore-admin') },
    bcrypt: { compare: async () => false }
  };
  const load = name => modules[name] || require(name);
  load.resolve = require.resolve;
  await vm.runInNewContext(source, {
    require: load, process, console: { log() {}, error() {} }
  });
  return { calls, code: process.exitCode || 0 };
}

const setup = ['database', 'db:migrate', 'db:seed:all'];

test('rebuild only checks the existing database and never runs seeds or migrations', async () => {
  assert.deepEqual(await kickstart({ check: true }), { calls: ['check'], code: 0 });
  assert.deepEqual(await kickstart({ check: true, missing: true }), { calls: ['check'], code: 1 });
});

test('kickstart migrates before seeding and stops if a migration fails', async () => {
  assert.deepEqual(await kickstart(), { calls: setup, code: 0 });
  assert.deepEqual(await kickstart({ failMigration: true }), { calls: setup.slice(0, 2), code: 1 });
});

test('kickstart refuses production and non-local databases before connecting', async () => {
  for (const env of [{ NODE_ENV: 'production' }, { DB_HOST: 'db' }, { MYSQL_ROOT_PASSWORD: 'server' }]) {
    assert.deepEqual(await kickstart({ env }), { calls: [], code: 1 });
  }
});

test('kickstart restores an empty admin table and generates extra demo history only once', async () => {
  assert.deepEqual(await kickstart({ missing: true, demo: true }), {
    calls: [...setup, 'restore-admin', 'bin/generate-demo-week.js'], code: 0
  });
  assert.deepEqual(await kickstart({ generated: 45000, demo: true }), { calls: setup, code: 0 });
});
