const express = require('express');
const db = require('../lib/db');
const { verifyToken } = require('../lib/auth');

const router = express.Router();

const isPg = () => db.client.config.client === 'pg';

router.get('/', async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 24, 50);
  const offset = parseInt(req.query.offset) || 0;
  const sort = req.query.sort === 'hot' ? 'hot' : 'recent';

  let currentUserId = null;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    const payload = verifyToken(req.headers.authorization.slice(7));
    if (payload?.userId) currentUserId = payload.userId;
  }

  let stickers;
  if (sort === 'hot') {
    const tempoExpr = isPg()
      ? 'EXTRACT(EPOCH FROM (NOW() - s.created_at))'
      : "(julianday('now') - julianday(s.created_at)) * 86400";
    const scoreExpr = `((1 + (SELECT COUNT(*) FROM likes WHERE sticker_id = s.id)) * (1 + (SELECT COUNT(*) FROM comments WHERE sticker_id = s.id) * 0.25) * (1 + COALESCE(s.send_count, 0) * 0.5)) / (1 + ${tempoExpr})`;
    const sql = `
      SELECT s.id, s.webm_url, s.audio_url, s.created_at, s.send_count, u.nickname as creator_nickname, u.id as creator_id,
        (SELECT COUNT(*) FROM likes WHERE sticker_id = s.id) as like_count,
        (SELECT COUNT(*) FROM comments WHERE sticker_id = s.id) as comment_count
      FROM stickers s
      JOIN users u ON s.user_id = u.id
      WHERE s.is_public = 1
      ORDER BY ${scoreExpr} DESC
      LIMIT ? OFFSET ?
    `;
    const rawResult = await db.raw(sql, [limit, offset]);
    let rows = rawResult?.rows ?? (Array.isArray(rawResult) ? rawResult : (rawResult && typeof rawResult === 'object' && '0' in rawResult ? Object.values(rawResult) : []));
    stickers = Array.isArray(rows) ? rows : [];
  } else {
    const base = db('stickers')
      .join('users', 'stickers.user_id', 'users.id')
      .where('stickers.is_public', true)
      .select(
        'stickers.id', 'stickers.webm_url', 'stickers.audio_url', 'stickers.created_at', 'stickers.send_count',
        'users.nickname as creator_nickname', 'users.id as creator_id',
        db.raw('(SELECT COUNT(*) FROM likes WHERE sticker_id = stickers.id) as like_count'),
        db.raw('(SELECT COUNT(*) FROM comments WHERE sticker_id = stickers.id) as comment_count')
      )
      .orderBy('stickers.created_at', 'desc')
      .limit(limit)
      .offset(offset);
    stickers = await base;
  }

  stickers = stickers.map((s) => ({ ...s, like_count: Number(s.like_count ?? 0), comment_count: Number(s.comment_count ?? 0) }));

  let likedIds = new Set();
  if (currentUserId && stickers.length > 0) {
    const ids = stickers.map((s) => s.id);
    const liked = await db('likes').where({ user_id: currentUserId }).whereIn('sticker_id', ids).select('sticker_id');
    likedIds = new Set(liked.map((l) => l.sticker_id));
  }

  const result = stickers.map((s) => ({ ...s, liked: likedIds.has(s.id) }));

  res.json({ stickers: result, hasMore: result.length === limit });
});

module.exports = router;
