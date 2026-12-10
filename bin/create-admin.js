'use strict';

require('dotenv').config({ quiet: true });
const bcrypt = require('bcrypt');
const { Admin, sequelize } = require('../models');

async function main() {
  // Read credentials from stdin, never from command-line arguments or logs.
  let input = '';
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > 4096) throw new Error('Admin input is too large.');
  }
  const { username, password } = JSON.parse(input);
  if (typeof username !== 'string' || !/^[a-zA-Z0-9._-]{3,80}$/.test(username)) {
    throw new Error('Username must contain 3-80 letters, numbers, dots, underscores or hyphens.');
  }
  if (typeof password !== 'string' || password.length < 16 || Buffer.byteLength(password) > 72) {
    throw new Error('Password must contain at least 16 characters and at most 72 UTF-8 bytes.');
  }
  await sequelize.authenticate();
  if (await Admin.findOne({ where: { username } })) {
    throw new Error('Admin already exists. This command never overwrites an existing account.');
  }
  await Admin.create({ username, passwordHash: await bcrypt.hash(password, 12), role: 'admin' });
  console.log('Admin account created.');
}

main().catch((error) => {
  console.error(error.name === 'SequelizeUniqueConstraintError' ? 'Admin already exists.' : error.message);
  process.exitCode = 1;
}).finally(() => sequelize.close());
