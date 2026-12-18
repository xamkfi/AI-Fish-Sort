'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../bin/www'), 'utf8');

async function startup(environment, databaseFailure = false, autoSync) {
  const calls = [];
  const app = {
    set() {},
    sessionStore: { sync: async () => calls.push('session-schema') }
  };
  vm.runInNewContext(source, {
    require(name) {
      if (name === '../app') return app;
      if (name === 'debug') return () => () => {};
      if (name === 'http') return { createServer: () => ({
        listen: () => calls.push('listen'), on() {}
      }) };
      if (name === '../models') return { sequelize: {
        authenticate: async () => {
          calls.push('authenticate');
          if (databaseFailure) throw new Error('Database unavailable');
        },
        sync: async () => calls.push('schema')
      } };
      throw new Error('Unexpected dependency: ' + name);
    },
    process: { env: { NODE_ENV: environment, DB_AUTO_SYNC: autoSync }, exit: (code) => calls.push('exit:' + code) },
    console: { log() {}, error() {} }
  });
  await new Promise((resolve) => setImmediate(resolve));
  return calls;
}

test('production starts only after authentication and never writes schema on startup', async () => {
  assert.deepEqual(await startup('production'), ['authenticate', 'listen']);
});

test('production does not accept requests when database authentication fails', async () => {
  assert.deepEqual(await startup('production', true), ['authenticate', 'exit:1']);
});

test('development retains automatic schema setup', async () => {
  assert.deepEqual(await startup('development'), ['schema', 'session-schema', 'listen']);
});

test('a local rebuild starts without writing to either schema', async () => {
  assert.deepEqual(await startup('development', false, 'false'), ['authenticate', 'listen']);
});
