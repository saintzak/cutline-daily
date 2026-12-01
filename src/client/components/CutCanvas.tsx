import { useCallback, useEffect, useRef, useState } from 'react';
import { CANVAS_COORD_SIZE, evaluateCut } from '../../shared/geometry';
import type {
  CutChallenge,
  CutCloudSummary,
  CutEvaluation,
  CutLine,
} from '../../shared/types';
import { studioAudio } from '../engine/audio';
import {
  CuttingMatCache,
  renderCutlineFrame,
  spawnCutParticles,
  stepParticles,
  type FiberParticle,
} from '../engine/canvasRenderer';

interface CutCanvasProps {
  challenge: CutChallenge;
  evaluation: CutEvaluation | null;
  submittedLine: CutLine | null;
  cutCloud: CutCloudSummary | null;
  showOptimal: boolean;
  showCloud: boolean;
  showFirstCutHint: boolean;
  onCommitCut: (line: CutLine, evaluation: CutEvaluation) => void;
  onInvalidCut: (message: string) => void;
}

export function CutCanvas({
  challenge,
  evaluation,
  submittedLine,
  cutCloud,
  showOptimal,
  showCloud,
  showFirstCutHint,
  onCommitCut,
  onInvalidCut,
}: CutCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const matCacheRef = useRef<CuttingMatCache | null>(null);

  const [boardPx, setBoardPx] = useState<number>(360);

  // Mutable animation refs (zero React re-renders during 60fps pointer drags & physics)
  const dragLineRef = useRef<CutLine | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const particlesRef = useRef<FiberParticle[]>([]);
  const sliceStartMsRef = useRef<number>(0);
  const entryStartMsRef = useRef<number>(0);

  const stateRef = useRef({
    challenge,
    evaluation,
    submittedLine,
    cutCloud,
    showOptimal,
    showCloud,
    showFirstCutHint,
  });

  useEffect(() => {
    stateRef.current = {
      challenge,
      evaluation,
      submittedLine,
      cutCloud,
      showOptimal,
      showCloud,
      showFirstCutHint,
    };
  }, [challenge, evaluation, submittedLine, cutCloud, showOptimal, showCloud, showFirstCutHint]);

  // Reset drag & trigger smooth slide-in animation whenever the active sheet changes
  const challengeKey = `${challenge.index}:${challenge.shapeId}:${challenge.area}`;
  useEffect(() => {
    entryStartMsRef.current = performance.now();
    dragLineRef.current = null;
    activePointerIdRef.current = null;
    particlesRef.current = [];
  }, [challengeKey]);

  // Trigger slice physics & fiber burst whenever a new evaluation arrives
  useEffect(() => {
    if (evaluation && submittedLine) {
      sliceStartMsRef.current = performance.now();
      particlesRef.current = spawnCutParticles(submittedLine, challenge, evaluation.sealTorn);
    }
  }, [evaluation, submittedLine, challenge]);

  // Keep canvas strictly square and cleanly fitted within available container space
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const side = Math.max(220, Math.floor(Math.min(rect.width, rect.height)));
      setBoardPx(side);
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Main 60fps Canvas render loop
  useEffect(() => {
    if (!matCacheRef.current) {
      matCacheRef.current = new CuttingMatCache();
    }
    if (entryStartMsRef.current === 0) {
      entryStartMsRef.current = performance.now();
    }

    let rafId = 0;
    let lastMs = performance.now();

    const frame = (nowMs: number) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      const canvas = canvasRef.current;
      const matCache = matCacheRef.current;
      if (canvas && matCache) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const targetW = Math.round(boardPx * dpr);
        if (canvas.width !== targetW || canvas.height !== targetW) {
          canvas.width = targetW;
          canvas.height = targetW;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          stepParticles(particlesRef.current, dtSec);
          const cur = stateRef.current;
          renderCutlineFrame(ctx, targetW, matCache, {
            challenge: cur.challenge,
            dragLine: dragLineRef.current,
            evaluation: cur.evaluation,
            submittedLine: cur.submittedLine,
            cutCloud: cur.cutCloud,
            showOptimal: cur.showOptimal,
            showCloud: cur.showCloud,
            sliceElapsedMs: cur.evaluation ? nowMs - sliceStartMsRef.current : 0,
            entryProgress: (nowMs - entryStartMsRef.current) / 340,
            showFirstCutHint: cur.showFirstCutHint,
            nowMs,
            particles: particlesRef.current,
          });
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [boardPx]);

  const toBoardCoord = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 500, y: 500 };
    const rect = canvas.getBoundingClientRect();
    const rx = ((clientX - rect.left) / (rect.width || 1)) * CANVAS_COORD_SIZE;
    const ry = ((clientY - rect.top) / (rect.height || 1)) * CANVAS_COORD_SIZE;
    return {
      x: Math.max(10, Math.min(CANVAS_COORD_SIZE - 10, rx)),
      y: Math.max(10, Math.min(CANVAS_COORD_SIZE - 10, ry)),
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stateRef.current.evaluation) return;
    if (activePointerIdRef.current !== null) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Safe fallback on webviews or synthetic pointer events
    }
    activePointerIdRef.current = e.pointerId;
    const pt = toBoardCoord(e.clientX, e.clientY);
    dragLineRef.current = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
    studioAudio.playBladeTouch();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    if (!dragLineRef.current) return;
    e.preventDefault();
    const pt = toBoardCoord(e.clientX, e.clientY);
    dragLineRef.current = {
      ...dragLineRef.current,
      x2: pt.x,
      y2: pt.y,
    };
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    const line = dragLineRef.current;
    activePointerIdRef.current = null;
    dragLineRef.current = null;
    if (!line || stateRef.current.evaluation) return;

    const pt = toBoardCoord(e.clientX, e.clientY);
    const finalLine: CutLine = { x1: line.x1, y1: line.y1, x2: pt.x, y2: pt.y };
    const result = evaluateCut(stateRef.current.challenge, finalLine);

    if (!result.valid) {
      studioAudio.playInvalid();
      if (result.invalidReason === 'too-short') {
        onInvalidCut('Drag a full stroke across the paper to slice.');
      } else {
        onInvalidCut('Blade missed the sheet — swipe cleanly across the paper.');
      }
      return;
    }

    studioAudio.playSlice(result.finalAccuracy, result.sealTorn);
    onCommitCut(finalLine, result);
  };

  return (
    <div
      ref={containerRef}
      className="relative flex-1 min-h-0 w-full flex items-center justify-center p-1.5 sm:p-2.5"
    >
      <div
        style={{ width: boardPx, height: boardPx }}
        className="relative rounded-lg overflow-hidden border border-[rgba(222,242,228,0.22)] shadow-[0_8px_28px_rgba(6,12,9,0.55)]"
      >
        <canvas
          ref={canvasRef}
          style={{ width: boardPx, height: boardPx, touchAction: 'none' }}
          className={evaluation ? 'block cursor-default' : 'block cursor-crosshair'}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={() => {
            activePointerIdRef.current = null;
            dragLineRef.current = null;
          }}
        />
      </div>
    </div>
  );
}
