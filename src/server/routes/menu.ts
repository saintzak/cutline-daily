import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createDailyCutlinePost } from '../core/post';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const post = await createDailyCutlinePost();
    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error('[CUTLINE] Failed to create post from menu:', error);
    return c.json<UiResponse>(
      {
        showToast: 'Could not create Cutline post. Check app logs.',
      },
      400
    );
  }
});
