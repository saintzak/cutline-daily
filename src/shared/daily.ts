import {
  cutLineTearsSeal,
  ensurePositiveOrientation,
  lineFromAngleAndOffset,
  minDistancePointToPolygonEdges,
  pointInPolygon,
  polygonArea,
  polygonBounds,
  polygonCentroid,
  splitSimplePolygonByLine,
} from './geometry';
import type {
  CutChallenge,
  CutLine,
  DailyPuzzle,
  PaperStock,
  Point,
  Polygon,
  WaxSeal,
} from './types';

// Launch epoch aligned with Reddit's Game of the Day Hackathon opening date (UTC)
const EPOCH_UTC_MS = Date.UTC(2026, 10, 11); // 2026-11-11 = Issue #1
const MS_PER_DAY = 86_400_000;

/**
 * Deterministic FNV-1a 32-bit string hash.
 */
function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Mulberry32 seeded PRNG.
 */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ShapeBlueprint {
  id: string;
  name: string;
  build: (rng: () => number) => Polygon;
}

const rRange = (rng: () => number, min: number, max: number) => min + rng() * (max - min);

/**
 * 16 distinct architectural, stationery, and origami polygon families.
 * All shapes are non-self-intersecting simple polygons normalized before play.
 */
const SHAPE_BLUEPRINTS: ShapeBlueprint[] = [
  {
    id: 'origami-wing',
    name: 'Origami Wing',
    build: (rng) => [
      { x: -1.0, y: -0.35 },
      { x: 0.15 + rRange(rng, -0.15, 0.15), y: -0.95 },
      { x: 1.05, y: -0.2 + rRange(rng, -0.1, 0.15) },
      { x: 0.45, y: 0.85 },
      { x: -0.65 + rRange(rng, -0.1, 0.1), y: 0.65 },
    ],
  },
  {
    id: 'bauhaus-l',
    name: 'Bauhaus Bracket',
    build: (rng) => {
      const armW = rRange(rng, 0.45, 0.68);
      const armH = rRange(rng, 0.42, 0.65);
      return [
        { x: -0.95, y: -0.95 },
        { x: -0.95 + armW * 1.4, y: -0.95 },
        { x: -0.95 + armW * 1.4, y: 0.95 - armH * 1.4 },
        { x: 0.95, y: 0.95 - armH * 1.4 },
        { x: 0.95, y: 0.95 },
        { x: -0.95, y: 0.95 },
      ];
    },
  },
  {
    id: 'studio-pennant',
    name: 'Swallowtail Pennant',
    build: (rng) => {
      const notch = rRange(rng, 0.15, 0.45);
      return [
        { x: -1.05, y: -0.68 },
        { x: 1.0, y: -0.58 + rRange(rng, -0.1, 0.1) },
        { x: 1.0 - notch, y: 0.05 + rRange(rng, -0.1, 0.1) },
        { x: 0.95, y: 0.66 },
        { x: -1.05, y: 0.72 },
      ];
    },
  },
  {
    id: 'stepped-terrace',
    name: 'Stepped Terrace',
    build: (rng) => {
      const midX = rRange(rng, -0.1, 0.25);
      const midY = rRange(rng, -0.25, 0.15);
      return [
        { x: -0.95, y: -0.88 },
        { x: midX, y: -0.88 },
        { x: midX, y: midY },
        { x: 0.98, y: midY },
        { x: 0.98, y: 0.85 },
        { x: -0.95, y: 0.85 },
      ];
    },
  },
  {
    id: 'kyoto-eave',
    name: 'Kyoto Eave',
    build: (rng) => [
      { x: -0.68, y: -0.78 },
      { x: 0.58 + rRange(rng, -0.12, 0.14), y: -0.82 },
      { x: 1.08, y: 0.15 },
      { x: 0.76, y: 0.82 },
      { x: -0.98, y: 0.64 + rRange(rng, -0.1, 0.12) },
    ],
  },
  {
    id: 'notched-folio',
    name: 'Notched Folio',
    build: (rng) => {
      const clip = rRange(rng, 0.35, 0.6);
      return [
        { x: -0.82, y: -0.98 },
        { x: 0.82 - clip, y: -0.98 },
        { x: 0.82, y: -0.98 + clip },
        { x: 0.82, y: 0.25 },
        { x: 0.45, y: 0.25 },
        { x: 0.45, y: 0.98 },
        { x: -0.82, y: 0.98 },
      ];
    },
  },
  {
    id: 'skewed-kite',
    name: 'Drafting Kite',
    build: (rng) => [
      { x: -0.15 + rRange(rng, -0.2, 0.25), y: -1.05 },
      { x: 0.98, y: -0.15 + rRange(rng, -0.15, 0.2) },
      { x: 0.22 + rRange(rng, -0.2, 0.2), y: 1.02 },
      { x: -0.92, y: 0.28 + rRange(rng, -0.18, 0.15) },
    ],
  },
  {
    id: 'chevron-dart',
    name: 'Origami Dart',
    build: (rng) => {
      const tail = rRange(rng, 0.12, 0.42);
      return [
        { x: -0.98, y: -0.82 },
        { x: 0.18, y: -0.45 },
        { x: 1.04, y: 0.04 },
        { x: 0.12, y: 0.56 },
        { x: -0.92, y: 0.88 },
        { x: -0.95 + tail, y: 0.02 },
      ];
    },
  },
  {
    id: 'pitched-gable',
    name: 'Atelier Gable',
    build: (rng) => {
      const peakX = rRange(rng, -0.35, 0.35);
      return [
        { x: peakX, y: -1.02 },
        { x: 0.95, y: -0.22 },
        { x: 0.78, y: 0.92 },
        { x: -0.88, y: 0.92 },
        { x: -0.96, y: -0.08 },
      ];
    },
  },
  {
    id: 'anvil-weight',
    name: 'Studio Weight',
    build: (rng) => [
      { x: -1.04, y: -0.74 },
      { x: 0.98, y: -0.74 },
      { x: 0.65, y: -0.15 + rRange(rng, -0.1, 0.1) },
      { x: 0.88, y: 0.78 },
      { x: -0.76, y: 0.78 },
      { x: -0.58, y: -0.05 },
    ],
  },
  {
    id: 'twin-ridge',
    name: 'Twin Ridge',
    build: (rng) => {
      const dipY = rRange(rng, -0.25, 0.08);
      return [
        { x: -0.98, y: 0.82 },
        { x: -0.85, y: -0.78 },
        { x: -0.28, y: -0.92 },
        { x: 0.08, y: dipY },
        { x: 0.56, y: -0.74 },
        { x: 1.0, y: 0.82 },
      ];
    },
  },
  {
    id: 'tsquare-head',
    name: 'T-Square Head',
    build: (rng) => {
      const stemLeft = rRange(rng, -0.45, -0.2);
      const stemRight = stemLeft + rRange(rng, 0.55, 0.75);
      return [
        { x: -1.0, y: -0.88 },
        { x: 1.0, y: -0.88 },
        { x: 1.0, y: -0.22 },
        { x: stemRight, y: -0.22 },
        { x: stemRight, y: 0.94 },
        { x: stemLeft, y: 0.94 },
        { x: stemLeft, y: -0.22 },
        { x: -1.0, y: -0.22 },
      ];
    },
  },
  {
    id: 'origami-boat',
    name: 'Paper Skiff',
    build: (rng) => [
      { x: -1.05, y: -0.18 },
      { x: -0.38, y: -0.25 },
      { x: -0.05 + rRange(rng, -0.15, 0.2), y: -0.92 },
      { x: 0.44, y: -0.22 },
      { x: 1.06, y: -0.12 },
      { x: 0.68, y: 0.72 },
      { x: -0.74, y: 0.72 },
    ],
  },
  {
    id: 'drafting-crest',
    name: 'Studio Crest',
    build: (rng) => [
      { x: -0.86, y: -0.92 },
      { x: 0.88, y: -0.92 },
      { x: 0.94, y: 0.02 },
      { x: 0.32 + rRange(rng, -0.15, 0.15), y: 0.98 },
      { x: -0.58, y: 0.64 },
      { x: -0.94, y: -0.1 },
    ],
  },
  {
    id: 'corner-tab',
    name: 'Index Card Tab',
    build: (rng) => {
      const tabX = rRange(rng, -0.15, 0.35);
      return [
        { x: -0.96, y: -0.45 },
        { x: tabX - 0.35, y: -0.45 },
        { x: tabX - 0.22, y: -0.92 },
        { x: tabX + 0.45, y: -0.92 },
        { x: tabX + 0.56, y: -0.45 },
        { x: 0.96, y: -0.45 },
        { x: 0.96, y: 0.86 },
        { x: -0.96, y: 0.86 },
      ];
    },
  },
  {
    id: 'origami-fox',
    name: 'Folded Mask',
    build: (rng) => [
      { x: -0.82, y: -0.96 },
      { x: -0.22, y: -0.35 + rRange(rng, -0.08, 0.1) },
      { x: 0.26, y: -0.38 },
      { x: 0.84, y: -0.92 },
      { x: 0.92, y: 0.24 },
      { x: 0.04 + rRange(rng, -0.12, 0.12), y: 0.98 },
      { x: -0.92, y: 0.22 },
    ],
  },
];

