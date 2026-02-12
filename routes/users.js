const express = require('express');
const db = require('../lib/db');
const { authMiddleware, generateId } = require('../lib/auth');

const router = express.Router();

router.post('/:id/follow', authMiddleware, async (req, res) => {
  try {
    const targetId = req.params.id;
    const followerId = req.user.id;
    if (targetId === followerId) return res.status(400).json({ error: 'Não pode seguir a si mesmo' });
    const target = await db('users').where({ id: targetId }).first();
    if (!target) return res.status(404).json({ error: 'Usuário não encontrado' });
    const existing = await db('followers').where({ user_id: targetId, follower_id: followerId }).first();
    if (!existing) {
      await db('followers').insert({ user_id: targetId, follower_id: followerId });
      await db('notifications').insert({
        id: generateId(),
        user_id: targetId,
        type: 'follow',
        from_user_id: followerId,
        ref_id: null,
      });
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Erro ao seguir:', err);
    res.status(500).json({ error: 'Erro ao seguir' });
  }
});

router.delete('/:id/follow', authMiddleware, async (req, res) => {
  try {
    const targetId = req.params.id;
    const followerId = req.user.id;
    await db('followers').where({ user_id: targetId, follower_id: followerId }).del();
    res.json({ success: true });
  } catch (err) {
    console.error('Erro ao deixar de seguir:', err);
    res.status(500).json({ error: 'Erro ao deixar de seguir' });
  }
});

router.get('/:id', async (req, res) => {
  const user = await db('users').where({ id: req.params.id }).select('id', 'nickname').first();
  if (!user) return res.status(404).json({ error: 'Usuário não encontrado' });
  const [stickerCount] = await db('stickers').where({ user_id: user.id }).count('* as count');
  const [packCount] = await db('packs').where({ user_id: user.id }).count('* as count');
  const [followerCount] = await db('followers').where({ user_id: user.id }).count('* as count');
  let following = false;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    const { verifyToken } = require('../lib/auth');
    const payload = verifyToken(req.headers.authorization.slice(7));
    if (payload?.userId && payload.userId !== user.id) {
      const f = await db('followers').where({ user_id: user.id, follower_id: payload.userId }).first();
      following = !!f;
    }
  }
  res.json({ ...user, sticker_count: stickerCount?.count ?? 0, pack_count: packCount?.count ?? 0, follower_count: followerCount?.count ?? 0, following });
});

router.get('/:id/stickers', async (req, res) => {
  const stickers = await db('stickers')
    .where({ user_id: req.params.id })
    .orderBy('created_at', 'desc')
    .select('id', 'webm_url', 'audio_url', 'created_at');
  const { verifyToken } = require('../lib/auth');
  let currentUserId = null;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    const payload = verifyToken(req.headers.authorization.slice(7));
    if (payload?.userId) currentUserId = payload.userId;
  }
  const withLikes = await Promise.all(stickers.map(async (s) => {
    const [c] = await db('likes').where({ sticker_id: s.id }).count('* as count');
    let liked = false;
    if (currentUserId) {
      const l = await db('likes').where({ sticker_id: s.id, user_id: currentUserId }).first();
      liked = !!l;
    }
    return { ...s, like_count: Number(c?.count ?? 0), liked };
  }));
  res.json({ stickers: withLikes });
});

router.get('/:id/packs', async (req, res) => {
  const packs = await db('packs')
    .where({ user_id: req.params.id })
    .orderBy('created_at', 'desc')
    .select('id', 'name', 'created_at');
  const withCountAndPreview = await Promise.all(
    packs.map(async (p) => {
      const [c] = await db('pack_stickers').where({ pack_id: p.id }).count('* as count');
      const previewStickers = await db('stickers')
        .join('pack_stickers', 'stickers.id', 'pack_stickers.sticker_id')
        .where('pack_stickers.pack_id', p.id)
        .orderBy('pack_stickers.order_index', 'desc')
        .limit(3)
        .select('stickers.id', 'stickers.webm_url');
      return { ...p, sticker_count: Number(c?.count ?? 0), preview_stickers: previewStickers };
    })
  );
  res.json({ packs: withCountAndPreview });
});

module.exports = router;
