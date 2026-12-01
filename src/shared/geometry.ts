import type {
  CutChallenge,
  CutEvaluation,
  CutGrade,
  CutLine,
  CutTribe,
  Point,
  Polygon,
  WaxSeal,
} from './types';

export const CANVAS_COORD_SIZE = 1000;
const VERTEX_EPS = 1e-5;
const MIN_CUT_LENGTH = 45;
const SEAL_PENALTY = 15;

export function signedPolygonArea(poly: Polygon): number {
  const n = poly.length;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % n]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

export function polygonArea(poly: Polygon): number {
  return Math.abs(signedPolygonArea(poly));
}

/**
 * Ensures positive signed area in standard Euclidean coordinates (x*y2 - x2*y > 0).
 */
export function ensurePositiveOrientation(poly: Polygon): Polygon {
  if (signedPolygonArea(poly) < 0) {
    return [...poly].reverse();
  }
  return [...poly];
}

export function polygonCentroid(poly: Polygon): Point {
  const n = poly.length;
  if (n === 0) return { x: 500, y: 500 };
  const area2 = signedPolygonArea(poly) * 2;
  if (Math.abs(area2) < 1e-6) {
    let sx = 0;
    let sy = 0;
    for (const p of poly) {
      sx += p.x;
      sy += p.y;
    }
    return { x: sx / n, y: sy / n };
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % n]!;
    const cross = a.x * b.y - b.x * a.y;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  return { x: cx / (3 * area2), y: cy / (3 * area2) };
}

export function polygonBounds(poly: Polygon): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

export function pointInPolygon(pt: Point, poly: Polygon): boolean {
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const pi = poly[i]!;
    const pj = poly[j]!;
    const intersects =
      pi.y > pt.y !== pj.y > pt.y &&
      pt.x < ((pj.x - pi.x) * (pt.y - pi.y)) / (pj.y - pi.y + 1e-12) + pi.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function minDistancePointToPolygonEdges(pt: Point, poly: Polygon): number {
  let minDist = Infinity;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % n]!;
    const d = pointToSegmentDistance(pt, a, b);
    if (d < minDist) minDist = d;
  }
  return minDist;
}

export function pointToSegmentDistance(pt: Point, a: Point, b: Point): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len2 = vx * vx + vy * vy;
  if (len2 < 1e-9) {
    return Math.hypot(pt.x - a.x, pt.y - a.y);
  }
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * vx + (pt.y - a.y) * vy) / len2));
  const projX = a.x + t * vx;
  const projY = a.y + t * vy;
  return Math.hypot(pt.x - projX, pt.y - projY);
}

export function distancePointToInfiniteLine(pt: Point, line: CutLine): number {
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return Infinity;
  return Math.abs((pt.x - line.x1) * -dy + (pt.y - line.y1) * dx) / len;
}

/**
 * Checks whether the infinite cut line passes through the wax seal circle.
 */
export function cutLineTearsSeal(line: CutLine, seal: WaxSeal | null, extraMargin = 0): boolean {
  if (!seal) return false;
  return distancePointToInfiniteLine({ x: seal.x, y: seal.y }, line) < seal.radius + extraMargin;
}

/**
 * Normalizes a line into canonical angle [0, 180) degrees and signed offset from centroid.
 */
export function canonicalizeCut(
  line: CutLine,
  centroid: Point
): {
  angleDeg: number;
  offsetFromCentroid: number;
  tribe: CutTribe;
  bucketKey: string;
} {
  let dx = line.x2 - line.x1;
  let dy = line.y2 - line.y1;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len;
  dy /= len;

  // Canonicalize direction to [0, pi) so flipping drag start/end produces the same signature.
  if (dy < -1e-6 || (Math.abs(dy) <= 1e-6 && dx < 0)) {
    dx = -dx;
    dy = -dy;
  }

  let angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angleDeg < 0) angleDeg += 180;
  if (angleDeg >= 180) angleDeg -= 180;

  // Left normal of canonical direction
  const nx = -dy;
  const ny = dx;
  const offsetFromCentroid = (line.x1 - centroid.x) * nx + (line.y1 - centroid.y) * ny;

  const angleBucket = Math.round(angleDeg / 5) * 5 % 180;
  const clampedOffset = Math.max(-260, Math.min(260, offsetFromCentroid));
  const offsetBucket = Math.round(clampedOffset / 16) * 16;

  let tribe: CutTribe = 'diagonal';
  if (angleDeg <= 18 || angleDeg >= 162) {
    tribe = 'horizontal';
  } else if (angleDeg >= 72 && angleDeg <= 108) {
    tribe = 'vertical';
  }

  return {
    angleDeg,
    offsetFromCentroid,
    tribe,
    bucketKey: `${angleBucket}:${offsetBucket}`,
  };
}

/**
 * Reconstructs a full-span line across the 1000x1000 board from angleDeg and signed offset from centroid.
 */
