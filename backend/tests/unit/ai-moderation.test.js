import { describe, it, expect } from 'vitest';
import { runDeterministicModeration } from '../../src/ai/aiModerationService.js';
import { detectUnsupportedTopic, answerDeterministically } from '../../src/ai/askMatchService.js';
import { buildFallbackCommentary } from '../../src/ai/aiCommentaryService.js';

describe('AI Moderation Service (fail-safe rules)', () => {
  it('allows friendly cricket banter', () => {
    expect(runDeterministicModeration('What a brilliant cover drive by Kohli!')).toEqual({
      allowed: true,
      reason: null,
    });
    expect(runDeterministicModeration('Come on Australia, great comeback over!')).toEqual({
      allowed: true,
      reason: null,
    });
  });

  it('blocks abusive language, slurs, threats, and spam', () => {
    expect(runDeterministicModeration('You are a total idiot')).toMatchObject({ allowed: false });
    expect(runDeterministicModeration('This fucking umpire is blind')).toMatchObject({ allowed: false });
    expect(runDeterministicModeration('free crypto click here now')).toMatchObject({ allowed: false });
    expect(runDeterministicModeration('')).toMatchObject({ allowed: false });
  });
});

describe('Ask the Match AI — Guardrails & Grounded Answers', () => {
  const sampleCtx = {
    match: {
      id: 'demo',
      title: 'India vs Australia',
      venue: 'Melbourne Cricket Ground',
      status: 'live',
      target: 185,
      result: null,
    },
    currentScore: {
      battingTeam: 'India',
      bowlingTeam: 'Australia',
      runs: 120,
      wickets: 3,
      overs: '14.2',
      runRate: 8.37,
      requiredRunRate: 11.47,
      extras: 7,
      partnershipRuns: 48,
      partnershipBalls: 30,
      highestPartnership: 52,
    },
    currentBatters: [
      { name: 'Virat Kohli', runs: 54, balls: 34, isOnStrike: true },
      { name: 'Hardik Pandya', runs: 22, balls: 15, isOnStrike: false },
    ],
    currentBowler: {
      name: 'Pat Cummins',
      overs: '3.2',
      maidens: 0,
      runsConceded: 28,
      wickets: 1,
      economy: 8.4,
    },
    topScorer: { name: 'Virat Kohli', runs: 54, balls: 34, fours: 5, sixes: 2, strikeRate: 158.82 },
    topBowler: { name: 'Mitchell Starc', wickets: 2, runsConceded: 30, overs: '3.0', economy: 10 },
    highestPartnership: 52,
    previousOver: { over: 14, runs: 11, wickets: 0 },
    totalFours: 12,
    totalSixes: 5,
  };

  it('refuses unsupported questions like weather, toss, and ticket prices', () => {
    expect(detectUnsupportedTopic('What is the weather in Melbourne right now?')).toBe('weather');
    expect(detectUnsupportedTopic('Who won the toss?')).toBe('toss');
    expect(detectUnsupportedTopic('How much are match tickets?')).toBe('ticket or broadcast');
    expect(detectUnsupportedTopic('Who will win this match?')).toBe('future prediction');
    expect(detectUnsupportedTopic('Who is the top scorer?')).toBeNull();
  });

  it('answers statistical questions strictly from verified context', () => {
    expect(answerDeterministically('Who is the top scorer?', sampleCtx)).toContain('Virat Kohli');
    expect(answerDeterministically('Who is the top scorer?', sampleCtx)).toContain('54 runs');
    expect(answerDeterministically('What is the current score?', sampleCtx)).toContain('120/3');
    expect(answerDeterministically('How many wickets have fallen?', sampleCtx)).toContain('3 wickets');
    expect(answerDeterministically('What is the current run rate?', sampleCtx)).toContain('8.37');
    expect(answerDeterministically('Who is bowling?', sampleCtx)).toContain('Pat Cummins');
    expect(answerDeterministically('How many runs in the previous over?', sampleCtx)).toContain('11 runs');
    expect(answerDeterministically('What is the highest partnership?', sampleCtx)).toContain('52');
  });
});

describe('AI Commentary Fallback', () => {
  it('generates grounded fallback commentary without throwing', () => {
    const line = buildFallbackCommentary({
      batterName: 'Rohit Sharma',
      bowlerName: 'Mitchell Starc',
      runs: 6,
      batterRuns: 6,
      extraType: 'none',
      wicket: false,
      seq: 12,
      over: 2,
      ball: 3,
    });
    expect(line).toContain('Rohit Sharma');
    expect(line).toContain('Mitchell Starc');
    expect(line.toLowerCase()).toContain('six');
  });
});
