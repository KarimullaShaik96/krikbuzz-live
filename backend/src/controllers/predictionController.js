const predictionService = require('../services/predictionService');

const createPrediction = async (req, res, next) => {
  try {
    const prediction = await predictionService.submitPrediction({
      matchId: req.params.id,
      userId: req.user.id,
      innings: req.body.innings,
      over: req.body.over,
      bucket: req.body.bucket,
    });
    res.status(201).json({ prediction });
  } catch (err) {
    next(err);
  }
};

const getMyPredictions = async (req, res, next) => {
  try {
    const predictions = await predictionService.getUserPredictions(req.params.id, req.user.id);
    res.status(200).json({ predictions });
  } catch (err) {
    next(err);
  }
};

const getLeaderboard = async (req, res, next) => {
  try {
    const data = await predictionService.getLeaderboard(req.params.id, req.user?.id || null);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
};

module.exports = { createPrediction, getMyPredictions, getLeaderboard };
