const { prisma } = require('../config/prisma');
const { logger } = require('../config/logger');
const {
  formatOvers,
  getActiveOverFromLegalBalls,
  scorePrediction,
  serializeBall,
} = require('../utils/cricket');
const { matchPublisher } = require('../websocket/matchPublisher');
const { generateBallCommentary } = require('../ai/aiCommentaryService');
const { generateInningsSummary } = require('../ai/inningsSummaryService');

const INDIA_BATTERS = [
  'Rohit Sharma',
  'Yashasvi Jaiswal',
  'Virat Kohli',
  'Suryakumar Yadav',
  'Rishabh Pant',
  'Hardik Pandya',
  'Ravindra Jadeja',
  'Axar Patel',
  'Kuldeep Yadav',
  'Jasprit Bumrah',
  'Arshdeep Singh',
];

const AUSTRALIA_BATTERS = [
  'Travis Head',
  'David Warner',
  'Mitchell Marsh',
  'Glenn Maxwell',
  'Marcus Stoinis',
  'Josh Inglis',
  'Tim David',
  'Pat Cummins',
  'Mitchell Starc',
  'Adam Zampa',
  'Josh Hazlewood',
];

const INDIA_BOWLERS = [
  'Jasprit Bumrah',
  'Arshdeep Singh',
  'Hardik Pandya',
  'Kuldeep Yadav',
  'Axar Patel',
  'Ravindra Jadeja',
];

const AUSTRALIA_BOWLERS = [
  'Mitchell Starc',
  'Josh Hazlewood',
  'Pat Cummins',
  'Adam Zampa',
  'Marcus Stoinis',
  'Glenn Maxwell',
];

const WICKET_TYPES_LEGAL = ['bowled', 'caught', 'lbw', 'stumped', 'caught & bowled', 'run out'];
const BOWLER_CREDIT_WICKETS = new Set(['bowled', 'caught', 'lbw', 'stumped', 'caught & bowled']);

/**
 * Generates a realistic T20 cricket delivery outcome.
 * Supports dots, singles, doubles, triples, fours, sixes, wides, no-balls,
 * byes, leg-byes, and wickets (including run-outs on illegal deliveries!).
 */
const generateRandomDelivery = (rand = Math.random()) => {
  if (rand < 0.03) {
    // Wide ball (sometimes with an extra run or rare stumping/run-out)
    const extraWicket = rand < 0.004;
    const extraRuns = rand < 0.008 && !extraWicket ? 2 : 1;
    return {
      isLegal: false,
      batterRuns: 0,
      extraRuns,
      extraType: 'wide',
      wicket: extraWicket,
      wicketType: extraWicket ? 'stumped' : null,
    };
  }
  if (rand < 0.05) {
    // No-ball (may include batter runs or rare run-out)
    const r = (rand - 0.03) / 0.02;
    const batterRuns = r < 0.45 ? 0 : r < 0.7 ? 1 : r < 0.85 ? 4 : 6;
    return {
      isLegal: false,
      batterRuns,
      extraRuns: 1,
      extraType: 'no_ball',
      wicket: false,
      wicketType: null,
    };
  }
  if (rand < 0.065) {
    return {
      isLegal: true,
      batterRuns: 0,
      extraRuns: 1,
      extraType: 'bye',
      wicket: false,
      wicketType: null,
    };
  }
  if (rand < 0.085) {
    const extraRuns = rand < 0.08 ? 1 : 2;
    return {
      isLegal: true,
      batterRuns: 0,
      extraRuns,
      extraType: 'leg_bye',
      wicket: false,
      wicketType: null,
    };
  }
  if (rand < 0.138) {
    const wType = WICKET_TYPES_LEGAL[Math.floor(((rand - 0.085) / 0.053) * WICKET_TYPES_LEGAL.length)] || 'caught';
    return {
      isLegal: true,
      batterRuns: 0,
      extraRuns: 0,
      extraType: 'none',
      wicket: true,
      wicketType: wType,
    };
  }
  if (rand < 0.39) {
    return { isLegal: true, batterRuns: 0, extraRuns: 0, extraType: 'none', wicket: false, wicketType: null };
  }
  if (rand < 0.70) {
    return { isLegal: true, batterRuns: 1, extraRuns: 0, extraType: 'none', wicket: false, wicketType: null };
  }
  if (rand < 0.81) {
    return { isLegal: true, batterRuns: 2, extraRuns: 0, extraType: 'none', wicket: false, wicketType: null };
  }
  if (rand < 0.825) {
    return { isLegal: true, batterRuns: 3, extraRuns: 0, extraType: 'none', wicket: false, wicketType: null };
  }
  if (rand < 0.935) {
    return { isLegal: true, batterRuns: 4, extraRuns: 0, extraType: 'none', wicket: false, wicketType: null };
  }
  return { isLegal: true, batterRuns: 6, extraRuns: 0, extraType: 'none', wicket: false, wicketType: null };
};

