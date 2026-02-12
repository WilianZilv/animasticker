exports.up = function (knex) {
  return knex.schema.alterTable('stickers', (t) => {
    t.boolean('is_public').defaultTo(false);
  }).then(() => {
    return knex('stickers').update({ is_public: true }).whereRaw('1=1');
  });
};

exports.down = function (knex) {
  return knex.schema.alterTable('stickers', (t) => {
    t.dropColumn('is_public');
  });
};
