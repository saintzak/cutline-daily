import './index.css';

import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import { generateDailyPuzzle, getUtcDayKey } from '../shared/daily';
import { buildStreakLine, formatCountdown, msUntilNextSheet } from '../shared/insights';
import type { InitResponse } from '../shared/types';
import { BladeMarkIcon } from './components/Icons';
import { CuttingMatCache, renderSplashPreview } from './engine/canvasRenderer';
import { fetchInit } from './lib/apiClient';

export function SplashApp() {
  const [initData, setInitData] = useState<InitResponse | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const matCacheRef = useRef<CuttingMatCache | null>(null);

  const fallbackPuzzle = generateDailyPuzzle(getUtcDayKey());
  const puzzle = initData?.puzzle ?? fallbackPuzzle;

  useEffect(() => {
    let active = true;
    void fetchInit().then((data) => {
      if (active) setInitData(data);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!matCacheRef.current) {
      matCacheRef.current = new CuttingMatCache();
    }
    let rafId = 0;
    const challenge = puzzle.cuts[0];

    const render = (nowMs: number) => {
      const canvas = canvasRef.current;
      const cache = matCacheRef.current;
      if (canvas && cache) {
        const rect = canvas.getBoundingClientRect();
        const side = Math.max(180, Math.round(Math.min(rect.width, rect.height)));
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const px = Math.round(side * dpr);
        if (canvas.width !== px || canvas.height !== px) {
          canvas.width = px;
          canvas.height = px;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderSplashPreview(ctx, px, cache, challenge, nowMs);
        }
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [puzzle]);

  const issueStr = String(puzzle.issueNumber).padStart(3, '0');
  const existingRun = initData?.existingRun ?? null;
  const playersToday = initData?.subredditStats.playersToday ?? 0;
  const streak = initData?.profile.currentStreak ?? 0;
  const topScore = initData?.leaderboard[0]?.averageAccuracy ?? null;
  const streakLine = initData
    ? buildStreakLine(streak, Boolean(existingRun), initData.profile.isLoggedIn)
    : null;

  return (
    <div className="h-full w-full bg-[#14201A] text-[#F3EFE4] flex items-center justify-center p-3 sm:p-5 overflow-hidden">
      <div className="w-full max-w-[780px] h-full max-h-[500px] studio-card grid grid-cols-1 sm:grid-cols-[1.02fr_1fr] overflow-hidden shadow-[0_14px_36px_rgba(6,12,9,0.5)]">
        {/* Live 2D Canvas Preview of Today's Cut 01 */}
        <div className="relative bg-[#182620] flex flex-col items-center justify-center gap-2 p-2.5 sm:p-4 border-b sm:border-b-0 sm:border-r border-[rgba(222,242,228,0.14)] min-h-[205px]">
          <div className="self-start px-2 py-0.5 rounded bg-[rgba(20,32,26,0.9)] border border-[rgba(222,242,228,0.18)] text-[10px] font-mono-tabular tracking-wider text-[#D6E4DA]">
            SHEET 01 · {puzzle.cuts[0].shapeName.toUpperCase()}
          </div>
          <div className="w-[168px] h-[168px] sm:w-[316px] sm:h-[316px] rounded-md overflow-hidden border border-[rgba(222,242,228,0.2)]">
            <canvas ref={canvasRef} className="w-full h-full block" />
          </div>
        </div>

        {/* Editorial Masthead & Launch CTA */}
        <div className="flex flex-col justify-between p-4 sm:p-6 bg-[#1B2A22]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-[#B8C6BC]">
                <BladeMarkIcon className="w-3.5 h-3.5 text-[#D94B38]" />
                ISSUE #{issueStr}
              </span>
              <span className="text-[11px] font-mono-tabular text-[#8FA296]">{puzzle.dateLabel}</span>
            </div>

            <h1 className="mt-2.5 text-3xl sm:text-4xl font-bold tracking-[-0.03em] leading-none text-[#F3EFE4]">
              CUTLINE
            </h1>

            <p className="mt-2.5 text-base sm:text-lg font-bold leading-snug text-[#F3EFE4]">
              Can you cut it exactly{' '}
              <span className="text-[#E8B84B] font-mono-tabular">
                {Math.round(puzzle.cuts[0].targetSmallRatio * 100)}/
                {100 - Math.round(puzzle.cuts[0].targetSmallRatio * 100)}
              </span>
              ?
            </p>
            <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-[#C4D2C8]">
              One straight line per sheet, three sheets. Then see where everyone else cut.
            </p>
          </div>

          <div className="space-y-3 mt-3">
            {/* Compact Real Telemetry Strip */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded bg-[#14201A] border border-[rgba(222,242,228,0.12)] px-2.5 py-2">
                <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#8FA296]">
                  Today&apos;s Field
                </div>
                <div className="text-sm font-bold font-mono-tabular text-[#F3EFE4] mt-0.5">
                  {playersToday > 0 ? `${playersToday} ${playersToday === 1 ? 'Cutter' : 'Cutters'}` : 'Be the first'}
                </div>
                {topScore !== null && (
                  <div className="text-[10px] font-mono-tabular text-[#8FA296] mt-0.5">
                    Best today {topScore.toFixed(1)}%
                  </div>
                )}
              </div>
              <div className="rounded bg-[#14201A] border border-[rgba(222,242,228,0.12)] px-2.5 py-2">
                <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#8FA296]">
                  {existingRun ? 'Your Score' : 'Your Streak'}
                </div>
                <div className="text-sm font-bold font-mono-tabular text-[#E8B84B] mt-0.5">
                  {existingRun
                    ? `${existingRun.averageAccuracy.toFixed(1)}%`
                    : streak > 0
                      ? `${streak}-Day Streak`
                      : '3 Sheets · 60s'}
                </div>
              </div>
            </div>

            {streakLine && (
              <div className="text-[11px] font-mono-tabular text-[#E8C97E] leading-snug">
                {streakLine}
                {existingRun ? ` Next sheet in ${formatCountdown(msUntilNextSheet())}.` : ''}
              </div>
            )}

            {/* Single Focused Launch CTA invoking Devvit requestExpandedMode */}
            <button
              type="button"
              onClick={(e) => {
                requestExpandedMode(e.nativeEvent, 'game');
              }}
              className="studio-btn-primary w-full py-3.5 px-4 text-base font-bold flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <BladeMarkIcon className="w-4 h-4" />
              <span>{existingRun ? "Open Today's Scorecard" : "Play Today's 3 Cuts"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SplashApp />
  </StrictMode>
);
