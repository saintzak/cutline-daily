import { Hono } from 'hono';
import { ensureDailyPostForCron } from '../core/post';

export const cron = new Hono();

cron.post('/daily-post', async (c) => {
  try {
    const result = await ensureDailyPostForCron();
    return c.json({ status: 'ok', ...result }, 200);
  } catch (error) {
    console.error('[CUTLINE] daily cron failed:', error);
    return c.json({ status: 'error', message: 'Daily post cron failed' }, 500);
  }
});
