const db = require('../lib/db');
const { generateId, signToken, authMiddleware } = require('../lib/auth');
const whatsapp = require('../lib/whatsapp');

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

module.exports = router;
