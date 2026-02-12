exports.up = function (knex) {
  return knex.schema.createTable('auth_codes', (t) => {
    t.text('phone').notNullable();
    t.text('code').notNullable();
    t.datetime('expires_at').notNullable();
    t.datetime('created_at').defaultTo(knex.fn.now());
    t.index(['phone']);
    t.index(['expires_at']);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('auth_codes');
};
