const jwt = require('jsonwebtoken');
const db = require('./db');

const JWT_SECRET = process.env.JWT_SECRET || 'wppsticker-dev-secret-change-in-production';
const JWT_EXPIRES = process.env.JWT_EXPIRES || '7d';

function generateId() {
  return require('crypto').randomUUID?.() || `id_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES });
}

function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

async function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token não fornecido' });
  }
  const token = auth.slice(7);
  const payload = verifyToken(token);
  if (!payload || !payload.userId) {
    return res.status(401).json({ error: 'Token inválido ou expirado' });
  }
  const user = await db('users').where({ id: payload.userId }).first();
  if (!user) {
    return res.status(401).json({ error: 'Usuário não encontrado' });
  }
  req.user = { id: user.id, phone: user.phone, nickname: user.nickname };
  next();
}

async function optionalAuthMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    req.user = null;
    return next();
  }
  const token = auth.slice(7);
  const payload = verifyToken(token);
  if (!payload || !payload.userId) {
    req.user = null;
    return next();
  }
  const user = await db('users').where({ id: payload.userId }).first();
  req.user = user ? { id: user.id, phone: user.phone, nickname: user.nickname } : null;
  next();
}

module.exports = {
  generateId,
  signToken,
  verifyToken,
  authMiddleware,
  optionalAuthMiddleware,
};
