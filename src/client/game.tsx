import './index.css';

import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { showToast } from '@devvit/web/client';
import { generateDailyPuzzle, generateMasterCut, getUtcDayKey } from '../shared/daily';
import { evaluateCut, rankTitleFromAverage } from '../shared/geometry';
import { buildDebateLine, isLoneBlade, loneBladeIndices } from '../shared/insights';
import { buildSpoilerFreeComment } from '../shared/shareCard';
import type {
  CutChallenge,
  CutEvaluation,
  CutLine,
  DailyRunSummary,
  InitResponse,
} from '../shared/types';
import { CutCanvas } from './components/CutCanvas';
import {
  BladeMarkIcon,
  CalendarIcon,
  SoundOffIcon,
  SoundOnIcon,
  TrophyIcon,
} from './components/Icons';
import { SummaryModal } from './components/SummaryModal';
import { studioAudio } from './engine/audio';
import {
  claimUserFlair,
  fetchInit,
  shareResultComment,
  submitDailyRun,
} from './lib/apiClient';

/** Daily average needed to unlock the optional Master Cut bonus sheet. */
const MASTER_CUT_UNLOCK = 95;

function buildCutNudge(ev: CutEvaluation, targetSmallRatio: number): string | null {
  if (ev.sealTorn) return 'Wax seal cracked. Angle the blade around it next time.';
  const targetSmall = Math.round(Math.min(targetSmallRatio, 1 - targetSmallRatio) * 1000) / 10;
  const delta = ev.smallPercent - targetSmall;
  if (ev.finalAccuracy >= 96) {
    if (Math.abs(delta) < 0.1) return null;
    return `So close: ${ev.smallPercent.toFixed(1)}% against ${targetSmall.toFixed(1)}%. A hair to the ${delta < 0 ? 'larger' : 'smaller'} side.`;
  }
  if (Math.abs(delta) < 0.5) return null;
  const side = delta < 0 ? 'larger' : 'smaller';
  return `Small piece ${ev.smallPercent.toFixed(1)}%, aim for ${targetSmall.toFixed(1)}%. Slide the line toward the ${side} piece.`;
}

/** Builds a run summary on the client for unranked practice, so nothing is sent to the server. */
function buildPracticeRun(
  dayKey: string,
  issueNumber: number,
  lines: [CutLine, CutLine, CutLine],
  evals: [CutEvaluation, CutEvaluation, CutEvaluation],
  durationMs: number
): DailyRunSummary {
  const records = evals.map((ev, idx) => ({
    cutIndex: idx as 0 | 1 | 2,
    line: lines[idx]!,
    smallPercent: ev.smallPercent,
    largePercent: ev.largePercent,
    finalAccuracy: ev.finalAccuracy,
    sealTorn: ev.sealTorn,
    grade: ev.grade,
    tribe: ev.tribe,
    bucketKey: ev.bucketKey,
  })) as DailyRunSummary['cuts'];
  const avg =
    Math.round(((evals[0].finalAccuracy + evals[1].finalAccuracy + evals[2].finalAccuracy) / 3) * 10) /
    10;
  return {
    dayKey,
    issueNumber,
    averageAccuracy: avg,
    rankTitle: rankTitleFromAverage(avg),
    durationMs,
    cuts: records,
    completedAt: new Date().toISOString(),
  };
}

