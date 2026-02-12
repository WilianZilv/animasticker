const db = require('../lib/db');
const { generateId, signToken, authMiddleware } = require('../lib/auth');
const { getDailyLimit, getActiveSubscription } = require('../lib/subscription');
const whatsapp = require('../lib/whatsapp');

const Stripe = require('stripe');
function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY || '';
  return key ? new Stripe(key) : null;
}

const router = require('express').Router();
const CODE_EXPIRY_MINUTES = 10;

function formatPhone(phone) {
  let p = String(phone).replace(/\D/g, '');
  if (!p.startsWith('55')) p = '55' + p;
  return p;
}

async function sendWhatsAppMessage(phone, message) {
  const client = whatsapp.client;
  if (!client?.info) {
    throw new Error('WhatsApp não está conectado. Aguarde a conexão.');
  }
  const phoneFormatted = formatPhone(phone);
  let chatId;
  try {
    const numberId = await client.getNumberId(`${phoneFormatted}@c.us`);
    if (!numberId) {
      throw new Error('Número não encontrado no WhatsApp. Verifique se está correto e tem WhatsApp instalado.');
    }
    chatId = numberId._serialized;
  } catch (e) {
    if (e.message && e.message.includes('Número não encontrado')) throw e;
    console.log('getNumberId falhou:', e.message);
    throw new Error('Número não encontrado no WhatsApp. Verifique se está correto e tem WhatsApp instalado.');
  }
  try {
    await client.sendMessage(chatId, message);
  } catch (err) {
    if (err.message && err.message.includes('LID')) {
      throw new Error('Número não encontrado no WhatsApp. Verifique se o número está correto e tem WhatsApp instalado.');
    }
    throw err;
  }
}

router.post('/request-code', async (req, res) => {
  try {
    const { phone, nickname } = req.body;
    if (!phone) {
      return res.status(400).json({ error: 'Telefone é obrigatório' });
    }
    const phoneClean = formatPhone(phone);
    if (phoneClean.length < 12) {
      return res.status(400).json({ error: 'Número inválido' });
    }
    const user = await db('users').where({ phone: phoneClean }).first();
    if (!user && !nickname) {
      return res.status(400).json({ error: 'Número não cadastrado. Informe o nickname para criar sua conta.' });
    }
    if (user && nickname) {
      await db('users').where({ id: user.id }).update({ nickname: String(nickname).trim() });
    }
    if (!user) {
      const id = generateId();
      await db('users').insert({
        id,
        phone: phoneClean,
        password_hash: null,
        nickname: (nickname || '').trim().slice(0, 50) || 'Usuário',
      });
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + CODE_EXPIRY_MINUTES * 60 * 1000);
    await db('auth_codes').where({ phone: phoneClean }).del();
    await db('auth_codes').insert({ phone: phoneClean, code, expires_at: expiresAt });
    await sendWhatsAppMessage(phoneClean, `Seu código de acesso WhatsApp Sticker:\n\n*${code}*\n\nVálido por ${CODE_EXPIRY_MINUTES} minutos.`);
    res.json({ success: true, message: 'Código enviado para seu WhatsApp' });
  } catch (err) {
    console.error('Erro ao enviar código:', err);
    res.status(500).json({ error: err.message || 'Erro ao enviar código' });
  }
});

router.post('/verify', async (req, res) => {
  try {
    const { phone, code } = req.body;
    if (!phone || !code) {
      return res.status(400).json({ error: 'Telefone e código são obrigatórios' });
    }
    const phoneClean = formatPhone(phone);
    const codeStr = String(code).replace(/\D/g, '').slice(0, 6);
    if (codeStr.length !== 6) {
      return res.status(400).json({ error: 'Código inválido' });
    }
    const row = await db('auth_codes')
      .where({ phone: phoneClean, code: codeStr })
      .where('expires_at', '>', new Date())
      .first();
    if (!row) {
      return res.status(401).json({ error: 'Código inválido ou expirado' });
    }
    await db('auth_codes').where({ phone: phoneClean }).del();
    const user = await db('users').where({ phone: phoneClean }).first();
    if (!user) {
      return res.status(401).json({ error: 'Usuário não encontrado' });
    }
    const token = signToken({ userId: user.id });
    res.json({
      token,
      user: { id: user.id, phone: user.phone, nickname: user.nickname },
    });
  } catch (err) {
    console.error('Erro ao verificar código:', err);
    res.status(500).json({ error: 'Erro ao verificar código' });
  }
});

