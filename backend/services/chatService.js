import { randomUUID } from 'node:crypto';
import ChatConversation from '../models/ChatConversation.js';
import { chatSystemInstruction } from '../config/chatPolicy.js';
import { chatToolDeclarations, runChatTool } from './chatTools.js';
import { fail } from '../utils/http.js';

export const CHAT_TTL = 7 * 86400000;
export const chatConfigured = () => Boolean(process.env.GEMINI_API_KEY?.trim()) && process.env.CHAT_AI_ENABLED !== 'false';

// Không gửi các định dạng liên hệ/giấy tờ thường gặp sang gói AI miễn phí.
// Chặn cả lượt thay vì lưu nguyên văn; không coi regex là công cụ phân loại mọi dữ liệu cá nhân.
export function validateChatMessage(value) {
  if (typeof value !== 'string' || value.trim().length < 1 || value.length > 2000)
    fail(400, 'Tin nhắn cần từ 1 đến 2.000 ký tự.');
  const text = value.trim();
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text) ||
      /(?:\+?84|0)[\s().-]*(?:\d[\s().-]*){8,10}\d/.test(text) || /\b\d{9,16}\b/.test(text) ||
      /AIza[\w-]{15,}/.test(text))
    fail(400, 'Vui lòng bỏ số điện thoại, email, số giấy tờ hoặc khóa bí mật khỏi tin nhắn. Chat này chỉ tư vấn thông tin công khai.');
  return text;
}

export async function generateChatReply(history, message) {
  if (!chatConfigured()) fail(503, 'Trợ lý AI chưa sẵn sàng. Bạn có thể xem xe hoặc liên hệ ReCars.');
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
  if (!/^[a-zA-Z0-9][\w.-]{0,100}$/.test(model)) fail(503, 'Trợ lý AI chưa sẵn sàng.');
  const contents = history.slice(-12).map((entry) => {
    const context = entry.role === 'assistant' && entry.cars?.length
      ? '\n[Dữ liệu xe của lượt trước, cần gọi công cụ tra lại giá/lịch: ' + JSON.stringify(entry.cars.map(({ id, name, price, modes, start, end }) => ({ id, name, price, modes, start, end }))) + ']'
      : '';
    return { role: entry.role === 'assistant' ? 'model' : 'user', parts: [{ text: entry.text + context }] };
  });
  contents.push({ role: 'user', parts: [{ text: message }] });
  const cards = new Map();
  let estimate = null, calls = 0;
  const signal = AbortSignal.timeout(35000);
  for (let round = 0; round < 4; round++) {
    let response, data;
    try {
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', redirect: 'error', signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY.trim() },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: chatSystemInstruction() }] }, contents,
          tools: [{ functionDeclarations: chatToolDeclarations }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 1800 } }),
      });
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 429) fail(503, 'Trợ lý AI đang đạt giới hạn sử dụng. Bạn vui lòng thử lại sau hoặc liên hệ ReCars.');
        fail(response.status === 400 || response.status === 401 || response.status === 403 || response.status === 404 ? 503 : 502,
          'Trợ lý AI tạm thời chưa trả lời được. Bạn có thể thử lại hoặc liên hệ ReCars.');
      }
      data = await response.json();
    } catch (error) {
      if (error.status) throw error;
      fail(502, 'Kết nối đến trợ lý AI bị gián đoạn. Vui lòng thử lại sau.');
    }
    const content = data.candidates?.[0]?.content;
    const parts = content?.parts;
    if (!Array.isArray(parts)) fail(502, 'Trợ lý AI chưa thể trả lời câu hỏi này. Hãy thử diễn đạt lại.');
    const functions = parts.filter((part) => part.functionCall).map((part) => part.functionCall);
    if (!functions.length) {
      const answer = parts.filter((part) => typeof part.text === 'string' && !part.thought).map((part) => part.text).join('\n').trim();
      if (!answer || data.candidates[0].finishReason === 'MAX_TOKENS') fail(502, 'Câu trả lời chưa hoàn tất. Bạn vui lòng hỏi ngắn gọn hơn.');
      return { id: randomUUID(), role: 'assistant', text: answer.slice(0, 7000), cars: [...cards.values()].slice(0, 4), estimate, createdAt: new Date().toISOString() };
    }
    if (functions.length > 4 || calls + functions.length > 6) fail(502, 'Yêu cầu có nhiều bước. Bạn hãy thử hỏi từng việc một.');
    // Giữ nguyên parts/thoughtSignature của model trong vòng function calling.
    contents.push(content);
    const responses = [];
    for (const fn of functions) {
      calls++;
      let result;
      try { result = await runChatTool(fn.name, fn.args || {}); }
      catch (error) {
        if (error.status === 400) result = { validationError: error.message };
        else throw error;
      }
      if (result.cars) {
        // Mỗi tìm kiếm mới thay danh sách, tránh thẻ xe đã không còn đúng tiêu chí.
        cards.clear(); estimate = null;
        for (const car of result.cars) cards.set(car.id, car);
      }
      if (result.unavailable || result.notFound) { cards.clear(); estimate = null; }
      if (result.estimate) estimate = result.estimate;
      // Chỉ gửi trường công khai cần thiết; URL và ảnh được backend hiển thị riêng.
      const safeResult = result.cars ? { ...result, cars: result.cars.map(({ image, href, bookingHref, ...car }) => car) } : result;
      responses.push({ functionResponse: { name: fn.name, ...(fn.id ? { id: fn.id } : {}), response: safeResult } });
    }
    contents.push({ role: 'user', parts: responses });
  }
  fail(502, 'Yêu cầu có nhiều bước. Bạn hãy thử hỏi từng việc một.');
}

