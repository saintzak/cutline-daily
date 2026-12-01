import { context, reddit, redis } from '@devvit/web/server';
import { shiftDayKey } from '../../shared/daily';
import { rankTitleFromAverage } from '../../shared/geometry';
import { computeEligibleFlair } from '../../shared/shareCard';
import type {
  CutCloudBucket,
  CutCloudSummary,
  DailyRunSummary,
  LeaderboardEntry,
  PlayerProfile,
  SubredditDailyStats,
} from '../../shared/types';

const PREFIX = 'cutline:v1';

const keys = {
  leaderboard: (dayKey: string) => `${PREFIX}:lb:${dayKey}`,
  scoreSum: (dayKey: string) => `${PREFIX}:sum:${dayKey}`,
  cutCloud: (dayKey: string, cutIndex: number) => `${PREFIX}:cloud:${dayKey}:${cutIndex}`,
  cutTribes: (dayKey: string, cutIndex: number) => `${PREFIX}:tribes:${dayKey}:${cutIndex}`,
  userRun: (dayKey: string, userId: string) => `${PREFIX}:run:${dayKey}:${userId}`,
  userProfile: (userId: string) => `${PREFIX}:profile:${userId}`,
  snoovatar: (username: string) => `${PREFIX}:avatar:${username.toLowerCase()}`,
  userNameMap: (userId: string) => `${PREFIX}:uname:${userId}`,
  userStreakSnapshot: (username: string) => `${PREFIX}:ustreak:${username.toLowerCase()}`,
};

export interface RawStoredProfile {
  currentStreak: number;
  bestStreak: number;
  totalDaysPlayed: number;
  bestAverage: number;
  lastDayKey: string;
  claimedFlairId: string | null;
}

export async function resolveCurrentUser(): Promise<{
  userId: string | null;
  username: string | null;
  snoovatarUrl: string | null;
}> {
  const userId = context.userId ?? null;
  let username: string | null;
  try {
    const u = await reddit.getCurrentUsername();
    username = u ?? null;
  } catch {
    username = null;
  }

  if (!userId || !username) {
    return { userId: null, username: null, snoovatarUrl: null };
  }

  const snoovatarUrl = await getCachedSnoovatar(username);
  return { userId, username, snoovatarUrl };
}

export async function getCachedSnoovatar(username: string): Promise<string | null> {
  const key = keys.snoovatar(username);
  const cached = await redis.get(key);
  if (cached !== undefined) {
    return cached === '' ? null : cached;
  }

  try {
    const url = await reddit.getSnoovatarUrl(username);
    const val = url ?? '';
    await redis.set(key, val);
    return val === '' ? null : val;
  } catch {
    return null;
  }
}

export async function loadRawProfile(userId: string): Promise<RawStoredProfile> {
  const raw = await redis.hGetAll(keys.userProfile(userId));
  return {
    currentStreak: Number(raw.currentStreak ?? 0) || 0,
    bestStreak: Number(raw.bestStreak ?? 0) || 0,
    totalDaysPlayed: Number(raw.totalDaysPlayed ?? 0) || 0,
    bestAverage: Number(raw.bestAverage ?? 0) || 0,
    lastDayKey: raw.lastDayKey ?? '',
    claimedFlairId: raw.claimedFlairId || null,
  };
}

export function buildPlayerProfile(
  isLoggedIn: boolean,
  username: string | null,
  snoovatarUrl: string | null,
  raw: RawStoredProfile | null,
  todayKey: string
): PlayerProfile {
  if (!isLoggedIn || !username || !raw) {
    return {
      isLoggedIn: false,
      username: null,
      snoovatarUrl: null,
      currentStreak: 0,
      bestStreak: 0,
      totalDaysPlayed: 0,
      bestAverage: 0,
      claimedFlairId: null,
      eligibleFlair: computeEligibleFlair(0, 0),
    };
  }

  // If the player missed yesterday and hasn't played today yet, live streak resets to 0
  const yesterday = shiftDayKey(todayKey, -1);
  const streakAlive = raw.lastDayKey === todayKey || raw.lastDayKey === yesterday;
  const activeStreak = streakAlive ? raw.currentStreak : 0;

  return {
    isLoggedIn: true,
    username,
    snoovatarUrl,
    currentStreak: activeStreak,
    bestStreak: raw.bestStreak,
    totalDaysPlayed: raw.totalDaysPlayed,
    bestAverage: raw.bestAverage,
    claimedFlairId: raw.claimedFlairId,
    eligibleFlair: computeEligibleFlair(raw.bestAverage, raw.bestStreak),
  };
}

