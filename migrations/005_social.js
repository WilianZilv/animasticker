exports.up = function (knex) {
  return knex.schema
    .createTable('followers', (t) => {
      t.text('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
      t.text('follower_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
      t.datetime('created_at').defaultTo(knex.fn.now());
      t.primary(['user_id', 'follower_id']);
    })
    .then(() =>
      knex.schema.createTable('likes', (t) => {
        t.text('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        t.text('sticker_id').notNullable().references('id').inTable('stickers').onDelete('CASCADE');
        t.datetime('created_at').defaultTo(knex.fn.now());
        t.primary(['user_id', 'sticker_id']);
      })
    )
    .then(() =>
      knex.schema.createTable('comments', (t) => {
        t.text('id').primary();
        t.text('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        t.text('sticker_id').notNullable().references('id').inTable('stickers').onDelete('CASCADE');
        t.text('text').notNullable();
        t.datetime('created_at').defaultTo(knex.fn.now());
      })
    )
    .then(() =>
      knex.schema.createTable('notifications', (t) => {
        t.text('id').primary();
        t.text('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        t.text('type').notNullable();
        t.text('from_user_id').references('id').inTable('users').onDelete('SET NULL');
        t.text('ref_id');
        t.boolean('read').defaultTo(false);
        t.datetime('created_at').defaultTo(knex.fn.now());
      })
    );
};

exports.down = function (knex) {
  return knex.schema
    .dropTableIfExists('notifications')
    .then(() => knex.schema.dropTableIfExists('comments'))
    .then(() => knex.schema.dropTableIfExists('likes'))
    .then(() => knex.schema.dropTableIfExists('followers'));
};
