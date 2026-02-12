exports.up = function (knex) {
  return knex.schema
    .createTable('subscription_plans', (t) => {
      t.text('id').primary();
      t.text('stripe_price_id');
      t.text('name').notNullable();
      t.integer('daily_limit').notNullable();
      t.integer('amount_cents').defaultTo(0);
    })
    .then(() =>
      knex.schema.createTable('user_subscriptions', (t) => {
        t.text('id').primary();
        t.text('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        t.text('stripe_customer_id');
        t.text('stripe_subscription_id');
        t.text('plan_id').notNullable().references('id').inTable('subscription_plans').onDelete('CASCADE');
        t.text('status').notNullable().defaultTo('active');
        t.datetime('current_period_end');
        t.datetime('created_at').defaultTo(knex.fn.now());
      })
    )
    .then(() =>
      knex.schema.createTable('send_usage', (t) => {
        t.text('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        t.date('date').notNullable();
        t.integer('count').notNullable().defaultTo(0);
        t.primary(['user_id', 'date']);
      })
    )
    .then(() =>
      knex('subscription_plans').insert([
        { id: 'free', stripe_price_id: null, name: 'Grátis', daily_limit: 5, amount_cents: 0 },
        { id: 'basico', stripe_price_id: null, name: 'Básico', daily_limit: 50, amount_cents: 490 },
        { id: 'pro', stripe_price_id: null, name: 'Pro', daily_limit: 999999, amount_cents: 4990 },
      ])
    );
};

exports.down = function (knex) {
  return knex.schema
    .dropTableIfExists('send_usage')
    .then(() => knex.schema.dropTableIfExists('user_subscriptions'))
    .then(() => knex.schema.dropTableIfExists('subscription_plans'));
};
