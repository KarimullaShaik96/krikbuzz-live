const { prisma } = require('../config/prisma');
const { logger } = require('../config/logger');
const { formatOvers, calcEconomy } = require('../utils/cricket');
const { generateWithTimeout, isGeminiConfigured } = require('./geminiClient');

/**
 * Bonus 3: Generates 3 verified highlights when an innings completes.
 */
const generateInningsSummary = async (matchId, cycle, inningsNumber) => {
  try {
    const [innings, batters, bowlers] = await Promise.all([
      prisma.innings.findUnique({
        where: { matchId_cycle_number: { matchId, cycle, number: inningsNumber } },
      }),
      prisma.batter.findMany({
        where: { matchId, cycle, inningsNumber },
        orderBy: [{ runs: 'desc' }, { balls: 'asc' }],
      }),
      prisma.bowler.findMany({
        where: { matchId, cycle, inningsNumber },
        orderBy: [{ wickets: 'desc' }, { runsConceded: 'asc' }],
      }),
    ]);

    if (!innings) return null;

    const topBatter = batters[0];
    const topBowler = bowlers[0];

    const fallbackHighlights = [
      topBatter
        ? `Highest score: ${topBatter.name} made ${topBatter.runs} (${topBatter.balls}b, ${topBatter.fours}x4, ${topBatter.sixes}x6).`
        : `${innings.battingTeam} finished at ${innings.runs}/${innings.wickets} in ${formatOvers(innings.legalBalls)} overs.`,
      topBowler && topBowler.wickets > 0
        ? `Best bowler: ${topBowler.name} took ${topBowler.wickets}/${topBowler.runsConceded} in ${formatOvers(topBowler.legalBalls)} overs (Econ ${calcEconomy(topBowler.runsConceded, topBowler.legalBalls)}).`
        : `Bowling effort: ${innings.bowlingTeam} conceded ${innings.runs} runs (${innings.extras} extras).`,
      `Highest partnership: ${innings.highestPartnership} runs as ${innings.battingTeam} posted ${innings.runs}/${innings.wickets}.`,
    ];

    let highlights = fallbackHighlights;

    if (isGeminiConfigured()) {
      const prompt = [
        'Write exactly 3 concise one-line cricket innings highlights using ONLY these verified stats.',
        'Return a JSON array of 3 strings.',
        JSON.stringify({
          battingTeam: innings.battingTeam,
          bowlingTeam: innings.bowlingTeam,
          score: `${innings.runs}/${innings.wickets}`,
          overs: formatOvers(innings.legalBalls),
          highestPartnership: innings.highestPartnership,
          topBatter: topBatter ? { name: topBatter.name, runs: topBatter.runs, balls: topBatter.balls } : null,
          topBowler: topBowler
            ? { name: topBowler.name, wickets: topBowler.wickets, runs: topBowler.runsConceded, overs: formatOvers(topBowler.legalBalls) }
            : null,
        }),
      ].join('\n');

      const raw = await generateWithTimeout(
        prompt,
        { generationConfig: { temperature: 0.2, maxOutputTokens: 160, responseMimeType: 'application/json' } },
        6000
      );

      if (raw) {
        try {
          const parsed = JSON.parse(raw.replace(/```json|```/g, '').trim());
          if (Array.isArray(parsed) && parsed.length === 3) {
            highlights = parsed.map((h) => String(h).trim()).slice(0, 3);
          }
        } catch {
          // Keep verified fallback
        }
      }
    }

    await prisma.innings.update({
      where: { id: innings.id },
      data: { summaryHighlights: highlights },
    });

    return highlights;
  } catch (err) {
    logger.warn('Failed to generate innings summary', { matchId, cycle, inningsNumber, error: err.message });
    return null;
  }
};

module.exports = { generateInningsSummary };
