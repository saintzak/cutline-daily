import {
  CANVAS_COORD_SIZE,
  cutLineTearsSeal,
  lineFromAngleAndOffset,
  polygonArea,
  polygonCentroid,
} from '../../shared/geometry';
import type {
  CutChallenge,
  CutCloudSummary,
  CutEvaluation,
  CutLine,
  PaperStock,
  Point,
  Polygon,
  WaxSeal,
} from '../../shared/types';

export interface FiberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  alpha: number;
  color: string;
}

export interface PaperStyle {
  fill: string;
  edge: string;
  grain: string;
  ink: string;
  code: string;
}

export const PAPER_STYLES: Record<PaperStock, PaperStyle> = {
  ivory: {
    fill: '#F3EFE4',
    edge: '#D5CBB8',
    grain: 'rgba(62, 54, 42, 0.045)',
    ink: '#1E2822',
    code: '240 GSM · COTTON IVORY',
  },
  cobalt: {
    fill: '#2E5FA8',
    edge: '#1F447C',
    grain: 'rgba(240, 246, 255, 0.055)',
    ink: '#F3EFE4',
    code: '260 GSM · STUDIO COBALT',
  },
  terracotta: {
    fill: '#D4543B',
    edge: '#A33824',
    grain: 'rgba(255, 245, 232, 0.05)',
    ink: '#FAF4EB',
    code: '280 GSM · VERMILION FOLIO',
  },
  ochre: {
    fill: '#D89A2B',
    edge: '#AB7619',
    grain: 'rgba(30, 40, 34, 0.05)',
    ink: '#1B251F',
    code: '250 GSM · SAFFRON CARD',
  },
  sage: {
    fill: '#BCC9B5',
    edge: '#93A38B',
    grain: 'rgba(28, 42, 34, 0.05)',
    ink: '#1B251F',
    code: '240 GSM · ARCHIVAL SAGE',
  },
};

export interface RenderState {
  challenge: CutChallenge;
  dragLine: CutLine | null;
  evaluation: CutEvaluation | null;
  submittedLine: CutLine | null;
  cutCloud: CutCloudSummary | null;
  showOptimal: boolean;
  showCloud: boolean;
  sliceElapsedMs: number;
  entryProgress: number; // 0..1 sheet slide-in animation
  showFirstCutHint: boolean;
  nowMs: number;
  particles: FiberParticle[];
}

export function spawnCutParticles(
  line: CutLine,
  challenge: CutChallenge,
  sealTorn: boolean
): FiberParticle[] {
  const style = PAPER_STYLES[challenge.stock];
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  // Center spawn points near the polygon centroid projected onto the cut line
  const proj = (challenge.centroid.x - line.x1) * ux + (challenge.centroid.y - line.y1) * uy;
  const baseX = line.x1 + ux * proj;
  const baseY = line.y1 + uy * proj;

  const particles: FiberParticle[] = [];
  const count = sealTorn ? 30 : 22;

  for (let i = 0; i < count; i++) {
    const along = (Math.random() - 0.5) * 380;
    const side = Math.random() < 0.5 ? 1 : -1;
    const speed = 70 + Math.random() * 190;
    const isWax = sealTorn && i % 3 === 0;
    particles.push({
      x: baseX + ux * along + (Math.random() - 0.5) * 10,
      y: baseY + uy * along + (Math.random() - 0.5) * 10,
      vx: nx * side * speed + (Math.random() - 0.5) * 65,
      vy: ny * side * speed + (Math.random() - 0.5) * 65,
      size: isWax ? 7 + Math.random() * 6 : 5 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 9,
      alpha: 1,
      color: isWax ? '#B9251E' : i % 4 === 0 ? '#FFFFFF' : style.fill,
    });
  }
  return particles;
}

