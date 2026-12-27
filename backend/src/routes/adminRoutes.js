const express = require('express');
const { z } = require('zod');
const adminController = require('../controllers/adminController');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = express.Router();

const statusSchema = z.object({
  status: z.enum(['scheduled', 'live', 'innings_break', 'completed']),
});

router.use(requireAuth, requireAdmin);

router.get('/overview', adminController.getOverview);
router.patch('/matches/:id/status', validate(statusSchema), adminController.updateStatus);

module.exports = router;
