const { prisma } = require('../config/prisma');
const { formatOvers, calcRunRate, calcRequiredRunRate, calcStrikeRate, calcEconomy } = require('../utils/cricket');
const { generateWithTimeout, isGeminiConfigured } = require('./geminiClient');

const UNSUPPORTED_TOPICS = [
  { regex: /\b(weather|rain|temperature|humidity|forecast|clouds?|wind)\b/i, topic: 'weather' },
  { regex: /\b(tickets?|prices?|seats?|parking|entry fee|broadcast|channels?|tv)\b/i, topic: 'ticket or broadcast' },
  { regex: /\b(umpires?|referees?|third umpire)\b/i, topic: 'umpire' },
  { regex: /\b(toss|won the toss|chose to bat|chose to bowl)\b/i, topic: 'toss' },
  { regex: /\b(wife|girlfriend|salary|net worth|age|birthday|height|instagram|twitter)\b/i, topic: 'personal player' },
  { regex: /\b(pitch report|dew factor|grass|soil)\b/i, topic: 'pitch report' },
  { regex: /\b(head to head|world cup history|last series|career stats|all-time)\b/i, topic: 'historical' },
  { regex: /\b(who will win|predict the winner|betting|odds|guarantee)\b/i, topic: 'future prediction' },
];

const detectUnsupportedTopic = (question) => {
  for (const entry of UNSUPPORTED_TOPICS) {
    if (entry.regex.test(question)) {
      return entry.topic;
    }
  }
  return null;
};

/**
 * Computes verified, authoritative match snapshot directly from PostgreSQL.
 */
