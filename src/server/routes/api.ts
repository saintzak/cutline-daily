import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import {
  generateDailyPuzzle,
  getRecentArchiveDays,
  getUtcDayKey,
  isValidDayKey,
} from '../../shared/daily';
import { evaluateCut, rankTitleFromAverage } from '../../shared/geometry';
import { buildSpoilerFreeComment, computeEligibleFlair } from '../../shared/shareCard';
import type {
  ClaimFlairResponse,
  CutLine,
  DailyRunSummary,
  InitResponse,
  ShareCommentResponse,
  SubmittedCutRecord,
  SubmitRunRequest,
  SubmitRunResponse,
} from '../../shared/types';
import {
  buildPlayerProfile,
  loadCutClouds,
  loadExistingRun,
  loadLeaderboardAndStats,
  loadRawProfile,
  markRunCommentShared,
  recordClaimedFlair,
  resolveCurrentUser,
  saveDailyRun,
} from '../core/store';

export const api = new Hono();

api.get('/init', async (c) => {
  try {
    const todayKey = getUtcDayKey();
    const requestedDay = c.req.query('day');
    const dayKey = requestedDay && isValidDayKey(requestedDay) ? requestedDay : todayKey;

    const puzzle = generateDailyPuzzle(dayKey);
    const { userId, username, snoovatarUrl } = await resolveCurrentUser();

    const [rawProfile, existingRun, cutClouds, lbData] = await Promise.all([
      userId ? loadRawProfile(userId) : Promise.resolve(null),
      loadExistingRun(dayKey, userId),
      loadCutClouds(dayKey),
      loadLeaderboardAndStats(dayKey, username),
    ]);

    const profile = buildPlayerProfile(
      Boolean(userId && username),
      username,
      snoovatarUrl,
      rawProfile,
      todayKey
    );

    const payload: InitResponse = {
      puzzle,
      profile,
      subredditStats: lbData.subredditStats,
      existingRun,
      cutClouds,
      leaderboard: lbData.leaderboard,
      archiveDays: getRecentArchiveDays(todayKey, 7),
      postId: context.postId ?? null,
    };

    return c.json<InitResponse>(payload);
  } catch (error) {
    console.error('[CUTLINE] /api/init error:', error);
    return c.json({ error: 'Failed to initialize daily challenge' }, 500);
  }
});

api.post('/submit', async (c) => {
  try {
    const body = await c.req.json<SubmitRunRequest>();
    const todayKey = getUtcDayKey();
    const dayKey = body.dayKey && isValidDayKey(body.dayKey) ? body.dayKey : todayKey;

    if (!Array.isArray(body.cuts) || body.cuts.length !== 3) {
      return c.json({ error: 'Exactly 3 cuts are required.' }, 400);
    }

    const puzzle = generateDailyPuzzle(dayKey);
    const records: SubmittedCutRecord[] = [];

    for (let i = 0; i < 3; i++) {
      const line: CutLine | undefined = body.cuts[i];
      if (
        !line ||
        !Number.isFinite(line.x1) ||
        !Number.isFinite(line.y1) ||
        !Number.isFinite(line.x2) ||
        !Number.isFinite(line.y2)
      ) {
        return c.json({ error: `Invalid cut geometry at index ${i}` }, 400);
      }

      const challenge = puzzle.cuts[i]!;
      const ev = evaluateCut(challenge, line);
      if (!ev.valid) {
        return c.json({ error: `Cut ${i + 1} did not split the paper cleanly.` }, 400);
      }

      records.push({
        cutIndex: i as 0 | 1 | 2,
        line,
        smallPercent: ev.smallPercent,
        largePercent: ev.largePercent,
        finalAccuracy: ev.finalAccuracy,
        sealTorn: ev.sealTorn,
        grade: ev.grade,
        tribe: ev.tribe,
        bucketKey: ev.bucketKey,
      });
    }

    const avg =
      Math.round(
        ((records[0]!.finalAccuracy + records[1]!.finalAccuracy + records[2]!.finalAccuracy) / 3) *
          10
      ) / 10;

    const clampedDuration = Math.max(1000, Math.min(600_000, Math.round(body.durationMs || 30_000)));

    const computedRun: DailyRunSummary = {
      dayKey,
      issueNumber: puzzle.issueNumber,
      averageAccuracy: avg,
      rankTitle: rankTitleFromAverage(avg),
      durationMs: clampedDuration,
      cuts: records as [SubmittedCutRecord, SubmittedCutRecord, SubmittedCutRecord],
      completedAt: new Date().toISOString(),
    };

    const { userId, username, snoovatarUrl } = await resolveCurrentUser();
    let savedToReddit = false;
    let rawProfile = userId ? await loadRawProfile(userId) : null;
    let finalRun = computedRun;

    if (userId && username) {
      const existing = await loadExistingRun(dayKey, userId);
      if (existing && dayKey === todayKey) {
        finalRun = existing;
      } else if (dayKey === todayKey) {
        rawProfile = await saveDailyRun(dayKey, todayKey, userId, username, computedRun);
        savedToReddit = true;
      }
    }

    const [cutClouds, lbData] = await Promise.all([
      loadCutClouds(dayKey),
      loadLeaderboardAndStats(dayKey, username),
    ]);

    const profile = buildPlayerProfile(
      Boolean(userId && username),
      username,
      snoovatarUrl,
      rawProfile,
      todayKey
    );

    const spoilerFreeComment = buildSpoilerFreeComment(
      puzzle,
      finalRun,
      Math.max(1, profile.currentStreak),
      lbData.subredditStats,
      cutClouds,
      Boolean(userId && username && dayKey === todayKey)
    );

    return c.json<SubmitRunResponse>({
      run: finalRun,
      profile,
      subredditStats: lbData.subredditStats,
      cutClouds,
      leaderboard: lbData.leaderboard,
      spoilerFreeComment,
      savedToReddit,
    });
  } catch (error) {
    console.error('[CUTLINE] /api/submit error:', error);
    return c.json({ error: 'Failed to submit daily run' }, 500);
  }
});