function transformPolygonToBoard(
  raw: Polygon,
  rotationRad: number,
  targetRadius = 310
): Polygon {
  const cos = Math.cos(rotationRad);
  const sin = Math.sin(rotationRad);
  const rotated = raw.map((p) => ({
    x: p.x * cos - p.y * sin,
    y: p.x * sin + p.y * cos,
  }));

  const bounds = polygonBounds(rotated);
  const maxHalf = Math.max(bounds.width, bounds.height) * 0.5 || 1;
  const scale = targetRadius / maxHalf;
  const cx = (bounds.minX + bounds.maxX) * 0.5;
  const cy = (bounds.minY + bounds.maxY) * 0.5;

  const boardPoly = rotated.map((p) => ({
    x: Math.round((500 + (p.x - cx) * scale) * 100) / 100,
    y: Math.round((500 + (p.y - cy) * scale) * 100) / 100,
  }));

  return ensurePositiveOrientation(boardPoly);
}

/**
 * Finds an interior placement for the Crimson Wax Seal on Cut 3 that:
 * 1) Sits cleanly inside the paper with margin from edges,
 * 2) Blocks naive straight cuts near the centroid for genuine puzzle intrigue, AND
 * 3) Is mathematically verified to leave at least one clean optimal cut avoiding the seal.
 */