const buildVerifiedMatchContext = async (matchId) => {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) return null;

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
      orderBy: [{ inningsNumber: 'asc' }, { wickets: 'desc' }],
    }),
    prisma.ball.findMany({
      where: { matchId, cycle: match.cycleNumber },
      orderBy: { seq: 'desc' },
      take: 12,
    }),
    prisma.ball.findMany({
      where: { matchId, cycle: match.cycleNumber },
      select: { innings: true, over: true, runs: true, wicket: true, isLegal: true, batterName: true, bowlerName: true },
      orderBy: { seq: 'asc' },
    }),
  ]);

  const currentInnings =
    inningsList.find((i) => i.number === match.currentInnings) || inningsList[inningsList.length - 1] || null;

  const allBattersFormatted = batters.map((b) => ({
    innings: b.inningsNumber,
    name: b.name,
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

  const currentBatters = allBattersFormatted.filter(
    (b) => currentInnings && b.innings === currentInnings.number && b.isAtCrease
  );

  const currentBowlerRecord = bowlers.find(
    (bw) => currentInnings && bw.inningsNumber === currentInnings.number && bw.isBowling
  );

  const allBowlersFormatted = bowlers.map((bw) => ({
    innings: bw.inningsNumber,
    name: bw.name,
    overs: formatOvers(bw.legalBalls),
    maidens: bw.maidens,
    runsConceded: bw.runsConceded,
    wickets: bw.wickets,
    economy: calcEconomy(bw.runsConceded, bw.legalBalls),
    isBowling: bw.isBowling,
  }));

  // Group runs per over for current innings
  const overMap = new Map();
  for (const ball of cycleBalls) {
    if (currentInnings && ball.innings !== currentInnings.number) continue;
    const prev = overMap.get(ball.over) || { over: ball.over, runs: 0, wickets: 0, legalBalls: 0 };
    prev.runs += ball.runs;
    if (ball.wicket) prev.wickets += 1;
    if (ball.isLegal) prev.legalBalls += 1;
    overMap.set(ball.over, prev);
  }
  const overSummaries = Array.from(overMap.values()).sort((a, b) => a.over - b.over);
  const completedOvers = overSummaries.filter((o) => o.legalBalls >= 6);
  const previousOver = completedOvers.length > 0 ? completedOvers[completedOvers.length - 1] : null;

  // Top scorer across match & current innings
  const topScorerMatch = [...allBattersFormatted].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0] || null;
  const topScorerCurrent =
    [...allBattersFormatted]
      .filter((b) => currentInnings && b.innings === currentInnings.number)
      .sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0] || null;

  const topBowler =
    [...allBowlersFormatted].sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)[0] || null;

  const highestPartnership = inningsList.reduce((max, inn) => Math.max(max, inn.highestPartnership || 0, inn.partnershipRuns || 0), 0);

  return {
    match: {
      id: match.id,
      title: match.title,
      teamA: match.teamA,
      teamB: match.teamB,
      format: match.format,
      venue: match.venue,
      status: match.status,
      oversLimit: match.oversLimit,
      currentInnings: match.currentInnings,
      target: match.target,
      result: match.result,
    },
    currentScore: currentInnings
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
          extras: currentInnings.extras,
          partnershipRuns: currentInnings.partnershipRuns,
          partnershipBalls: currentInnings.partnershipBalls,
          highestPartnership: currentInnings.highestPartnership,
        }
      : null,
    inningsSummaries: inningsList.map((i) => ({
      number: i.number,
      battingTeam: i.battingTeam,
      bowlingTeam: i.bowlingTeam,
      runs: i.runs,
      wickets: i.wickets,
      overs: formatOvers(i.legalBalls),
      runRate: calcRunRate(i.runs, i.legalBalls),
      highestPartnership: i.highestPartnership,
      extras: i.extras,
      status: i.status,
    })),
    currentBatters,
    currentBowler: currentBowlerRecord
      ? {
          name: currentBowlerRecord.name,
          overs: formatOvers(currentBowlerRecord.legalBalls),
          maidens: currentBowlerRecord.maidens,
          runsConceded: currentBowlerRecord.runsConceded,
          wickets: currentBowlerRecord.wickets,
          economy: calcEconomy(currentBowlerRecord.runsConceded, currentBowlerRecord.legalBalls),
        }
      : null,
    topScorer: topScorerCurrent && topScorerCurrent.runs > 0 ? topScorerCurrent : topScorerMatch,
    topBowler: topBowler && topBowler.wickets > 0 ? topBowler : null,
    highestPartnership,
    previousOver,
    totalDeliveriesRecorded: cycleBalls.length,
    totalFours: batters.reduce((sum, b) => sum + b.fours, 0),
    totalSixes: batters.reduce((sum, b) => sum + b.sixes, 0),
    lastSixBalls: recentBalls.slice(0, 6).reverse().map((b) => ({
      over: b.oversDisplay,
      batter: b.batterName,
      bowler: b.bowlerName,
      runs: b.runs,
      extraType: b.extraType,
      wicket: b.wicket,
    })),
    batters: allBattersFormatted.filter((b) => b.balls > 0 || b.isAtCrease),
    bowlers: allBowlersFormatted.filter((bw) => bw.overs !== '0.0' || bw.isBowling),
  };
};