const getLineup = (teamName) => {
  if (teamName.toLowerCase().includes('australia')) {
    return { batters: AUSTRALIA_BATTERS, bowlers: AUSTRALIA_BOWLERS };
  }
  return { batters: INDIA_BATTERS, bowlers: INDIA_BOWLERS };
};

/**
 * Initializes an innings with fresh batters and bowlers inside a transaction.
 */
const setupInningsTx = async (tx, match, cycle, inningsNumber, battingTeam, bowlingTeam) => {
  const { batters } = getLineup(battingTeam);
  const { bowlers } = getLineup(bowlingTeam);

  await tx.innings.upsert({
    where: { matchId_cycle_number: { matchId: match.id, cycle, number: inningsNumber } },
    update: {},
    create: {
      matchId: match.id,
      cycle,
      number: inningsNumber,
      battingTeam,
      bowlingTeam,
      status: 'in_progress',
    },
  });

  const batterCount = await tx.batter.count({
    where: { matchId: match.id, cycle, inningsNumber },
  });
  if (batterCount === 0) {
    await tx.batter.createMany({
      data: batters.map((name, idx) => ({
        matchId: match.id,
        cycle,
        inningsNumber,
        name,
        order: idx + 1,
        isAtCrease: idx < 2,
        isOnStrike: idx === 0,
      })),
    });
  }

  const bowlerCount = await tx.bowler.count({
    where: { matchId: match.id, cycle, inningsNumber },
  });
  if (bowlerCount === 0) {
    await tx.bowler.createMany({
      data: bowlers.map((name, idx) => ({
        matchId: match.id,
        cycle,
        inningsNumber,
        name,
        isBowling: idx === 0,
      })),
    });
  }
};

/**
 * Settles all unsettled predictions for a completed over inside the transaction.
 */
const settleOverPredictionsTx = async (tx, matchId, cycle, inningsNumber, completedOver) => {
  const overBalls = await tx.ball.findMany({
    where: {
      matchId,
      cycle,
      innings: inningsNumber,
      over: completedOver,
    },
    select: { runs: true },
  });

  const actualRuns = overBalls.reduce((sum, b) => sum + b.runs, 0);

  const predictions = await tx.prediction.findMany({
    where: {
      matchId,
      cycle,
      innings: inningsNumber,
      over: completedOver,
      result: null,
    },
  });

  let settledCount = 0;
  for (const pred of predictions) {
    const scored = scorePrediction(pred.bucket, actualRuns);

    await tx.predictionResult.create({
      data: {
        predictionId: pred.id,
        actualRuns,
        actualBucket: scored.actualBucket,
        points: scored.points,
        outcome: scored.outcome,
      },
    });

    await tx.user.update({
      where: { id: pred.userId },
      data: {
        totalPoints: { increment: scored.points },
        totalPredictions: { increment: 1 },
        correctPredictions: { increment: scored.outcome === 'exact' ? 1 : 0 },
      },
    });

    settledCount += 1;
  }

  return { actualRuns, settledCount };
};

/**
 * Locks all unlocked predictions for the given over when the over starts.
 */
const lockOverPredictionsTx = async (tx, matchId, cycle, inningsNumber, overNumber) => {
  await tx.prediction.updateMany({
    where: {
      matchId,
      cycle,
      innings: inningsNumber,
      over: overNumber,
      lockedAt: null,
    },
    data: { lockedAt: new Date() },
  });
};

/**
 * Restarts a demo match into a brand-new cycle while preserving strictly
 * monotonically increasing `nextSeq` forever.
 */
