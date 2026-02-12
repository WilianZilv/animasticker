exports.up = function (knex) {
  return knex.schema.alterTable('user_subscriptions', (t) => {
    t.boolean('cancel_at_period_end').defaultTo(false);
  });
};

exports.down = function (knex) {
  return knex.schema.alterTable('user_subscriptions', (t) => {
    t.dropColumn('cancel_at_period_end');
  });
};
