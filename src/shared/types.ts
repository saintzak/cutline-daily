export interface Point {
  x: number;
  y: number;
}

export type Polygon = Point[];

export interface CutLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface WaxSeal {
  x: number;
  y: number;
  radius: number;
}

export type PaperStock = 'ivory' | 'cobalt' | 'terracotta' | 'ochre' | 'sage';

export type CutGrade = 'PERFECT' | 'RAZOR' | 'CLEAN' | 'SOLID' | 'ROUGH';

export type CutTribe = 'horizontal' | 'vertical' | 'diagonal';

export interface CutChallenge {
  index: 0 | 1 | 2;
  shapeId: string;
  shapeName: string;
  title: string;
  subtitle: string;
  targetSmallRatio: number;
  stock: PaperStock;
  polygon: Polygon;
  centroid: Point;
  area: number;
  seal: WaxSeal | null;
  optimalCut: CutLine;
}

export interface DailyPuzzle {
  dayKey: string;
  issueNumber: number;
  dateLabel: string;
  cuts: [CutChallenge, CutChallenge, CutChallenge];
}

export interface CutEvaluation {
  valid: boolean;
  invalidReason?: 'too-short' | 'missed-paper' | 'no-split';
  posPieces: Polygon[];
  negPieces: Polygon[];
  posArea: number;
  negArea: number;
  smallPercent: number;
  largePercent: number;
  rawAccuracy: number;
  sealTorn: boolean;
  finalAccuracy: number;
  grade: CutGrade;
  angleDeg: number;
  offsetFromCentroid: number;
  tribe: CutTribe;
  bucketKey: string;
}

export interface CutCloudBucket {
  angleDeg: number;
  offset: number;
  count: number;
}

export interface CutCloudSummary {
  totalCuts: number;
  buckets: CutCloudBucket[];
  tribes: {
    horizontal: number;
    vertical: number;
    diagonal: number;
  };
}

export interface SubmittedCutRecord {
  cutIndex: 0 | 1 | 2;
  line: CutLine;
  smallPercent: number;
  largePercent: number;
  finalAccuracy: number;
  sealTorn: boolean;
  grade: CutGrade;
  tribe: CutTribe;
  bucketKey: string;
}

export interface DailyRunSummary {
  dayKey: string;
  issueNumber: number;
  averageAccuracy: number;
  rankTitle: string;
  durationMs: number;
  cuts: [SubmittedCutRecord, SubmittedCutRecord, SubmittedCutRecord];
  completedAt: string;
  sharedCommentUrl?: string;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  averageAccuracy: number;
  rankTitle: string;
  streak: number;
  snoovatarUrl: string | null;
  isCurrentUser: boolean;
}

export interface FlairTier {
  id: string;
  label: string;
  backgroundColor: string;
  textColor: 'light' | 'dark';
  requirement: string;
}

export interface PlayerProfile {
  isLoggedIn: boolean;
  username: string | null;
  snoovatarUrl: string | null;
  currentStreak: number;
  bestStreak: number;
  totalDaysPlayed: number;
  bestAverage: number;
  claimedFlairId: string | null;
  eligibleFlair: FlairTier;
}

export interface SubredditDailyStats {
  subredditName: string;
  playersToday: number;
  averageScoreToday: number | null;
  userRankToday: number | null;
  percentileBetterThan: number | null;
}

export interface InitResponse {
  puzzle: DailyPuzzle;
  profile: PlayerProfile;
  subredditStats: SubredditDailyStats;
  existingRun: DailyRunSummary | null;
  cutClouds: [CutCloudSummary, CutCloudSummary, CutCloudSummary];
  leaderboard: LeaderboardEntry[];
  archiveDays: Array<{
    dayKey: string;
    issueNumber: number;
    dateLabel: string;
    isToday: boolean;
  }>;
  postId: string | null;
}

export interface SubmitRunRequest {
  dayKey: string;
  durationMs: number;
  cuts: [CutLine, CutLine, CutLine];
}

export interface SubmitRunResponse {
  run: DailyRunSummary;
  profile: PlayerProfile;
  subredditStats: SubredditDailyStats;
  cutClouds: [CutCloudSummary, CutCloudSummary, CutCloudSummary];
  leaderboard: LeaderboardEntry[];
  spoilerFreeComment: string;
  savedToReddit: boolean;
}

export interface ShareCommentResponse {
  ok: boolean;
  postedAs: 'user' | 'app' | 'clipboard-only';
  commentUrl?: string;
  commentText: string;
  message: string;
}

export interface ClaimFlairResponse {
  ok: boolean;
  flair: FlairTier;
  message: string;
}