export function stepParticles(particles: FiberParticle[], dtSec: number): void {
  const drag = Math.pow(0.08, dtSec);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]!;
    p.x += p.vx * dtSec;
    p.y += p.vy * dtSec;
    p.vx *= drag;
    p.vy *= drag;
    p.rot += p.vrot * dtSec;
    p.alpha -= dtSec * 1.35;
    if (p.alpha <= 0.01) {
      particles.splice(i, 1);
    }
  }
}

/**
 * Generates and caches the Japanese Olfa-style green cutting mat background on an offscreen canvas.
 */
export class CuttingMatCache {
  private canvas: HTMLCanvasElement | null = null;
  private cachedSize = 0;

  public getMat(pixelSize: number): HTMLCanvasElement {
    const snapped = Math.max(256, Math.round(pixelSize));
    if (this.canvas && this.cachedSize === snapped) {
      return this.canvas;
    }

    const off = document.createElement('canvas');
    off.width = snapped;
    off.height = snapped;
    const ctx = off.getContext('2d');
    if (!ctx) return off;

    const s = snapped / CANVAS_COORD_SIZE;
    ctx.scale(s, s);

    // 1. Deep matte olive vinyl base (subtle radial vignette only, zero AI neon)
    const grad = ctx.createRadialGradient(500, 480, 90, 500, 500, 740);
    grad.addColorStop(0, '#24382E');
    grad.addColorStop(1, '#182620');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1000, 1000);

    // 2. Subtle matte cutting-mat texture dots (deterministic micro-grain)
    ctx.fillStyle = 'rgba(220, 240, 224, 0.025)';
    for (let i = 0; i < 650; i++) {
      const gx = ((i * 7919) % 997) + 1.5;
      const gy = ((i * 6271) % 991) + 4.5;
      ctx.fillRect(gx, gy, 1.8, 1.8);
    }

    const margin = 48;
    const innerSize = 1000 - margin * 2;
    const stepMinor = innerSize / 40;
    const stepMajor = innerSize / 10;

    // 3. Minor 5mm grid
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(214, 236, 220, 0.055)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 40; i++) {
      const pos = margin + i * stepMinor;
      ctx.moveTo(pos, margin);
      ctx.lineTo(pos, 1000 - margin);
      ctx.moveTo(margin, pos);
      ctx.lineTo(1000 - margin, pos);
    }
    ctx.stroke();

    // 4. Major 10mm grid
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(214, 236, 220, 0.13)';
    ctx.lineWidth = 1.25;
    for (let i = 0; i <= 10; i++) {
      const pos = margin + i * stepMajor;
      ctx.moveTo(pos, margin);
      ctx.lineTo(pos, 1000 - margin);
      ctx.moveTo(margin, pos);
      ctx.lineTo(1000 - margin, pos);
    }
    ctx.stroke();

    // 5. Outer studio drafting frame
    ctx.strokeStyle = 'rgba(222, 242, 228, 0.32)';
    ctx.lineWidth = 2;
    ctx.strokeRect(margin, margin, innerSize, innerSize);

    // 6. Subtle 45-degree corner reference rays (authentic cutting mat detail)
    ctx.save();
    ctx.beginPath();
    ctx.rect(margin, margin, innerSize, innerSize);
    ctx.clip();
    ctx.strokeStyle = 'rgba(222, 242, 228, 0.08)';
    ctx.setLineDash([7, 7]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(margin, 1000 - margin);
    ctx.lineTo(margin + 320, 1000 - margin - 320);
    ctx.moveTo(1000 - margin, 1000 - margin);
    ctx.lineTo(1000 - margin - 320, 1000 - margin - 320);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 7. Ruler tick marks & crisp monospace scale numerals
    ctx.fillStyle = 'rgba(222, 242, 228, 0.45)';
    ctx.strokeStyle = 'rgba(222, 242, 228, 0.38)';
    ctx.lineWidth = 1.2;
    ctx.font = '600 13px "JetBrains Mono", "SF Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const pos = margin + i * stepMinor;
      const isMajor = i % 4 === 0;
      const tickLen = isMajor ? 10 : 5;
      // Top edge ticks
      ctx.moveTo(pos, margin);
      ctx.lineTo(pos, margin - tickLen);
      // Bottom edge ticks
      ctx.moveTo(pos, 1000 - margin);
      ctx.lineTo(pos, 1000 - margin + tickLen);
      // Left edge ticks
      ctx.moveTo(margin, pos);
      ctx.lineTo(margin - tickLen, pos);
      // Right edge ticks
      ctx.moveTo(1000 - margin, pos);
      ctx.lineTo(1000 - margin + tickLen, pos);

      if (isMajor && i > 0 && i < 40) {
        const num = String(i / 4);
        ctx.fillText(num, pos, margin - 21);
        ctx.fillText(num, margin - 23, pos);
      }
    }
    ctx.stroke();

    // 8. Center crosshair mark
    ctx.strokeStyle = 'rgba(222, 242, 228, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(486, 500);
    ctx.lineTo(514, 500);
    ctx.moveTo(500, 486);
    ctx.lineTo(500, 514);
    ctx.stroke();

    // 9. Quiet bottom-right mat imprint
    ctx.fillStyle = 'rgba(222, 242, 228, 0.24)';
    ctx.font = '600 12px "JetBrains Mono", "SF Mono", Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.fillText('CUTLINE STUDIO MAT · CM SCALE', 1000 - margin - 6, 1000 - margin + 24);

    this.canvas = off;
    this.cachedSize = snapped;
    return off;
  }
}

