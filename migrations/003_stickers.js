exports.up = function (knex) {
  return knex.schema.createTable('stickers', (t) => {
    t.text('id').primary();
    t.text('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.text('webm_url').notNullable();
    t.text('audio_url');
    t.datetime('created_at').defaultTo(knex.fn.now());
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('stickers');
};
