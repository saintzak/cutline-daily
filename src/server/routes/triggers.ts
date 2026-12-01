import { Hono } from 'hono';
import type { OnAppInstallRequest, TriggerResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createDailyCutlinePost } from '../core/post';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  try {
    const input = await c.req.json<OnAppInstallRequest>();
    const post = await createDailyCutlinePost();
    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: `Created initial Cutline post ${post.id} in r/${context.subredditName} (${input.type})`,
      },
      200
    );
  } catch (error) {
    console.error('[CUTLINE] onAppInstall trigger failed:', error);
    return c.json<TriggerResponse>(
      {
        status: 'error',
        message: 'Failed to create initial Cutline post',
      },
      400
    );
  }
});
