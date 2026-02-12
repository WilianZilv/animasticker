exports.up = function (knex) {
  return knex.schema.createTable('pack_stickers', (t) => {
    t.text('pack_id').notNullable().references('id').inTable('packs').onDelete('CASCADE');
    t.text('sticker_id').notNullable().references('id').inTable('stickers').onDelete('CASCADE');
    t.integer('order_index').defaultTo(0);
    t.primary(['pack_id', 'sticker_id']);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('pack_stickers');
};
