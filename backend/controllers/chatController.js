import { randomBytes, createHash } from 'node:crypto';
import { CHAT_TTL, readChat, sendChat, clearChat } from '../services/chatService.js';
import { fail, send } from '../utils/http.js';

const attempts = new Map();
export function chatOwner(req, res, next) {
  res.set('Cache-Control', 'private, no-store');
  res.vary('Cookie');
  if (req.user) req.chatOwner = `user:${req.user.id}`;
  else {
    let token = req.headers.cookie?.split(';').map((item) => item.trim()).find((item) => item.startsWith('recars_chat='))?.slice(12);
    if (!token || !/^[a-f0-9]{64}$/.test(token)) token = randomBytes(32).toString('hex');
    res.cookie('recars_chat', token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/api/chat', maxAge: CHAT_TTL });
    req.chatOwner = 'guest:' + createHash('sha256').update(token).digest('hex');
  }
  next();
}

export function limitChat(req, res, next) {
  const now = Date.now();
  for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
  const keys = [`ip:${req.ip}`, req.chatOwner];
  if (attempts.size > 20000) fail(429, 'Chat đang bận. Bạn vui lòng thử lại sau.');
  for (const key of keys) {
    const entry = attempts.get(key) || { count: 0, until: now + 60000 };
    entry.count++; attempts.set(key, entry);
    if (entry.count > (key.startsWith('ip:') ? 20 : 8)) fail(429, 'Bạn gửi tin quá nhanh. Vui lòng chờ một phút rồi thử lại.');
  }
  next();
}
export const getChat = async (req, res) => send(res, await readChat(req.chatOwner));
export const postChat = async (req, res) => send(res, await sendChat(req.chatOwner, req.body));
export const deleteChat = async (req, res) => send(res, await clearChat(req.chatOwner));