const restartDemoMatch = async (matchId) => {
  const updatedMatch = await prisma.$transaction(async (tx) => {
    const match = await tx.match.findUnique({ where: { id: matchId } });
    if (!match) return null;

    const newCycle = match.cycleNumber + 1;
    const swapTeams = newCycle % 2 === 0;
    const firstBatting = swapTeams ? match.teamB : match.teamA;
    const firstBowling = swapTeams ? match.teamA : match.teamB;

    const updated = await tx.match.update({
      where: { id: matchId },
      data: {
        cycleNumber: newCycle,
        status: 'live',
        currentInnings: 1,
        currentOver: 1,
        currentBall: 0,
        target: null,
        result: null,
        completedTicks: 0,
      },
    });

    await setupInningsTx(tx, updated, newCycle, 1, firstBatting, firstBowling);
    return updated;
  });

  if (updatedMatch) {
    logger.info('Demo match restarted for new cycle', {
      matchId,
      cycle: updatedMatch.cycleNumber,
      nextSeq: updatedMatch.nextSeq,
    });
    matchPublisher.publishEvent(matchId, 'match_reset', {
      matchId,
      cycle: updatedMatch.cycleNumber,
      nextSeq: updatedMatch.nextSeq,
    });
  }

  return updatedMatch;
};

/**
 * Commits a single cricket delivery inside a PostgreSQL transaction,
 * updates batters/bowlers/innings/match, settles predictions if an over ends,
 * broadcasts immediately via WebSocket, and queues async AI commentary.
 */