export function lineFromAngleAndOffset(
  centroid: Point,
  angleDeg: number,
  offset: number,
  halfSpan = 750
): CutLine {
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const nx = -dy;
  const ny = dx;
  const cx = centroid.x + nx * offset;
  const cy = centroid.y + ny * offset;
  return {
    x1: cx - dx * halfSpan,
    y1: cy - dy * halfSpan,
    x2: cx + dx * halfSpan,
    y2: cy + dy * halfSpan,
  };
}

interface PolyNode {
  pt: Point;
  side: 1 | -1 | 0; // 0 = intersection node
  t?: number;
  crossing?: 'pos-to-neg' | 'neg-to-pos';
  sortedIdx?: number;
}

/**
 * Exact bridge-free splitter for ANY simple polygon (convex or concave) along an infinite line.
 * Uses symbolic perturbation on vertices near the line so all crossings are transverse
 * and strictly alternate along the cut line by the Jordan Curve Theorem.
 */
export function splitSimplePolygonByLine(
  inputPoly: Polygon,
  line: CutLine
): { posPieces: Polygon[]; negPieces: Polygon[] } {
  const poly = ensurePositiveOrientation(inputPoly);
  const n = poly.length;
  if (n < 3) return { posPieces: [], negPieces: [] };

  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return { posPieces: [poly], negPieces: [] };

  const ux = dx / len;
  const uy = dy / len;
  // Normal n = (-uy, ux): positive side is left of ray (ux, uy)
  const nx = -uy;
  const ny = ux;

  const dists = poly.map((p) => {
    const raw = (p.x - line.x1) * nx + (p.y - line.y1) * ny;
    // Symbolic perturbation prevents vertex-on-line degeneracy
    if (Math.abs(raw) < VERTEX_EPS) {
      return VERTEX_EPS;
    }
    return raw;
  });

  const hasPos = dists.some((d) => d > 0);
  const hasNeg = dists.some((d) => d < 0);

  if (!hasPos) {
    return { posPieces: [], negPieces: [poly] };
  }
  if (!hasNeg) {
    return { posPieces: [poly], negPieces: [] };
  }

  // Build augmented ring with intersection vertices inserted in boundary order
  const ring: PolyNode[] = [];
  const intersectionRingIndices: number[] = [];

  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    const pA = poly[i]!;
    const pB = poly[next]!;
    const dA = dists[i]!;
    const dB = dists[next]!;

    ring.push({ pt: pA, side: dA > 0 ? 1 : -1 });

    if ((dA > 0 && dB < 0) || (dA < 0 && dB > 0)) {
      const alpha = dA / (dA - dB);
      const ix = pA.x + (pB.x - pA.x) * alpha;
      const iy = pA.y + (pB.y - pA.y) * alpha;
      const t = (ix - line.x1) * ux + (iy - line.y1) * uy;
      const ringIdx = ring.length;
      ring.push({
        pt: { x: ix, y: iy },
        side: 0,
        t,
        crossing: dA > 0 ? 'pos-to-neg' : 'neg-to-pos',
      });
      intersectionRingIndices.push(ringIdx);
    }
  }

  if (intersectionRingIndices.length < 2 || intersectionRingIndices.length % 2 !== 0) {
    // Fallback safety: shouldn't happen for simple polygons
    return { posPieces: [poly], negPieces: [] };
  }

  // Sort intersections strictly along the line parameter t
  const sortedIntersections = [...intersectionRingIndices].sort(
    (a, b) => (ring[a]!.t ?? 0) - (ring[b]!.t ?? 0)
  );

  for (let k = 0; k < sortedIntersections.length; k++) {
    ring[sortedIntersections[k]!]!.sortedIdx = k;
  }

  const ringLen = ring.length;

  const extractSide = (targetSide: 1 | -1): Polygon[] => {
    const pieces: Polygon[] = [];
    const visitedStarts = new Set<number>();

    // For targetSide = +1 (positive/left of L):
    //   polygon enters + at odd sorted indices (2m+1, neg-to-pos)
    //   exits + at even sorted indices (2m, pos-to-neg)
    //   interior chord jumps 2m -> 2m+1
    // For targetSide = -1 (negative/right of L):
    //   polygon enters - at even sorted indices (2m, pos-to-neg)
    //   exits - at odd sorted indices (2m+1, neg-to-pos)
    //   interior chord jumps 2m+1 -> 2m
    const expectedEntryParity = targetSide === 1 ? 1 : 0;

    for (let k = 0; k < sortedIntersections.length; k++) {
      if (k % 2 !== expectedEntryParity) continue;
      if (visitedStarts.has(k)) continue;

      const piece: Polygon = [];
      let currSortedIdx = k;
      let guard = 0;

      while (!visitedStarts.has(currSortedIdx) && guard < ringLen + sortedIntersections.length + 4) {
        visitedStarts.add(currSortedIdx);
        let rIdx = sortedIntersections[currSortedIdx]!;
        piece.push(ring[rIdx]!.pt);

        // Walk forward along original polygon boundary while on targetSide until next intersection
        rIdx = (rIdx + 1) % ringLen;
        while (ring[rIdx]!.side !== 0 && guard < ringLen * 2 + 10) {
          piece.push(ring[rIdx]!.pt);
          rIdx = (rIdx + 1) % ringLen;
          guard++;
        }

        const exitNode = ring[rIdx]!;
        piece.push(exitNode.pt);

        const exitSorted = exitNode.sortedIdx;
        if (exitSorted === undefined) break;

        // Jump along the interior chord to the paired intersection
        currSortedIdx = targetSide === 1 ? exitSorted + 1 : exitSorted - 1;
        if (currSortedIdx < 0 || currSortedIdx >= sortedIntersections.length) break;
        guard++;
      }

      if (piece.length >= 3 && polygonArea(piece) > 1e-2) {
        pieces.push(piece);
      }
    }

    return pieces;
  };

  return {
    posPieces: extractSide(1),
    negPieces: extractSide(-1),
  };
}

