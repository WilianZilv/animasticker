const express = require('express');
const db = require('../lib/db');
const { authMiddleware, optionalAuthMiddleware, generateId } = require('../lib/auth');

const router = express.Router();

router.get('/:id/comments', optionalAuthMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const sticker = await db('stickers').where({ id }).first();
    if (!sticker) return res.status(404).json({ error: 'Sticker não encontrado' });
    const comments = await db('comments')
      .join('users', 'comments.user_id', 'users.id')
      .where({ sticker_id: id })
      .orderBy('comments.created_at', 'asc')
      .select('comments.id', 'comments.text', 'comments.created_at', 'users.id as user_id', 'users.nickname');
    res.json({ comments });
  } catch (err) {
    console.error('Erro ao listar comentários:', err);
    res.status(500).json({ error: 'Erro ao listar comentários' });
  }
});

router.get('/:id', optionalAuthMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const sticker = await db('stickers').join('users', 'stickers.user_id', 'users.id').where('stickers.id', id).select('stickers.id', 'stickers.webm_url', 'stickers.audio_url', 'stickers.created_at', 'users.id as creator_id', 'users.nickname as creator_nickname').first();
    if (!sticker) return res.status(404).json({ error: 'Sticker não encontrado' });
    const [likeCount] = await db('likes').where({ sticker_id: id }).count('* as count');
    let liked = false;
    if (req.user) {
      const l = await db('likes').where({ sticker_id: id, user_id: req.user.id }).first();
      liked = !!l;
    }
    res.json({ ...sticker, like_count: Number(likeCount?.count ?? 0), liked });
  } catch (err) {
    console.error('Erro ao buscar sticker:', err);
    res.status(500).json({ error: 'Erro ao buscar sticker' });
  }
});

router.use(authMiddleware);

router.post('/', async (req, res) => {
  try {
    const { webmUrl, audioUrl, packId, name } = req.body;
    if (!webmUrl || typeof webmUrl !== 'string' || !webmUrl.trim()) {
      return res.status(400).json({ error: 'webmUrl é obrigatório' });
    }
    const id = generateId();
    await db('stickers').insert({
      id,
      user_id: req.user.id,
      webm_url: webmUrl.trim(),
      audio_url: audioUrl && typeof audioUrl === 'string' ? audioUrl.trim() : null,
    });
    if (packId && typeof packId === 'string' && packId.trim()) {
      const pack = await db('packs').where({ id: packId.trim(), user_id: req.user.id }).first();
      if (pack) {
        const [maxOrder] = await db('pack_stickers').where({ pack_id: packId }).max('order_index as max');
        const orderIndex = (maxOrder?.max ?? -1) + 1;
        await db('pack_stickers').insert({ pack_id: packId, sticker_id: id, order_index: orderIndex });
      }
    }
    const sticker = await db('stickers').where({ id }).first();
    res.status(201).json(sticker);
  } catch (err) {
    console.error('Erro ao criar sticker:', err);
    res.status(500).json({ error: 'Erro ao criar sticker' });
  }
});

router.post('/:id/like', async (req, res) => {
  try {
    const { id } = req.params;
    const sticker = await db('stickers').where({ id }).first();
    if (!sticker) return res.status(404).json({ error: 'Sticker não encontrado' });
    const existing = await db('likes').where({ user_id: req.user.id, sticker_id: id }).first();
    if (!existing) {
      await db('likes').insert({ user_id: req.user.id, sticker_id: id });
      if (sticker.user_id !== req.user.id) {
        await db('notifications').insert({
          id: generateId(),
          user_id: sticker.user_id,
          type: 'like',
          from_user_id: req.user.id,
          ref_id: id,
        });
      }
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Erro ao curtir:', err);
    res.status(500).json({ error: 'Erro ao curtir' });
  }
});

router.delete('/:id/like', async (req, res) => {
  try {
    const { id } = req.params;
    await db('likes').where({ user_id: req.user.id, sticker_id: id }).del();
    res.json({ success: true });
  } catch (err) {
    console.error('Erro ao descurtir:', err);
    res.status(500).json({ error: 'Erro ao descurtir' });
  }
});

router.post('/:id/comments', async (req, res) => {
  try {
    const { id } = req.params;
    const { text } = req.body;
    const sticker = await db('stickers').where({ id }).first();
    if (!sticker) return res.status(404).json({ error: 'Sticker não encontrado' });
    if (!text || typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: 'Texto do comentário é obrigatório' });
    const commentId = generateId();
    await db('comments').insert({ id: commentId, user_id: req.user.id, sticker_id: id, text: text.trim().slice(0, 500) });
    const notificationId = generateId();
    if (sticker.user_id !== req.user.id) {
      await db('notifications').insert({
        id: notificationId,
        user_id: sticker.user_id,
        type: 'comment',
        from_user_id: req.user.id,
        ref_id: id,
      });
    }
    const comment = await db('comments').join('users', 'comments.user_id', 'users.id').where('comments.id', commentId).select('comments.id', 'comments.text', 'comments.created_at', 'users.id as user_id', 'users.nickname').first();
    res.status(201).json(comment);
  } catch (err) {
    console.error('Erro ao comentar:', err);
    res.status(500).json({ error: 'Erro ao comentar' });
  }
});

router.put('/:id/pack', async (req, res) => {
  try {
    const { id } = req.params;
    const { packId } = req.body;
    const sticker = await db('stickers').where({ id, user_id: req.user.id }).first();
    if (!sticker) return res.status(404).json({ error: 'Sticker não encontrado' });
    if (!packId || typeof packId !== 'string' || !packId.trim()) {
      return res.status(400).json({ error: 'packId é obrigatório' });
    }
    const pack = await db('packs').where({ id: packId.trim(), user_id: req.user.id }).first();
    if (!pack) return res.status(404).json({ error: 'Pack não encontrado' });
    await db('pack_stickers').where({ sticker_id: id }).del();
    const [maxOrder] = await db('pack_stickers').where({ pack_id: packId }).max('order_index as max');
    const orderIndex = (maxOrder?.max ?? -1) + 1;
    await db('pack_stickers').insert({ pack_id: packId, sticker_id: id, order_index: orderIndex });
    res.json({ success: true });
  } catch (err) {
    console.error('Erro ao mover sticker:', err);
    res.status(500).json({ error: 'Erro ao mover sticker' });
  }
});

module.exports = router;
