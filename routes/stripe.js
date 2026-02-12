const express = require('express');
const Stripe = require('stripe');
const db = require('../lib/db');
const { authMiddleware, generateId } = require('../lib/auth');

const stripeKey = process.env.STRIPE_SECRET_KEY || '';
const stripe = stripeKey ? new Stripe(stripeKey) : null;
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
const priceBasico = process.env.STRIPE_PRICE_BASICO || '';
const pricePro = process.env.STRIPE_PRICE_PRO || '';
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

const router = express.Router();

router.post('/create-checkout', authMiddleware, async (req, res) => {
  try {
    const { planId } = req.body;
    if (!planId || !['basico', 'pro'].includes(planId)) {
      return res.status(400).json({ error: 'planId deve ser basico ou pro' });
    }
    if (!stripe || !priceBasico || !pricePro) {
      return res.status(503).json({ error: 'Stripe não configurado' });
    }
    const priceId = planId === 'pro' ? pricePro : priceBasico;

    let customerId = null;
    const existing = await db('user_subscriptions')
      .where({ user_id: req.user.id })
      .whereNotNull('stripe_customer_id')
      .orderBy('created_at', 'desc')
      .first();
    if (existing?.stripe_customer_id) {
      customerId = existing.stripe_customer_id;
    } else {
      const customer = await stripe.customers.create({
        metadata: { userId: req.user.id },
      });
      customerId = customer.id;
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${frontendUrl}/assinar?success=true`,
      cancel_url: `${frontendUrl}/assinar?canceled=true`,
      metadata: { userId: req.user.id, planId },
    });

    res.json({ url: session.url });
  } catch (err) {
    console.error('Erro ao criar checkout:', err);
    res.status(500).json({ error: err.message || 'Erro ao criar checkout' });
  }
});

router.post('/cancel-subscription', authMiddleware, async (req, res) => {
  try {
    if (!stripe) {
      return res.status(503).json({ error: 'Stripe não configurado' });
    }
    const sub = await db('user_subscriptions')
      .where({ user_id: req.user.id, status: 'active' })
      .whereNotNull('stripe_subscription_id')
      .orderBy('current_period_end', 'desc')
      .first();
    if (!sub) {
      return res.status(404).json({ error: 'Assinatura ativa não encontrada' });
    }
    const updated = await stripe.subscriptions.update(sub.stripe_subscription_id, {
      cancel_at_period_end: true,
    });
    const updateData = { cancel_at_period_end: true };
    const periodEnd = getPeriodEndFromStripeSub(updated);
    if (!sub.current_period_end && periodEnd) {
      updateData.current_period_end = periodEnd;
    }
    await db('user_subscriptions').where({ id: sub.id }).update(updateData);
    res.json({ success: true, message: 'Assinatura cancelada ao final do período' });
  } catch (err) {
    console.error('Erro ao cancelar assinatura:', err);
    res.status(500).json({ error: err.message || 'Erro ao cancelar assinatura' });
  }
});

router.post('/reactivate-subscription', authMiddleware, async (req, res) => {
  try {
    if (!stripe) {
      return res.status(503).json({ error: 'Stripe não configurado' });
    }
    const sub = await db('user_subscriptions')
      .where({ user_id: req.user.id, status: 'active' })
      .whereNotNull('stripe_subscription_id')
      .orderBy('current_period_end', 'desc')
      .first();
    if (!sub) {
      return res.status(404).json({ error: 'Assinatura ativa não encontrada' });
    }
    if (!sub.cancel_at_period_end) {
      return res.status(400).json({ error: 'Assinatura já está ativa' });
    }
    await stripe.subscriptions.update(sub.stripe_subscription_id, {
      cancel_at_period_end: false,
    });
    await db('user_subscriptions')
      .where({ id: sub.id })
      .update({ cancel_at_period_end: false });
    res.json({ success: true, message: 'Assinatura reativada com sucesso' });
  } catch (err) {
    console.error('Erro ao reativar assinatura:', err);
    res.status(500).json({ error: err.message || 'Erro ao reativar assinatura' });
  }
});

function getPeriodEndFromStripeSub(sub) {
  const unix = sub.current_period_end ?? sub.cancel_at ?? sub.items?.data?.[0]?.current_period_end;
  return unix ? new Date(unix * 1000) : null;
}

async function handleWebhook(req, res) {
  if (!webhookSecret || !stripe) {
    console.error('Stripe não configurado (STRIPE_WEBHOOK_SECRET ou STRIPE_SECRET_KEY)');
    return res.status(500).send('Webhook não configurado');
  }
  const sig = req.headers['stripe-signature'];
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        const userId = session.metadata?.userId;
        const planId = session.metadata?.planId || 'basico';
        if (!userId) break;
        const subscription = await stripe.subscriptions.retrieve(session.subscription);
        const plan = await db('subscription_plans').where({ id: planId }).first();
        if (!plan) break;
        const periodEnd = getPeriodEndFromStripeSub(subscription);
        await db('user_subscriptions').insert({
          id: generateId(),
          user_id: userId,
          stripe_customer_id: session.customer,
          stripe_subscription_id: session.subscription,
          plan_id: planId,
          status: subscription.status === 'active' ? 'active' : subscription.status,
          current_period_end: periodEnd,
          cancel_at_period_end: !!subscription.cancel_at_period_end,
        });
        break;
      }
      case 'customer.subscription.updated': {
        const sub = event.data.object;
        const existing = await db('user_subscriptions')
          .where({ stripe_subscription_id: sub.id })
          .first();
        if (existing) {
          const periodEnd = getPeriodEndFromStripeSub(sub);
          const updatePayload = {
            status: sub.status === 'active' ? 'active' : sub.status,
            cancel_at_period_end: !!sub.cancel_at_period_end,
          };
          if (periodEnd) updatePayload.current_period_end = periodEnd;
          await db('user_subscriptions').where({ id: existing.id }).update(updatePayload);
        }
        break;
      }
      case 'customer.subscription.deleted': {
        const sub = event.data.object;
        await db('user_subscriptions').where({ stripe_subscription_id: sub.id }).update({ status: 'canceled' });
        break;
      }
      case 'invoice.payment_failed': {
        const invoice = event.data.object;
        const subId = invoice.subscription;
        if (subId) {
          await db('user_subscriptions')
            .where({ stripe_subscription_id: subId })
            .update({ status: 'past_due' });
        }
        break;
      }
      default:
        break;
    }
  } catch (err) {
    console.error('Webhook handler error:', err);
  }
  res.json({ received: true });
}

module.exports = { router, handleWebhook };