function tracePolygonPath(ctx: CanvasRenderingContext2D, poly: Polygon): void {
  if (poly.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(poly[0]!.x, poly[0]!.y);
  for (let i = 1; i < poly.length; i++) {
    ctx.lineTo(poly[i]!.x, poly[i]!.y);
  }
  ctx.closePath();
}

function drawPaperPiece(
  ctx: CanvasRenderingContext2D,
  poly: Polygon,
  stock: PaperStock,
  opts: {
    offsetX?: number;
    offsetY?: number;
    rotation?: number;
    pivot?: Point;
    shadowLift?: number;
    drawTexture?: boolean;
  } = {}
): void {
  const style = PAPER_STYLES[stock];
  const {
    offsetX = 0,
    offsetY = 0,
    rotation = 0,
    pivot = polygonCentroid(poly),
    shadowLift = 1,
    drawTexture = true,
  } = opts;

  ctx.save();
  ctx.translate(pivot.x + offsetX, pivot.y + offsetY);
  if (rotation !== 0) ctx.rotate(rotation);
  ctx.translate(-pivot.x, -pivot.y);

  // Tinted drop shadow (olive-slate dark, never harsh pure black)
  ctx.save();
  ctx.shadowColor = 'rgba(10, 18, 14, 0.44)';
  ctx.shadowBlur = 18 * shadowLift;
  ctx.shadowOffsetX = 4 * shadowLift;
  ctx.shadowOffsetY = 9 * shadowLift;
  tracePolygonPath(ctx, poly);
  ctx.fillStyle = style.fill;
  ctx.fill();
  ctx.restore();

  // Crisp paper body + clipped subtle fiber grain
  tracePolygonPath(ctx, poly);
  ctx.fillStyle = style.fill;
  ctx.fill();

  if (drawTexture) {
    ctx.save();
    tracePolygonPath(ctx, poly);
    ctx.clip();

    // Subtle paper-fiber hatching lines
    ctx.strokeStyle = style.grain;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let y = 120; y < 880; y += 11) {
      ctx.moveTo(110, y);
      ctx.lineTo(890, y + 6);
    }
    ctx.stroke();

    // Subtle top-left bevel sheen
    const sheen = ctx.createLinearGradient(160, 160, 840, 840);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
    sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.0)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.08)');
    ctx.fillStyle = sheen;
    ctx.fillRect(100, 100, 800, 800);
    ctx.restore();
  }

  // Crisp paper cut-edge border
  tracePolygonPath(ctx, poly);
  ctx.strokeStyle = style.edge;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.restore();
}