export async function loadExistingRun(
  dayKey: string,
  userId: string | null
): Promise<DailyRunSummary | null> {
  if (!userId) return null;
  const json = await redis.get(keys.userRun(dayKey, userId));
  if (!json) return null;
  try {
    return JSON.parse(json) as DailyRunSummary;
  } catch {
    return null;
  }
}

export async function loadCutClouds(
  dayKey: string
): Promise<[CutCloudSummary, CutCloudSummary, CutCloudSummary]> {
  const results = await Promise.all(
    [0, 1, 2].map(async (cutIdx) => {
      const [rawBuckets, rawTribes] = await Promise.all([
        redis.hGetAll(keys.cutCloud(dayKey, cutIdx)),
        redis.hGetAll(keys.cutTribes(dayKey, cutIdx)),
      ]);

      const buckets: CutCloudBucket[] = [];
      let totalCuts = 0;

      for (const [field, countStr] of Object.entries(rawBuckets)) {
        const count = Number(countStr) || 0;
        if (count <= 0) continue;
        const [angleStr, offsetStr] = field.split(':');
        const angleDeg = Number(angleStr);
        const offset = Number(offsetStr);
        if (!Number.isFinite(angleDeg) || !Number.isFinite(offset)) continue;
        buckets.push({ angleDeg, offset, count });
        totalCuts += count;
      }

      // Keep top 48 densest buckets for crisp Canvas rendering even at 100k plays
      buckets.sort((a, b) => b.count - a.count);
      const topBuckets = buckets.slice(0, 48);

      return {
        totalCuts,
        buckets: topBuckets,
        tribes: {
          horizontal: Number(rawTribes.horizontal ?? 0) || 0,
          vertical: Number(rawTribes.vertical ?? 0) || 0,
          diagonal: Number(rawTribes.diagonal ?? 0) || 0,
        },
      };
    })
  );

  return results as [CutCloudSummary, CutCloudSummary, CutCloudSummary];
}

export async function loadLeaderboardAndStats(
  dayKey: string,
  currentUsername: string | null
): Promise<{ leaderboard: LeaderboardEntry[]; subredditStats: SubredditDailyStats }> {
  const lbKey = keys.leaderboard(dayKey);
  const subredditName = context.subredditName ?? 'cutline';

  const [topRaw, totalPlayers, scoreSumStr] = await Promise.all([
    redis.zRange(lbKey, 0, 9, { by: 'rank', reverse: true }),
    redis.zCard(lbKey),
    redis.get(keys.scoreSum(dayKey)),
  ]);

  const leaderboard: LeaderboardEntry[] = await Promise.all(
    topRaw.map(async (item, index) => {
      const avg = Math.round((item.score / 10) * 10) / 10;
      const [avatar, streakStr] = await Promise.all([
        getCachedSnoovatar(item.member),
        redis.get(keys.userStreakSnapshot(item.member)),
      ]);
      return {
        rank: index + 1,
        username: item.member,
        averageAccuracy: avg,
        rankTitle: rankTitleFromAverage(avg),
        streak: Number(streakStr ?? 1) || 1,
        snoovatarUrl: avatar,
        isCurrentUser:
          currentUsername !== null &&
          item.member.toLowerCase() === currentUsername.toLowerCase(),
      };
    })
  );

  let userRankToday: number | null = null;
  let percentileBetterThan: number | null = null;

  if (currentUsername && totalPlayers > 0) {
    const ascRank = await redis.zRank(lbKey, currentUsername);
    if (ascRank !== undefined) {
      userRankToday = totalPlayers - ascRank;
      percentileBetterThan =
        totalPlayers <= 1
          ? 100
          : Math.round(((totalPlayers - userRankToday) / (totalPlayers - 1)) * 100);
    }
  }

  const scoreSumTenths = Number(scoreSumStr ?? 0) || 0;
  const averageScoreToday =
    totalPlayers > 0 ? Math.round((scoreSumTenths / totalPlayers / 10) * 10) / 10 : null;

  return {
    leaderboard,
    subredditStats: {
      subredditName,
      playersToday: totalPlayers,
      averageScoreToday,
      userRankToday,
      percentileBetterThan,
    },
  };
}

