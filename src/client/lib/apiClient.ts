import { generateDailyPuzzle, getRecentArchiveDays, getUtcDayKey } from '../../shared/daily';
import { evaluateCut, rankTitleFromAverage } from '../../shared/geometry';
import { buildSpoilerFreeComment, computeEligibleFlair } from '../../shared/shareCard';
import type {
  ClaimFlairResponse,
  CutCloudSummary,
  CutLine,
  DailyRunSummary,
  InitResponse,
  ShareCommentResponse,
  SubmittedCutRecord,
  SubmitRunRequest,
  SubmitRunResponse,
} from '../../shared/types';

function emptyCloud(): CutCloudSummary {
  return {
    totalCuts: 0,
    buckets: [],
    tribes: { horizontal: 0, vertical: 0, diagonal: 0 },
  };
}

/**
 * Local in-browser fallback state used ONLY when /api/* is unavailable (vite.local.config.ts).
 */
function buildLocalFallbackInit(requestedDayKey?: string): InitResponse {
  const today = getUtcDayKey();
  const dayKey = requestedDayKey ?? today;
  const puzzle = generateDailyPuzzle(dayKey);

  // Sample realistic Cut Cloud buckets around optimal + horizontal/diagonal angles for local preview
  const sampleClouds = puzzle.cuts.map((ch) => {
    const opt = evaluateCut(ch, ch.optimalCut);
    return {
      totalCuts: 18,
      buckets: [
        { angleDeg: Math.round(opt.angleDeg / 5) * 5, offset: Math.round(opt.offsetFromCentroid / 16) * 16, count: 6 },
        { angleDeg: 0, offset: 0, count: 5 },
        { angleDeg: 90, offset: 16, count: 4 },
        { angleDeg: 45, offset: -16, count: 3 },
      ],
      tribes: { horizontal: 5, vertical: 4, diagonal: 9 },
    };
  }) as [CutCloudSummary, CutCloudSummary, CutCloudSummary];

  return {
    puzzle,
    profile: {
      isLoggedIn: true,
      username: 'saintzak',
      snoovatarUrl: null,
      currentStreak: 3,
      bestStreak: 5,
      totalDaysPlayed: 8,
      bestAverage: 98.4,
      claimedFlairId: null,
      eligibleFlair: computeEligibleFlair(98.4, 5),
    },
    subredditStats: {
      subredditName: 'cutline_studio',
      playersToday: 18,
      averageScoreToday: 93.8,
      userRankToday: null,
      percentileBetterThan: null,
    },
    existingRun: null,
    cutClouds: sampleClouds,
    leaderboard: [
      {
        rank: 1,
        username: 'paper_architect',
        averageAccuracy: 98.9,
        rankTitle: 'Master Surgeon',
        streak: 6,
        snoovatarUrl: null,
        isCurrentUser: false,
      },
      {
        rank: 2,
        username: 'olfa_enjoyer',
        averageAccuracy: 97.4,
        rankTitle: 'Razor Sharp',
        streak: 4,
        snoovatarUrl: null,
        isCurrentUser: false,
      },
      {
        rank: 3,
        username: 'steady_blade',
        averageAccuracy: 95.8,
        rankTitle: 'Clean Craft',
        streak: 2,
        snoovatarUrl: null,
        isCurrentUser: false,
      },
    ],
    archiveDays: getRecentArchiveDays(today, 7),
    postId: 't3_local_preview',
  };
}

let cachedLocalFallback: InitResponse | null = null;

