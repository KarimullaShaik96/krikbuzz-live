const adminService = require('../services/adminService');

const getOverview = async (req, res, next) => {
  try {
    const data = await adminService.getAdminOverview();
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
};

const simulateMatch = async (req, res, next) => {
  try {
    const action = req.body?.action || 'tick';
    const outcome = req.body?.outcome || null;
    const result = await adminService.triggerSimulation(req.params.id, action, outcome);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

const updateStatus = async (req, res, next) => {
  try {
    const updated = await adminService.updateMatchStatus(req.params.id, req.body.status);
    res.status(200).json({ match: updated });
  } catch (err) {
    next(err);
  }
};

module.exports = { getOverview, simulateMatch, updateStatus };
