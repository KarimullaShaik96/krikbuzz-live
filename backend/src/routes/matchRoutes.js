const express = require('express');
const { z } = require('zod');
const matchController = require('../controllers/matchController');
const predictionController = require('../controllers/predictionController');
const chatController = require('../controllers/chatController');
const askController = require('../controllers/askController');
const adminController = require('../controllers/adminController');
const { requireAuth, optionalAuth, requireAdmin } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { chatDbRateLimiter, askLimiter } = require('../middleware/rateLimit');

const router = express.Router();

const predictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(50),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

const chatSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty.').max(300, 'Message must be 300 characters or fewer.'),
});

const askSchema = z.object({
  question: z.string().trim().min(2, 'Please ask a question.').max(400),
});

const simulateSchema = z
  .object({
    action: z.enum(['tick', 'start', 'stop', 'reset']).optional(),
    outcome: z
      .object({
        isLegal: z.boolean().optional(),
        batterRuns: z.number().int().min(0).max(6).optional(),
        extraRuns: z.number().int().min(0).max(5).optional(),
        extraType: z.enum(['none', 'wide', 'no_ball', 'bye', 'leg_bye']).optional(),
        wicket: z.boolean().optional(),
        wicketType: z.string().max(40).nullable().optional(),
      })
      .optional(),
  })
  .optional();

// Matches
router.get('/', matchController.listMatches);
router.get('/:id', matchController.getMatch);
router.get('/:id/balls', matchController.getBallsSince);

// Predictions
router.post('/:id/predictions', requireAuth, validate(predictionSchema), predictionController.createPrediction);
router.get('/:id/predictions/me', requireAuth, predictionController.getMyPredictions);

// Leaderboard
router.get('/:id/leaderboard', optionalAuth, predictionController.getLeaderboard);

// Chat
router.get('/:id/chat', chatController.getHistory);
router.post('/:id/chat', requireAuth, chatDbRateLimiter, validate(chatSchema), chatController.postMessage);

// Ask the Match AI
router.post('/:id/ask', askLimiter, validate(askSchema), askController.askMatch);

// Admin Simulation Endpoint (strictly admin-only on backend)
router.post('/:id/simulate', requireAuth, requireAdmin, validate(simulateSchema), adminController.simulateMatch);

module.exports = router;