api.post('/share-comment', async (c) => {
  try {
    const body = await c.req.json<{ dayKey?: string }>();
    const todayKey = getUtcDayKey();
    const dayKey = body.dayKey && isValidDayKey(body.dayKey) ? body.dayKey : todayKey;

    const { userId, username } = await resolveCurrentUser();
    const puzzle = generateDailyPuzzle(dayKey);

    if (!userId || !username) {
      return c.json<ShareCommentResponse>({
        ok: false,
        postedAs: 'clipboard-only',
        commentText: '',
        message: 'Sign in to Reddit to post your scorecard as a comment.',
      });
    }

    const existingRun = await loadExistingRun(dayKey, userId);
    if (!existingRun) {
      return c.json<ShareCommentResponse>({
        ok: false,
        postedAs: 'clipboard-only',
        commentText: '',
        message: "Complete today's 3 cuts first to share your scorecard.",
      });
    }

    const [rawProfile, lbData, cutClouds] = await Promise.all([
      loadRawProfile(userId),
      loadLeaderboardAndStats(dayKey, username),
      loadCutClouds(dayKey),
    ]);

    const commentText = buildSpoilerFreeComment(
      puzzle,
      existingRun,
      Math.max(1, rawProfile.currentStreak),
      lbData.subredditStats,
      cutClouds,
      true
    );

    if (existingRun.sharedCommentUrl) {
      return c.json<ShareCommentResponse>({
        ok: true,
        postedAs: 'user',
        commentUrl: existingRun.sharedCommentUrl,
        commentText,
        message: 'You already posted your scorecard in this thread today!',
      });
    }

    const postId = context.postId;
    if (!postId) {
      return c.json<ShareCommentResponse>({
        ok: false,
        postedAs: 'clipboard-only',
        commentText,
        message: 'Copied scorecard to clipboard.',
      });
    }

    // Attempt user-attributed comment first (explicit consent from Share button click)
    try {
      const comment = await reddit.submitComment({
        id: postId,
        text: commentText,
        runAs: 'USER',
      });
      const url = comment.permalink ? `https://reddit.com${comment.permalink}` : '';
      await markRunCommentShared(dayKey, userId, url || comment.id);
      return c.json<ShareCommentResponse>({
        ok: true,
        postedAs: 'user',
        commentUrl: url || undefined,
        commentText,
        message: 'Scorecard posted to the comments!',
      });
    } catch (userErr) {
      console.warn('[CUTLINE] runAs USER comment fallback:', userErr);
      // Graceful fallback for private playtest environments where runAs: USER may fall back
      try {
        const attributedText = `**u/${username}** finished today's sheet:\n\n${commentText}`;
        const comment = await reddit.submitComment({
          id: postId,
          text: attributedText,
          runAs: 'APP',
        });
        const url = comment.permalink ? `https://reddit.com${comment.permalink}` : '';
        await markRunCommentShared(dayKey, userId, url || comment.id);
        return c.json<ShareCommentResponse>({
          ok: true,
          postedAs: 'app',
          commentUrl: url || undefined,
          commentText,
          message: 'Scorecard shared to the thread!',
        });
      } catch (appErr) {
        console.error('[CUTLINE] Comment share failed:', appErr);
        return c.json<ShareCommentResponse>({
          ok: false,
          postedAs: 'clipboard-only',
          commentText,
          message: 'Copied spoiler-free scorecard to clipboard!',
        });
      }
    }
  } catch (error) {
    console.error('[CUTLINE] /api/share-comment error:', error);
    return c.json({ error: 'Unable to share comment' }, 500);
  }
});

api.post('/claim-flair', async (c) => {
  try {
    const { userId, username } = await resolveCurrentUser();
    const subredditName = context.subredditName;

    if (!userId || !username || !subredditName) {
      return c.json<ClaimFlairResponse>({
        ok: false,
        flair: computeEligibleFlair(0, 0),
        message: 'Sign in to Reddit to equip your Cutline subreddit flair.',
      });
    }

    const rawProfile = await loadRawProfile(userId);
    const flair = computeEligibleFlair(rawProfile.bestAverage, rawProfile.bestStreak);

    await reddit.setUserFlair({
      subredditName,
      username,
      text: flair.label,
      backgroundColor: flair.backgroundColor,
      textColor: flair.textColor,
    });

    await recordClaimedFlair(userId, flair.id);

    return c.json<ClaimFlairResponse>({
      ok: true,
      flair,
      message: `Equipped "${flair.label}" in r/${subredditName}!`,
    });
  } catch (error) {
    console.error('[CUTLINE] /api/claim-flair error:', error);
    return c.json<ClaimFlairResponse>({
      ok: false,
      flair: computeEligibleFlair(0, 0),
      message: 'Could not update user flair (make sure user flair is enabled in subreddit settings).',
    });
  }
});
