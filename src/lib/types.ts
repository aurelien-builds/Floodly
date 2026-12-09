export type PersonaRole = "RESIDENT" | "NEIGHBOR" | "COUNCIL";

export type CorridorTrend = "RISING" | "STABLE" | "RECEDING";

export type AidCategory = "MEDICAL" | "FOOD_WATER" | "EVACUATION" | "TRANSLATION";

export type AidStatus = "NONE" | "OPEN" | "MATCHED" | "DISPATCHED" | "RESOLVED";

export type UploadVerdict = "ALLOW" | "ALLOW_WITH_WARNING" | "BLOCK";

export type LowConfidenceDepthTap = "ANKLE" | "SCOOTER" | "KNEE" | "WAIST_PLUS";

export interface GeoPoint {
  lat: number;
  lng: number;
  streetName: string;
  neighborhood: string;
  city: string;
  country: string;
}

export interface PassabilityTiers {
  pedestrian: "SAFE" | "CAUTION" | "UNSAFE";
  motorbike: "PASSABLE" | "STALL_RISK" | "IMPASSABLE";
  sedan: "PASSABLE" | "HIGH_RISK" | "IMPASSABLE";
  boatOnly: boolean;
}

export interface VisionAssessment {
  minDepthCm: number;
  maxDepthCm: number;
  confidence: number; // 0..1
  needsUserAnchorTap: boolean;
  anchorsDetected: string[]; // e.g. ["15cm roadside kerb submerged", "Scooter footboard (~28cm)"]
  severityLabel: "Ankle / Shallow" | "Scooter / Knee" | "Waist / Deep" | "Critical / Chest+";
  passability: PassabilityTiers;
  hazards: string[]; // e.g. ["Fast-moving monsoon drain current", "Submerged electrical pillar"]
  residentSafetyBullets: string[];
  /** True when produced by the local demo simulator rather than Gemini. */
  simulated?: boolean;
}

export interface UploadSafetyDecision {
  verdict: UploadVerdict;
  isGenuineFloodProb: number;
  imminentReporterDangerProb: number;
  exposedPiiProb: number;
  policyChoice:
    | "valid_flood_report"
    | "dangerous_environment_flood"
    | "irrelevant_or_meme"
    | "abusive_or_unsafe";
  confidence: number;
  reporterDangerWarning: string | null;
  privacyActions: string[];
  reason: string;
}

export interface VoiceSosResult {
  detectedLanguage: string;
  originalTranscript: string;
  englishTranslation: string;
  localTranslation: string;
  localLanguageName: string;
  urgency: "CRITICAL" | "HIGH" | "MODERATE" | "LOW";
  extractedNeeds: AidCategory[];
  spokenGuidanceNative: string;
  ttsAudioDataUrl?: string | null;
}

export interface RegionalCivicBrief {
  countryCode: string;
  agencyName: string;
  emergencyNumber: string;
  civicChannelLabel: string;
  formattedBriefText: string;
}

export interface FloodReport {
  id: string;
  createdAt: string;
  updatedAt: string;
  reporterId: string;
  reporterName: string;
  preferredLanguage: string;
  /** Fuzzed ~75m street-block location safe for public Resident & Neighbor maps */
  publicLocation: GeoPoint;
  /** Exact GPS coordinates restricted to /ops Council Command */
  preciseLocation: { lat: number; lng: number };
  corridorId: string;
  corridorName: string;
  corridorTrend: CorridorTrend;
  corridorReportCount: number;
  imageDataUrl: string;
  hasVoiceNote: boolean;
  userAnchorOverride?: LowConfidenceDepthTap | null;
  visionAssessment: VisionAssessment;
  safetyDecision: UploadSafetyDecision;
  voiceSos?: VoiceSosResult | null;
  aidRequest: {
    needed: boolean;
    categories: AidCategory[];
    notes: string;
    status: AidStatus;
    matchedHelperId?: string | null;
    matchedHelperName?: string | null;
    councilDispatchedAt?: string | null;
  };
  regionalBrief: RegionalCivicBrief;
}

export interface ChatDecisionVerdict {
  passed: boolean;
  action: "DELIVERED" | "BLOCKED_SCAM" | "BLOCKED_PII" | "BLOCKED_HARASSMENT";
  scamOrExtortionProb: number;
  sensitivePiiProb: number;
  harassmentOrLuringProb: number;
  severityScore: number; // 0..2
  confidence: number;
  reason: string;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  reportId: string;
  createdAt: string;
  senderId: string;
  senderRole: PersonaRole;
  senderName: string;
  originalText: string;
  originalLang: string;
  translatedText: string;
  targetLang: string;
  hasVoiceInput: boolean;
  ttsAudioDataUrl?: string | null;
  decisionCheck: ChatDecisionVerdict;
}

export interface AidThread {
  id: string;
  reportId: string;
  createdAt: string;
  updatedAt: string;
  residentId: string;
  residentName: string;
  residentLang: string;
  helperId: string;
  helperName: string;
  helperLang: string;
  streetSummary: string;
  categories: AidCategory[];
  status: "ACTIVE" | "ESCALATED" | "RESOLVED";
}

export interface AgentStageTrace {
  name: string;
  model: string;
  latencyMs: number;
  status: "PASS" | "WARN" | "BLOCK";
  summary: string;
  details: Record<string, unknown>;
}

export interface AgentTraceEvent {
  id: string;
  createdAt: string;
  workflow: "INTAKE" | "CHAT_GUARD" | "ANCHOR_TAP" | "OPS_DISPATCH";
  reportId?: string;
  threadId?: string;
  totalLatencyMs: number;
  finalOutcome: "PUBLISHED" | "PUBLISHED_WITH_WARNING" | "BLOCKED" | "UPDATED";
  headline: string;
  stages: AgentStageTrace[];
}

export interface TabUserSession {
  userId: string;
  role: PersonaRole;
  displayName: string;
  preferredLanguage: string;
}

export interface FloodlySnapshot {
  reports: FloodReport[];
  threads: AidThread[];
  messages: ChatMessage[];
  traces: AgentTraceEvent[];
  storageMode: "FIRESTORE" | "LOCAL_REALTIME";
}