export async function readChat(owner) {
  const doc = await ChatConversation.findOne({ owner, expiresAt: { $gt: new Date() } });
  return { configured: chatConfigured(), messages: doc?.messages || [] };
}

export async function sendChat(owner, body) {
  const message = validateChatMessage(body?.message);
  const requestId = body?.requestId;
  if (typeof requestId !== 'string' || !/^[a-zA-Z0-9-]{16,80}$/.test(requestId)) fail(400, 'Mã tin nhắn chưa hợp lệ.');
  if (!chatConfigured()) fail(503, 'Trợ lý AI chưa sẵn sàng. Bạn có thể xem xe hoặc liên hệ ReCars.');
  const now = new Date();
  try {
    await ChatConversation.updateOne({ owner }, { $setOnInsert: { owner, messages: [], expiresAt: new Date(Date.now() + CHAT_TTL), busyUntil: new Date(0) } }, { upsert: true });
  } catch (error) { if (error.code !== 11000) throw error; }
  const lockId = randomUUID();
  const doc = await ChatConversation.findOneAndUpdate({ owner, busyUntil: { $lte: now } },
    { $set: { lockId, busyUntil: new Date(Date.now() + 60000), expiresAt: new Date(Date.now() + CHAT_TTL) } }, { new: false });
  if (!doc) fail(409, 'Trợ lý đang xử lý tin trước. Vui lòng chờ một chút.');
  try {
    const history = doc.expiresAt > now ? doc.messages : [];
    if (doc.expiresAt <= now)
      await ChatConversation.updateOne({ owner, lockId }, { $set: { messages: [], lastRequestId: '' } });
    if (doc.lastRequestId === requestId && history.length) {
      if (history.at(-2)?.text !== message) fail(409, 'Mã tin nhắn đã được dùng cho nội dung khác.');
      return { configured: true, messages: history };
    }
    const reply = await generateChatReply(history, message);
    const messages = [...history, { id: randomUUID(), role: 'user', text: message, createdAt: now.toISOString() }, reply].slice(-40);
    const update = await ChatConversation.updateOne({ owner, lockId }, { $set: { messages, lastRequestId: requestId, expiresAt: new Date(Date.now() + CHAT_TTL) } });
    if (!update.matchedCount) fail(409, 'Cuộc trò chuyện đã thay đổi. Vui lòng tải lại khung chat.');
    return { configured: true, messages };
  } finally {
    await ChatConversation.updateOne({ owner, lockId }, { $set: { lockId: '', busyUntil: new Date(0) } });
  }
}

export async function clearChat(owner) {
  const result = await ChatConversation.deleteOne({ owner, busyUntil: { $lte: new Date() } });
  if (!result.deletedCount && await ChatConversation.exists({ owner })) fail(409, 'Vui lòng chờ trả lời xong rồi xóa cuộc trò chuyện.');
  return { configured: chatConfigured(), messages: [] };
}
