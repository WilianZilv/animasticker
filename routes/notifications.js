const express = require('express');
const db = require('../lib/db');
const { authMiddleware } = require('../lib/auth');

const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  try {
    const notifications = await db('notifications')
      .leftJoin('users', 'notifications.from_user_id', 'users.id')
      .where({ 'notifications.user_id': req.user.id })
      .orderBy('notifications.created_at', 'desc')
      .limit(50)
      .select(
        'notifications.id',
        'notifications.type',
        'notifications.ref_id',
        'notifications.read',
        'notifications.created_at',
        'users.nickname as from_nickname',
        'users.id as from_user_id'
      );
    res.json({ notifications });
  } catch (err) {
    console.error('Erro ao listar notificações:', err);
    res.status(500).json({ error: 'Erro ao listar notificações' });
  }
});

router.put('/:id/read', async (req, res) => {
  try {
    const { id } = req.params;
    await db('notifications').where({ id, user_id: req.user.id }).update({ read: true });
    res.json({ success: true });
  } catch (err) {
    console.error('Erro ao marcar notificação:', err);
    res.status(500).json({ error: 'Erro ao marcar notificação' });
  }
});

module.exports = router;
