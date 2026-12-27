const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const { sanitizeText } = require('../utils/sanitize');
const { moderateChatMessage } = require('../ai/aiModerationService');
const { matchPublisher } = require('../websocket/matchPublisher');

const serializeMessage = (msg) => ({
  id: msg.id,
  matchId: msg.matchId,
  userId: msg.userId,
  username: msg.user?.name || 'Fan',
  role: msg.user?.role || 'fan',
  text: msg.text,
  createdAt: msg.createdAt instanceof Date ? msg.createdAt.toISOString() : msg.createdAt,
});

const getChatHistory = async (matchId, limit = 60) => {
  const match = await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found.`);
  }

  const messages = await prisma.chatMessage.findMany({
    where: { matchId, moderationAllowed: true },
    include: { user: { select: { id: true, name: true, role: true } } },
    orderBy: { createdAt: 'desc' },
    take: Math.min(Math.max(limit, 1), 100),
  });

  return messages.reverse().map(serializeMessage);
};

const postChatMessage = async ({ matchId, userId, rawText }) => {
  const match = await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found.`);
  }

  const text = sanitizeText(rawText, 300);
  if (!text) {
    throw new AppError(400, 'Chat message cannot be empty.');
  }

  // Evaluate with AI moderation BEFORE storing or broadcasting
  const moderation = await moderateChatMessage(text);
  if (!moderation.allowed) {
    const err = new AppError(
      422,
      `Message rejected by moderation: ${moderation.reason || 'Violates community guidelines'}`
    );
    err.code = 'MODERATION_REJECTED';
    throw err;
  }

  const stored = await prisma.chatMessage.create({
    data: {
      matchId,
      userId,
      text,
      moderationAllowed: true,
      moderationReason: null,
    },
    include: {
      user: { select: { id: true, name: true, role: true } },
    },
  });

  const payload = serializeMessage(stored);
  matchPublisher.publishEvent(matchId, 'chat_message', payload);

  return payload;
};

module.exports = { getChatHistory, postChatMessage, serializeMessage };