export function GameApp() {
  const [initData, setInitData] = useState<InitResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeCutIndex, setActiveCutIndex] = useState<0 | 1 | 2>(0);
  const [cutLines, setCutLines] = useState<[CutLine | null, CutLine | null, CutLine | null]>([
    null,
    null,
    null,
  ]);
  const [cutEvals, setCutEvals] = useState<
    [CutEvaluation | null, CutEvaluation | null, CutEvaluation | null]
  >([null, null, null]);
  const [completedRun, setCompletedRun] = useState<DailyRunSummary | null>(null);
  const [spoilerComment, setSpoilerComment] = useState<string>('');
  const [modalTab, setModalTab] = useState<'summary' | 'leaderboard' | 'archive' | null>(null);

  const [showCloud, setShowCloud] = useState(true);
  const [showOptimal, setShowOptimal] = useState(true);
  const [muted, setMuted] = useState(false);
  const [hasEverCut, setHasEverCut] = useState(false);
  // Unranked replay of the day's sheets, and the optional Master Cut bonus sheet
  const [practiceMode, setPracticeMode] = useState(false);
  const [playingBonus, setPlayingBonus] = useState(false);
  const [bonusLine, setBonusLine] = useState<CutLine | null>(null);
  const [bonusEval, setBonusEval] = useState<CutEvaluation | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [flairStatus, setFlairStatus] = useState<string | null>(null);
  const [sharingBusy, setSharingBusy] = useState(false);
  const [flairBusy, setFlairBusy] = useState(false);

  const runStartMsRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);

  const flashBanner = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const applyInitPayload = useCallback((data: InitResponse) => {
    setInitData(data);
    setPracticeMode(false);
    setPlayingBonus(false);
    setBonusLine(null);
    setBonusEval(null);
    if (data.existingRun) {
      const restoredLines: [CutLine, CutLine, CutLine] = [
        data.existingRun.cuts[0].line,
        data.existingRun.cuts[1].line,
        data.existingRun.cuts[2].line,
      ];
      const restoredEvals: [CutEvaluation, CutEvaluation, CutEvaluation] = [
        evaluateCut(data.puzzle.cuts[0], restoredLines[0]),
        evaluateCut(data.puzzle.cuts[1], restoredLines[1]),
        evaluateCut(data.puzzle.cuts[2], restoredLines[2]),
      ];
      setCutLines(restoredLines);
      setCutEvals(restoredEvals);
      setCompletedRun(data.existingRun);
      setActiveCutIndex(2);
      setHasEverCut(true);
      setSpoilerComment(
        buildSpoilerFreeComment(
          data.puzzle,
          data.existingRun,
          Math.max(1, data.profile.currentStreak),
          data.subredditStats,
          data.cutClouds,
          true
        )
      );
      setModalTab('summary');
    } else {
      setCutLines([null, null, null]);
      setCutEvals([null, null, null]);
      setCompletedRun(null);
      setActiveCutIndex(0);
      setSpoilerComment('');
      setModalTab(null);
      runStartMsRef.current = Date.now();
    }
    setLoading(false);
  }, []);

  const loadDay = useCallback(
    async (dayKey?: string) => {
      setLoading(true);
      setShareStatus(null);
      setFlairStatus(null);
      const data = await fetchInit(dayKey);
      applyInitPayload(data);
    },
    [applyInitPayload]
  );

  useEffect(() => {
    let active = true;
    void fetchInit().then((data) => {
      if (active) applyInitPayload(data);
    });
    return () => {
      active = false;
    };
  }, [applyInitPayload]);

  // Keyboard Escape closes modal cleanly on desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && modalTab !== null) {
        setModalTab(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalTab]);

  const todayKey = getUtcDayKey();
  const puzzle = initData?.puzzle ?? generateDailyPuzzle(todayKey);
  const isToday = puzzle.dayKey === todayKey;
  const masterCut: CutChallenge = useMemo(() => generateMasterCut(puzzle.dayKey), [puzzle.dayKey]);
  const activeChallenge = playingBonus ? masterCut : puzzle.cuts[activeCutIndex];
  const currentEval = playingBonus ? bonusEval : cutEvals[activeCutIndex];
  const currentLine = playingBonus ? bonusLine : cutLines[activeCutIndex];
  const currentCloud = playingBonus ? null : (initData?.cutClouds[activeCutIndex] ?? null);

  const handleCommitCut = useCallback(
    (line: CutLine, evaluation: CutEvaluation) => {
      setHasEverCut(true);
      setToastMsg(null);

      if (playingBonus) {
        setBonusLine(line);
        setBonusEval(evaluation);
        return;
      }

      const nextLines: [CutLine | null, CutLine | null, CutLine | null] = [...cutLines] as [
        CutLine | null,
        CutLine | null,
        CutLine | null,
      ];
      const nextEvals: [CutEvaluation | null, CutEvaluation | null, CutEvaluation | null] = [
        ...cutEvals,
      ] as [CutEvaluation | null, CutEvaluation | null, CutEvaluation | null];

      nextLines[activeCutIndex] = line;
      nextEvals[activeCutIndex] = evaluation;
      setCutLines(nextLines);
      setCutEvals(nextEvals);

      // If all 3 cuts are now finished, submit immediately to the server in background
      if (nextLines[0] && nextLines[1] && nextLines[2]) {
        const durationMs = Math.max(1500, Date.now() - runStartMsRef.current);
        if (practiceMode) {
          // Unranked replay: score it locally, never touch the server or the leaderboard
          setCompletedRun(
            buildPracticeRun(
              puzzle.dayKey,
              puzzle.issueNumber,
              [nextLines[0], nextLines[1], nextLines[2]],
              [nextEvals[0]!, nextEvals[1]!, nextEvals[2]!],
              durationMs
            )
          );
          studioAudio.playCompleteFanfare();
          return;
        }
        void submitDailyRun({
          dayKey: puzzle.dayKey,
          durationMs,
          cuts: [nextLines[0], nextLines[1], nextLines[2]],
        }).then((resp) => {
          setCompletedRun(resp.run);
          setSpoilerComment(resp.spoilerFreeComment);
          setInitData((prev) =>
            prev
              ? {
                  ...prev,
                  profile: resp.profile,
                  subredditStats: resp.subredditStats,
                  cutClouds: resp.cutClouds,
                  leaderboard: resp.leaderboard,
                  existingRun: isToday ? resp.run : prev.existingRun,
                }
              : prev
          );
          studioAudio.playCompleteFanfare();
        });
      }
    },
    [activeCutIndex, cutEvals, cutLines, isToday, playingBonus, practiceMode, puzzle.dayKey, puzzle.issueNumber]
  );

  const handleNextStep = () => {
    if (playingBonus) {
      setPlayingBonus(false);
      setModalTab('summary');
      return;
    }
    if (activeCutIndex < 2) {
      studioAudio.playSheetSlide();
      setActiveCutIndex((prev) => (prev + 1) as 0 | 1 | 2);
      return;
    }
    setModalTab('summary');
  };

  const handleShareComment = async () => {
    setSharingBusy(true);
    setShareStatus(null);
    try {
      const resp = await shareResultComment(puzzle.dayKey);
      if (resp.commentText) {
        setSpoilerComment(resp.commentText);
        try {
          await navigator.clipboard.writeText(resp.commentText);
        } catch {
          // Clipboard optional inside sandboxed iframes
        }
      }
      setShareStatus(resp.message);
      if (resp.ok) {
        try {
          showToast(resp.message);
        } catch {
          // Safe fallback outside Reddit host
        }
        setCompletedRun((prev) =>
          prev ? { ...prev, sharedCommentUrl: resp.commentUrl ?? 'shared' } : prev
        );
      }
    } finally {
      setSharingBusy(false);
    }
  };

  const handleClaimFlair = async () => {
    setFlairBusy(true);
    setFlairStatus(null);
    try {
      const resp = await claimUserFlair();
      setFlairStatus(resp.message);
      if (resp.ok) {
        try {
          showToast(resp.message);
        } catch {
          // Safe fallback outside Reddit host
        }
        setInitData((prev) =>
          prev
            ? {
                ...prev,
                profile: { ...prev.profile, claimedFlairId: resp.flair.id },
              }
            : prev
        );
      }
    } finally {
      setFlairBusy(false);
    }
  };

  const handleReplayPractice = () => {
    studioAudio.playSheetSlide();
    setCutLines([null, null, null]);
    setCutEvals([null, null, null]);
    setCompletedRun(null);
    setActiveCutIndex(0);
    setModalTab(null);
    setPracticeMode(true);
    setPlayingBonus(false);
    runStartMsRef.current = Date.now();
  };

  const handleStartMasterCut = () => {
    studioAudio.playSheetSlide();
    setBonusLine(null);
    setBonusEval(null);
    setPlayingBonus(true);
    setModalTab(null);
  };

  const cutNudge = currentEval ? buildCutNudge(currentEval, activeChallenge.targetSmallRatio) : null;

  // The viewer's own cut is already inside the Cut Cloud once the ranked run is saved.
  const ownCutCounted = Boolean(initData?.existingRun) && !practiceMode;
  const subName = initData?.subredditStats.subredditName ?? 'sub';
  const currentLoneBlade = currentEval
    ? isLoneBlade(currentEval, currentCloud, ownCutCounted)
    : false;
  const loneBlades =
    completedRun && initData ? loneBladeIndices(completedRun, initData.cutClouds, ownCutCounted) : [];

  const rankedView = isToday && !practiceMode;
  const issueStr = String(puzzle.issueNumber).padStart(3, '0');
  const targetSmall = Math.round(activeChallenge.targetSmallRatio * 100);
  const targetLarge = 100 - targetSmall;

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#14201A] text-[#F3EFE4] overflow-hidden select-none">
      {/* 1. Compact Studio Top Bar */}
      <header className="shrink-0 h-12 px-2.5 sm:px-4 border-b border-[rgba(222,242,228,0.14)] bg-[#16231C] flex items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink">
          <BladeMarkIcon
            className={`w-4 h-4 text-[#D94B38] shrink-0 ${playingBonus ? 'hidden sm:block' : ''}`}
          />
          <span className="font-bold tracking-[-0.03em] text-sm sm:text-base text-[#F3EFE4] shrink-0">
            CUTLINE
          </span>
          <span
            className={`font-mono-tabular text-[11px] px-1.5 py-0.5 rounded border shrink-0 ${
              rankedView
                ? 'hidden sm:inline-block bg-[#203329] border-[rgba(222,242,228,0.18)] text-[#C6D6CB]'
                : 'bg-[#382C16] border-[rgba(232,184,75,0.4)] text-[#F2D185]'
            }`}
          >
            {rankedView ? (
              `#${issueStr}`
            ) : (
              <>
                <span className="sm:hidden">PRAC</span>
                <span className="hidden sm:inline">PRACTICE</span>
              </>
            )}
          </span>
        </div>

        {/* 3-Sheet Progress Pips (clickable after completion to review any sheet) */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {([0, 1, 2] as const).map((idx) => {
            const ev = cutEvals[idx];
            const isCurrent = !playingBonus && activeCutIndex === idx;
            const clickable = Boolean(ev || completedRun);
            return (
              <button
                key={idx}
                type="button"
                disabled={!clickable}
                onClick={() => {
                  if (!clickable) return;
                  setPlayingBonus(false);
                  setActiveCutIndex(idx);
                }}
                className={`h-7 px-1 sm:px-2 rounded text-[11px] font-mono-tabular font-semibold border transition-colors ${
                  isCurrent
                    ? 'bg-[#F3EFE4] text-[#14201A] border-[#F3EFE4]'
                    : ev
                      ? 'bg-[#21382C] text-[#9BF5C4] border-[rgba(94,234,160,0.35)] cursor-pointer'
                      : 'bg-[#192820] text-[#7E9286] border-[rgba(222,242,228,0.12)]'
                }`}
              >
                {ev ? `${ev.finalAccuracy.toFixed(0)}%` : `0${idx + 1}`}
              </button>
            );
          })}
          {playingBonus && (
            <span className="h-7 px-2 rounded text-[11px] font-mono-tabular font-semibold border inline-flex items-center bg-[#F6D77E] text-[#14201A] border-[#F6D77E]">
              {bonusEval ? `${bonusEval.finalAccuracy.toFixed(0)}%` : 'M'}
            </span>
          )}
        </div>

        {/* Utility Icons: Leaderboard, Archive, Audio */}
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setModalTab('leaderboard')}
            title="Subreddit Leaderboard"
            className="w-8 h-8 rounded flex items-center justify-center text-[#C4D2C8] hover:text-[#F3EFE4] hover:bg-[rgba(243,239,228,0.08)] cursor-pointer"
          >
            <TrophyIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setModalTab('archive')}
            title="7-Day Archive"
            className="w-8 h-8 rounded flex items-center justify-center text-[#C4D2C8] hover:text-[#F3EFE4] hover:bg-[rgba(243,239,228,0.08)] cursor-pointer"
          >
            <CalendarIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setMuted(studioAudio.toggleMute())}
            title={muted ? 'Unmute Sound' : 'Mute Sound'}
            className="w-8 h-8 rounded flex items-center justify-center text-[#C4D2C8] hover:text-[#F3EFE4] hover:bg-[rgba(243,239,228,0.08)] cursor-pointer"
          >
            {muted ? <SoundOffIcon className="w-4 h-4" /> : <SoundOnIcon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* 2. Contextual Objective / Live Result Spec Bar */}
      <section className="shrink-0 px-3 sm:px-4 py-2 border-b border-[rgba(222,242,228,0.1)] bg-[#192820]">
        {!currentEval ? (
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#9FB2A6]">
                {playingBonus
                  ? `Master Cut · unranked bonus · ${activeChallenge.shapeName}`
                  : `Sheet 0${activeCutIndex + 1} of 03 · ${activeChallenge.shapeName}`}
              </div>
              <div className="text-sm sm:text-base font-bold text-[#F3EFE4] flex items-center gap-2 flex-wrap">
                <span>
                  Split{' '}
                  <span className="font-mono-tabular text-[#E8B84B]">
                    {targetSmall}% / {targetLarge}%
                  </span>
                </span>
                {activeChallenge.seal && (
                  <span className="text-[11px] font-mono-tabular px-1.5 py-0.5 rounded bg-[#4A1C19] text-[#FFB8B0] border border-[rgba(255,130,118,0.35)]">
                    AVOID WAX SEAL
                  </span>
                )}
              </div>
            </div>
            <div className="hidden sm:block text-xs font-mono-tabular text-[#9FB2A6] shrink-0">
              Drag 1 straight line across sheet
            </div>
          </div>
        ) : (
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={`text-lg sm:text-xl font-bold font-mono-tabular leading-none ${
                    currentEval.sealTorn
                      ? 'text-[#FF857A]'
                      : currentEval.finalAccuracy >= 98
                        ? 'text-[#5EEAA0]'
                        : 'text-[#F3EFE4]'
                  }`}
                >
                  {currentEval.finalAccuracy.toFixed(1)}%
                </span>
                <span className="text-[11px] font-mono-tabular uppercase font-bold px-1.5 py-0.5 rounded bg-[#233A2E] text-[#D8F5E3] border border-[rgba(222,242,228,0.2)]">
                  {currentEval.sealTorn ? 'SEAL TORN -15%' : currentEval.grade}
                </span>
                {currentLoneBlade && (
                  <span className="text-[11px] font-mono-tabular uppercase font-bold px-1.5 py-0.5 rounded bg-[#3A2F12] text-[#F6D77E] border border-[rgba(246,215,126,0.45)]">
                    Lone Blade
                  </span>
                )}
                <span className="hidden sm:inline text-xs font-mono-tabular text-[#9FB2A6]">
                  ({currentEval.smallPercent.toFixed(1)}% / {currentEval.largePercent.toFixed(1)}%)
                </span>
              </div>
              {cutNudge && (
                <div className="text-[11px] leading-snug font-mono-tabular text-[#B8C6BC] mt-0.5">
                  {cutNudge}
                </div>
              )}
              <div className="text-[11px] leading-snug font-mono-tabular text-[#E8C97E] mt-0.5">
                {playingBonus
                  ? 'Bonus sheet: not ranked, no streak change.'
                  : buildDebateLine(currentEval.tribe, currentCloud, subName, ownCutCounted)}
              </div>
            </div>

            <button
              type="button"
              onClick={handleNextStep}
              className="studio-btn-primary px-3.5 py-2 text-xs sm:text-sm shrink-0 whitespace-nowrap"
            >
              {playingBonus
                ? 'Back to Scorecard'
                : activeCutIndex < 2
                  ? `Next Sheet (0${activeCutIndex + 2}/03)`
                  : 'View Studio Card'}
            </button>
          </div>
        )}
      </section>

      {/* 3. Main 60fps 2D Canvas Cutting Mat */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-xs font-mono-tabular uppercase tracking-[0.16em] text-[#9FB2A6]">
            Preparing Cutting Mat...
          </div>
        </div>
      ) : (
        <CutCanvas
          challenge={activeChallenge}
          evaluation={currentEval}
          submittedLine={currentLine}
          cutCloud={currentCloud}
          showOptimal={showOptimal}
          showCloud={showCloud}
          showFirstCutHint={activeCutIndex === 0 && !hasEverCut && !currentEval}
          onCommitCut={handleCommitCut}
          onInvalidCut={flashBanner}
        />
      )}

      {/* 4. Compact Bottom Studio Legend / Feedback Strip */}
      <footer className="shrink-0 h-10 px-3 sm:px-4 border-t border-[rgba(222,242,228,0.12)] bg-[#16231C] flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
        {toastMsg ? (
          <div className="text-[#F5C58A] font-semibold truncate">{toastMsg}</div>
        ) : currentEval ? (
          <div className="flex items-center gap-3 overflow-x-auto">
            <button
              type="button"
              onClick={() => setShowCloud((v) => !v)}
              className={`flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                showCloud ? 'text-[#F4CE76]' : 'text-[#73877B] line-through'
              }`}
            >
              <span className="inline-block w-3 h-0.5 bg-[#F4CE76]" />
              <span>Sub Cut Cloud ({currentCloud?.totalCuts ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setShowOptimal((v) => !v)}
              className={`flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                showOptimal ? 'text-[#5EEAA0]' : 'text-[#73877B] line-through'
              }`}
            >
              <span className="inline-block w-3 h-0.5 border-t-2 border-dashed border-[#5EEAA0]" />
              <span>Optimal Cut</span>
            </button>
          </div>
        ) : (
          <div className="text-[#95A99D] truncate">
            {activeChallenge.seal
              ? 'One slice only · Avoid the crimson seal'
              : 'One slice only · Swipe edge to edge'}
          </div>
        )}

        <div className="shrink-0 text-[#8EA397]">
          {initData?.profile.username ? `u/${initData.profile.username}` : 'Guest Mode'}
        </div>
      </footer>

      {/* 5. Single Unified End-of-Run / Leaderboard / Archive Modal */}
      {modalTab && initData && (
        <SummaryModal
          openTab={modalTab}
          onChangeTab={setModalTab}
          onClose={() => setModalTab(null)}
          canCloseToBoard={true}
          puzzle={puzzle}
          isToday={rankedView}
          practice={practiceMode}
          masterUnlocked={Boolean(completedRun && completedRun.averageAccuracy >= MASTER_CUT_UNLOCK)}
          onStartMasterCut={handleStartMasterCut}
          run={completedRun}
          loneBlades={loneBlades}
          profile={initData.profile}
          subredditStats={initData.subredditStats}
          leaderboard={initData.leaderboard}
          archiveDays={initData.archiveDays}
          spoilerFreeComment={spoilerComment}
          onShareComment={handleShareComment}
          onClaimFlair={handleClaimFlair}
          onSelectArchiveDay={(day) => void loadDay(day)}
          onReplayPractice={handleReplayPractice}
          shareStatus={shareStatus}
          flairStatus={flairStatus}
          sharingBusy={sharingBusy}
          flairBusy={flairBusy}
        />
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameApp />
  </StrictMode>
);