export function gradeFromAccuracy(accuracy: number, sealTorn: boolean): CutGrade {
  if (sealTorn) {
    if (accuracy >= 84) return 'SOLID';
    return 'ROUGH';
  }
  if (accuracy >= 99.6) return 'PERFECT';
  if (accuracy >= 98.0) return 'RAZOR';
  if (accuracy >= 94.0) return 'CLEAN';
  if (accuracy >= 85.0) return 'SOLID';
  return 'ROUGH';
}

export function rankTitleFromAverage(avg: number): string {
  if (avg >= 98.5) return 'Master Surgeon';
  if (avg >= 96.0) return 'Razor Sharp';
  if (avg >= 92.0) return 'Clean Craft';
  if (avg >= 85.0) return 'Steady Hand';
  return 'Rough Trim';
}

/**
 * Evaluates a user's drawn stroke against a CutChallenge.
 * Rejects accidental short taps or strokes that fail to bisect the polygon.
 */
export function evaluateCut(challenge: CutChallenge, line: CutLine): CutEvaluation {
  const strokeLength = Math.hypot(line.x2 - line.x1, line.y2 - line.y1);
  const canonical = canonicalizeCut(line, challenge.centroid);

  const emptyInvalid = (reason: 'too-short' | 'missed-paper' | 'no-split'): CutEvaluation => ({
    valid: false,
    invalidReason: reason,
    posPieces: [],
    negPieces: [],
    posArea: 0,
    negArea: 0,
    smallPercent: 0,
    largePercent: 100,
    rawAccuracy: 0,
    sealTorn: false,
    finalAccuracy: 0,
    grade: 'ROUGH',
    angleDeg: canonical.angleDeg,
    offsetFromCentroid: canonical.offsetFromCentroid,
    tribe: canonical.tribe,
    bucketKey: canonical.bucketKey,
  });

  if (strokeLength < MIN_CUT_LENGTH) {
    return emptyInvalid('too-short');
  }

  // Ensure the drawn segment itself passes near/across the paper bounding box
  // so swiping entirely in an empty corner of the mat does not accidentally trigger a cut.
  const bounds = polygonBounds(challenge.polygon);
  const segMinX = Math.min(line.x1, line.x2);
  const segMaxX = Math.max(line.x1, line.x2);
  const segMinY = Math.min(line.y1, line.y2);
  const segMaxY = Math.max(line.y1, line.y2);
  const pad = 30;
  if (
    segMaxX < bounds.minX - pad ||
    segMinX > bounds.maxX + pad ||
    segMaxY < bounds.minY - pad ||
    segMinY > bounds.maxY + pad
  ) {
    return emptyInvalid('missed-paper');
  }

  const { posPieces, negPieces } = splitSimplePolygonByLine(challenge.polygon, line);
  const posArea = posPieces.reduce((sum, p) => sum + polygonArea(p), 0);
  const negArea = negPieces.reduce((sum, p) => sum + polygonArea(p), 0);
  const totalArea = posArea + negArea;

  if (posPieces.length === 0 || negPieces.length === 0 || totalArea < 1) {
    return emptyInvalid('missed-paper');
  }

  const smallRatio = Math.min(posArea, negArea) / totalArea;
  if (smallRatio < 0.005) {
    return emptyInvalid('no-split');
  }

  const smallPercent = Math.round(smallRatio * 1000) / 10;
  const largePercent = Math.round((100 - smallPercent) * 10) / 10;

  const targetSmall = Math.min(challenge.targetSmallRatio, 1 - challenge.targetSmallRatio);
  const error = Math.abs(smallRatio - targetSmall);
  const rawAccuracy = Math.max(0, Math.min(100, Math.round((100 - error * 200) * 10) / 10));

  const sealTorn = cutLineTearsSeal(line, challenge.seal);
  const finalAccuracy = Math.max(
    0,
    Math.round((sealTorn ? rawAccuracy - SEAL_PENALTY : rawAccuracy) * 10) / 10
  );

  return {
    valid: true,
    posPieces,
    negPieces,
    posArea,
    negArea,
    smallPercent,
    largePercent,
    rawAccuracy,
    sealTorn,
    finalAccuracy,
    grade: gradeFromAccuracy(finalAccuracy, sealTorn),
    angleDeg: canonical.angleDeg,
    offsetFromCentroid: canonical.offsetFromCentroid,
    tribe: canonical.tribe,
    bucketKey: canonical.bucketKey,
  };
}
