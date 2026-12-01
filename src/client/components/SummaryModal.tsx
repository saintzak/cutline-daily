import { useState } from 'react';
import { PAPER_STYLES } from '../engine/canvasRenderer';
import { buildStreakLine, formatCountdown, msUntilNextSheet } from '../../shared/insights';
import type {
  DailyPuzzle,
  DailyRunSummary,
  LeaderboardEntry,
  PlayerProfile,
  SubredditDailyStats,
} from '../../shared/types';
import { BadgeFlairIcon, CalendarIcon, CommentShareIcon, CopyIcon, TrophyIcon } from './Icons';

interface SummaryModalProps {
  openTab: 'summary' | 'leaderboard' | 'archive';
  onChangeTab: (tab: 'summary' | 'leaderboard' | 'archive') => void;
  onClose: () => void;
  canCloseToBoard: boolean;
  puzzle: DailyPuzzle;
  isToday: boolean;
  run: DailyRunSummary | null;
  /** Sheet indices (0..2) where the viewer earned a Lone Blade. */
  loneBlades: number[];
  /** True while replaying today's sheets unranked. */
  practice: boolean;
  /** Daily average cleared the Master Cut unlock. */
  masterUnlocked: boolean;
  onStartMasterCut: () => void;
  profile: PlayerProfile;
  subredditStats: SubredditDailyStats;
  leaderboard: LeaderboardEntry[];
  archiveDays: Array<{
    dayKey: string;
    issueNumber: number;
    dateLabel: string;
    isToday: boolean;
  }>;
  spoilerFreeComment: string;
  onShareComment: () => Promise<void>;
  onClaimFlair: () => Promise<void>;
  onSelectArchiveDay: (dayKey: string) => void;
  onReplayPractice: () => void;
  shareStatus: string | null;
  flairStatus: string | null;
  sharingBusy: boolean;
  flairBusy: boolean;
}

