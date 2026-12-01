/**
 * Local browser preview stub for @devvit/web/client.
 * Only aliased by vite.local.config.ts for offline UI/Playwright verification.
 */
export const context = {
  postId: 't3_local_preview',
  subredditName: 'cutline_studio',
  username: 'saintzak',
  userId: 't2_local_saintzak',
};

export function requestExpandedMode(_event: Event, entryName: string): void {
  if (typeof window !== 'undefined') {
    window.location.href = entryName === 'game' ? './game.html' : './splash.html';
  }
}

export function showToast(text: string): void {
  if (typeof window !== 'undefined') {
    console.info('[Devvit Mock Toast]', text);
  }
}

export function navigateTo(url: string): void {
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
