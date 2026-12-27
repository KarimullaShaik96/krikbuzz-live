const { generateWithTimeout, isGeminiConfigured } = require('./geminiClient');

const pick = (arr, seed) => arr[Math.abs(seed) % arr.length];

const buildFallbackCommentary = (ball) => {
  const { batterName, bowlerName, runs, batterRuns, extraType, wicket, wicketType, seq, over, ball: ballNum } = ball;
  const label = `${over - 1}.${ballNum}`;

  if (wicket) {
    const type = wicketType || 'out';
    const templates = [
      `WICKET! ${bowlerName} strikes! ${ball.dismissedBatter || batterName} is ${type} at ${label}.`,
      `Massive breakthrough for the bowling side! ${ball.dismissedBatter || batterName} dismissed (${type}) off ${bowlerName}.`,
      `Gone! ${bowlerName} celebrates as ${ball.dismissedBatter || batterName} walks back (${type}).`,
    ];
    return pick(templates, seq);
  }

  if (extraType === 'wide') {
    return pick([
      `Wide ball from ${bowlerName}. ${runs} extra run${runs === 1 ? '' : 's'} added to the total.`,
      `Drifting down the leg side, umpire signals wide. Extra run conceded by ${bowlerName}.`,
    ], seq);
  }

  if (extraType === 'no_ball') {
    if (batterRuns >= 4) {
      return `No-ball! And ${batterName} punishes it for ${batterRuns} off ${bowlerName}! ${runs} runs total.`;
    }
    return `No-ball called against ${bowlerName}. ${runs} run${runs === 1 ? '' : 's'} added and a free hit is on the cards.`;
  }

  if (extraType === 'bye' || extraType === 'leg_bye') {
    const kind = extraType === 'bye' ? 'bye' : 'leg bye';
    return `${runs} ${kind}${runs === 1 ? '' : 's'} sneaked past as ${batterName} and partner rotate the strike.`;
  }

  if (batterRuns === 6) {
    return pick([
      `SIX! ${batterName} launches ${bowlerName} deep into the stands! Massive hit.`,
      `OUT OF THE PARK! Clean strike from ${batterName} off ${bowlerName} for a towering six!`,
      `Maximum! ${batterName} sends that sailing over the boundary rope off ${bowlerName}.`,
    ], seq);
  }

  if (batterRuns === 4) {
    return pick([
      `FOUR! Crisp shot from ${batterName}, racing across the turf off ${bowlerName}.`,
      `Boundary! ${batterName} finds the gap beautifully against ${bowlerName}.`,
      `Cracking stroke! ${bowlerName} punished for four by ${batterName}.`,
    ], seq);
  }

  if (batterRuns === 3) {
    return `Superb running between the wickets! ${batterName} pushes ${bowlerName} into the deep for three.`;
  }

  if (batterRuns === 2) {
    return `${batterName} works ${bowlerName} into the gap and hurries back for a sharp couple.`;
  }

  if (batterRuns === 1) {
    return pick([
      `Tidy single by ${batterName} off ${bowlerName}, rotating the strike smartly.`,
      `${batterName} taps it into space and crosses over for one run.`,
    ], seq);
  }

  return pick([
    `Dot ball! Tight line and length from ${bowlerName} to ${batterName}.`,
    `No run. ${batterName} defends solidly against a disciplined delivery from ${bowlerName}.`,
    `Beaten! ${bowlerName} keeps the pressure on ${batterName} with a dot.`,
  ], seq);
};

/**
 * Generates concise 1-line cricket commentary grounded strictly in verified ball data.
 * Never throws and never delays score broadcasting.
 */
const generateBallCommentary = async (ball) => {
  if (!isGeminiConfigured()) {
    return {
      text: buildFallbackCommentary(ball),
      source: 'fallback',
    };
  }

  const prompt = [
    'You are a crisp T20 cricket commentator. Write exactly ONE exciting sentence (max 24 words) describing ONLY the delivery below.',
    'Do NOT invent fielders, stadium crowd numbers, speeds, or events not explicitly listed.',
    `Ball facts (JSON): ${JSON.stringify({
      over: ball.oversDisplay,
      innings: ball.innings,
      batter: ball.batterName,
      bowler: ball.bowlerName,
      totalRuns: ball.runs,
      batterRuns: ball.batterRuns,
      extraType: ball.extraType,
      extraRuns: ball.extraRuns,
      wicket: ball.wicket,
      wicketType: ball.wicketType,
      dismissedBatter: ball.dismissedBatter,
      scoreAfter: `${ball.totalRuns}/${ball.totalWickets}`,
    })}`,
  ].join('\n');

  const aiText = await generateWithTimeout(prompt, {
    generationConfig: { temperature: 0.7, maxOutputTokens: 60 },
  }, 6000);

  if (aiText && aiText.length > 5 && aiText.length <= 240) {
    const cleaned = aiText.replace(/^["']|["']$/g, '').replace(/\s+/g, ' ').trim();
    return { text: cleaned, source: 'gemini' };
  }

  return {
    text: buildFallbackCommentary(ball),
    source: 'fallback',
  };
};

module.exports = {
  generateBallCommentary,
  buildFallbackCommentary,
};
