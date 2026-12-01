import { describe, expect, it } from 'vitest';
import {
  buildDebateLine,
  buildStreakLine,
  crowdShare,
  formatCountdown,
  isLoneBlade,
  msUntilNextSheet,
  nextStreakMilestone,
} from './insights';
import type { CutCloudSummary } from './types';

function cloud(h: number, v: number, d: number): CutCloudSummary {
  return { totalCuts: h + v + d, buckets: [], tribes: { horizontal: h, vertical: v, diagonal: d } };
}

describe('crowdShare', () => {
  it('adds the viewer virtually when not yet counted', () => {
    const s = crowdShare(cloud(9, 0, 0), 'diagonal', false);
    expect(s.total).toBe(10);
    expect(s.percent).toBe(10);
  });

  it('does not double count once the run is saved', () => {
    const s = crowdShare(cloud(9, 0, 1), 'diagonal', true);
    expect(s.total).toBe(10);
    expect(s.percent).toBe(10);
  });

  it('flags tiny samples', () => {
    expect(crowdShare(cloud(1, 1, 0), 'vertical', false).tooSmall).toBe(true);
    expect(crowdShare(null, 'vertical', false).tooSmall).toBe(true);
  });
});

describe('isLoneBlade', () => {
  const good = { tribe: 'diagonal' as const, finalAccuracy: 97, sealTorn: false };

  it('rewards an accurate cut few others made', () => {
    expect(isLoneBlade(good, cloud(14, 4, 2), true)).toBe(true);
  });

  it('needs accuracy', () => {
    expect(isLoneBlade({ ...good, finalAccuracy: 90 }, cloud(14, 4, 2), true)).toBe(false);
  });

  it('rejects a torn seal', () => {
    expect(isLoneBlade({ ...good, sealTorn: true }, cloud(14, 4, 2), true)).toBe(false);
  });

  it('rejects a popular style', () => {
    expect(isLoneBlade(good, cloud(4, 4, 12), true)).toBe(false);
  });

  it('rejects a sample that is too small', () => {
    expect(isLoneBlade(good, cloud(3, 1, 0), false)).toBe(false);
  });
});

describe('buildDebateLine', () => {
  it('says the viewer is early on an empty cloud', () => {
    expect(buildDebateLine('vertical', cloud(0, 0, 0), 'cutline', false)).toContain('Early cut');
  });

  it('names the crowd favourite when the viewer differs', () => {
    const line = buildDebateLine('vertical', cloud(9, 6, 6), 'cutline', false);
    expect(line).toContain('You cut vertical');
    expect(line).toContain('crowd went horizontal');
  });

  it('says so when the viewer is with the crowd', () => {
    expect(buildDebateLine('diagonal', cloud(5, 3, 6), 'cutline', false)).toContain(
      'with the crowd'
    );
  });

  it('calls out a rare angle', () => {
    expect(buildDebateLine('diagonal', cloud(14, 4, 1), 'cutline', false)).toContain('Rare angle');
  });
});

describe('streak helpers', () => {
  it('finds the next milestone', () => {
    expect(nextStreakMilestone(0)).toEqual({ target: 3, daysLeft: 3, reward: 'Razor Streak flair' });
    expect(nextStreakMilestone(3)?.target).toBe(7);
    expect(nextStreakMilestone(7)?.reward).toBeNull();
    expect(nextStreakMilestone(30)).toBeNull();
  });

  it('hides the streak line for guests', () => {
    expect(buildStreakLine(4, false, false)).toBeNull();
  });

  it('tells a lapsed player how to start over', () => {
    expect(buildStreakLine(0, false, true)).toContain('start a streak');
  });

  it('mentions the reward and singular day', () => {
    expect(buildStreakLine(6, true, true)).toBe(
      '6-day streak. 1 more day to unlock Blade Master flair.'
    );
  });

  it('counts down to 00:00 UTC', () => {
    const now = new Date(Date.UTC(2026, 11, 1, 18, 30, 0));
    expect(formatCountdown(msUntilNextSheet(now))).toBe('5h 30m');
    expect(formatCountdown(30_000)).toBe('1m');
  });
});
