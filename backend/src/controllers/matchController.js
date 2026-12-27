const matchService = require('../services/matchService');

const listMatches = async (req, res, next) => {
  try {
    const matches = await matchService.listMatches();
    res.status(200).json({ matches });
  } catch (err) {
    next(err);
  }
};

const getMatch = async (req, res, next) => {
  try {
    const match = await matchService.getMatchDetail(req.params.id);
    res.status(200).json(match);
  } catch (err) {
    next(err);
  }
};

const getBallsSince = async (req, res, next) => {
  try {
    const rawSince = req.query.since;
    const since = rawSince !== undefined ? parseInt(String(rawSince), 10) : 0;
    const balls = await matchService.getBallsSince(req.params.id, Number.isNaN(since) ? 0 : since);
    res.status(200).json({ balls });
  } catch (err) {
    next(err);
  }
};

module.exports = { listMatches, getMatch, getBallsSince };
