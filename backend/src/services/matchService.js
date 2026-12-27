const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const {
  formatOvers,
  calcRunRate,
  calcRequiredRunRate,
  calcStrikeRate,
  calcEconomy,
  serializeBall,
} = require('../utils/cricket');

const listMatches = async () => {
  const matches = await prisma.match.findMany({
    orderBy: [{ isDemo: 'desc' }, { updatedAt: 'desc' }],
  });

  const enriched = await Promise.all(
    matches.map(async (match) => {
      const innings = await prisma.innings.findMany({
        where: { matchId: match.id, cycle: match.cycleNumber },
        orderBy: { number: 'asc' },
      });

      const currentInnings =
        innings.find((i) => i.number === match.currentInnings) || innings[innings.length - 1] || null;

      return {
        id: match.id,
        title: match.title,
        teamA: match.teamA,
        teamB: match.teamB,
        teamAShort: match.teamAShort,
        teamBShort: match.teamBShort,
        format: match.format,
        venue: match.venue,
        oversLimit: match.oversLimit,
        status: match.status,
        currentInnings: match.currentInnings,
        currentOver: match.currentOver,
        currentBall: match.currentBall,
        cycleNumber: match.cycleNumber,
        target: match.target,
        result: match.result,
        isDemo: match.isDemo,
        simulatorEnabled: match.simulatorEnabled,
        lastSeq: Math.max(0, match.nextSeq - 1),
        innings: innings.map((i) => ({
          number: i.number,
          battingTeam: i.battingTeam,
          bowlingTeam: i.bowlingTeam,
          runs: i.runs,
          wickets: i.wickets,
          overs: formatOvers(i.legalBalls),
          runRate: calcRunRate(i.runs, i.legalBalls),
          status: i.status,
          extras: i.extras,
          summaryHighlights: i.summaryHighlights,
        })),
        scoreSummary: currentInnings
          ? {
              battingTeam: currentInnings.battingTeam,
              bowlingTeam: currentInnings.bowlingTeam,
              runs: currentInnings.runs,
              wickets: currentInnings.wickets,
              overs: formatOvers(currentInnings.legalBalls),
              runRate: calcRunRate(currentInnings.runs, currentInnings.legalBalls),
              requiredRunRate:
                currentInnings.number === 2
                  ? calcRequiredRunRate(match.target, currentInnings.runs, currentInnings.legalBalls, match.oversLimit)
                  : null,
            }
          : null,
        updatedAt: match.updatedAt,
      };
    })
  );

  return enriched;
};

