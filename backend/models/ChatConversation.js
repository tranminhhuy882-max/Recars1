import mongoose from 'mongoose';
import { schema } from './schema.js';

const conversationSchema = schema({
  owner: { type: String, required: true, unique: true },
  messages: { type: [mongoose.Schema.Types.Mixed], default: [] },
  expiresAt: { type: Date, required: true },
  busyUntil: { type: Date, default: () => new Date(0) },
  lockId: { type: String, default: '' },
  lastRequestId: { type: String, default: '' },
});
conversationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model('ChatConversation', conversationSchema);