const answerDeterministically = (question, ctx) => {
  const q = question.toLowerCase();
  const cs = ctx.currentScore;

  if (!cs) {
    return "This match hasn't started scoring yet, so I don't have verified match statistics to share.";
  }

  if (/\b(top scorer|highest scorer|most runs|leading run)\b/.test(q)) {
    if (!ctx.topScorer || ctx.topScorer.runs === 0) {
      return `No batter has scored runs yet in ${ctx.match.title}.`;
    }
    return `${ctx.topScorer.name} is the top scorer with ${ctx.topScorer.runs} runs off ${ctx.topScorer.balls} balls (${ctx.topScorer.fours} fours, ${ctx.topScorer.sixes} sixes, SR ${ctx.topScorer.strikeRate}).`;
  }

  if (/\b(top bowler|most wickets|best bowler|leading wicket)\b/.test(q)) {
    if (!ctx.topBowler || ctx.topBowler.wickets === 0) {
      return `No wickets have fallen yet, so no bowler has taken a wicket in this match so far.`;
    }
    return `${ctx.topBowler.name} is the leading wicket-taker with ${ctx.topBowler.wickets} wicket${ctx.topBowler.wickets === 1 ? '' : 's'} for ${ctx.topBowler.runsConceded} runs in ${ctx.topBowler.overs} overs (Econ ${ctx.topBowler.economy}).`;
  }

  if (/\b(previous over|last over)\b/.test(q)) {
    if (!ctx.previousOver) {
      return 'No over has been completed yet in the current innings.';
    }
    return `In Over ${ctx.previousOver.over}, ${ctx.previousOver.runs} run${ctx.previousOver.runs === 1 ? '' : 's'} were scored and ${ctx.previousOver.wickets} wicket${ctx.previousOver.wickets === 1 ? '' : 's'} fell.`;
  }

  if (/\b(highest partnership|best partnership)\b/.test(q)) {
    return `The highest partnership recorded in this match so far is ${ctx.highestPartnership} run${ctx.highestPartnership === 1 ? '' : 's'}. The current partnership is ${cs.partnershipRuns} run${cs.partnershipRuns === 1 ? '' : 's'} off ${cs.partnershipBalls} ball${cs.partnershipBalls === 1 ? '' : 's'}.`;
  }

  if (/\b(partnership)\b/.test(q)) {
    return `The current partnership is ${cs.partnershipRuns} run${cs.partnershipRuns === 1 ? '' : 's'} off ${cs.partnershipBalls} ball${cs.partnershipBalls === 1 ? '' : 's'}. The highest partnership so far is ${ctx.highestPartnership} runs.`;
  }

  if (/\b(required run rate|rrr|target|need to win|how many runs needed)\b/.test(q)) {
    if (ctx.match.target == null) {
      return `It is still the first innings (${cs.battingTeam} ${cs.runs}/${cs.wickets} in ${cs.overs} overs), so no target has been set yet.`;
    }
    const needed = Math.max(0, ctx.match.target - cs.runs);
    const rrrText = cs.requiredRunRate != null ? ` Required run rate is ${cs.requiredRunRate}.` : '';
    return `The target is ${ctx.match.target}. ${cs.battingTeam} need ${needed} more run${needed === 1 ? '' : 's'} to win.${rrrText}`;
  }

  if (/\b(run rate|crr)\b/.test(q)) {
    const rrr = cs.requiredRunRate != null ? ` Required run rate is ${cs.requiredRunRate}.` : '';
    return `The current run rate for ${cs.battingTeam} is ${cs.runRate} (${cs.runs}/${cs.wickets} in ${cs.overs} overs).${rrr}`;
  }

  if (/\b(how many wickets|wickets fallen|wickets)\b/.test(q)) {
    return `${cs.wickets} wicket${cs.wickets === 1 ? '' : 's'} ${cs.wickets === 1 ? 'has' : 'have'} fallen in the current innings (${cs.battingTeam} ${cs.runs}/${cs.wickets} in ${cs.overs} overs).`;
  }

  if (/\b(who is bowling|current bowler|bowler)\b/.test(q)) {
    if (!ctx.currentBowler) {
      return 'No active bowler is currently assigned.';
    }
    const bw = ctx.currentBowler;
    return `${bw.name} is currently bowling: ${bw.overs} overs, ${bw.maidens} maidens, ${bw.runsConceded} runs, ${bw.wickets} wicket${bw.wickets === 1 ? '' : 's'} (Econ ${bw.economy}).`;
  }

  if (/\b(who is batting|currently batting|on strike|crease|batters)\b/.test(q)) {
    if (!ctx.currentBatters.length) {
      return `No batters are currently at the crease (match status: ${ctx.match.status}).`;
    }
    const list = ctx.currentBatters
      .map((b) => `${b.name}${b.isOnStrike ? '*' : ''} (${b.runs} off ${b.balls})`)
      .join(' and ');
    return `Currently batting for ${cs.battingTeam}: ${list}.`;
  }

  if (/\b(extras|wides|no[- ]?balls|byes)\b/.test(q)) {
    return `${cs.battingTeam} have received ${cs.extras} extra run${cs.extras === 1 ? '' : 's'} in the current innings.`;
  }

  if (/\b(six|sixes|four|fours|boundaries)\b/.test(q)) {
    return `So far in this match, there have been ${ctx.totalFours} four${ctx.totalFours === 1 ? '' : 's'} and ${ctx.totalSixes} six${ctx.totalSixes === 1 ? '' : 'es'}.`;
  }

  if (/\b(venue|stadium|where is the match|ground)\b/.test(q)) {
    return `This match (${ctx.match.title}) is being played at ${ctx.match.venue}.`;
  }

  if (/\b(score|status|winning|summary|overs)\b/.test(q)) {
    const resultInfo = ctx.match.result ? ` Result: ${ctx.match.result}.` : '';
    const targetInfo = ctx.match.target ? ` Target: ${ctx.match.target}.` : '';
    return `${cs.battingTeam} are ${cs.runs}/${cs.wickets} in ${cs.overs} overs (CRR ${cs.runRate}).${targetInfo}${resultInfo}`;
  }

  return null;
};