function MiniSlicedThumb({
  polygon,
  stock,
  line,
}: {
  polygon: Array<{ x: number; y: number }>;
  stock: keyof typeof PAPER_STYLES;
  line: { x1: number; y1: number; x2: number; y2: number };
}) {
  const pts = polygon.map((p) => `${p.x},${p.y}`).join(' ');
  const style = PAPER_STYLES[stock];
  return (
    <svg viewBox="80 80 840 840" className="w-11 h-11 rounded bg-[#182620] border border-[rgba(222,242,228,0.18)] shrink-0">
      <polygon points={pts} fill={style.fill} stroke={style.edge} strokeWidth={14} strokeLinejoin="round" />
      <line
        x1={line.x1}
        y1={line.y1}
        x2={line.x2}
        y2={line.y2}
        stroke="#14201A"
        strokeWidth={28}
        strokeLinecap="round"
      />
      <line
        x1={line.x1}
        y1={line.y1}
        x2={line.x2}
        y2={line.y2}
        stroke="#FAF6EC"
        strokeWidth={12}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SummaryModal({
  openTab,
  onChangeTab,
  onClose,
  canCloseToBoard,
  puzzle,
  isToday,
  run,
  loneBlades,
  practice,
  masterUnlocked,
  onStartMasterCut,
  profile,
  subredditStats,
  leaderboard,
  archiveDays,
  spoilerFreeComment,
  onShareComment,
  onClaimFlair,
  onSelectArchiveDay,
  onReplayPractice,
  shareStatus,
  flairStatus,
  sharingBusy,
  flairBusy,
}: SummaryModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(spoilerFreeComment);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const issueStr = String(puzzle.issueNumber).padStart(3, '0');
  const alreadyEquipped = profile.claimedFlairId === profile.eligibleFlair.id;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[rgba(10,16,13,0.82)] backdrop-blur-[2px] p-2.5 sm:p-4">
      <div className="w-full max-w-md max-h-[94dvh] flex flex-col studio-card shadow-[0_20px_50px_rgba(4,9,7,0.75)] overflow-hidden">
        {/* Modal Header & Tab Strip */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[rgba(222,242,228,0.14)] bg-[#16231C]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangeTab('summary')}
              className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer ${
                openTab === 'summary'
                  ? 'bg-[#F3EFE4] text-[#14201A]'
                  : 'text-[#B8C6BC] hover:text-[#F3EFE4]'
              }`}
            >
              Scorecard
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('leaderboard')}
              className={`px-2.5 py-1 text-xs font-semibold rounded flex items-center gap-1 transition-colors cursor-pointer ${
                openTab === 'leaderboard'
                  ? 'bg-[#F3EFE4] text-[#14201A]'
                  : 'text-[#B8C6BC] hover:text-[#F3EFE4]'
              }`}
            >
              <TrophyIcon className="w-3.5 h-3.5" />
              Leaderboard
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('archive')}
              className={`px-2.5 py-1 text-xs font-semibold rounded flex items-center gap-1 transition-colors cursor-pointer ${
                openTab === 'archive'
                  ? 'bg-[#F3EFE4] text-[#14201A]'
                  : 'text-[#B8C6BC] hover:text-[#F3EFE4]'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              Archive
            </button>
          </div>
          {canCloseToBoard && (
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-mono-tabular px-2 py-1 text-[#B8C6BC] hover:text-[#F3EFE4] cursor-pointer"
              aria-label="Close panel"
            >
              ESC
            </button>
          )}
        </div>

        {/* Scrollable Content Area */}
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-3.5 sm:p-4 space-y-3">
          {openTab === 'summary' && (
            <>
              {run ? (
                <>
                  {/* Hero Score Header */}
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-[rgba(222,242,228,0.12)]">
                    <div>
                      <div className="text-[11px] font-mono-tabular uppercase tracking-[0.14em] text-[#B8C6BC]">
                        CUTLINE #{issueStr} · {isToday ? 'DAILY RANKED' : practice ? 'PRACTICE · UNRANKED' : 'ARCHIVE PRACTICE'}
                      </div>
                      <div className="mt-1 flex items-baseline gap-2.5">
                        <span className="text-3xl sm:text-4xl font-bold font-mono-tabular tracking-tight text-[#F3EFE4]">
                          {run.averageAccuracy.toFixed(1)}%
                        </span>
                        <span className="px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider rounded bg-[#264636] text-[#8EF0B6] border border-[rgba(142,240,182,0.3)]">
                          {run.rankTitle}
                        </span>
                      </div>
                      {loneBlades.length > 0 && (
                        <div className="mt-1.5 inline-block px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider rounded bg-[#3A2F12] text-[#F6D77E] border border-[rgba(246,215,126,0.45)]">
                          Lone Blade ×{loneBlades.length}
                        </div>
                      )}
                    </div>
                    <div className="text-right font-mono-tabular">
                      <div className="text-[11px] text-[#B8C6BC]">TIME</div>
                      <div className="text-sm font-bold text-[#F3EFE4]">
                        {(run.durationMs / 1000).toFixed(1)}s
                      </div>
                    </div>
                  </div>

                  {/* Quick Subreddit & Streak Stats Grid */}
                  {!practice && (
                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-md bg-[#16231C] border border-[rgba(222,242,228,0.12)] p-2 text-center">
                        <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#B8C6BC]">
                          Sub Rank
                        </div>
                        <div className="text-sm font-bold font-mono-tabular text-[#F3EFE4] mt-0.5">
                          {subredditStats.userRankToday
                            ? `#${subredditStats.userRankToday} / ${subredditStats.playersToday}`
                            : `${subredditStats.playersToday} played`}
                        </div>
                      </div>
                      <div className="rounded-md bg-[#16231C] border border-[rgba(222,242,228,0.12)] p-2 text-center">
                        <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#B8C6BC]">
                          Streak
                        </div>
                        <div className="text-sm font-bold font-mono-tabular text-[#E8B84B] mt-0.5">
                          {profile.currentStreak}d (Best {profile.bestStreak}d)
                        </div>
                      </div>
                      <div className="rounded-md bg-[#16231C] border border-[rgba(222,242,228,0.12)] p-2 text-center">
                        <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#B8C6BC]">
                          Sub Avg
                        </div>
                        <div className="text-sm font-bold font-mono-tabular text-[#F3EFE4] mt-0.5">
                          {subredditStats.averageScoreToday !== null
                            ? `${subredditStats.averageScoreToday.toFixed(1)}%`
                            : '--'}
                        </div>
                      </div>
                    </div>
                  )}

                  {isToday && (
                    <div className="rounded-md bg-[#16231C] border border-[rgba(222,242,228,0.12)] px-3 py-2 text-[11px] font-mono-tabular text-[#C6D6CB]">
                      {buildStreakLine(profile.currentStreak, true, profile.isLoggedIn) ??
                        'Sign in to Reddit to keep a streak.'}{' '}
                      <span className="text-[#E8B84B]">
                        Next sheet in {formatCountdown(msUntilNextSheet())}.
                      </span>
                    </div>
                  )}

                  {/* 3-Cut Mini Visual Breakdown */}
                  <div className="space-y-2">
                    {run.cuts.map((cut, idx) => {
                      const ch = puzzle.cuts[idx]!;
                      const targetSmall = Math.round(ch.targetSmallRatio * 100);
                      const targetLarge = 100 - targetSmall;
                      return (
                        <div
                          key={ch.shapeId}
                          className="flex items-center justify-between gap-2.5 rounded-md bg-[#16231C] border border-[rgba(222,242,228,0.1)] p-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <MiniSlicedThumb polygon={ch.polygon} stock={ch.stock} line={cut.line} />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#F3EFE4] truncate">
                                0{idx + 1}. {ch.shapeName}
                                {loneBlades.includes(idx) && (
                                  <span className="ml-1.5 text-[10px] font-bold uppercase text-[#F6D77E]">
                                    Lone Blade
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-mono-tabular text-[#B8C6BC]">
                                Goal {targetSmall}/{targetLarge} · You {cut.smallPercent.toFixed(1)}/
                                {cut.largePercent.toFixed(1)}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0 font-mono-tabular">
                            <div
                              className={`text-sm font-bold ${
                                cut.sealTorn
                                  ? 'text-[#FF857A]'
                                  : cut.finalAccuracy >= 98
                                    ? 'text-[#5EEAA0]'
                                    : 'text-[#F3EFE4]'
                              }`}
                            >
                              {cut.finalAccuracy.toFixed(1)}%
                            </div>
                            <div className="text-[10px] uppercase tracking-wider text-[#B8C6BC]">
                              {cut.sealTorn ? 'SEAL TORN' : cut.grade}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Master Cut bonus: unlocked by a 95%+ average, never ranked */}
                  {masterUnlocked ? (
                    <button
                      type="button"
                      onClick={onStartMasterCut}
                      className="w-full rounded-md border border-[rgba(246,215,126,0.5)] bg-[#3A2F12] px-3 py-2.5 text-left cursor-pointer hover:bg-[#46391A]"
                    >
                      <div className="text-xs font-bold uppercase tracking-wider text-[#F6D77E]">
                        Master Cut unlocked
                      </div>
                      <div className="text-[11px] font-mono-tabular text-[#E7D9A8]">
                        One extra, harder sheet. Unranked. Tap to try it.
                      </div>
                    </button>
                  ) : (
                    <div className="rounded-md border border-[rgba(222,242,228,0.12)] bg-[#16231C] px-3 py-2 text-[11px] font-mono-tabular text-[#B8C6BC]">
                      Master Cut (bonus sheet) unlocks at a 95% average. Yours: {run.averageAccuracy.toFixed(1)}%.
                    </div>
                  )}

                  {/* Guest sign-in reminder (non-blocking) */}
                  {!profile.isLoggedIn && (
                    <div className="rounded-md bg-[#2A3321] border border-[rgba(232,184,75,0.35)] px-3 py-2 text-xs text-[#F3DFAD]">
                      Playing as Guest. Sign in to Reddit to save your streak, join the r/
                      {subredditStats.subredditName} leaderboard, and unlock user flair.
                    </div>
                  )}

                  {/* Community Action Buttons (Explicit User Consent) */}
                  <div className="space-y-2 pt-1">
                    {isToday && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => void onShareComment()}
                          disabled={sharingBusy || !profile.isLoggedIn}
                          className="studio-btn-primary px-3 py-2.5 text-xs flex items-center justify-center gap-1.5"
                        >
                          <CommentShareIcon className="w-4 h-4 shrink-0" />
                          <span>
                            {sharingBusy
                              ? 'Posting...'
                              : run.sharedCommentUrl
                                ? 'Shared in Comments'
                                : 'Post to Comments'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void onClaimFlair()}
                          disabled={flairBusy || !profile.isLoggedIn || alreadyEquipped}
                          className="studio-btn-secondary px-3 py-2.5 text-xs flex items-center justify-center gap-1.5"
                        >
                          <BadgeFlairIcon className="w-4 h-4 shrink-0 text-[#E8B84B]" />
                          <span className="truncate">
                            {flairBusy
                              ? 'Updating...'
                              : alreadyEquipped
                                ? 'Flair Equipped'
                                : 'Equip Sub Flair'}
                          </span>
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopy()}
                        className="studio-btn-secondary flex-1 px-3 py-2 text-xs flex items-center justify-center gap-1.5"
                      >
                        <CopyIcon className="w-3.5 h-3.5" />
                        <span>{copied ? 'Copied Scorecard!' : 'Copy Spoiler-Free Card'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={onReplayPractice}
                        className="studio-btn-primary px-3.5 py-2 text-xs whitespace-nowrap"
                      >
                        {isToday ? 'Practice Again' : 'Retry Sheets'}
                      </button>
                    </div>

                    {(shareStatus || flairStatus) && (
                      <div className="rounded bg-[#16231C] border border-[rgba(94,234,160,0.3)] px-2.5 py-1.5 text-[11px] text-[#9BF5C4] font-mono-tabular">
                        {shareStatus ?? flairStatus}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="py-6 text-center space-y-2">
                  <div className="text-sm font-semibold text-[#F3EFE4]">
                    Finish all 3 sheets to unlock Today&apos;s Studio Card
                  </div>
                  <p className="text-xs text-[#B8C6BC]">
                    Your daily accuracy, subreddit rank, and spoiler-free comment card appear here.
                  </p>
                  {canCloseToBoard && (
                    <button
                      type="button"
                      onClick={onClose}
                      className="studio-btn-primary mt-2 px-4 py-2 text-xs"
                    >
                      Return to Cutting Mat
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {openTab === 'leaderboard' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#F3EFE4]">
                    r/{subredditStats.subredditName} · Issue #{issueStr}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-[#B8C6BC]">
                    {subredditStats.playersToday} daily{' '}
                    {subredditStats.playersToday === 1 ? 'cutter' : 'cutters'}
                    {subredditStats.averageScoreToday !== null
                      ? ` · Avg ${subredditStats.averageScoreToday.toFixed(1)}%`
                      : ''}
                  </div>
                </div>
                <span className="text-[10px] font-mono-tabular px-2 py-0.5 rounded bg-[#16231C] border border-[rgba(222,242,228,0.16)] text-[#B8C6BC]">
                  TOP 10
                </span>
              </div>

              {leaderboard.length === 0 ? (
                <div className="rounded-md bg-[#16231C] border border-[rgba(222,242,228,0.12)] p-5 text-center text-xs text-[#B8C6BC]">
                  No completed runs recorded for Issue #{issueStr} yet. Finish all 3 sheets to claim
                  the #1 spot!
                </div>
              ) : (
                <div className="space-y-1.5">
                  {leaderboard.map((entry) => (
                    <div
                      key={`${entry.rank}-${entry.username}`}
                      className={`flex items-center justify-between gap-2.5 rounded-md px-2.5 py-2 border ${
                        entry.isCurrentUser
                          ? 'bg-[#243D30] border-[rgba(94,234,160,0.45)]'
                          : 'bg-[#16231C] border-[rgba(222,242,228,0.1)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 text-center font-mono-tabular text-xs font-bold ${
                            entry.rank === 1
                              ? 'text-[#E8B84B]'
                              : entry.rank === 2
                                ? 'text-[#D6E0DA]'
                                : entry.rank === 3
                                  ? 'text-[#D9825B]'
                                  : 'text-[#8FA096]'
                          }`}
                        >
                          {String(entry.rank).padStart(2, '0')}
                        </span>

                        {entry.snoovatarUrl ? (
                          <img
                            src={entry.snoovatarUrl}
                            alt={`u/${entry.username}`}
                            className="w-7 h-7 rounded-full object-cover bg-[#23362C] border border-[rgba(222,242,228,0.2)] shrink-0"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-[#263B30] border border-[rgba(222,242,228,0.2)] flex items-center justify-center text-[11px] font-bold text-[#F3EFE4] shrink-0 uppercase">
                            {entry.username.slice(0, 2)}
                          </div>
                        )}

                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#F3EFE4] truncate">
                            u/{entry.username}
                          </div>
                          <div className="text-[10px] font-mono-tabular text-[#B8C6BC]">
                            {entry.rankTitle} · {entry.streak}d streak
                          </div>
                        </div>
                      </div>

                      <div className="font-mono-tabular text-sm font-bold text-[#F3EFE4] shrink-0">
                        {entry.averageAccuracy.toFixed(1)}%
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {openTab === 'archive' && (
            <div className="space-y-2.5">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#F3EFE4]">
                  Past 7 Daily Issues
                </div>
                <div className="text-[11px] text-[#B8C6BC]">
                  Replay any past sheet in unranked Practice Mode. Today&apos;s ranked sheet resets
                  at 00:00 UTC.
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {archiveDays.map((item) => {
                  const active = item.dayKey === puzzle.dayKey;
                  return (
                    <button
                      key={item.dayKey}
                      type="button"
                      onClick={() => onSelectArchiveDay(item.dayKey)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#264133] border-[rgba(94,234,160,0.45)]'
                          : 'bg-[#16231C] border-[rgba(222,242,228,0.12)] hover:border-[rgba(222,242,228,0.3)]'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold font-mono-tabular text-[#F3EFE4]">
                          ISSUE #{String(item.issueNumber).padStart(3, '0')} · {item.dateLabel}
                        </div>
                        <div className="text-[11px] text-[#B8C6BC]">
                          {item.isToday ? "Today's Official Ranked Daily" : 'Practice Sheet (Unranked)'}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-mono-tabular uppercase px-2 py-0.5 rounded font-semibold ${
                          item.isToday
                            ? 'bg-[#D94B38] text-[#FAF6EC]'
                            : 'bg-[rgba(243,239,228,0.08)] text-[#D6E2DA]'
                        }`}
                      >
                        {active ? 'Active' : item.isToday ? 'Today' : 'Play'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
