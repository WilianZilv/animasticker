const express = require('express');
const { MessageMedia } = require('whatsapp-web.js');
const whatsapp = require('../lib/whatsapp');
const { authMiddleware } = require('../lib/auth');
const { canSend, incrementUsage, resetDailyUsage, getDailyLimit, UNLIMITED } = require('../lib/subscription');

const router = express.Router();
const baseUrl = process.env.API_BASE_URL || 'http://localhost:3000';

router.post('/enviar-sticker', authMiddleware, async (req, res) => {
  const client = whatsapp.client;
  const { numero, gifUrl, audioUrl, stickerName, stickerAuthor } = req.body;

  if (!numero || !gifUrl || !stickerName || !stickerAuthor) {
    return res.status(400).json({ error: 'Parâmetros obrigatórios: numero, gifUrl, stickerName, stickerAuthor' });
  }

  const allowed = await canSend(req.user.id);
  if (!allowed) {
    return res.status(429).json({
      error: 'Limite diário atingido. Assine para aumentar seu limite.',
      code: 'DAILY_LIMIT_REACHED',
    });
  }

  try {
    if (!client?.info) {
      return res.status(503).json({ error: 'Cliente WhatsApp não está pronto. Aguarde a conexão.' });
    }

    let numeroFormatado = numero.toString().replace(/\D/g, '');
    if (!numeroFormatado.startsWith('55')) {
      numeroFormatado = '55' + numeroFormatado;
    }

    if (!gifUrl || typeof gifUrl !== 'string') {
      return res.status(400).json({ error: 'URL do arquivo inválida' });
    }

    const resolvedGifUrl = gifUrl.startsWith('/') ? `${baseUrl}${gifUrl}` : gifUrl;
    const resolvedAudioUrl = audioUrl && audioUrl.startsWith('/') ? `${baseUrl}${audioUrl}` : audioUrl;

    let numberId;
    try {
      numberId = await client.getNumberId(`${numeroFormatado}@c.us`);
    } catch (e) {
      console.log('getNumberId falhou, tentando formato direto');
    }

    const chatId = numberId ? numberId._serialized : `${numeroFormatado}@s.whatsapp.net`;

    let media;
    try {
      media = await MessageMedia.fromUrl(resolvedGifUrl);
      if (!media || !media.data) {
        throw new Error('Falha ao baixar arquivo de mídia');
      }
      const fileSizeInMB = Buffer.from(media.data, 'base64').length / (1024 * 1024);
      if (fileSizeInMB > 16) {
        return res.status(400).json({ error: `Arquivo muito grande (${fileSizeInMB.toFixed(2)}MB). O limite é 16MB.` });
      }
    } catch (mediaErr) {
      console.error('Erro ao processar mídia:', mediaErr);
      return res.status(400).json({ error: `Erro ao processar arquivo: ${mediaErr.message}` });
    }

    try {
      await client.sendMessage(chatId, media, {
        sendMediaAsSticker: true,
        stickerName,
        stickerAuthor,
      });
    } catch (sendErr) {
      console.error('Erro ao enviar sticker:', sendErr);
      const errorMessage = sendErr.message || sendErr.toString() || '';
      if (errorMessage.includes('t: t') || errorMessage.length < 10 || !errorMessage) {
        return res.status(500).json({ error: 'Erro ao enviar sticker. O arquivo pode estar corrompido ou em formato inválido.' });
      }
      if (errorMessage.includes('No LID for user')) {
        return res.status(400).json({ error: 'Número não encontrado. Certifique-se de que o número está nos seus contatos do WhatsApp.' });
      }
      return res.status(500).json({ error: 'Erro ao enviar: ' + errorMessage });
    }

    if (resolvedAudioUrl) {
      try {
        const audioMedia = await MessageMedia.fromUrl(resolvedAudioUrl);
        await client.sendMessage(chatId, audioMedia, { sendAudioAsVoice: true });
      } catch (audioErr) {
        console.error('Erro ao enviar áudio:', audioErr);
      }
    }

    await incrementUsage(req.user.id);
    res.status(200).json({ success: true, message: 'Figurinha e áudio enviados!' });
  } catch (err) {
    console.error('Erro ao enviar sticker:', err);
    res.status(500).json({ error: 'Erro ao processar: ' + (err.message || 'Erro desconhecido') });
  }
});

