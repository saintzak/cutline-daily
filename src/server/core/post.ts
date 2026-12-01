import { context, reddit, redis } from '@devvit/web/server';
import { formatDateLabel, getIssueNumber, getUtcDayKey } from '../../shared/daily';

export async function createDailyCutlinePost(dayKey: string = getUtcDayKey()) {
  const subredditName = context.subredditName;
  if (!subredditName) {
    throw new Error('subredditName is required in Devvit context');
  }

  const issueNumber = getIssueNumber(dayKey);
  const issueStr = String(issueNumber).padStart(3, '0');
  const dateLabel = formatDateLabel(dayKey);

  const post = await reddit.submitCustomPost({
    subredditName,
    title: `CUTLINE #${issueStr} — Can you cut it exactly in half? (${dateLabel})`,
    postData: {
      dayKey,
      issueNumber,
    },
  });

  await redis.set(`cutline:v1:dailyPost:${dayKey}`, post.id);
  return post;
}

export async function ensureDailyPostForCron(): Promise<{ created: boolean; postId: string }> {
  const dayKey = getUtcDayKey();
  const existingPostId = await redis.get(`cutline:v1:dailyPost:${dayKey}`);
  if (existingPostId) {
    return { created: false, postId: existingPostId };
  }
  const post = await createDailyCutlinePost(dayKey);
  return { created: true, postId: post.id };
}
