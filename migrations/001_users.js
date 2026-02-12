exports.up = function (knex) {
  return knex.schema.createTable('users', (t) => {
    t.text('id').primary();
    t.text('phone').unique().notNullable();
    t.text('password_hash').notNullable();
    t.text('nickname').notNullable();
    t.datetime('created_at').defaultTo(knex.fn.now());
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('users');
};
