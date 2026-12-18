'use strict';

// Only kickstart needs sequelize-cli. Rebuild uses the runtime image and --check.
const { execFileSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');

async function waitForDatabase(checkOnly) {
  const { DB_HOST, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
  if (process.env.NODE_ENV !== 'development' || DB_HOST !== 'aifishsort_mysql' ||
      DB_USER !== 'root' || !DB_PASSWORD || !DB_NAME || process.env.MYSQL_ROOT_PASSWORD) {
    throw new Error('Kickstart requires the local MySQL container and development .env settings.');
  }
  for (let attempt = 1; ; attempt++) {
    let connection;
    try {
      connection = await mysql.createConnection({
        host: DB_HOST, user: DB_USER, password: DB_PASSWORD, connectTimeout: 2000,
        database: checkOnly ? DB_NAME : undefined
      });
      if (checkOnly) {
        const [admins] = await connection.query('SELECT 1 FROM Admins LIMIT 1');
        if (!admins.length) throw new Error('Ylläpitäjä puuttuu. Aja ensin kickstart.');
      } else {
        await connection.query('CREATE DATABASE IF NOT EXISTS ??', [DB_NAME]);
      }
      return;
    } catch (error) {
      if (['ER_BAD_DB_ERROR', 'ER_NO_SUCH_TABLE'].includes(error.code)) {
        throw new Error('Paikallinen tietokanta on alustamatta. Aja ensin kickstart.');
      }
      if (error.code === 'ER_ACCESS_DENIED_ERROR') {
        throw new Error('Check DB_PASSWORD in .env. An existing MySQL volume keeps its original password.');
      }
      if (attempt >= 60 || !['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'PROTOCOL_CONNECTION_LOST', 'EAI_AGAIN'].includes(error.code)) throw error;
      await delay(1500);
    } finally {
      if (connection) await connection.end();
    }
  }
}

function run(...args) {
  execFileSync(process.execPath, args, { stdio: 'inherit' });
}

async function main() {
  const checkOnly = process.argv.includes('--check');
  await waitForDatabase(checkOnly);
  if (checkOnly) return;
  const cli = require.resolve('sequelize-cli/lib/sequelize');
  run(cli, 'db:migrate');
  run(cli, 'db:seed:all');

  const { Admin, FishObservation, sequelize } = require('../models');
  try {
    // A previous seed may be recorded even if the development table was emptied.
    if (await Admin.count({ logging: false }) === 0) {
      await require('../seeders/20260420001004-admin-user').up(sequelize.getQueryInterface());
    }
    const admin = await Admin.findOne({ where: { username: 'admin' }, logging: false });
    if (!admin) throw new Error('Paikallisessa kannassa on ylläpitäjä eri käyttäjätunnuksella. Tarkista Admins-taulu.');
    if (await bcrypt.compare('admin123', admin.passwordHash)) {
      console.log('Paikallinen demokirjautuminen: admin / admin123');
    } else {
      console.log('Käyttäjä admin löytyi. Käytä aiemmin vaihdettua salasanaa.');
    }
    if (process.argv.includes('--demo')) {
      const generated = await FishObservation.count({
        where: { metadata: { source: 'demo', generator: 'aifishsort.generate-week' } },
        logging: false
      });
      if (generated) console.log('Aiemmin luodut demohavainnot säilytettiin.');
      else run('bin/generate-demo-week.js');
    }
  } finally {
    await sequelize.close();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