router.get('/me', authMiddleware, async (req, res) => {
  res.json({ user: req.user });
});

function parsePeriodEnd(val) {
  if (!val) return null;
  let d;
  if (typeof val === 'string') {
    // SQLite/PG às vezes retorna "YYYY-MM-DD HH:MM:SS" - normalizar para ISO
    const normalized = val.replace(' ', 'T').replace(/\.\d{3}$/, '');
    d = new Date(normalized);
  } else {
    d = new Date(val);
  }
  return !Number.isNaN(d.getTime()) ? d : null;
}

router.get('/usage', authMiddleware, async (req, res) => {
  try {
    let { limit, current, planId, cancelAtPeriodEnd, currentPeriodEnd } = await getDailyLimit(req.user.id);
    console.log('[usage] getDailyLimit retornou:', { limit, current, planId, cancelAtPeriodEnd, currentPeriodEnd, currentPeriodEndType: typeof currentPeriodEnd });

    let parsed = parsePeriodEnd(currentPeriodEnd);
    console.log('[usage] parsePeriodEnd:', parsed ? parsed.toISOString() : 'null');

    if (!parsed) {
      const stripeClient = getStripe();
      console.log('[usage] stripeClient:', stripeClient ? 'ok' : 'null');

      let sub = await getActiveSubscription(req.user.id);
      console.log('[usage] getActiveSubscription:', sub ? { id: sub.id, stripe_subscription_id: sub.stripe_subscription_id } : 'null');

      if (!sub?.stripe_subscription_id) {
        sub = await db('user_subscriptions')
          .where({ user_id: req.user.id, status: 'active' })
          .whereNotNull('stripe_subscription_id')
          .orderBy('current_period_end', 'desc')
          .first();
        console.log('[usage] fallback query sub:', sub ? { id: sub.id, stripe_subscription_id: sub.stripe_subscription_id } : 'null');
      }

      if (stripeClient && sub?.stripe_subscription_id) {
        try {
          console.log('[usage] buscando Stripe sub:', sub.stripe_subscription_id);
          const stripeSub = await stripeClient.subscriptions.retrieve(sub.stripe_subscription_id);
          const periodEndUnix = stripeSub.current_period_end
            ?? stripeSub.cancel_at
            ?? stripeSub.items?.data?.[0]?.current_period_end;
          console.log('[usage] Stripe sub:', { current_period_end: stripeSub.current_period_end, cancel_at: stripeSub.cancel_at, itemsPeriodEnd: stripeSub.items?.data?.[0]?.current_period_end });

          const fromStripe = periodEndUnix ? new Date(periodEndUnix * 1000) : null;
          console.log('[usage] fromStripe:', fromStripe ? fromStripe.toISOString() : null, 'valid:', fromStripe && !Number.isNaN(fromStripe.getTime()));

          if (fromStripe && !Number.isNaN(fromStripe.getTime())) {
            parsed = fromStripe;
            await db('user_subscriptions').where({ id: sub.id }).update({ current_period_end: parsed });
            console.log('[usage] DB atualizado com current_period_end');
          }
        } catch (e) {
          console.error('[usage] Erro ao sincronizar current_period_end:', e.message);
        }
      } else {
        console.log('[usage] pulando sync: stripeClient=', !!stripeClient, 'sub.stripe_subscription_id=', sub?.stripe_subscription_id);
      }
    }

    const serialized = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : null;
    console.log('[usage] resposta final currentPeriodEnd:', serialized);
    res.json({ limit, current, planId, cancelAtPeriodEnd: !!cancelAtPeriodEnd, currentPeriodEnd: serialized });
  } catch (err) {
    console.error('Erro ao buscar usage:', err);
    res.status(500).json({ error: 'Erro ao buscar uso' });
  }
});

module.exports = router;
