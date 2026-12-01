import type {
  CutCloudSummary,
  CutTribe,
  DailyRunSummary,
  SubmittedCutRecord,
} from './types';

/** A cut counts as a "Lone Blade" when at most this share of the sub cut the same way. */
export const LONE_BLADE_MAX_SHARE = 0.25;
/** Minimum accuracy for a Lone Blade: being different only counts when you were also good. */
export const LONE_BLADE_MIN_ACCURACY = 95;
/** Need at least this many cuts in the cloud for a share to mean anything. */
export const LONE_BLADE_MIN_SAMPLE = 6;

export const TRIBE_NAMES: Record<CutTribe, string> = {
  horizontal: 'horizontal',
  vertical: 'vertical',
  diagonal: 'diagonal',
};

export interface CrowdShare {
  /** Whole percent of cutters in the sub who cut this way (own cut included). */
  percent: number;
  /** Cutters counted, own cut included. */
  total: number;
  /** True when the sample is too small to call anyone a minority. */
  tooSmall: boolean;
}

/**
 * Share of the subreddit that cut the same way as `tribe`.
 * `ownCounted` says whether the viewer's own cut is already inside `cloud`
 * (true once the run is saved). When false the cut is added virtually.
 */
export function crowdShare(
  cloud: CutCloudSummary | null,
  tribe: CutTribe,
  ownCounted: boolean
): CrowdShare {
  const base = cloud?.totalCuts ?? 0;
  const same = cloud?.tribes[tribe] ?? 0;
  const total = ownCounted ? Math.max(1, base) : base + 1;
  const count = ownCounted ? Math.max(1, same) : same + 1;
  return {
    percent: Math.max(1, Math.min(100, Math.round((count / total) * 100))),
    total,
    tooSmall: total < LONE_BLADE_MIN_SAMPLE,
  };
}

export function isLoneBlade(
  cut: Pick<SubmittedCutRecord, 'tribe' | 'finalAccuracy' | 'sealTorn'>,
  cloud: CutCloudSummary | null,
  ownCounted: boolean
): boolean {
  if (cut.sealTorn || cut.finalAccuracy < LONE_BLADE_MIN_ACCURACY) return false;
  const share = crowdShare(cloud, cut.tribe, ownCounted);
  if (share.tooSmall) return false;
  return share.percent / 100 <= LONE_BLADE_MAX_SHARE;
}

/** Indices (0..2) of the cuts in a run that earned a Lone Blade. */
export function loneBladeIndices(
  run: DailyRunSummary,
  clouds: ArrayLike<CutCloudSummary | null>,
  ownCounted: boolean
): number[] {
  const out: number[] = [];
  run.cuts.forEach((cut, idx) => {
    if (isLoneBlade(cut, clouds[idx] ?? null, ownCounted)) out.push(idx);
  });
  return out;
}

export function tribeAdjective(tribe: CutTribe): string {
  return TRIBE_NAMES[tribe];
}

/**
 * One line shown right after a cut: where the viewer sits relative to the sub.
 * Written to start a conversation, not just report a number.
 */
export function buildDebateLine(
  tribe: CutTribe,
  cloud: CutCloudSummary | null,
  subredditName: string,
  ownCounted: boolean
): string {
  const share = crowdShare(cloud, tribe, ownCounted);
  if (share.tooSmall) {
    return `Early cut in r/${subredditName}. Share it to grow today's Cut Cloud.`;
  }
  const mine = tribeAdjective(tribe);
  if (share.percent <= LONE_BLADE_MAX_SHARE * 100) {
    return `Only ${share.percent}% of r/${subredditName} cut ${mine}. Rare angle.`;
  }
  const entries = (['horizontal', 'vertical', 'diagonal'] as const)
    .map((t) => ({ t, n: cloud?.tribes[t] ?? 0 }))
    .sort((a, b) => b.n - a.n);
  const top = entries[0]!;
  if (top.t === tribe) {
    return `${share.percent}% of r/${subredditName} cut ${mine} too. You're with the crowd.`;
  }
  const topPct = crowdShare(cloud, top.t, false).percent;
  return `You cut ${mine} (${share.percent}%). The crowd went ${tribeAdjective(top.t)} (${topPct}%).`;
}

export interface StreakMilestone {
  /** Days the streak needs to reach. */
  target: number;
  daysLeft: number;
  /** What it unlocks, when something real is attached to it. */
  reward: string | null;
}

const MILESTONES: Array<{ target: number; reward: string | null }> = [
  { target: 3, reward: 'Razor Streak flair' },
  { target: 7, reward: 'Blade Master flair' },
  { target: 14, reward: null },
  { target: 30, reward: null },
];

/** Next streak goal after `streak` days, or null past the last milestone. */
export function nextStreakMilestone(streak: number): StreakMilestone | null {
  const next = MILESTONES.find((m) => m.target > streak);
  if (!next) return null;
  return { target: next.target, daysLeft: next.target - streak, reward: next.reward };
}

/** Milliseconds until the next 00:00 UTC, when the next sheet drops. */
export function msUntilNextSheet(now: Date = new Date()): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(0, next - now.getTime());
}

export function formatCountdown(ms: number): string {
  const totalMin = Math.max(0, Math.ceil(ms / 60_000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

/** Splash line: streak status plus the next goal, with plain wording. */
export function buildStreakLine(
  streak: number,
  playedToday: boolean,
  isLoggedIn: boolean
): string | null {
  if (!isLoggedIn) return null;
  if (streak <= 0) return 'Finish today to start a streak.';
  const goal = nextStreakMilestone(streak);
  const head = `${streak}-day streak`;
  if (!goal) return `${head}. Best run yet, keep it alive.`;
  const dayWord = goal.daysLeft === 1 ? 'day' : 'days';
  const tail = goal.reward
    ? `${goal.daysLeft} more ${dayWord} to unlock ${goal.reward}.`
    : `${goal.daysLeft} more ${dayWord} to reach ${goal.target}.`;
  return playedToday ? `${head}. ${tail}` : `${head}. Play today to keep it. ${tail}`;
}