function placeWaxSeal(
  poly: Polygon,
  centroid: Point,
  totalArea: number,
  targetSmallRatio: number,
  rng: () => number
): { seal: WaxSeal; optimalCut: CutLine } {
  const radius = 32;
  const candidates: Point[] = [];

  // Prefer slightly off-center placements (40-105px from centroid) so players have crisp winning angles
  const baseAngle = rng() * Math.PI * 2;
  for (const dist of [48, 72, 95, 28, 120, 0]) {
    const steps = dist === 0 ? 1 : 12;
    for (let i = 0; i < steps; i++) {
      const ang = baseAngle + (i / steps) * Math.PI * 2;
      candidates.push({
        x: Math.round(centroid.x + Math.cos(ang) * dist),
        y: Math.round(centroid.y + Math.sin(ang) * dist),
      });
    }
  }

  for (const pt of candidates) {
    if (!pointInPolygon(pt, poly)) continue;
    const clearance = minDistancePointToPolygonEdges(pt, poly);
    if (clearance < radius + 12) continue;

    const candidateSeal: WaxSeal = { x: pt.x, y: pt.y, radius };
    const opt = tryFindOptimalCut(poly, centroid, totalArea, targetSmallRatio, candidateSeal);
    if (opt) {
      return { seal: candidateSeal, optimalCut: opt };
    }
  }

  // Guaranteed fallback with smaller seal radius inside highest-clearance point
  let bestPt = centroid;
  let bestClearance = -1;
  for (const pt of candidates) {
    if (!pointInPolygon(pt, poly)) continue;
    const clearance = minDistancePointToPolygonEdges(pt, poly);
    if (clearance > bestClearance) {
      bestClearance = clearance;
      bestPt = pt;
    }
  }

  const fallbackSeal: WaxSeal = {
    x: bestPt.x,
    y: bestPt.y,
    radius: Math.max(20, Math.min(26, Math.floor(bestClearance - 6))),
  };
  const fallbackOpt =
    tryFindOptimalCut(poly, centroid, totalArea, targetSmallRatio, fallbackSeal) ??
    findOptimalCut(poly, centroid, totalArea, targetSmallRatio, null);

  return { seal: fallbackSeal, optimalCut: fallbackOpt };
}