// Envio para amigo quando limite diário foi atingido (plano free) - não conta no limite
router.post('/enviar-sticker-amigo', authMiddleware, async (req, res) => {
  const client = whatsapp.client;
  const { friendNumero, gifUrl, audioUrl, stickerName, stickerAuthor } = req.body;

  if (!friendNumero || !gifUrl || !stickerName || !stickerAuthor) {
    return res.status(400).json({ error: 'Parâmetros obrigatórios: friendNumero, gifUrl, stickerName, stickerAuthor' });
  }

  const { limit, current, planId } = await getDailyLimit(req.user.id);
  const allowed = limit >= UNLIMITED || current < limit;
  if (allowed) {
    return res.status(400).json({ error: 'Use o envio normal. Esta opção só está disponível quando está sem créditos.' });
  }
  if (planId !== 'free') {
    return res.status(400).json({ error: 'Resgate de créditos só está disponível no plano gratuito.' });
  }

  try {
    if (!client?.info) {
      return res.status(503).json({ error: 'Cliente WhatsApp não está pronto. Aguarde a conexão.' });
    }

    let numeroFormatado = friendNumero.toString().replace(/\D/g, '');
    if (!numeroFormatado.startsWith('55')) {
      numeroFormatado = '55' + numeroFormatado;
    }

    if (!gifUrl || typeof gifUrl !== 'string') {
      return res.status(400).json({ error: 'URL do arquivo inválida' });
    }

    const resolvedGifUrl = gifUrl.startsWith('/') ? `${baseUrl}${gifUrl}` : gifUrl;
    const resolvedAudioUrl = audioUrl && audioUrl.startsWith('/') ? `${baseUrl}${audioUrl}` : audioUrl;

    let numberId;
    try {
      numberId = await client.getNumberId(`${numeroFormatado}@c.us`);
    } catch (e) {
      console.log('getNumberId falhou, tentando formato direto');
    }

    const chatId = numberId ? numberId._serialized : `${numeroFormatado}@s.whatsapp.net`;

    let media;
    try {
      media = await MessageMedia.fromUrl(resolvedGifUrl);
      if (!media || !media.data) {
        throw new Error('Falha ao baixar arquivo de mídia');
      }
      const fileSizeInMB = Buffer.from(media.data, 'base64').length / (1024 * 1024);
      if (fileSizeInMB > 16) {
        return res.status(400).json({ error: `Arquivo muito grande (${fileSizeInMB.toFixed(2)}MB). O limite é 16MB.` });
      }
    } catch (mediaErr) {
      console.error('Erro ao processar mídia:', mediaErr);
      return res.status(400).json({ error: `Erro ao processar arquivo: ${mediaErr.message}` });
    }

    const senderName = req.user.nickname || 'Alguém';
    const promoMsg = `Oi! ${senderName} te enviou esta figurinha pelo AnimaSticker. 🎬 Crie as suas em animasticker.com ✨`;

    try {
      await client.sendMessage(chatId, media, {
        sendMediaAsSticker: true,
        stickerName,
        stickerAuthor,
      });
      await client.sendMessage(chatId, promoMsg);
    } catch (sendErr) {
      console.error('Erro ao enviar sticker para amigo:', sendErr);
      const errorMessage = sendErr.message || sendErr.toString() || '';
      if (errorMessage.includes('No LID for user')) {
        return res.status(400).json({ error: 'Número não encontrado. Certifique-se de que o número está nos contatos do WhatsApp.' });
      }
      return res.status(500).json({ error: 'Erro ao enviar: ' + errorMessage });
    }

    if (resolvedAudioUrl) {
      try {
        const audioMedia = await MessageMedia.fromUrl(resolvedAudioUrl);
        await client.sendMessage(chatId, audioMedia, { sendAudioAsVoice: true });
      } catch (audioErr) {
        console.error('Erro ao enviar áudio para amigo:', audioErr);
      }
    }

    await resetDailyUsage(req.user.id);
    res.status(200).json({ success: true, message: 'Figurinha enviada! Seus 5 créditos foram resetados.' });
  } catch (err) {
    console.error('Erro ao enviar sticker para amigo:', err);
    res.status(500).json({ error: 'Erro ao processar: ' + (err.message || 'Erro desconhecido') });
  }
});

module.exports = router;
