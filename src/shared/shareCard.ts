import { crowdShare, LONE_BLADE_MIN_SAMPLE, loneBladeIndices, tribeAdjective } from './insights';
import type {
  CutCloudSummary,
  DailyPuzzle,
  DailyRunSummary,
  FlairTier,
  SubredditDailyStats,
} from './types';

export const FLAIR_TIERS: FlairTier[] = [
  {
    id: 'master-surgeon',
    label: 'Cutline · 98%+ Surgeon',
    backgroundColor: '#1E4D3B',
    textColor: 'light',
    requirement: 'Score 98.0%+ daily average',
  },
  {
    id: 'streak-7',
    label: 'Cutline · 7d Blade Master',
    backgroundColor: '#2E5FA8',
    textColor: 'light',
    requirement: 'Reach a 7-day streak',
  },
  {
    id: 'streak-3',
    label: 'Cutline · 3d Razor Streak',
    backgroundColor: '#C87F1E',
    textColor: 'dark',
    requirement: 'Reach a 3-day streak',
  },
  {
    id: 'apprentice',
    label: 'Cutline · Daily Cutter',
    backgroundColor: '#37473F',
    textColor: 'light',
    requirement: 'Complete your first daily sheet',
  },
];

export function computeEligibleFlair(bestAverage: number, bestStreak: number): FlairTier {
  if (bestAverage >= 98.0) return FLAIR_TIERS[0]!;
  if (bestStreak >= 7) return FLAIR_TIERS[1]!;
  if (bestStreak >= 3) return FLAIR_TIERS[2]!;
  return FLAIR_TIERS[3]!;
}

function accuracyBar(accuracy: number, sealTorn: boolean): string {
  if (sealTorn) {
    return '🟥🟥🟨⬜⬜';
  }
  if (accuracy >= 98.5) return '🟩🟩🟩🟩🟩';
  if (accuracy >= 95.0) return '🟩🟩🟩🟩🟨';
  if (accuracy >= 90.0) return '🟩🟩🟩🟨⬜';
  if (accuracy >= 80.0) return '🟩🟩🟨⬜⬜';
  return '🟩🟨⬜⬜⬜';
}

function tribeLabel(tribe: 'horizontal' | 'vertical' | 'diagonal'): string {
  if (tribe === 'horizontal') return 'Horizontal';
  if (tribe === 'vertical') return 'Vertical';
  return 'Diagonal';
}

/** One square per sheet, Wordle style: scannable in a comment thread. */
function sheetSquare(accuracy: number, sealTorn: boolean): string {
  if (sealTorn) return '🟥';
  if (accuracy >= 98) return '🟩';
  if (accuracy >= 90) return '🟨';
  return '🟧';
}

/**
 * Last lines of the card: a Lone Blade brag when earned, otherwise the cut that went
 * against the crowd the most, phrased as a question so replies have something to answer.
 * Needs the sub's Cut Cloud; without it the card ends on a plain challenge.
 */
function buildDebateFooter(
  run: DailyRunSummary,
  clouds: ArrayLike<CutCloudSummary | null> | undefined,
  ownCounted: boolean,
  subredditName: string
): string[] {
  const beat = `Same three sheets for everyone today. Can you beat ${run.averageAccuracy.toFixed(1)}%?`;
  if (!clouds) return [beat];

  const blades = loneBladeIndices(run, clouds, ownCounted);
  let best: { idx: number; percent: number } | null = null;
  run.cuts.forEach((cut, idx) => {
    const share = crowdShare(clouds[idx] ?? null, cut.tribe, ownCounted);
    if (share.total < LONE_BLADE_MIN_SAMPLE) return;
    if (!best || share.percent < best.percent) best = { idx, percent: share.percent };
  });
  const pick = best as { idx: number; percent: number } | null;
  if (!pick) return [beat];

  const cut = run.cuts[pick.idx]!;
  const where = `Cut ${pick.idx + 1}`;
  if (blades.includes(pick.idx)) {
    return [
      `🗡️ **Lone Blade** on ${where}: only ${pick.percent}% of r/${subredditName} cut ${tribeAdjective(cut.tribe)}.`,
      `Which way did you cut Sheet ${pick.idx + 1}? ${beat}`,
    ];
  }
  return [
    `${where}: ${pick.percent}% of r/${subredditName} cut ${tribeAdjective(cut.tribe)} like this.`,
    `Which way did you cut Sheet ${pick.idx + 1}? ${beat}`,
  ];
}

/**
 * Generates a spoiler-free Markdown scorecard for posting directly as a Reddit comment.
 * Reveals accuracy bars, grade, and cutting style without spoiling the exact optimal angle.
 * `clouds` is the day's Cut Cloud per sheet; `ownCounted` says whether the run is already in it.
 */
export function buildSpoilerFreeComment(
  puzzle: DailyPuzzle,
  run: DailyRunSummary,
  streak: number,
  stats: SubredditDailyStats,
  clouds?: ArrayLike<CutCloudSummary | null>,
  ownCounted = true
): string {
  const issueStr = String(puzzle.issueNumber).padStart(3, '0');
  const rankLine =
    stats.userRankToday && stats.playersToday > 1
      ? ` · #${stats.userRankToday} in r/${stats.subredditName}`
      : '';

  const cutLines = run.cuts.map((cut, idx) => {
    const ch = puzzle.cuts[idx]!;
    const sPct = Math.round(ch.targetSmallRatio * 100);
    const lPct = 100 - sPct;
    const tag = ch.seal ? `${sPct}/${lPct} Seal` : `${sPct}/${lPct}`;
    const bar = accuracyBar(cut.finalAccuracy, cut.sealTorn);
    const note = cut.sealTorn
      ? 'Seal Torn!'
      : cut.grade === 'PERFECT'
        ? 'Perfect!'
        : cut.grade === 'RAZOR'
          ? 'Razor!'
          : `${tribeLabel(cut.tribe)} cut`;
    return `Cut ${idx + 1} [${tag}]: ${bar} **${cut.finalAccuracy.toFixed(1)}%** (${note})`;
  });

  const streakStr = streak > 1 ? ` · 🔥 ${streak}-Day Streak` : '';

  const squares = run.cuts.map((c) => sheetSquare(c.finalAccuracy, c.sealTorn)).join('');
  const footer = buildDebateFooter(run, clouds, ownCounted, stats.subredditName);

  return [
    `✂️ **CUTLINE #${issueStr}** — **${run.averageAccuracy.toFixed(1)}%** (${run.rankTitle}${rankLine})`,
    squares,
    '',
    ...cutLines.map((line) => `> ${line}`),
    '',
    `⏱️ ${(run.durationMs / 1000).toFixed(1)}s${streakStr}`,
    '',
    ...footer,
  ].join('\n');
}