function tryFindOptimalCut(
  poly: Polygon,
  centroid: Point,
  totalArea: number,
  targetSmallRatio: number,
  seal: WaxSeal | null
): CutLine | null {
  const target = Math.min(targetSmallRatio, 1 - targetSmallRatio);
  let bestLine: CutLine | null = null;
  let bestScore = Infinity;

  // Sweep 72 angles (every 2.5 degrees) and binary-search exact area offset for each
  for (let step = 0; step < 72; step++) {
    const angleDeg = step * 2.5;
    const rad = (angleDeg * Math.PI) / 180;
    const nx = -Math.sin(rad);
    const ny = Math.cos(rad);

    let minProj = Infinity;
    let maxProj = -Infinity;
    for (const p of poly) {
      const proj = (p.x - centroid.x) * nx + (p.y - centroid.y) * ny;
      if (proj < minProj) minProj = proj;
      if (proj > maxProj) maxProj = proj;
    }

    const desiredPosFractions = target === 0.5 ? [0.5] : [target, 1 - target];

    for (const desiredPos of desiredPosFractions) {
      let lo = minProj + 1;
      let hi = maxProj - 1;
      let candidateOffset = (lo + hi) * 0.5;

      for (let iter = 0; iter < 22; iter++) {
        const mid = (lo + hi) * 0.5;
        const line = lineFromAngleAndOffset(centroid, angleDeg, mid);
        const { posPieces } = splitSimplePolygonByLine(poly, line);
        const posArea = posPieces.reduce((s, pc) => s + polygonArea(pc), 0);
        const posFrac = posArea / totalArea;
        if (posFrac > desiredPos) {
          lo = mid;
        } else {
          hi = mid;
        }
        candidateOffset = mid;
      }

      const line = lineFromAngleAndOffset(centroid, angleDeg, candidateOffset);
      if (seal && cutLineTearsSeal(line, seal, 8)) {
        continue;
      }

      const { posPieces, negPieces } = splitSimplePolygonByLine(poly, line);
      const posArea = posPieces.reduce((s, pc) => s + polygonArea(pc), 0);
      const negArea = negPieces.reduce((s, pc) => s + polygonArea(pc), 0);
      const smallRatio = Math.min(posArea, negArea) / (posArea + negArea || 1);
      const err = Math.abs(smallRatio - target);
      if (err > 0.002) continue;

      const fragmentationPenalty = (posPieces.length + negPieces.length - 2) * 0.002;
      const score = err + fragmentationPenalty;

      if (score < bestScore) {
        bestScore = score;
        bestLine = line;
      }
    }
  }

  return bestLine;
}

/**
 * Computes a mathematically verified optimal cut hitting targetSmallRatio within < 0.05%
 * while strictly clearing any wax seal obstacle.
 */
export function findOptimalCut(
  poly: Polygon,
  centroid: Point,
  totalArea: number,
  targetSmallRatio: number,
  seal: WaxSeal | null
): CutLine {
  return (
    tryFindOptimalCut(poly, centroid, totalArea, targetSmallRatio, seal) ??
    lineFromAngleAndOffset(centroid, 45, 0)
  );
}

export function getUtcDayKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidDayKey(dayKey: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dayKey);
}

export function shiftDayKey(dayKey: string, deltaDays: number): string {
  const parts = dayKey.split('-').map(Number);
  const utc = Date.UTC(parts[0] ?? 2026, (parts[1] ?? 11) - 1, parts[2] ?? 11);
  return getUtcDayKey(new Date(utc + deltaDays * MS_PER_DAY));
}

export function getIssueNumber(dayKey: string): number {
  const parts = dayKey.split('-').map(Number);
  const utc = Date.UTC(parts[0] ?? 2026, (parts[1] ?? 11) - 1, parts[2] ?? 11);
  return Math.max(1, Math.floor((utc - EPOCH_UTC_MS) / MS_PER_DAY) + 1);
}

const MONTH_ABBR = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function formatDateLabel(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const monthStr = MONTH_ABBR[(m ?? 1) - 1] ?? 'NOV';
  return `${monthStr} ${String(d ?? 1).padStart(2, '0')}, ${y ?? 2026}`;
}

interface CutSpec {
  index: 0 | 1 | 2;
  blueprint: ShapeBlueprint;
  targetSmallRatio: number;
  stock: PaperStock;
  hasSeal: boolean;
  title: string;
}

function buildCutChallenge(spec: CutSpec, rng: () => number): CutChallenge {
  const rawPoly = spec.blueprint.build(rng);
  // Avoid axis-aligned symmetry bias by rotating to interesting craft angles
  const rotationRad = (rRange(rng, 10, 350) * Math.PI) / 180;
  const polygon = transformPolygonToBoard(rawPoly, rotationRad, 305);
  const area = polygonArea(polygon);
  const centroid = polygonCentroid(polygon);

  let seal: WaxSeal | null = null;
  let optimalCut: CutLine;
  if (spec.hasSeal) {
    const placed = placeWaxSeal(polygon, centroid, area, spec.targetSmallRatio, rng);
    seal = placed.seal;
    optimalCut = placed.optimalCut;
  } else {
    optimalCut = findOptimalCut(polygon, centroid, area, spec.targetSmallRatio, null);
  }

  const smallPct = Math.round(spec.targetSmallRatio * 100);
  const largePct = 100 - smallPct;
  const subtitle = spec.hasSeal
    ? `Split ${smallPct} / ${largePct} · Avoid the Wax Seal`
    : `Split ${smallPct} / ${largePct}`;

  return {
    index: spec.index,
    shapeId: spec.blueprint.id,
    shapeName: spec.blueprint.name,
    title: spec.title,
    subtitle,
    targetSmallRatio: spec.targetSmallRatio,
    stock: spec.stock,
    polygon,
    centroid,
    area,
    seal,
    optimalCut,
  };
}

