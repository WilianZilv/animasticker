exports.up = async function (knex) {
  const client = knex.client.config.client;
  if (client === 'sqlite3') {
    await knex.raw('CREATE TABLE users_new (id TEXT PRIMARY KEY, phone TEXT UNIQUE NOT NULL, password_hash TEXT, nickname TEXT NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)');
    await knex.raw('INSERT INTO users_new SELECT id, phone, password_hash, nickname, created_at FROM users');
    await knex.raw('DROP TABLE users');
    await knex.raw('ALTER TABLE users_new RENAME TO users');
    return;
  }
  return knex.schema.alterTable('users', (t) => {
    t.text('password_hash').nullable().alter();
  });
};

exports.down = async function (knex) {
  const client = knex.client.config.client;
  if (client === 'sqlite3') {
    await knex.raw('CREATE TABLE users_old (id TEXT PRIMARY KEY, phone TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, nickname TEXT NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)');
    await knex.raw("INSERT INTO users_old SELECT id, phone, COALESCE(password_hash, '') as password_hash, nickname, created_at FROM users");
    await knex.raw('DROP TABLE users');
    await knex.raw('ALTER TABLE users_old RENAME TO users');
    return;
  }
  return knex.schema.alterTable('users', (t) => {
    t.text('password_hash').notNullable().alter();
  });
};
