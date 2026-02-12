require('dotenv').config({ path: '.env', silent: true });

const dbClient = process.env.DB_CLIENT || 'sqlite3';

module.exports = {
  development: {
    client: dbClient,
    connection: dbClient === 'pg'
      ? process.env.DATABASE_URL
      : { filename: './data/wppsticker.sqlite' },
    useNullAsDefault: true,
    migrations: {
      directory: './migrations',
    },
  },
  production: {
    client: dbClient,
    connection: dbClient === 'pg'
      ? process.env.DATABASE_URL
      : { filename: './data/wppsticker.sqlite' },
    useNullAsDefault: true,
    migrations: {
      directory: './migrations',
    },
  },
};