/**
 * Database-grounded Match Q&A.
 * Never fabricates statistics. Refuses unsupported topics explicitly.
 */
const askMatchQuestion = async (matchId, question) => {
  const unsupportedTopic = detectUnsupportedTopic(question);
  if (unsupportedTopic) {
    return {
      answer: `I don't have verified ${unsupportedTopic} information for this match. Ask me about the score, batters, bowlers, run rate, wickets, partnerships, or recent overs.`,
      source: 'guardrail',
      grounded: true,
    };
  }

  const context = await buildVerifiedMatchContext(matchId);
  if (!context) {
    return {
      answer: `I couldn't find match data for "${matchId}".`,
      source: 'guardrail',
      grounded: true,
    };
  }

  // Deterministic answer for common statistical queries guarantees zero hallucination
  const deterministic = answerDeterministically(question, context);
  if (deterministic && !isGeminiConfigured()) {
    return {
      answer: deterministic,
      source: 'database',
      grounded: true,
    };
  }

  if (isGeminiConfigured()) {
    const prompt = [
      'You are Ask the Match AI for Krikbuzz Live.',
      'Answer the user question concisely (1-3 sentences) using ONLY the verified PostgreSQL match data below.',
      'STRICT RULES:',
      '1. Never invent, estimate, or extrapolate any statistic not explicitly present in the JSON.',
      '2. If the question cannot be answered strictly from the JSON data, reply: "I don\'t have verified information in the match database to answer that question."',
      '3. Copy numbers exactly as provided.',
      `Verified Match Data (JSON): ${JSON.stringify(context)}`,
      `Question: ${JSON.stringify(question)}`,
    ].join('\n');

    const aiAnswer = await generateWithTimeout(
      prompt,
      { generationConfig: { temperature: 0.1, maxOutputTokens: 160 } },
      8000
    );

    if (aiAnswer) {
      return {
        answer: aiAnswer,
        source: 'gemini-grounded',
        grounded: true,
      };
    }
  }

  if (deterministic) {
    return {
      answer: deterministic,
      source: 'database',
      grounded: true,
    };
  }

  return {
    answer: `I don't have verified information to answer that specific question from the current match database. Try asking about the current score, top scorer, wickets fallen, run rate, current batters, bowler, previous over, or highest partnership.`,
    source: 'guardrail',
    grounded: true,
  };
};

module.exports = {
  askMatchQuestion,
  buildVerifiedMatchContext,
  detectUnsupportedTopic,
  answerDeterministically,
};
