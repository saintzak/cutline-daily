import { describe, expect, it } from 'vitest';
import { generateDailyPuzzle, generateMasterCut, shiftDayKey } from './daily';
import { cutLineTearsSeal, evaluateCut } from './geometry';

describe('Master Cut bonus sheet', () => {
  it('is deterministic and never reuses a shape from that day', () => {
    const a = generateMasterCut('2026-12-01');
    const b = generateMasterCut('2026-12-01');
    expect(a).toEqual(b);
    const used = generateDailyPuzzle('2026-12-01').cuts.map((c) => c.shapeId);
    expect(used).not.toContain(a.shapeId);
  });

  it('is solvable above 99.4% without touching the seal for 365 days', () => {
    for (let i = 0; i < 365; i++) {
      const dayKey = shiftDayKey('2026-12-01', i);
      const ch = generateMasterCut(dayKey);
      expect(ch.seal).not.toBeNull();
      expect(ch.targetSmallRatio).toBeLessThanOrEqual(0.33);
      const ev = evaluateCut(ch, ch.optimalCut);
      expect(ev.valid).toBe(true);
      expect(ev.sealTorn).toBe(false);
      expect(ev.finalAccuracy).toBeGreaterThanOrEqual(99.4);
      expect(cutLineTearsSeal(ch.optimalCut, ch.seal!)).toBe(false);
    }
  }, 60000);
});
