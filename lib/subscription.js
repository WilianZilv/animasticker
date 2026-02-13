const db = require('./db');

const UNLIMITED = 999999;

function todayDate() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

async function getUserPlan(userId) {
  const sub = await db('user_subscriptions')
    .where({ user_id: userId, status: 'active' })
    .orderBy('current_period_end', 'desc')
    .first();
  if (!sub) return null;
  const plan = await db('subscription_plans').where({ id: sub.plan_id }).first();
  return plan;
}

async function getActiveSubscription(userId) {
  return db('user_subscriptions')
    .where({ user_id: userId, status: 'active' })
    .orderBy('current_period_end', 'desc')
    .first();
}

async function getDailyLimit(userId) {
  const sub = await getActiveSubscription(userId);
  const plan = sub ? await db('subscription_plans').where({ id: sub.plan_id }).first() : null;
  const limit = plan ? plan.daily_limit : 5;
  const date = todayDate();
  const row = await db('send_usage').where({ user_id: userId, date }).first();
  const current = row ? Number(row.count) : 0;
  return {
    limit,
    current,
    planId: plan?.id ?? 'free',
    cancelAtPeriodEnd: !!sub?.cancel_at_period_end,
    currentPeriodEnd: sub?.current_period_end,
  };
}

async function incrementUsage(userId) {
  const date = todayDate();
  const row = await db('send_usage').where({ user_id: userId, date }).first();
  if (row) {
    await db('send_usage').where({ user_id: userId, date }).increment('count', 1);
  } else {
    await db('send_usage').insert({ user_id: userId, date, count: 1 });
  }
}

async function canSend(userId) {
  const { limit, current } = await getDailyLimit(userId);
  if (limit >= UNLIMITED) return true;
  return current < limit;
}

async function resetDailyUsage(userId) {
  const date = todayDate();
  const row = await db('send_usage').where({ user_id: userId, date }).first();
  if (row) {
    await db('send_usage').where({ user_id: userId, date }).update({ count: 0 });
  }
}

module.exports = {
  resetDailyUsage,
  getDailyLimit,
  incrementUsage,
  getUserPlan,
  getActiveSubscription,
  canSend,
  UNLIMITED,
};
