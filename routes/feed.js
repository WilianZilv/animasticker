const express = require('express');
const db = require('../lib/db');
const { verifyToken } = require('../lib/auth');

const router = express.Router();

router.get('/', async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 24, 50);
  const offset = parseInt(req.query.offset) || 0;
  const stickers = await db('stickers')
    .join('users', 'stickers.user_id', 'users.id')
    .select('stickers.id', 'stickers.webm_url', 'stickers.audio_url', 'stickers.created_at', 'users.nickname as creator_nickname', 'users.id as creator_id')
    .orderBy('stickers.created_at', 'desc')
    .limit(limit)
    .offset(offset);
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

module.exports = router;