/**
 * Records a completed ranked daily run atomically into Redis (idempotent per user + day).
 */
export async function saveDailyRun(
  dayKey: string,
  todayKey: string,
  userId: string,
  username: string,
  run: DailyRunSummary
): Promise<RawStoredProfile> {
  const existing = await loadExistingRun(dayKey, userId);
  const currentProfile = await loadRawProfile(userId);

  // Only record ranked leaderboard / streak on the user's first official completion for Today
  if (existing || dayKey !== todayKey) {
    return currentProfile;
  }

  const yesterday = shiftDayKey(todayKey, -1);
  const nextStreak =
    currentProfile.lastDayKey === yesterday
      ? currentProfile.currentStreak + 1
      : currentProfile.lastDayKey === todayKey
        ? Math.max(1, currentProfile.currentStreak)
        : 1;

  const updatedProfile: RawStoredProfile = {
    currentStreak: nextStreak,
    bestStreak: Math.max(currentProfile.bestStreak, nextStreak),
    totalDaysPlayed: currentProfile.totalDaysPlayed + 1,
    bestAverage: Math.max(currentProfile.bestAverage, run.averageAccuracy),
    lastDayKey: todayKey,
    claimedFlairId: currentProfile.claimedFlairId,
  };

  // Encode averageAccuracy in tenths (0..1000) for clean integer Redis ZSET ranking
  const scoreTenths = Math.round(run.averageAccuracy * 10);

  await Promise.all([
    redis.set(keys.userRun(dayKey, userId), JSON.stringify(run)),
    redis.zAdd(keys.leaderboard(dayKey), { member: username, score: scoreTenths }),
    redis.incrBy(keys.scoreSum(dayKey), scoreTenths),
    redis.set(keys.userStreakSnapshot(username), String(nextStreak)),
    redis.set(keys.userNameMap(userId), username),
    redis.hSet(keys.userProfile(userId), {
      currentStreak: String(updatedProfile.currentStreak),
      bestStreak: String(updatedProfile.bestStreak),
      totalDaysPlayed: String(updatedProfile.totalDaysPlayed),
      bestAverage: String(updatedProfile.bestAverage),
      lastDayKey: updatedProfile.lastDayKey,
      claimedFlairId: updatedProfile.claimedFlairId ?? '',
    }),
    ...run.cuts.flatMap((cut) => [
      redis.hIncrBy(keys.cutCloud(dayKey, cut.cutIndex), cut.bucketKey, 1),
      redis.hIncrBy(keys.cutTribes(dayKey, cut.cutIndex), cut.tribe, 1),
    ]),
  ]);

  return updatedProfile;
}

export async function markRunCommentShared(
  dayKey: string,
  userId: string,
  commentUrl: string
): Promise<void> {
  const existing = await loadExistingRun(dayKey, userId);
  if (!existing) return;
  const updated: DailyRunSummary = {
    ...existing,
    sharedCommentUrl: commentUrl,
  };
  await redis.set(keys.userRun(dayKey, userId), JSON.stringify(updated));
}

export async function recordClaimedFlair(userId: string, flairId: string): Promise<void> {
  await redis.hSet(keys.userProfile(userId), {
    claimedFlairId: flairId,
  });
}
