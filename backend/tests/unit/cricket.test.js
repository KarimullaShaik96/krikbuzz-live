import { describe, it, expect } from 'vitest';
import {
  scorePrediction,
  formatOvers,
  calcRunRate,
  calcRequiredRunRate,
  calcStrikeRate,
  calcEconomy,
  getActiveOverFromLegalBalls,
  getBucketForRuns,
} from '../../src/utils/cricket.js';
import { generateRandomDelivery } from '../../src/simulator/cricketEngine.js';

describe('Cricket calculation utilities', () => {
  it('formats overs correctly from legal ball counts', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(1)).toBe('0.1');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(17)).toBe('2.5');
    expect(formatOvers(120)).toBe('20.0');
  });

  it('computes active 1-indexed over from legal balls', () => {
    expect(getActiveOverFromLegalBalls(0)).toBe(1);
    expect(getActiveOverFromLegalBalls(5)).toBe(1);
    expect(getActiveOverFromLegalBalls(6)).toBe(2);
    expect(getActiveOverFromLegalBalls(102)).toBe(18);
  });

  it('calculates run rate, required run rate, strike rate, and economy', () => {
    expect(calcRunRate(0, 0)).toBe(0);
    expect(calcRunRate(60, 36)).toBe(10);
    expect(calcRunRate(45, 30)).toBe(9);
    expect(calcRequiredRunRate(180, 120, 90, 20)).toBe(12);
    expect(calcRequiredRunRate(150, 150, 90, 20)).toBe(0);
    expect(calcRequiredRunRate(null, 50, 30, 20)).toBeNull();
    expect(calcStrikeRate(50, 25)).toBe(200);
    expect(calcStrikeRate(0, 0)).toBe(0);
    expect(calcEconomy(24, 24)).toBe(6);
  });
});

describe('Prediction bucket scoring', () => {
  it('maps runs into exact buckets', () => {
    expect(getBucketForRuns(0)).toBe('B_0_5');
    expect(getBucketForRuns(5)).toBe('B_0_5');
    expect(getBucketForRuns(6)).toBe('B_6_10');
    expect(getBucketForRuns(10)).toBe('B_6_10');
    expect(getBucketForRuns(11)).toBe('B_11_PLUS');
    expect(getBucketForRuns(24)).toBe('B_11_PLUS');
  });

  it('scores prompt example (actual runs = 8) accurately', () => {
    expect(scorePrediction('B_0_5', 8)).toMatchObject({ points: 3, outcome: 'adjacent', actualBucket: 'B_6_10' });
    expect(scorePrediction('B_6_10', 8)).toMatchObject({ points: 10, outcome: 'exact', actualBucket: 'B_6_10' });
    expect(scorePrediction('B_11_PLUS', 8)).toMatchObject({ points: 3, outcome: 'adjacent', actualBucket: 'B_6_10' });
  });

  it('scores exact, adjacent, and miss (0 pts) across boundaries', () => {
    expect(scorePrediction('B_0_5', 3)).toMatchObject({ points: 10, outcome: 'exact' });
    expect(scorePrediction('B_6_10', 3)).toMatchObject({ points: 3, outcome: 'adjacent' });
    expect(scorePrediction('B_11_PLUS', 3)).toMatchObject({ points: 0, outcome: 'wrong' });
    expect(scorePrediction('B_0_5', 14)).toMatchObject({ points: 0, outcome: 'wrong' });
    expect(scorePrediction('B_6_10', 14)).toMatchObject({ points: 3, outcome: 'adjacent' });
    expect(scorePrediction('B_11_PLUS', 14)).toMatchObject({ points: 10, outcome: 'exact' });
  });
});

describe('Cricket delivery generator', () => {
  it('generates wides and no-balls as illegal deliveries with extras separated', () => {
    const wide = generateRandomDelivery(0.01);
    expect(wide.isLegal).toBe(false);
    expect(wide.extraType).toBe('wide');
    expect(wide.extraRuns).toBeGreaterThanOrEqual(1);
    expect(wide.batterRuns).toBe(0);

    const wideWithWicket = generateRandomDelivery(0.002);
    expect(wideWithWicket.isLegal).toBe(false);
    expect(wideWithWicket.wicket).toBe(true);

    const noBall = generateRandomDelivery(0.04);
    expect(noBall.isLegal).toBe(false);
    expect(noBall.extraType).toBe('no_ball');
    expect(noBall.extraRuns).toBe(1);
  });

  it('generates byes, leg-byes, wickets, boundaries, and sixes', () => {
    const bye = generateRandomDelivery(0.06);
    expect(bye.isLegal).toBe(true);
    expect(bye.extraType).toBe('bye');
    expect(bye.batterRuns).toBe(0);

    const legBye = generateRandomDelivery(0.075);
    expect(legBye.isLegal).toBe(true);
    expect(legBye.extraType).toBe('leg_bye');

    const wicket = generateRandomDelivery(0.10);
    expect(wicket.isLegal).toBe(true);
    expect(wicket.wicket).toBe(true);

    const four = generateRandomDelivery(0.90);
    expect(four.batterRuns).toBe(4);

    const six = generateRandomDelivery(0.99);
    expect(six.batterRuns).toBe(6);
  });
});