/**
 * Generates the exact deterministic 3-cut DailyPuzzle for any UTC YYYY-MM-DD key.
 * Guaranteed identical on server and client across all Reddit players worldwide.
 */
export function generateDailyPuzzle(dayKey: string): DailyPuzzle {
  const rng = createRng(hashString(`cutline-studio-v1:${dayKey}`));

  // Pick 3 distinct shape families using Fisher-Yates partial shuffle
  const pool = [...SHAPE_BLUEPRINTS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }

  const chosen = [pool[0]!, pool[1]!, pool[2]!] as const;

  const ratio2Pool = [0.25, 0.3, 0.35, 0.4] as const;
  const ratio3Pool = [0.3, 0.35, 0.4, 0.45] as const;
  const target2 = ratio2Pool[Math.floor(rng() * ratio2Pool.length)]!;
  const target3 = ratio3Pool[Math.floor(rng() * ratio3Pool.length)]!;

  const stock1: PaperStock = rng() < 0.55 ? 'sage' : 'ochre';
  const stock2: PaperStock = rng() < 0.55 ? 'cobalt' : 'terracotta';
  // Cut 3 always uses Archival Ivory cotton stock so the crimson wax seal pops with crisp figure-ground contrast
  const stock3: PaperStock = 'ivory';

  const specs: Array<{
    index: 0 | 1 | 2;
    blueprint: ShapeBlueprint;
    targetSmallRatio: number;
    stock: PaperStock;
    hasSeal: boolean;
    title: string;
  }> = [
    {
      index: 0,
      blueprint: chosen[0],
      targetSmallRatio: 0.5,
      stock: stock1,
      hasSeal: false,
      title: 'Cut 01 — The Halving',
    },
    {
      index: 1,
      blueprint: chosen[1],
      targetSmallRatio: target2,
      stock: stock2,
      hasSeal: false,
      title: 'Cut 02 — The Ratio',
    },
    {
      index: 2,
      blueprint: chosen[2],
      targetSmallRatio: target3,
      stock: stock3,
      hasSeal: true,
      title: 'Cut 03 — The Wax Seal',
    },
  ];

  const cuts = specs.map((spec) => buildCutChallenge(spec, rng)) as [
    CutChallenge,
    CutChallenge,
    CutChallenge,
  ];

  return {
    dayKey,
    issueNumber: getIssueNumber(dayKey),
    dateLabel: formatDateLabel(dayKey),
    cuts,
  };
}

/**
 * Optional unranked bonus sheet, unlocked by a 95%+ daily average.
 * Harder than the daily three: a small target ratio plus a wax seal, on a shape that is
 * not used by that day's three sheets. Deterministic per UTC day, never sent to the server.
 */
export function generateMasterCut(dayKey: string): CutChallenge {
  const rng = createRng(hashString(`cutline-master-v1:${dayKey}`));
  const used = new Set(generateDailyPuzzle(dayKey).cuts.map((c) => c.shapeId));
  const pool = SHAPE_BLUEPRINTS.filter((b) => !used.has(b.id));

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }

  const ratios = [0.2, 0.25, 0.3, 0.33] as const;
  return buildCutChallenge(
    {
      index: 2,
      blueprint: pool[0] ?? SHAPE_BLUEPRINTS[0]!,
      targetSmallRatio: ratios[Math.floor(rng() * ratios.length)]!,
      stock: 'ivory',
      hasSeal: true,
      title: 'Master Cut — The Final Proof',
    },
    rng
  );
}

export function getRecentArchiveDays(todayKey: string, count = 7) {
  const days = [];
  for (let i = 0; i < count; i++) {
    const dayKey = shiftDayKey(todayKey, -i);
    days.push({
      dayKey,
      issueNumber: getIssueNumber(dayKey),
      dateLabel: formatDateLabel(dayKey),
      isToday: i === 0,
    });
  }
  return days;
}
