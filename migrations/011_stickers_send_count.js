exports.up = function (knex) {
  return knex.schema.alterTable('stickers', (t) => {
    t.integer('send_count').unsigned().defaultTo(0);
  });
};

exports.down = function (knex) {
  return knex.schema.alterTable('stickers', (t) => {
    t.dropColumn('send_count');
  });
};
