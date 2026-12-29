export type AppRoute =
  | "dashboard"
  | "scripts"
  | "voiceover"
  | "voiceclone"
  | "images"
  | "video"
  | "editor"
  | "library"
  | "billing"
  | "admin";

export type ScriptStyle =
  | "éducatif"
  | "documentaire"
  | "storytelling"
  | "commercial"
  | "divertissement"
  | "motivation"
  | "actualité"
  | "analyse";

export type ScriptLength = "court" | "moyen" | "long";

export interface ScriptSection {
  heading: string;
  timestamp: string;
  narration: string;
  visualCue: string;
}

export interface GeneratedScript {
  titles: string[];
  hook: string;
  intro: string;
  outline: string[];
  sections: ScriptSection[];
  conclusion: string;
  cta: string;
  seoDescription: string;
  keywords: string[];
  hashtags: string[];
}

export interface ScriptProject {
  id: string;
  title: string;
  topic: string;
  style: ScriptStyle;
  tone: string;
  length: ScriptLength;
  targetMinutes: number;
  content: GeneratedScript;
  folderId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VoiceProfile {
  id: string;
  name: string;
  baseVoice: "Kore" | "Zephyr" | "Puck" | "Charon" | "Fenrir";
  language: string;
  stylePrompt: string;
  toneSummary: string;
  recommendedPace: string;
  transcriptSample: string;
  consentConfirmedAt: string;
  consentOwnerName: string;
  referenceDurationSec?: number;
  referenceAssetId?: string;
  createdAt: string;
}

export type MediaKind = "image" | "video" | "audio" | "script";

export interface MediaAsset {
  id: string;
  name: string;
  kind: MediaKind;
  mimeType: string;
  sizeBytes: number;
  durationSec?: number;
  width?: number;
  height?: number;
  aspectRatio?: string;
  source: "upload" | "ai-image" | "ai-tts" | "ai-video" | "ken-burns" | "sfx" | "export" | "demo";
  prompt?: string;
  model?: string;
  folderId: string | null;
  /** Optional static public URL (used for built-in showcase images). Otherwise stored in IndexedDB by id. */
  publicUrl?: string;
  createdAt: string;
}

export interface LibraryFolder {
  id: string;
  name: string;
  createdAt: string;
}

export type TrackType = "video" | "overlay" | "audio" | "music" | "text";

export type TransitionType = "none" | "fade" | "slide" | "zoom" | "flash";
export type FilterPreset = "none" | "cinema" | "noir" | "warm" | "cool" | "vintage" | "vivid";
export type TextAnimation = "none" | "fade" | "pop" | "slide-up" | "typewriter";

export interface TimelineClip {
  id: string;
  trackId: string;
  kind: "video" | "image" | "audio" | "text";
  assetId?: string;
  name: string;
  startSec: number;
  durationSec: number;
  trimStartSec: number;
  sourceDurationSec: number;
  speed: number;
  volume: number;
  fadeInSec: number;
  fadeOutSec: number;
  // Visual transform & grading
  scale: number;
  rotation: number;
  offsetX: number;
  offsetY: number;
  opacity: number;
  brightness: number; // 0..200 (100 default)
  contrast: number;   // 0..200 (100 default)
  saturation: number; // 0..200 (100 default)
  blur: number;       // 0..20
  filter: FilterPreset;
  transitionIn: TransitionType;
  transitionOut: TransitionType;
  // Text overlay props
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  textColor?: string;
  textBg?: string;
  textY?: number; // 0..100 %
  textAnimation?: TextAnimation;
}

export interface TimelineTrack {
  id: string;
  name: string;
  type: TrackType;
  muted: boolean;
  locked: boolean;
  hidden: boolean;
}

export interface SubtitleSegment {
  id: string;
  start: number;
  end: number;
  text: string;
}

export interface AsyncJob {
  id: string;
  type: "script" | "tts" | "voice-analyze" | "image" | "video" | "transcribe" | "export";
  title: string;
  status: "running" | "completed" | "failed";
  progress: number;
  error?: string;
  createdAt: string;
  completedAt?: string;
}

export interface PlanConfig {
  id: "free" | "creator_monthly" | "creator_annual" | "pro";
  name: string;
  audience: string;
  priceEur: number;
  billingCycle: "gratuit" | "mois" | "an";
  monthlyCredits: number;
  storageLimitMb: number;
  maxResolution: string;
  features: string[];
}

export interface CreditCosts {
  script: number;
  rewrite: number;
  tts: number;
  voiceAnalyze: number;
  imageStandard: number;
  imagePro: number;
  videoAi: number;
  transcribe: number;
}

export interface CreditTransaction {
  id: string;
  label: string;
  category: string;
  amount: number; // negative for debit, positive for top-up
  balanceAfter: number;
  createdAt: string;
}

export interface WorkspaceUser {
  id: string;
  email: string;
  name: string;
  role: "admin" | "creator";
  planId: PlanConfig["id"];
  credits: number;
  isGuest?: boolean;
  unlimitedAccess?: boolean;
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: "admin" | "creator";
  planId: PlanConfig["id"];
  creditsUsed: number;
  lastActive: string;
}
