import type {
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

/**
 * Generates a spoiler-free Markdown scorecard for posting directly as a Reddit comment.
 * Reveals accuracy bars, grade, and cutting style without spoiling the exact optimal angle.
 */
export function buildSpoilerFreeComment(
  puzzle: DailyPuzzle,
  run: DailyRunSummary,
  streak: number,
  stats: SubredditDailyStats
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

  return [
    `✂️ **CUTLINE #${issueStr}** — **${run.averageAccuracy.toFixed(1)}%** (${run.rankTitle}${rankLine})`,
    '',
    ...cutLines.map((line) => `> ${line}`),
    '',
    `⏱️ ${(run.durationMs / 1000).toFixed(1)}s${streakStr}`,
  ].join('\n');
}