function drawWaxSeal(
  ctx: CanvasRenderingContext2D,
  seal: WaxSeal,
  warning: boolean,
  torn: boolean,
  nowMs: number,
  showIdleRing = false
): void {
  ctx.save();
  ctx.translate(seal.x, seal.y);

  // Soft standing ring so the seal reads as an obstacle before the first drag
  if (!warning && !torn && showIdleRing) {
    const breathe = 0.5 + 0.5 * Math.sin(nowMs * 0.004);
    ctx.beginPath();
    ctx.arc(0, 0, seal.radius + 10 + breathe * 3, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 140, 126, ${0.4 + breathe * 0.35})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Warning halo when blade is currently intersecting the wax seal
  if (warning && !torn) {
    const pulse = 0.65 + 0.35 * Math.sin(nowMs * 0.015);
    ctx.beginPath();
    ctx.arc(0, 0, seal.radius + 14 + pulse * 4, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 107, 94, ${0.45 + pulse * 0.4})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Soft wax drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(28, 8, 6, 0.42)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;

  // Organic slightly scalloped wax rim
  ctx.beginPath();
  const lobes = 18;
  for (let i = 0; i <= lobes * 4; i++) {
    const a = (i / (lobes * 4)) * Math.PI * 2;
    const wobble = Math.sin(a * 5) * 1.9 + Math.cos(a * 9) * 1.1;
    const r = seal.radius + wobble;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();

  const waxGrad = ctx.createRadialGradient(-9, -10, 4, 0, 0, seal.radius + 4);
  waxGrad.addColorStop(0, '#D43F34');
  waxGrad.addColorStop(0.65, '#A21E18');
  waxGrad.addColorStop(1, '#6E110E');
  ctx.fillStyle = waxGrad;
  ctx.fill();
  ctx.restore();

  // Inner embossed stamp ring
  ctx.beginPath();
  ctx.arc(0, 0, seal.radius * 0.72, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 224, 214, 0.38)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Embossed studio X / No-Cut diamond emblem inside wax seal
  ctx.strokeStyle = 'rgba(255, 232, 222, 0.78)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  const r = seal.radius * 0.3;
  ctx.beginPath();
  ctx.moveTo(-r, -r);
  ctx.lineTo(r, r);
  ctx.moveTo(r, -r);
  ctx.lineTo(-r, r);
  ctx.stroke();

  // Glossy wax specular highlight
  ctx.beginPath();
  ctx.ellipse(-seal.radius * 0.32, -seal.radius * 0.34, seal.radius * 0.22, seal.radius * 0.1, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 245, 240, 0.26)';
  ctx.fill();

  // Torn crack visual if player sliced through the seal
  if (torn) {
    ctx.strokeStyle = '#FFF3EB';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-seal.radius - 4, -8);
    ctx.lineTo(-8, 2);
    ctx.lineTo(6, -5);
    ctx.lineTo(seal.radius + 5, 10);
    ctx.stroke();
  }

  ctx.restore();
}

function extendLineAcrossBoard(line: CutLine): CutLine {
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const mx = (line.x1 + line.x2) * 0.5;
  const my = (line.y1 + line.y2) * 0.5;
  return {
    x1: mx - ux * 780,
    y1: my - uy * 780,
    x2: mx + ux * 780,
    y2: my + uy * 780,
  };
}

function drawPercentagePill(
  ctx: CanvasRenderingContext2D,
  center: Point,
  percentText: string,
  highlight: boolean
): void {
  ctx.save();
  ctx.font = '700 26px "JetBrains Mono", "SF Mono", Consolas, monospace';
  const textW = ctx.measureText(percentText).width;
  const padX = 16;
  const boxW = textW + padX * 2;
  const boxH = 42;
  const x = Math.max(72, Math.min(1000 - 72 - boxW, center.x - boxW * 0.5));
  const y = Math.max(72, Math.min(1000 - 72 - boxH, center.y - boxH * 0.5));

  ctx.fillStyle = highlight ? 'rgba(20, 32, 26, 0.92)' : 'rgba(24, 36, 30, 0.84)';
  ctx.strokeStyle = highlight ? '#7CE2A6' : 'rgba(243, 239, 228, 0.42)';
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = highlight ? '#A8F5C6' : '#F3EFE4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(percentText, x + boxW * 0.5, y + boxH * 0.5 + 1);
  ctx.restore();
}

function largestPieceCentroid(pieces: Polygon[]): Point {
  let best = pieces[0];
  let bestArea = -1;
  for (const p of pieces) {
    const a = polygonArea(p);
    if (a > bestArea) {
      bestArea = a;
      best = p;
    }
  }
  return best ? polygonCentroid(best) : { x: 500, y: 500 };
}

/**
 * Main 60fps render entry for the CUTLINE 2D Canvas board.
 */
export function renderCutlineFrame(
  ctx: CanvasRenderingContext2D,
  pixelSize: number,
  matCache: CuttingMatCache,
  state: RenderState
): void {
  const { challenge, dragLine, evaluation, submittedLine, cutCloud } = state;

  ctx.save();
  ctx.clearRect(0, 0, pixelSize, pixelSize);

  // 1. Cached Japanese Cutting Mat
  const mat = matCache.getMat(pixelSize);
  ctx.drawImage(mat, 0, 0, pixelSize, pixelSize);

  const scale = pixelSize / CANVAS_COORD_SIZE;
  ctx.scale(scale, scale);

  // Smooth slide-in ease-out for fresh sheets
  const easeOut = 1 - Math.pow(1 - Math.min(1, Math.max(0, state.entryProgress)), 3);
  const slideOffsetY = (1 - easeOut) * 60;

  if (!evaluation || !evaluation.valid || !submittedLine) {
    // --- ACTIVE CUTTING PHASE ---
    ctx.save();
    ctx.translate(0, slideOffsetY);
    ctx.globalAlpha = 0.25 + 0.75 * easeOut;

    drawPaperPiece(ctx, challenge.polygon, challenge.stock, { shadowLift: 1.0 });

    // Subtle paper spec watermark near shape centroid (below seal if present)
    if (challenge.seal) {
      const bladeHitsSeal = dragLine ? cutLineTearsSeal(dragLine, challenge.seal) : false;
      drawWaxSeal(ctx, challenge.seal, bladeHitsSeal, false, state.nowMs, true);
    }

    // Contextual first-time animated ghost swipe cue (disappears instantly on first touch)
    if (state.showFirstCutHint && !dragLine) {
      const cycle = (state.nowMs % 2800) / 2800;
      const t = Math.min(1, Math.max(0, (cycle - 0.12) / 0.58));
      const fade =
        cycle < 0.12 ? 0 : cycle < 0.75 ? Math.min(1, t * 4) : Math.max(0, 1 - (cycle - 0.75) * 4);
      if (fade > 0.01) {
        const startX = 210;
        const startY = 395;
        const endX = 790;
        const endY = 605;
        const curX = startX + (endX - startX) * t;
        const curY = startY + (endY - startY) * t;

        ctx.save();
        ctx.globalAlpha = fade * 0.72;
        ctx.strokeStyle = '#1E2822';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.setLineDash([12, 12]);
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(curX, curY);
        ctx.stroke();

        ctx.strokeStyle = '#FFF9EC';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(curX, curY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Moving finger/blade reticle
        ctx.beginPath();
        ctx.arc(curX, curY, 14, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 249, 236, 0.9)';
        ctx.fill();
        ctx.strokeStyle = '#1E2822';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();

    // Live taut blade drag line
    if (dragLine) {
      const hitSeal = cutLineTearsSeal(dragLine, challenge.seal);
      const extended = extendLineAcrossBoard(dragLine);
      const dx = dragLine.x2 - dragLine.x1;
      const dy = dragLine.y2 - dragLine.y1;
      const angle = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 180);

      // Extended subtle full-board laser sightline
      ctx.save();
      ctx.beginPath();
      ctx.rect(48, 48, 904, 904);
      ctx.clip();
      ctx.strokeStyle = hitSeal ? 'rgba(255, 102, 89, 0.55)' : 'rgba(255, 250, 238, 0.36)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(extended.x1, extended.y1);
      ctx.lineTo(extended.x2, extended.y2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Bold primary steel blade segment
      ctx.strokeStyle = 'rgba(14, 22, 18, 0.72)';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(dragLine.x1, dragLine.y1);
      ctx.lineTo(dragLine.x2, dragLine.y2);
      ctx.stroke();

      ctx.strokeStyle = hitSeal ? '#FF6B5E' : '#FAF6EC';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(dragLine.x1, dragLine.y1);
      ctx.lineTo(dragLine.x2, dragLine.y2);
      ctx.stroke();

      // Anchor steel pins
      for (const pt of [
        { x: dragLine.x1, y: dragLine.y1 },
        { x: dragLine.x2, y: dragLine.y2 },
      ]) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 9, 0, Math.PI * 2);
        ctx.fillStyle = hitSeal ? '#FF6B5E' : '#F3EFE4';
        ctx.fill();
        ctx.strokeStyle = '#18241E';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // Angle / warning readout pill positioned safely away from drag tip
      const label = hitSeal ? 'AVOID SEAL' : `${angle}°`;
      ctx.font = '700 18px "JetBrains Mono", "SF Mono", Consolas, monospace';
      const tw = ctx.measureText(label).width;
      const lx = Math.max(76, Math.min(924 - tw - 22, dragLine.x1 - (tw + 22) * 0.5));
      const ly = Math.max(76, dragLine.y1 - 48);
      ctx.fillStyle = hitSeal ? '#A61E18' : 'rgba(20, 32, 26, 0.9)';
      ctx.strokeStyle = hitSeal ? '#FF9C94' : 'rgba(243, 239, 228, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(lx, ly, tw + 22, 30, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FAF6EC';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, lx + (tw + 22) * 0.5, ly + 15.5);
      ctx.restore();
    }
  } else {
    // --- POST-SLICE RIGID-BODY SPLIT + SUBREDDIT CUT CLOUD REVEAL ---
    const tSec = Math.min(1.5, state.sliceElapsedMs / 1000);
    // Crisp springy ease-out separation
    const sepEase = 1 - Math.exp(-tSec * 6.5) * Math.cos(tSec * 4.5);
    const sepDist = Math.min(1, sepEase) * 26;
    const rotAmt = Math.min(1, sepEase) * 0.042;

    const dx = submittedLine.x2 - submittedLine.x1;
    const dy = submittedLine.y2 - submittedLine.y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    // 1. Subreddit Cut Cloud Overlay (fades in smoothly beneath/around the split seam)
    if (state.showCloud && cutCloud && cutCloud.buckets.length > 0 && state.sliceElapsedMs > 180) {
      const cloudFade = Math.min(1, (state.sliceElapsedMs - 180) / 480);
      const maxCount = Math.max(1, ...cutCloud.buckets.map((b) => b.count));

      ctx.save();
      ctx.beginPath();
      ctx.rect(52, 52, 896, 896);
      ctx.clip();

      for (const bucket of cutCloud.buckets) {
        const weight = Math.sqrt(bucket.count / maxCount);
        const cloudLine = lineFromAngleAndOffset(
          challenge.centroid,
          bucket.angleDeg,
          bucket.offset,
          440
        );
        ctx.strokeStyle = `rgba(244, 206, 118, ${(0.14 + 0.44 * weight) * cloudFade})`;
        ctx.lineWidth = 1.4 + 2.6 * weight;
        ctx.beginPath();
        ctx.moveTo(cloudLine.x1, cloudLine.y1);
        ctx.lineTo(cloudLine.x2, cloudLine.y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Separated paper halves
    const posCenter = largestPieceCentroid(evaluation.posPieces);
    const negCenter = largestPieceCentroid(evaluation.negPieces);

    for (const piece of evaluation.posPieces) {
      drawPaperPiece(ctx, piece, challenge.stock, {
        offsetX: nx * sepDist,
        offsetY: ny * sepDist,
        rotation: rotAmt,
        pivot: posCenter,
        shadowLift: 1.35,
      });
    }
    for (const piece of evaluation.negPieces) {
      drawPaperPiece(ctx, piece, challenge.stock, {
        offsetX: -nx * sepDist,
        offsetY: -ny * sepDist,
        rotation: -rotAmt,
        pivot: negCenter,
        shadowLift: 1.35,
      });
    }

    // Draw wax seal on whichever side holds its center (or torn across seam)
    if (challenge.seal) {
      const dSeal =
        (challenge.seal.x - submittedLine.x1) * nx + (challenge.seal.y - submittedLine.y1) * ny;
      const sealSign = evaluation.sealTorn ? 0 : dSeal >= 0 ? 1 : -1;
      const shiftedSeal: WaxSeal = {
        x: challenge.seal.x + nx * sepDist * sealSign,
        y: challenge.seal.y + ny * sepDist * sealSign,
        radius: challenge.seal.radius,
      };
      drawWaxSeal(ctx, shiftedSeal, false, evaluation.sealTorn, state.nowMs);
    }

    // 3. Re-draw Subreddit Cut Cloud faintly on top of paper so it's readable across cardstock
    if (state.showCloud && cutCloud && cutCloud.buckets.length > 0 && state.sliceElapsedMs > 240) {
      const cloudFade = Math.min(1, (state.sliceElapsedMs - 240) / 460);
      const maxCount = Math.max(1, ...cutCloud.buckets.map((b) => b.count));

      ctx.save();
      ctx.beginPath();
      ctx.rect(52, 52, 896, 896);
      ctx.clip();
      for (const bucket of cutCloud.buckets) {
        const weight = Math.sqrt(bucket.count / maxCount);
        const cloudLine = lineFromAngleAndOffset(
          challenge.centroid,
          bucket.angleDeg,
          bucket.offset,
          390
        );
        ctx.strokeStyle = `rgba(250, 214, 120, ${(0.18 + 0.36 * weight) * cloudFade})`;
        ctx.lineWidth = 1.5 + 2.2 * weight;
        ctx.beginPath();
        ctx.moveTo(cloudLine.x1, cloudLine.y1);
        ctx.lineTo(cloudLine.x2, cloudLine.y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Mathematical Optimal Cut line (emerald dashed reference)
    if (state.showOptimal && state.sliceElapsedMs > 280) {
      const optFade = Math.min(1, (state.sliceElapsedMs - 280) / 360);
      const optExt = extendLineAcrossBoard(challenge.optimalCut);
      ctx.save();
      ctx.beginPath();
      ctx.rect(52, 52, 896, 896);
      ctx.clip();
      ctx.globalAlpha = optFade * 0.92;
      ctx.strokeStyle = 'rgba(14, 32, 22, 0.72)';
      ctx.lineWidth = 5;
      ctx.setLineDash([12, 9]);
      ctx.beginPath();
      ctx.moveTo(optExt.x1, optExt.y1);
      ctx.lineTo(optExt.x2, optExt.y2);
      ctx.stroke();

      ctx.strokeStyle = '#5EEAA0';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(optExt.x1, optExt.y1);
      ctx.lineTo(optExt.x2, optExt.y2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 5. Player's actual cut trace + razor flash streak
    const extPlayer = extendLineAcrossBoard(submittedLine);
    ctx.save();
    ctx.beginPath();
    ctx.rect(52, 52, 896, 896);
    ctx.clip();
    ctx.strokeStyle = evaluation.sealTorn
      ? 'rgba(255, 102, 89, 0.85)'
      : 'rgba(255, 252, 244, 0.78)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(extPlayer.x1, extPlayer.y1);
    ctx.lineTo(extPlayer.x2, extPlayer.y2);
    ctx.stroke();

    // Steel razor flash racing along cut line during first 200ms
    if (state.sliceElapsedMs < 220) {
      const flashAlpha = 1 - state.sliceElapsedMs / 220;
      ctx.strokeStyle = `rgba(255, 255, 255, ${flashAlpha * 0.95})`;
      ctx.lineWidth = 10 * flashAlpha + 2;
      ctx.beginPath();
      ctx.moveTo(submittedLine.x1, submittedLine.y1);
      ctx.lineTo(submittedLine.x2, submittedLine.y2);
      ctx.stroke();
    }
    ctx.restore();

    // 6. Animated Area Percentage Pills on both split halves
    const countProgress = Math.min(1, state.sliceElapsedMs / 340);
    const posIsSmaller = evaluation.posArea <= evaluation.negArea;
    const posPct = (posIsSmaller ? evaluation.smallPercent : evaluation.largePercent) * countProgress;
    const negPct = (posIsSmaller ? evaluation.largePercent : evaluation.smallPercent) * countProgress;

    const isRazor = evaluation.finalAccuracy >= 98.0 && !evaluation.sealTorn;
    drawPercentagePill(
      ctx,
      { x: posCenter.x + nx * sepDist * 1.15, y: posCenter.y + ny * sepDist * 1.15 },
      `${posPct.toFixed(1)}%`,
      isRazor
    );
    drawPercentagePill(
      ctx,
      { x: negCenter.x - nx * sepDist * 1.15, y: negCenter.y - ny * sepDist * 1.15 },
      `${negPct.toFixed(1)}%`,
      isRazor
    );
  }

  // 7. Paper fiber confetti particles
  for (const p of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size * 0.5, -p.size * 0.28, p.size, p.size * 0.56);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Renders the animated miniature preview of Today's Cut 1 inside the inline Reddit Splash post.
 */
export function renderSplashPreview(
  ctx: CanvasRenderingContext2D,
  pixelSize: number,
  matCache: CuttingMatCache,
  challenge: CutChallenge,
  nowMs: number
): void {
  ctx.save();
  ctx.clearRect(0, 0, pixelSize, pixelSize);

  const mat = matCache.getMat(pixelSize);
  ctx.drawImage(mat, 0, 0, pixelSize, pixelSize);

  const scale = pixelSize / CANVAS_COORD_SIZE;
  ctx.scale(scale, scale);

  // Gentle breathing elevation of today's cut 1 sheet
  const breath = Math.sin(nowMs * 0.0018) * 4;
  drawPaperPiece(ctx, challenge.polygon, challenge.stock, {
    offsetY: breath,
    shadowLift: 1.05,
  });

  // Sweeping animated golden drafting cut line across the shape
  const cycle = (nowMs % 3600) / 3600;
  const sweep = Math.sin(cycle * Math.PI * 2);
  const angleDeg = 22 + sweep * 28;
  const previewLine = lineFromAngleAndOffset(challenge.centroid, angleDeg, sweep * 22, 390);

  ctx.save();
  ctx.beginPath();
  ctx.rect(52, 52, 896, 896);
  ctx.clip();

  ctx.strokeStyle = 'rgba(18, 28, 22, 0.72)';
  ctx.lineWidth = 6.5;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  ctx.moveTo(previewLine.x1, previewLine.y1);
  ctx.lineTo(previewLine.x2, previewLine.y2);
  ctx.stroke();

  ctx.strokeStyle = '#F7DF9A';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(previewLine.x1, previewLine.y1);
  ctx.lineTo(previewLine.x2, previewLine.y2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.restore();
}
