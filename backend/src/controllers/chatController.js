const chatService = require('../services/chatService');

const getHistory = async (req, res, next) => {
  try {
    const limit = parseInt(String(req.query.limit || '60'), 10) || 60;
    const messages = await chatService.getChatHistory(req.params.id, limit);
    res.status(200).json({ messages });
  } catch (err) {
    next(err);
  }
};

const postMessage = async (req, res, next) => {
  try {
    const message = await chatService.postChatMessage({
      matchId: req.params.id,
      userId: req.user.id,
      rawText: req.body.text,
    });
    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
};

module.exports = { getHistory, postMessage };