const getMatchDetail = async (matchId) => {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found.`);
  }

  const [inningsList, batters, bowlers, recentBalls, cycleBalls] = await Promise.all([
    prisma.innings.findMany({
      where: { matchId, cycle: match.cycleNumber },
      orderBy: { number: 'asc' },
    }),
    prisma.batter.findMany({
      where: { matchId, cycle: match.cycleNumber },
      orderBy: [{ inningsNumber: 'asc' }, { order: 'asc' }],
    }),
    prisma.bowler.findMany({
      where: { matchId, cycle: match.cycleNumber },
      orderBy: [{ inningsNumber: 'asc' }, { name: 'asc' }],
    }),
    prisma.ball.findMany({
      where: { matchId, cycle: match.cycleNumber },
      include: { commentary: true },
      orderBy: { seq: 'desc' },
      take: 36,
    }),
    prisma.ball.findMany({
      where: { matchId, cycle: match.cycleNumber },
      select: {
        innings: true,
        over: true,
        runs: true,
        totalRuns: true,
        totalWickets: true,
        wicket: true,
        isLegal: true,
        oversDisplay: true,
      },
      orderBy: { seq: 'asc' },
    }),
  ]);

  const currentInnings =
    inningsList.find((i) => i.number === match.currentInnings) || inningsList[inningsList.length - 1] || null;

  // Build Recharts datasets: runs per over + run progression
  const overMap = new Map();
  let cumulative = 0;
  for (const b of cycleBalls) {
    if (currentInnings && b.innings !== currentInnings.number) continue;
    const prev = overMap.get(b.over) || {
      over: b.over,
      label: `Ov ${b.over}`,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      totalRuns: 0,
    };
    prev.runs += b.runs;
    if (b.wicket) prev.wickets += 1;
    if (b.isLegal) prev.legalBalls += 1;
    prev.totalRuns = b.totalRuns;
    overMap.set(b.over, prev);
  }
  const runsPerOver = Array.from(overMap.values()).sort((a, b) => a.over - b.over);
  const runProgression = runsPerOver.map((o) => {
    cumulative = o.totalRuns;
    return {
      over: o.over,
      label: `Ov ${o.over}`,
      totalRuns: cumulative,
      wickets: o.wickets,
    };
  });

  // Innings 1 & 2 comparison if available
  const formatBatters = (innNum) =>
    batters
      .filter((b) => b.inningsNumber === innNum)
      .map((b) => ({
        id: b.id,
        name: b.name,
        order: b.order,
        runs: b.runs,
        balls: b.balls,
        fours: b.fours,
        sixes: b.sixes,
        strikeRate: calcStrikeRate(b.runs, b.balls),
        isOut: b.isOut,
        dismissal: b.dismissal,
        isAtCrease: b.isAtCrease,
        isOnStrike: b.isOnStrike,
      }));

  const formatBowlers = (innNum) =>
    bowlers
      .filter((bw) => bw.inningsNumber === innNum)
      .map((bw) => ({
        id: bw.id,
        name: bw.name,
        overs: formatOvers(bw.legalBalls),
        legalBalls: bw.legalBalls,
        maidens: bw.maidens,
        runsConceded: bw.runsConceded,
        wickets: bw.wickets,
        wides: bw.wides,
        noBalls: bw.noBalls,
        economy: calcEconomy(bw.runsConceded, bw.legalBalls),
        isBowling: bw.isBowling,
      }));

  const activeInningsNum = currentInnings ? currentInnings.number : 1;

  // Upcoming predict-able over (first over whose first ball hasn't started yet)
  const activeLegalBalls = currentInnings ? currentInnings.legalBalls : 0;
  const activeOverInProgress = Math.floor(activeLegalBalls / 6) + 1;
  const nextPredictableOver =
    match.status === 'completed'
      ? null
      : activeOverInProgress + 1 <= match.oversLimit
        ? activeOverInProgress + 1
        : null;

  return {
    id: match.id,
    title: match.title,
    teamA: match.teamA,
    teamB: match.teamB,
    teamAShort: match.teamAShort,
    teamBShort: match.teamBShort,
    format: match.format,
    venue: match.venue,
    oversLimit: match.oversLimit,
    status: match.status,
    currentInnings: match.currentInnings,
    currentOver: match.currentOver,
    currentBall: match.currentBall,
    cycleNumber: match.cycleNumber,
    lastSeq: Math.max(0, match.nextSeq - 1),
    target: match.target,
    result: match.result,
    isDemo: match.isDemo,
    simulatorEnabled: match.simulatorEnabled,
    nextPredictableOver,
    currentScore: currentInnings
      ? {
          inningsNumber: currentInnings.number,
          battingTeam: currentInnings.battingTeam,
          bowlingTeam: currentInnings.bowlingTeam,
          runs: currentInnings.runs,
          wickets: currentInnings.wickets,
          overs: formatOvers(currentInnings.legalBalls),
          legalBalls: currentInnings.legalBalls,
          runRate: calcRunRate(currentInnings.runs, currentInnings.legalBalls),
          requiredRunRate:
            currentInnings.number === 2
              ? calcRequiredRunRate(match.target, currentInnings.runs, currentInnings.legalBalls, match.oversLimit)
              : null,
          extras: currentInnings.extras,
          wides: currentInnings.wides,
          noBalls: currentInnings.noBalls,
          byes: currentInnings.byes,
          legByes: currentInnings.legByes,
          partnershipRuns: currentInnings.partnershipRuns,
          partnershipBalls: currentInnings.partnershipBalls,
          highestPartnership: currentInnings.highestPartnership,
        }
      : null,
    innings: inningsList.map((inn) => ({
      number: inn.number,
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: formatOvers(inn.legalBalls),
      runRate: calcRunRate(inn.runs, inn.legalBalls),
      extras: inn.extras,
      highestPartnership: inn.highestPartnership,
      status: inn.status,
      summaryHighlights: inn.summaryHighlights,
      batters: formatBatters(inn.number),
      bowlers: formatBowlers(inn.number),
    })),
    currentBatters: formatBatters(activeInningsNum).filter((b) => b.isAtCrease),
    battingTable: formatBatters(activeInningsNum).filter((b) => b.balls > 0 || b.isAtCrease || b.isOut),
    bowlingTable: formatBowlers(activeInningsNum).filter((bw) => bw.legalBalls > 0 || bw.wides > 0 || bw.noBalls > 0 || bw.isBowling),
    currentBowler: formatBowlers(activeInningsNum).find((bw) => bw.isBowling) || null,
    recentDeliveries: recentBalls.slice(0, 12).map(serializeBall),
    commentaryFeed: recentBalls.map(serializeBall),
    charts: {
      runsPerOver,
      runProgression,
    },
  };
};

const getBallsSince = async (matchId, sinceSeq = 0) => {
  const match = await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found.`);
  }

  const safeSince = Number.isFinite(sinceSeq) && sinceSeq >= 0 ? Math.floor(sinceSeq) : 0;

  const balls = await prisma.ball.findMany({
    where: {
      matchId,
      seq: { gt: safeSince },
    },
    include: { commentary: true },
    orderBy: { seq: 'asc' },
    take: 500,
  });

  return balls.map(serializeBall);
};

module.exports = { listMatches, getMatchDetail, getBallsSince };