const commitDelivery = async (matchId, forcedOutcome = null) => {
  const outcome = forcedOutcome || generateRandomDelivery();
  let asyncCommentaryBall = null;
  let completedInningsInfo = null;
  let settledInfo = null;

  const txResult = await prisma.$transaction(async (tx) => {
    const match = await tx.match.findUnique({ where: { id: matchId } });
    if (!match) return { status: 'not_found' };

    if (match.status === 'completed') {
      if (match.isDemo) {
        const ticks = match.completedTicks + 1;
        if (ticks >= 3) {
          return { status: 'should_restart' };
        }
        await tx.match.update({
          where: { id: matchId },
          data: { completedTicks: ticks },
        });
        return { status: 'completed_waiting', ticks };
      }
      return { status: 'completed' };
    }

    const cycle = match.cycleNumber;
    const inningsNumber = match.currentInnings;
    const battingTeam =
      inningsNumber === 1
        ? cycle % 2 === 0 ? match.teamB : match.teamA
        : cycle % 2 === 0 ? match.teamA : match.teamB;
    const bowlingTeam = battingTeam === match.teamA ? match.teamB : match.teamA;

    await setupInningsTx(tx, match, cycle, inningsNumber, battingTeam, bowlingTeam);

    let innings = await tx.innings.findUnique({
      where: { matchId_cycle_number: { matchId, cycle, number: inningsNumber } },
    });

    const batters = await tx.batter.findMany({
      where: { matchId, cycle, inningsNumber },
      orderBy: { order: 'asc' },
    });

    const bowlers = await tx.bowler.findMany({
      where: { matchId, cycle, inningsNumber },
      orderBy: { name: 'asc' },
    });

    let atCrease = batters.filter((b) => b.isAtCrease && !b.isOut);
    if (atCrease.length < 2) {
      const available = batters.filter((b) => !b.isOut && !atCrease.some((a) => a.id === b.id));
      while (atCrease.length < 2 && available.length > 0) {
        const nextBat = available.shift();
        await tx.batter.update({ where: { id: nextBat.id }, data: { isAtCrease: true } });
        atCrease.push({ ...nextBat, isAtCrease: true });
      }
    }

    const striker = atCrease.find((b) => b.isOnStrike) || atCrease[0];
    const nonStriker = atCrease.find((b) => b.id !== striker?.id) || atCrease[1] || null;
    const activeBowler = bowlers.find((bw) => bw.isBowling) || bowlers[0];

    if (!striker || !activeBowler) {
      return { status: 'no_players' };
    }

    const isLegal = Boolean(outcome.isLegal);
    const batterRuns = Number(outcome.batterRuns || 0);
    const extraRuns = Number(outcome.extraRuns || 0);
    const extraType = outcome.extraType || 'none';
    const totalBallRuns = batterRuns + extraRuns;
    const isWicket = Boolean(outcome.wicket);
    const wicketType = isWicket ? outcome.wicketType || 'caught' : null;
    const isBoundary = batterRuns === 4;
    const isSix = batterRuns === 6;

    const seq = match.nextSeq;
    const currentOverNumber = getActiveOverFromLegalBalls(innings.legalBalls);
    const nextLegalBalls = isLegal ? innings.legalBalls + 1 : innings.legalBalls;
    const ballInOver = isLegal
      ? ((nextLegalBalls - 1) % 6) + 1
      : (innings.legalBalls % 6) + 1;

    // Lock predictions as soon as the over starts
    if (innings.legalBalls % 6 === 0) {
      await lockOverPredictionsTx(tx, matchId, cycle, inningsNumber, currentOverNumber);
    }

    const newInningsRuns = innings.runs + totalBallRuns;
    const newInningsWickets = innings.wickets + (isWicket ? 1 : 0);
    const oversDisplay = formatOvers(nextLegalBalls);

    // Insert Ball with strictly increasing seq
    const createdBall = await tx.ball.create({
      data: {
        matchId,
        cycle,
        seq,
        innings: inningsNumber,
        over: currentOverNumber,
        ball: ballInOver,
        legalBallNumber: nextLegalBalls,
        isLegal,
        batterName: striker.name,
        bowlerName: activeBowler.name,
        runs: totalBallRuns,
        batterRuns,
        extraRuns,
        extraType,
        wicket: isWicket,
        wicketType,
        dismissedBatter: isWicket ? striker.name : null,
        isBoundary,
        isSix,
        totalRuns: newInningsRuns,
        totalWickets: newInningsWickets,
        oversDisplay,
      },
    });

    // Update striker stats
    const batterCountsBall = extraType !== 'wide';
    const batterUpdateData = {
      runs: { increment: batterRuns },
      balls: { increment: batterCountsBall ? 1 : 0 },
      fours: { increment: isBoundary ? 1 : 0 },
      sixes: { increment: isSix ? 1 : 0 },
    };

    if (isWicket) {
      batterUpdateData.isOut = true;
      batterUpdateData.isAtCrease = false;
      batterUpdateData.isOnStrike = false;
      batterUpdateData.dismissal =
        wicketType === 'run out'
          ? 'run out'
          : wicketType === 'bowled'
            ? `b ${activeBowler.name}`
            : wicketType === 'lbw'
              ? `lbw b ${activeBowler.name}`
              : wicketType === 'stumped'
                ? `st b ${activeBowler.name}`
                : `c & b ${activeBowler.name}`;
    }

    await tx.batter.update({
      where: { id: striker.id },
      data: batterUpdateData,
    });

    // Bring in next batter on wicket if wickets < 10
    let incomingBatter = null;
    if (isWicket && newInningsWickets < 10) {
      const nextCandidate = batters.find(
        (b) => !b.isOut && !b.isAtCrease && b.id !== striker.id && (!nonStriker || b.id !== nonStriker.id)
      );
      if (nextCandidate) {
        incomingBatter = await tx.batter.update({
          where: { id: nextCandidate.id },
          data: { isAtCrease: true, isOnStrike: true },
        });
      }
    }

    // Update bowler stats (byes/leg-byes do not count against bowler runs conceded)
    const bowlerChargedRuns = extraType === 'bye' || extraType === 'leg_bye' ? 0 : totalBallRuns;
    const bowlerGetsWicket = isWicket && BOWLER_CREDIT_WICKETS.has(wicketType);

    const overCompleted = isLegal && nextLegalBalls % 6 === 0;
    let isMaiden = false;
    if (overCompleted) {
      const thisOverBalls = await tx.ball.findMany({
        where: { matchId, cycle, innings: inningsNumber, over: currentOverNumber },
        select: { batterRuns: true, extraRuns: true, extraType: true },
      });
      const concededInOver = thisOverBalls.reduce((sum, b) => {
        if (b.extraType === 'bye' || b.extraType === 'leg_bye') return sum;
        return sum + b.batterRuns + b.extraRuns;
      }, 0);
      isMaiden = concededInOver === 0;
    }

    await tx.bowler.update({
      where: { id: activeBowler.id },
      data: {
        legalBalls: { increment: isLegal ? 1 : 0 },
        runsConceded: { increment: bowlerChargedRuns },
        wickets: { increment: bowlerGetsWicket ? 1 : 0 },
        wides: { increment: extraType === 'wide' ? 1 : 0 },
        noBalls: { increment: extraType === 'no_ball' ? 1 : 0 },
        maidens: { increment: isMaiden ? 1 : 0 },
      },
    });

    // Partnership tracking
    let nextPartnershipRuns = isWicket ? 0 : innings.partnershipRuns + totalBallRuns;
    let nextPartnershipBalls = isWicket ? 0 : innings.partnershipBalls + (isLegal ? 1 : 0);
    const highestPartnership = Math.max(innings.highestPartnership, innings.partnershipRuns + (isWicket ? 0 : totalBallRuns));

    // Strike rotation (odd runs rotate strike; end of over rotates strike again)
    let rotateStrike = false;
    if (!isWicket) {
      const runningRuns = extraType === 'wide' ? Math.max(0, extraRuns - 1) : extraType === 'no_ball' ? batterRuns : totalBallRuns;
      if (runningRuns % 2 === 1) rotateStrike = !rotateStrike;
    }
    if (overCompleted) rotateStrike = !rotateStrike;

    if (nonStriker) {
      const currentStrikerId = isWicket ? incomingBatter?.id : striker.id;
      if (currentStrikerId) {
        await tx.batter.update({
          where: { id: currentStrikerId },
          data: { isOnStrike: !rotateStrike },
        });
        await tx.batter.update({
          where: { id: nonStriker.id },
          data: { isOnStrike: rotateStrike },
        });
      }
    }

    // Check innings / match completion
    const allOut = newInningsWickets >= 10;
    const oversFinished = nextLegalBalls >= match.oversLimit * 6;
    const targetChased = inningsNumber === 2 && match.target != null && newInningsRuns >= match.target;
    const inningsEnded = allOut || oversFinished || targetChased;

    // Update innings aggregate
    innings = await tx.innings.update({
      where: { id: innings.id },
      data: {
        runs: newInningsRuns,
        wickets: newInningsWickets,
        legalBalls: nextLegalBalls,
        extras: { increment: extraRuns },
        wides: { increment: extraType === 'wide' ? extraRuns : 0 },
        noBalls: { increment: extraType === 'no_ball' ? extraRuns : 0 },
        byes: { increment: extraType === 'bye' ? extraRuns : 0 },
        legByes: { increment: extraType === 'leg_bye' ? extraRuns : 0 },
        partnershipRuns: nextPartnershipRuns,
        partnershipBalls: nextPartnershipBalls,
        highestPartnership,
        status: inningsEnded ? 'completed' : 'in_progress',
        completedAt: inningsEnded ? new Date() : null,
      },
    });

    // Settle predictions when an over completes
    if (overCompleted) {
      const settled = await settleOverPredictionsTx(tx, matchId, cycle, inningsNumber, currentOverNumber);
      settledInfo = {
        matchId,
        cycle,
        innings: inningsNumber,
        over: currentOverNumber,
        ...settled,
      };
    }

    // Switch bowler at end of over (if innings continues)
    if (overCompleted && !inningsEnded && bowlers.length > 1) {
      const curIdx = bowlers.findIndex((bw) => bw.id === activeBowler.id);
      const nextBowler = bowlers[(curIdx + 1) % bowlers.length];
      await tx.bowler.update({ where: { id: activeBowler.id }, data: { isBowling: false } });
      await tx.bowler.update({ where: { id: nextBowler.id }, data: { isBowling: true } });
    }

    // Update Match state & handle innings transition / match completion
    let nextMatchStatus = 'live';
    let nextInningsNumber = inningsNumber;
    let nextOverNumber = overCompleted ? currentOverNumber + 1 : currentOverNumber;
    let nextBallInOver = overCompleted ? 0 : nextLegalBalls % 6;
    let nextTarget = match.target;
    let nextResult = match.result;

    if (inningsEnded) {
      completedInningsInfo = { matchId, cycle, inningsNumber };
      // Also settle any partial-over predictions if innings ended mid-over
      if (!overCompleted) {
        const partialSettled = await settleOverPredictionsTx(tx, matchId, cycle, inningsNumber, currentOverNumber);
        if (partialSettled.settledCount > 0) {
          settledInfo = { matchId, cycle, innings: inningsNumber, over: currentOverNumber, ...partialSettled };
        }
      }

      if (inningsNumber === 1) {
        nextTarget = newInningsRuns + 1;
        nextInningsNumber = 2;
        nextOverNumber = 1;
        nextBallInOver = 0;
        nextMatchStatus = 'live';
        await setupInningsTx(tx, match, cycle, 2, bowlingTeam, battingTeam);
      } else {
        nextMatchStatus = 'completed';
        const firstInnings = await tx.innings.findUnique({
          where: { matchId_cycle_number: { matchId, cycle, number: 1 } },
        });
        const firstRuns = firstInnings ? firstInnings.runs : (match.target ? match.target - 1 : 0);
        if (newInningsRuns >= (match.target || firstRuns + 1)) {
          const wicketsLeft = Math.max(0, 10 - newInningsWickets);
          nextResult = `${battingTeam} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
        } else if (newInningsRuns === firstRuns) {
          nextResult = 'Match tied';
        } else {
          const margin = firstRuns - newInningsRuns;
          nextResult = `${bowlingTeam} won by ${margin} run${margin === 1 ? '' : 's'}`;
        }
      }
    }

    await tx.match.update({
      where: { id: matchId },
      data: {
        nextSeq: seq + 1,
        status: nextMatchStatus,
        currentInnings: nextInningsNumber,
        currentOver: nextOverNumber,
        currentBall: nextBallInOver,
        target: nextTarget,
        result: nextResult,
      },
    });

    asyncCommentaryBall = createdBall;

    return {
      status: 'ball_committed',
      ball: createdBall,
      inningsEnded,
      matchStatus: nextMatchStatus,
      result: nextResult,
      target: nextTarget,
    };
  });

  if (txResult.status === 'should_restart') {
    await restartDemoMatch(matchId);
    return { status: 'restarted' };
  }

  if (txResult.status !== 'ball_committed') {
    return txResult;
  }

  const serialized = serializeBall(txResult.ball);

  // 1. Broadcast committed delivery IMMEDIATELY (never wait for AI!)
  await matchPublisher.publishBall(matchId, serialized);

  // 2. Broadcast prediction settlement & leaderboard refresh if an over completed
  if (settledInfo && settledInfo.settledCount > 0) {
    matchPublisher.publishEvent(matchId, 'predictions_settled', settledInfo);
    matchPublisher.publishEvent(matchId, 'leaderboard_updated', { matchId });
  }

  // 3. Broadcast wicket alert event for Bonus 2 notifications
  if (serialized.wicket) {
    matchPublisher.publishEvent(matchId, 'wicket', {
      matchId,
      seq: serialized.seq,
      batter: serialized.dismissedBatter || serialized.batterName,
      bowler: serialized.bowlerName,
      wicketType: serialized.wicketType,
      score: `${serialized.totalRuns}/${serialized.totalWickets}`,
      overs: serialized.oversDisplay,
    });
  }

  if (txResult.inningsEnded) {
    matchPublisher.publishEvent(matchId, 'innings_complete', {
      matchId,
      innings: completedInningsInfo.inningsNumber,
      target: txResult.target,
      matchStatus: txResult.matchStatus,
      result: txResult.result,
    });
  }

  // 4. Asynchronous AI commentary generation (non-blocking)
  if (asyncCommentaryBall) {
    setImmediate(async () => {
      try {
        const { text, source } = await generateBallCommentary(asyncCommentaryBall);
        await prisma.commentary.create({
          data: {
            ballId: asyncCommentaryBall.id,
            matchId,
            seq: asyncCommentaryBall.seq,
            text,
            source,
          },
        });
        matchPublisher.publishEvent(matchId, 'commentary', {
          matchId,
          seq: asyncCommentaryBall.seq,
          ballId: asyncCommentaryBall.id,
          text,
          source,
        });
      } catch (err) {
        logger.warn('Async commentary storage failed', {
          matchId,
          seq: asyncCommentaryBall.seq,
          error: err.message,
        });
      }
    });
  }

  // 5. Bonus 3: Asynchronous AI Innings Summary (non-blocking)
  if (completedInningsInfo) {
    setImmediate(async () => {
      const highlights = await generateInningsSummary(
        completedInningsInfo.matchId,
        completedInningsInfo.cycle,
        completedInningsInfo.inningsNumber
      );
      if (highlights) {
        matchPublisher.publishEvent(matchId, 'innings_summary', {
          matchId,
          innings: completedInningsInfo.inningsNumber,
          highlights,
        });
      }
    });
  }

  return {
    status: 'ball_committed',
    ball: serialized,
    settled: settledInfo,
    inningsEnded: txResult.inningsEnded,
    matchStatus: txResult.matchStatus,
  };
};

module.exports = {
  generateRandomDelivery,
  commitDelivery,
  restartDemoMatch,
  setupInningsTx,
  settleOverPredictionsTx,
  INDIA_BATTERS,
  AUSTRALIA_BATTERS,
  INDIA_BOWLERS,
  AUSTRALIA_BOWLERS,
};
