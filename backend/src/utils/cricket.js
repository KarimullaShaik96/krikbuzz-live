/**
 * Pure cricket calculation & prediction bucket utilities.
 * All authoritative scoring lives on the backend.
 */

const BUCKET_MAP = {
  '0-5': 'B_0_5',
  '6-10': 'B_6_10',
  '11+': 'B_11_PLUS',
};

const REVERSE_BUCKET_MAP = {
  B_0_5: '0-5',
  B_6_10: '6-10',
  B_11_PLUS: '11+',
};

const BUCKET_ORDER = ['B_0_5', 'B_6_10', 'B_11_PLUS'];

const toDbBucket = (label) => BUCKET_MAP[label] || null;
const fromDbBucket = (enumVal) => REVERSE_BUCKET_MAP[enumVal] || enumVal;

const getBucketForRuns = (runs) => {
  if (runs <= 5) return 'B_0_5';
  if (runs <= 10) return 'B_6_10';
  return 'B_11_PLUS';
};

/**
 * Scoring rule:
 *   Exact bucket match: 10 points
 *   Adjacent bucket (distance === 1): 3 points
 *   Otherwise: 0 points
 *
 * Example: actualRuns = 8 (bucket 6-10)
 *   prediction 0-5 => distance 1 => 3 pts
 *   prediction 6-10 => distance 0 => 10 pts
 *   prediction 11+ => distance 1 => 3 pts
 */
const scorePrediction = (predictedDbBucket, actualRuns) => {
  const actualBucket = getBucketForRuns(actualRuns);
  const pIdx = BUCKET_ORDER.indexOf(predictedDbBucket);
  const aIdx = BUCKET_ORDER.indexOf(actualBucket);

  if (pIdx === -1 || aIdx === -1) {
    return { actualRuns, actualBucket, points: 0, outcome: 'wrong' };
  }

  const distance = Math.abs(pIdx - aIdx);
  if (distance === 0) {
    return { actualRuns, actualBucket, points: 10, outcome: 'exact' };
  }
  if (distance === 1) {
    return { actualRuns, actualBucket, points: 3, outcome: 'adjacent' };
  }
  return { actualRuns, actualBucket, points: 0, outcome: 'wrong' };
};

const formatOvers = (legalBalls) => {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const rem = safeBalls % 6;
  return `${completedOvers}.${rem}`;
};

const calcRunRate = (runs, legalBalls) => {
  if (!legalBalls || legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
};

const calcRequiredRunRate = (target, currentRuns, legalBalls, oversLimit) => {
  if (target == null) return null;
  const runsNeeded = target - currentRuns;
  if (runsNeeded <= 0) return 0;
  const ballsRemaining = oversLimit * 6 - legalBalls;
  if (ballsRemaining <= 0) return null;
  return Number(((runsNeeded * 6) / ballsRemaining).toFixed(2));
};

const calcStrikeRate = (runs, balls) => {
  if (!balls || balls <= 0) return 0;
  return Number(((runs * 100) / balls).toFixed(2));
};

const calcEconomy = (runsConceded, legalBalls) => {
  if (!legalBalls || legalBalls <= 0) return 0;
  return Number(((runsConceded * 6) / legalBalls).toFixed(2));
};

/**
 * Returns the 1-indexed over currently being bowled (or next over if innings hasn't started).
 * When legalBalls = 0..5 -> over 1
 * When legalBalls = 6..11 -> over 2
 * When legalBalls = 102..107 -> over 18
 */
const getActiveOverFromLegalBalls = (legalBalls) => Math.floor(Math.max(0, legalBalls) / 6) + 1;

/**
 * Format a single ball record into the exact WebSocket & REST API contract shape.
 */
const serializeBall = (ball) => ({
  type: 'ball',
  id: ball.id,
  seq: ball.seq,
  matchId: ball.matchId,
  cycle: ball.cycle,
  innings: ball.innings,
  over: ball.over,
  ball: ball.ball,
  legalBallNumber: ball.legalBallNumber,
  isLegal: ball.isLegal,
  batterName: ball.batterName,
  bowlerName: ball.bowlerName,
  runs: ball.runs,
  batterRuns: ball.batterRuns,
  extraRuns: ball.extraRuns,
  extraType: ball.extraType,
  wicket: ball.wicket,
  wicketType: ball.wicketType || null,
  dismissedBatter: ball.dismissedBatter || null,
  isBoundary: ball.isBoundary,
  isSix: ball.isSix,
  totalRuns: ball.totalRuns,
  totalWickets: ball.totalWickets,
  oversDisplay: ball.oversDisplay,
  commentary: ball.commentary ? ball.commentary.text : null,
  createdAt: ball.createdAt instanceof Date ? ball.createdAt.toISOString() : ball.createdAt,
});

module.exports = {
  BUCKET_MAP,
  REVERSE_BUCKET_MAP,
  BUCKET_ORDER,
  toDbBucket,
  fromDbBucket,
  getBucketForRuns,
  scorePrediction,
  formatOvers,
  calcRunRate,
  calcRequiredRunRate,
  calcStrikeRate,
  calcEconomy,
  getActiveOverFromLegalBalls,
  serializeBall,
};