export async function fetchInit(dayKey?: string): Promise<InitResponse> {
  const qs = dayKey ? `?day=${encodeURIComponent(dayKey)}` : '';
  try {
    const res = await fetch(`/api/init${qs}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ct = res.headers.get('content-type') ?? '';
    if (!ct.includes('application/json')) throw new Error('Non-JSON response');
    return (await res.json()) as InitResponse;
  } catch {
    cachedLocalFallback = buildLocalFallbackInit(dayKey);
    return cachedLocalFallback;
  }
}

export async function submitDailyRun(payload: SubmitRunRequest): Promise<SubmitRunResponse> {
  try {
    const res = await fetch('/api/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ct = res.headers.get('content-type') ?? '';
    if (!ct.includes('application/json')) throw new Error('Non-JSON response');
    return (await res.json()) as SubmitRunResponse;
  } catch {
    const base = cachedLocalFallback ?? buildLocalFallbackInit(payload.dayKey);
    const puzzle = generateDailyPuzzle(payload.dayKey);
    const records = payload.cuts.map((line: CutLine, idx: number) => {
      const ch = puzzle.cuts[idx]!;
      const ev = evaluateCut(ch, line);
      return {
        cutIndex: idx as 0 | 1 | 2,
        line,
        smallPercent: ev.smallPercent,
        largePercent: ev.largePercent,
        finalAccuracy: ev.finalAccuracy,
        sealTorn: ev.sealTorn,
        grade: ev.grade,
        tribe: ev.tribe,
        bucketKey: ev.bucketKey,
      };
    }) as [SubmittedCutRecord, SubmittedCutRecord, SubmittedCutRecord];

    const avg =
      Math.round(
        ((records[0].finalAccuracy + records[1].finalAccuracy + records[2].finalAccuracy) / 3) * 10
      ) / 10;

    const run: DailyRunSummary = {
      dayKey: puzzle.dayKey,
      issueNumber: puzzle.issueNumber,
      averageAccuracy: avg,
      rankTitle: rankTitleFromAverage(avg),
      durationMs: payload.durationMs,
      cuts: records,
      completedAt: new Date().toISOString(),
    };

    const nextLeaderboard = [
      ...base.leaderboard.filter((e) => !e.isCurrentUser),
      {
        rank: 0,
        username: base.profile.username ?? 'saintzak',
        averageAccuracy: avg,
        rankTitle: run.rankTitle,
        streak: base.profile.currentStreak + 1,
        snoovatarUrl: null,
        isCurrentUser: true,
      },
    ]
      .sort((a, b) => b.averageAccuracy - a.averageAccuracy)
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

    const userRank = nextLeaderboard.find((e) => e.isCurrentUser)?.rank ?? 1;
    const playersToday = base.subredditStats.playersToday + 1;
    const stats = {
      ...base.subredditStats,
      playersToday,
      userRankToday: userRank,
      percentileBetterThan: Math.round(((playersToday - userRank) / Math.max(1, playersToday - 1)) * 100),
    };

    const profile = {
      ...base.profile,
      currentStreak: base.profile.currentStreak + 1,
      bestStreak: Math.max(base.profile.bestStreak, base.profile.currentStreak + 1),
      bestAverage: Math.max(base.profile.bestAverage, avg),
      eligibleFlair: computeEligibleFlair(
        Math.max(base.profile.bestAverage, avg),
        Math.max(base.profile.bestStreak, base.profile.currentStreak + 1)
      ),
    };

    return {
      run,
      profile,
      subredditStats: stats,
      cutClouds: base.cutClouds ?? [emptyCloud(), emptyCloud(), emptyCloud()],
      leaderboard: nextLeaderboard,
      spoilerFreeComment: buildSpoilerFreeComment(
        puzzle,
        run,
        profile.currentStreak,
        stats,
        base.cutClouds,
        false
      ),
      savedToReddit: false,
    };
  }
}

export async function shareResultComment(dayKey: string): Promise<ShareCommentResponse> {
  try {
    const res = await fetch('/api/share-comment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dayKey }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as ShareCommentResponse;
  } catch {
    return {
      ok: true,
      postedAs: 'clipboard-only',
      commentText: 'CUTLINE scorecard copied to clipboard.',
      message: 'Local preview mode: scorecard copied to clipboard!',
    };
  }
}

export async function claimUserFlair(): Promise<ClaimFlairResponse> {
  try {
    const res = await fetch('/api/claim-flair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as ClaimFlairResponse;
  } catch {
    const flair = computeEligibleFlair(98.4, 5);
    return {
      ok: true,
      flair,
      message: `Local preview: Flair "${flair.label}" equipped!`,
    };
  }
}
