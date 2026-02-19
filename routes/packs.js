const express = require('express');
const db = require('../lib/db');
const { authMiddleware, optionalAuthMiddleware, generateId } = require('../lib/auth');

const router = express.Router();

router.get('/:id', optionalAuthMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const pack = await db('packs')
      .join('users', 'packs.user_id', 'users.id')
      .where('packs.id', id)
      .select('packs.id', 'packs.name', 'packs.created_at', 'users.id as user_id', 'users.nickname as creator_nickname')
      .first();
    if (!pack) return res.status(404).json({ error: 'Pack não encontrado' });
    let stickersQuery = db('stickers')
      .join('pack_stickers', 'stickers.id', 'pack_stickers.sticker_id')
      .where({ pack_id: id })
      .orderBy('pack_stickers.order_index', 'desc')
      .select('stickers.id', 'stickers.webm_url', 'stickers.audio_url', 'stickers.created_at', 'stickers.send_count');
    const isOwnPack = req.user && req.user.id === pack.user_id;
    if (!isOwnPack) {
      stickersQuery = stickersQuery.where('stickers.is_public', true);
    }
    const stickers = await stickersQuery;
    let currentUserId = null;
    if (req.user) currentUserId = req.user.id;
    const withLikes = await Promise.all(stickers.map(async (s) => {
      const [c] = await db('likes').where({ sticker_id: s.id }).count('* as count');
      let liked = false;
      if (currentUserId) {
        const l = await db('likes').where({ sticker_id: s.id, user_id: currentUserId }).first();
        liked = !!l;
      }
      return { ...s, like_count: Number(c?.count ?? 0), send_count: Number(s.send_count ?? 0), liked };
    }));
    res.json({ ...pack, stickers: withLikes });
  } catch (err) {
    console.error('Erro ao buscar pack:', err);
    res.status(500).json({ error: 'Erro ao buscar pack' });
  }
});

router.use(authMiddleware);

router.post('/', async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Nome do pack é obrigatório' });
    }
    const id = generateId();
    await db('packs').insert({
      id,
      user_id: req.user.id,
      name: name.trim(),
    });
    const pack = await db('packs').where({ id }).first();
    res.status(201).json(pack);
  } catch (err) {
    console.error('Erro ao criar pack:', err);
    res.status(500).json({ error: 'Erro ao criar pack' });
  }
});

router.get('/', async (req, res) => {
  try {
    const packs = await db('packs')
      .where({ user_id: req.user.id })
      .orderBy('created_at', 'desc')
      .select('id', 'name', 'created_at');
    const withCount = await Promise.all(
      packs.map(async (p) => {
        const [c] = await db('pack_stickers').where({ pack_id: p.id }).count('* as count');
        return { ...p, sticker_count: Number(c?.count ?? 0) };
      })
    );
    res.json({ packs: withCount });
  } catch (err) {
    console.error('Erro ao listar packs:', err);
    res.status(500).json({ error: 'Erro ao listar packs' });
  }
});

module.exports = router;
