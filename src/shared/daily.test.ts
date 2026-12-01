import { describe, expect, it } from 'vitest';
import { generateDailyPuzzle, shiftDayKey } from './daily';
import {
  cutLineTearsSeal,
  evaluateCut,
  polygonArea,
  splitSimplePolygonByLine,
} from './geometry';
import { buildSpoilerFreeComment, computeEligibleFlair } from './shareCard';
import type { Polygon } from './types';

describe('CUTLINE geometry engine', () => {
  it('splits a convex square cleanly into exact 50/50 halves', () => {
    const square: Polygon = [
      { x: 200, y: 200 },
      { x: 800, y: 200 },
      { x: 800, y: 800 },
      { x: 200, y: 800 },
    ];
    const { posPieces, negPieces } = splitSimplePolygonByLine(square, {
      x1: 100,
      y1: 500,
      x2: 900,
      y2: 500,
    });
    expect(posPieces).toHaveLength(1);
    expect(negPieces).toHaveLength(1);
    expect(polygonArea(posPieces[0]!)).toBeCloseTo(180000, 1);
    expect(polygonArea(negPieces[0]!)).toBeCloseTo(180000, 1);
  });

  it('splits a concave U-shape into 2 distinct prongs + 1 bridge-free base', () => {
    const uShape: Polygon = [
      { x: 200, y: 200 },
      { x: 350, y: 200 },
      { x: 350, y: 550 },
      { x: 650, y: 550 },
      { x: 650, y: 200 },
      { x: 800, y: 200 },
      { x: 800, y: 800 },
      { x: 200, y: 800 },
    ];
    const origArea = polygonArea(uShape);
    const { posPieces, negPieces } = splitSimplePolygonByLine(uShape, {
      x1: 100,
      y1: 400,
      x2: 900,
      y2: 400,
    });

    const totalSplitArea =
      posPieces.reduce((s, p) => s + polygonArea(p), 0) +
      negPieces.reduce((s, p) => s + polygonArea(p), 0);

    expect(totalSplitArea).toBeCloseTo(origArea, 1);
    // One side has 2 separate prongs, the other side has 1 connected U-base
    expect([posPieces.length, negPieces.length].sort()).toEqual([1, 2]);
  });

  it('rejects accidental short taps and off-paper misses', () => {
    const puzzle = generateDailyPuzzle('2026-11-27');
    const shortEval = evaluateCut(puzzle.cuts[0], { x1: 500, y1: 500, x2: 510, y2: 505 });
    expect(shortEval.valid).toBe(false);
    expect(shortEval.invalidReason).toBe('too-short');

    const missEval = evaluateCut(puzzle.cuts[0], { x1: 10, y1: 10, x2: 990, y2: 20 });
    expect(missEval.valid).toBe(false);
  });
});

describe('CUTLINE 365-day deterministic puzzle soak test', () => {
  it('generates 365 consecutive days where EVERY optimal cut solves >= 99.4% and avoids wax seals', () => {
    const startDay = '2026-11-11';
    for (let offset = 0; offset < 365; offset++) {
      const dayKey = shiftDayKey(startDay, offset);
      const puzzle = generateDailyPuzzle(dayKey);

      // Distinct shapes per day
      const shapeIds = new Set(puzzle.cuts.map((c) => c.shapeId));
      expect(shapeIds.size).toBe(3);

      for (const challenge of puzzle.cuts) {
        expect(challenge.area).toBeGreaterThan(40000);
        const evalOpt = evaluateCut(challenge, challenge.optimalCut);
        expect(evalOpt.valid).toBe(true);
        expect(evalOpt.sealTorn).toBe(false);
        expect(evalOpt.finalAccuracy).toBeGreaterThanOrEqual(99.4);

        if (challenge.seal) {
          expect(cutLineTearsSeal(challenge.optimalCut, challenge.seal)).toBe(false);
        }

        // Exact area conservation check
        const conserved = evalOpt.posArea + evalOpt.negArea;
        expect(Math.abs(conserved - challenge.area)).toBeLessThan(2);
      }
    }
  }, 30000);

  it('produces identical daily puzzles deterministically across repeated calls', () => {
    const a = generateDailyPuzzle('2026-12-01');
    const b = generateDailyPuzzle('2026-12-01');
    expect(a).toEqual(b);
  });

  it('formats spoiler-free Reddit comment and computes flair tiers cleanly', () => {
    const puzzle = generateDailyPuzzle('2026-11-27');
    const evals = puzzle.cuts.map((c) => evaluateCut(c, c.optimalCut));
    const run = {
      dayKey: puzzle.dayKey,
      issueNumber: puzzle.issueNumber,
      averageAccuracy: 99.7,
      rankTitle: 'Master Surgeon',
      durationMs: 28400,
      completedAt: '2026-11-27T12:00:00.000Z',
      cuts: evals.map((ev, idx) => ({
        cutIndex: idx as 0 | 1 | 2,
        line: puzzle.cuts[idx]!.optimalCut,
        smallPercent: ev.smallPercent,
        largePercent: ev.largePercent,
        finalAccuracy: ev.finalAccuracy,
        sealTorn: ev.sealTorn,
        grade: ev.grade,
        tribe: ev.tribe,
        bucketKey: ev.bucketKey,
      })) as [
        {
          cutIndex: 0;
          line: (typeof puzzle.cuts)[0]['optimalCut'];
          smallPercent: number;
          largePercent: number;
          finalAccuracy: number;
          sealTorn: boolean;
          grade: typeof evals[0]['grade'];
          tribe: typeof evals[0]['tribe'];
          bucketKey: string;
        },
        {
          cutIndex: 1;
          line: (typeof puzzle.cuts)[1]['optimalCut'];
          smallPercent: number;
          largePercent: number;
          finalAccuracy: number;
          sealTorn: boolean;
          grade: typeof evals[1]['grade'];
          tribe: typeof evals[1]['tribe'];
          bucketKey: string;
        },
        {
          cutIndex: 2;
          line: (typeof puzzle.cuts)[2]['optimalCut'];
          smallPercent: number;
          largePercent: number;
          finalAccuracy: number;
          sealTorn: boolean;
          grade: typeof evals[2]['grade'];
          tribe: typeof evals[2]['tribe'];
          bucketKey: string;
        },
      ],
    };

    const md = buildSpoilerFreeComment(puzzle, run, 4, {
      subredditName: 'cutline_test',
      playersToday: 12,
      averageScoreToday: 94.2,
      userRankToday: 1,
      percentileBetterThan: 92,
    });
    expect(md).toContain('CUTLINE #017');
    expect(md).toContain('99.7%');
    expect(md).toContain('4-Day Streak');
    expect(computeEligibleFlair(99.7, 1).id).toBe('master-surgeon');
    expect(computeEligibleFlair(92.0, 3).id).toBe('streak-3');
  });
});
