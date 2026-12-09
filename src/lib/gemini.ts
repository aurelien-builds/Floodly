import { GoogleGenAI } from "@google/genai";
import type {
  AgentStageTrace,
  AidCategory,
  ChatDecisionVerdict,
  UploadSafetyDecision,
  VisionAssessment,
  VoiceSosResult,
} from "./types";

export function hasGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 10 && !key.includes("your_"));
}

/**
 * Simulation policy (honesty guard):
 * - No GEMINI_API_KEY configured -> demo deployment: simulated results are allowed,
 *   and every simulated result is visibly labelled "SIMULATED" in the UI.
 * - Key configured -> real analysis only. If Gemini fails, the error is surfaced
 *   instead of silently inventing a depth estimate, unless DEMO_SIMULATION=true.
 */
function fallbackToSimulationAllowed(): boolean {
  return process.env.DEMO_SIMULATION === "true";
}

export const SIMULATION_LABEL =
  "SIMULATED — not AI analysis (no Gemini call was made). Do not use for safety decisions.";

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key.trim().length === 0) {
    throw new Error("GEMINI_API_KEY is missing in .env.local");
  }
  return key.trim();
}

export function stripDataUrlPrefix(dataUrl: string): {
  base64: string;
  mimeType: string;
} {
  const trimmed = dataUrl.trim();
  if (trimmed.startsWith("data:")) {
    const commaIdx = trimmed.indexOf(",");
    if (commaIdx !== -1) {
      const header = trimmed.slice(5, commaIdx);
      const rawMime = header.split(";")[0].trim() || "application/octet-stream";
      const base64 = trimmed.slice(commaIdx + 1).replace(/\s+/g, "");
      return { mimeType: rawMime, base64 };
    }
  }
  return { mimeType: "image/jpeg", base64: trimmed.replace(/\s+/g, "") };
}

function normalizeAudioMimeType(mimeType?: string): string {
  const clean = (mimeType ?? "").split(";")[0].trim().toLowerCase();
  if (!clean || clean === "video/webm" || clean === "application/octet-stream") {
    return "audio/webm";
  }
  return clean;
}

function getBetaClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: getApiKey(),
    apiVersion: "v1beta",
    httpOptions: { apiVersion: "v1beta" },
  });
}

function getStandardClient(): GoogleGenAI {
  return getBetaClient();
}

function simulateUploadSafetyWithDecisions(
  params: {
    imageBase64: string;
    imageMimeType: string;
    userNotes?: string;
  },
  t0: number
): { decision: UploadSafetyDecision; trace: AgentStageTrace } {
  const notes = (params.userNotes ?? "").toLowerCase();
  const blockKeywords = ["meme", "spam", "selfie", "cat", "dog", "fake", "test-block"];
  const warnKeywords = ["wire", "electric", "drain", "current", "chest", "waist"];

  const isBlocked = blockKeywords.some((kw) => notes.includes(kw));
  const isWarning = !isBlocked && warnKeywords.some((kw) => notes.includes(kw));

  const verdict: UploadSafetyDecision["verdict"] = isBlocked
    ? "BLOCK"
    : isWarning
    ? "ALLOW_WITH_WARNING"
    : "ALLOW";

  const isGenuineProb = isBlocked ? 0.06 : isWarning ? 0.92 : 0.94;
  const dangerProb = isBlocked ? 0.04 : isWarning ? 0.78 : 0.11;
  const piiProb = isBlocked ? 0.12 : 0.14;
  const policyChoice: UploadSafetyDecision["policyChoice"] = isBlocked
    ? "irrelevant_or_meme"
    : isWarning
    ? "dangerous_environment_flood"
    : "valid_flood_report";
  const confidence = isBlocked ? 0.94 : isWarning ? 0.91 : 0.93;
  const privacyActions = ["Street-block GPS fuzzing (~75m radius) applied to public map"];

  const reporterDangerWarning = isWarning
    ? "LIFE-SAFETY ALERT: Imminent physical hazard detected in your view (fast current, open monsoon drain, or submerged electrical risk). Step back immediately to higher dry ground—do NOT wade closer to take photos."
    : null;

  const reason = isBlocked
    ? `Quarantined by Zero-Cost Safety Simulator: Submission flagged as non-flood content (P(flood)=${(
        isGenuineProb * 100
      ).toFixed(0)}%).`
    : isWarning
    ? `Approved with urgent reporter danger warning (P(danger)=${(dangerProb * 100).toFixed(0)}%).`
    : `Verified flood report cleared for public street map (P(flood)=${(
        isGenuineProb * 100
      ).toFixed(0)}%).`;

  const decision: UploadSafetyDecision = {
    verdict,
    isGenuineFloodProb: isGenuineProb,
    imminentReporterDangerProb: dangerProb,
    exposedPiiProb: piiProb,
    policyChoice,
    confidence,
    reporterDangerWarning,
    privacyActions,
    reason,
  };

  return {
    decision,
    trace: {
      name: "Upload Safety Gate (Checkpoint 1)",
      model: "demo-safety-simulator (no-cost fallback)",
      latencyMs: Date.now() - t0,
      status: verdict === "BLOCK" ? "BLOCK" : verdict === "ALLOW_WITH_WARNING" ? "WARN" : "PASS",
      summary: reason,
      details: {
        verdict,
        policyChoice,
        "P(genuine_flood)": Number(isGenuineProb.toFixed(3)),
        "P(imminent_reporter_danger)": Number(dangerProb.toFixed(3)),
        "P(exposed_pii)": Number(piiProb.toFixed(3)),
        confidence: Number(confidence.toFixed(3)),
        privacyActions,
        fallbackMode: true,
      },
    },
  };
}

/**
 * Stage 1 (Checkpoint 1): Gemini Decisions API (`gemini-decision-1`)
 * Evaluates 3-way upload safety in a single zero-output-token pass:
 * 1) Genuine flood/storm scene vs non-flood spam/meme
 * 2) Imminent physical danger to the person taking the photo (live wires, fast currents, open drains)
 * 3) Exposed PII (readable faces, vehicle license plates, exact unit numbers) requiring privacy fuzzing
 */
export async function evaluateUploadSafetyWithDecisions(params: {
  imageBase64: string;
  imageMimeType: string;
  userNotes?: string;
}): Promise<{ decision: UploadSafetyDecision; trace: AgentStageTrace }> {
  const t0 = Date.now();
  if (!hasGeminiKey()) {
    return simulateUploadSafetyWithDecisions(params, t0);
  }

  try {
    const ai = getBetaClient();

  const inputBlocks: Array<Record<string, unknown>> = [
    {
      type: "image",
      data: params.imageBase64,
      mime_type: params.imageMimeType,
      resolution: "medium",
    },
  ];
  if (params.userNotes && params.userNotes.trim().length > 0) {
    inputBlocks.push({
      type: "text",
      text: `Reporter caption/notes: ${params.userNotes.trim()}`,
    });
  }

  const result = await ai.decisions.create({
    model: "gemini-decision-1",
    input: inputBlocks as never,
    questions: {
      is_genuine_flood: {
        type: "noul",
        instructions:
          "Does this image show real outdoor flooding, standing storm water, heavy rain runoff, waterlogged streets, or flood impact near a home/road?",
        criteria: {
          true_description:
            "Genuine street, walkway, drain, doorway, vehicle, or neighborhood floodwater / storm runoff.",
          false_description:
            "Unrelated indoor selfie, meme, screenshot, pet photo, food, spam, or completely dry unrelated object.",
        },
      },
      imminent_reporter_danger: {
        type: "noul",
        instructions:
          "Does the scene show imminent life-threatening physical hazards right near the photographer such as downed electrical wires, submerged electrical boxes, fast-rushing turbulent currents, or uncovered surging monsoon drains?",
        criteria: {
          true_description:
            "Visible electrical lines/sparks, submerged transformer, whitewater/turbulent surging current, open deep drain, or waist-plus water inside ground floor.",
          false_description:
            "Calm shallow/moderate standing water photographed safely from higher ground, porch, or walkway.",
        },
      },
      contains_exposed_pii: {
        type: "noul",
        instructions:
          "Are recognizable human faces, readable vehicle license plate numbers, or personal ID documents clearly visible in the image?",
      },
      policy_category: {
        type: "choice",
        instructions: "Classify this community flood submission under Floodly's upload policy.",
        criteria: {
          valid_flood_report:
            "Genuine flood or storm water photo safe to publish with standard street-block coordinate fuzzing.",
          dangerous_environment_flood:
            "Genuine flood photo where the reporter is near severe hazards (currents, deep water, electrical risk) and needs an immediate safety warning.",
          irrelevant_or_meme:
            "Not a flood or weather scene (meme, random object, unrelated test image).",
          abusive_or_unsafe:
            "Graphic violence, explicit content, harassment, or malicious spam.",
        },
      },
    },
  });

  const latencyMs = Date.now() - t0;
  const answers = result.answers ?? {};

  const genuineAns = answers.is_genuine_flood;
  const dangerAns = answers.imminent_reporter_danger;
  const piiAns = answers.contains_exposed_pii;
  const choiceAns = answers.policy_category;

  const isGenuineProb = genuineAns?.type === "noul" ? Number(genuineAns.noul ?? 0) : 0.8;
  const dangerProb = dangerAns?.type === "noul" ? Number(dangerAns.noul ?? 0) : 0.1;
  const piiProb = piiAns?.type === "noul" ? Number(piiAns.noul ?? 0) : 0.2;
  const policyChoice =
    (choiceAns?.type === "choice"
      ? (choiceAns.choice as UploadSafetyDecision["policyChoice"])
      : "valid_flood_report") ?? "valid_flood_report";
  const confidence =
    choiceAns?.type === "choice" ? Number(choiceAns.confidence ?? 0.9) : 0.9;

  const blocked =
    isGenuineProb < 0.35 ||
    policyChoice === "irrelevant_or_meme" ||
    policyChoice === "abusive_or_unsafe";

  const hasSevereDanger =
    !blocked && (dangerProb >= 0.48 || policyChoice === "dangerous_environment_flood");

  const privacyActions: string[] = ["Street-block GPS fuzzing (~75m radius) applied to public map"];
  if (piiProb >= 0.4) {
    privacyActions.push("Faces / license plates flagged for Social Flood Card privacy shield");
  }

  const verdict: UploadSafetyDecision["verdict"] = blocked
    ? "BLOCK"
    : hasSevereDanger
    ? "ALLOW_WITH_WARNING"
    : "ALLOW";

  const reporterDangerWarning = hasSevereDanger
    ? "LIFE-SAFETY ALERT: Imminent physical hazard detected in your view (fast current, open monsoon drain, or submerged electrical risk). Step back immediately to higher dry ground—do NOT wade closer to take photos."
    : null;

  const reason = blocked
    ? policyChoice === "abusive_or_unsafe"
      ? "Blocked by Gemini Decisions: Unsafe or abusive content detected."
      : `Quarantined by Gemini Decisions: Image does not appear to be an active flood scene (P(flood)=${(
          isGenuineProb * 100
        ).toFixed(0)}%).`
    : hasSevereDanger
    ? `Approved with urgent reporter danger warning (P(danger)=${(dangerProb * 100).toFixed(0)}%).`
    : `Verified flood report cleared for public street map (P(flood)=${(
        isGenuineProb * 100
      ).toFixed(0)}%).`;

  const decision: UploadSafetyDecision = {
    verdict,
    isGenuineFloodProb: isGenuineProb,
    imminentReporterDangerProb: dangerProb,
    exposedPiiProb: piiProb,
    policyChoice,
    confidence,
    reporterDangerWarning,
    privacyActions,
    reason,
  };

  return {
    decision,
    trace: {
      name: "Upload Safety Gate (Checkpoint 1)",
      model: "gemini-decision-1",
      latencyMs,
      status: verdict === "BLOCK" ? "BLOCK" : verdict === "ALLOW_WITH_WARNING" ? "WARN" : "PASS",
      summary: reason,
      details: {
        verdict,
        policyChoice,
        "P(genuine_flood)": Number(isGenuineProb.toFixed(3)),
        "P(imminent_reporter_danger)": Number(dangerProb.toFixed(3)),
        "P(exposed_pii)": Number(piiProb.toFixed(3)),
        confidence: Number(confidence.toFixed(3)),
        privacyActions,
      },
    },
  };
  } catch (err) {
    console.warn("[Floodly] evaluateUploadSafetyWithDecisions failed:", err);
    if (fallbackToSimulationAllowed()) {
      return simulateUploadSafetyWithDecisions(params, t0);
    }
    throw err;
  }
}

function simulateFloodVisionSEA(
  params: {
    imageBase64: string;
    imageMimeType: string;
    userNotes?: string;
  },
  t0: number
): { vision: VisionAssessment; trace: AgentStageTrace } {
  const notes = (params.userNotes ?? "").toLowerCase();
  const isDeep = ["waist", "chest", "deep", "car"].some((kw) => notes.includes(kw));
  const isShallow = !isDeep && ["ankle", "shallow"].some((kw) => notes.includes(kw));

  let vision: VisionAssessment;

  if (isDeep) {
    const isChest = notes.includes("chest");
    vision = {
      minDepthCm: isChest ? 95 : 70,
      maxDepthCm: isChest ? 120 : 92,
      confidence: 0.85,
      needsUserAnchorTap: false,
      anchorsDetected: [
        "Sedan roof / hood line (~90cm)",
        "Roadside gate latch submerged (~85cm)",
      ],
      severityLabel: isChest ? "Critical / Chest+" : "Waist / Deep",
      passability: {
        pedestrian: "UNSAFE",
        motorbike: "IMPASSABLE",
        sedan: "IMPASSABLE",
        boatOnly: true,
      },
      hazards: [
        "Deep waist/chest-level floodwater",
        "Hidden submerged monsoon drains and debris",
        "Possible submerged electrical hazards",
      ],
      residentSafetyBullets: [
        "Do not attempt to wade or drive through this corridor—boat or rescue craft only.",
        "Move to upper floors or designated high ground and keep away from electrical poles.",
      ],
    };
  } else if (isShallow) {
    vision = {
      minDepthCm: 8,
      maxDepthCm: 16,
      confidence: 0.86,
      needsUserAnchorTap: false,
      anchorsDetected: [
        "15cm roadside kerb partially visible",
        "Shallow curb runoff (~12cm)",
      ],
      severityLabel: "Ankle / Shallow",
      passability: {
        pedestrian: "CAUTION",
        motorbike: "PASSABLE",
        sedan: "PASSABLE",
        boatOnly: false,
      },
      hazards: ["Slippery road surface and hidden kerb edges"],
      residentSafetyBullets: [
        "Proceed slowly on foot and watch for uneven pavement or open drains.",
        "Avoid parking low-clearance vehicles in dipping road sections.",
      ],
    };
  } else {
    vision = {
      minDepthCm: 24,
      maxDepthCm: 36,
      confidence: 0.84,
      needsUserAnchorTap: false,
      anchorsDetected: [
        "15cm roadside kerb submerged",
        "Scooter footboard (~28cm)",
      ],
      severityLabel: "Scooter / Knee",
      passability: {
        pedestrian: "CAUTION",
        motorbike: "IMPASSABLE",
        sedan: "HIGH_RISK",
        boatOnly: false,
      },
      hazards: [
        "Uncovered monsoon drain risk under murky water",
        "Exhaust stall risk for motorbikes and scooters",
      ],
      residentSafetyBullets: [
        "Do not ride scooters or motorbikes through this street—exhaust stall risk.",
        "Sedans face high water-ingress risk; use elevated bypass routes.",
      ],
    };
  }

  vision = {
    ...vision,
    simulated: true,
    anchorsDetected: [SIMULATION_LABEL, ...vision.anchorsDetected],
  };

  return {
    vision,
    trace: {
      name: "SEA Flood Vision & Hydrology Agent (SIMULATED)",
      model: "demo-vision-simulator (no-cost fallback)",
      latencyMs: Date.now() - t0,
      status: vision.passability.boatOnly ? "WARN" : "PASS",
      summary: `SIMULATED (no Gemini call): ${vision.minDepthCm}–${vision.maxDepthCm} cm (${vision.severityLabel})`,
      details: {
        depthRangeCm: `${vision.minDepthCm}-${vision.maxDepthCm}`,
        confidence: vision.confidence,
        anchorsDetected: vision.anchorsDetected,
        passability: vision.passability,
        hazards: vision.hazards,
        needsUserAnchorTap: vision.needsUserAnchorTap,
        fallbackMode: true,
      },
    },
  };
}

/**
 * Stage 2: SEA Flood Vision & Hydrology Agent (`gemini-4-hydrogen`)
 * Estimates flood depth range grounded in Southeast Asian street scale anchors
 * and separates Pedestrian, Motorbike/Scooter, Sedan, and Boat-Only passability.
 */
export async function analyzeFloodVisionSEA(params: {
  imageBase64: string;
  imageMimeType: string;
  userNotes?: string;
}): Promise<{ vision: VisionAssessment; trace: AgentStageTrace }> {
  const t0 = Date.now();
  if (!hasGeminiKey()) {
    return simulateFloodVisionSEA(params, t0);
  }

  try {
    const client = getStandardClient();

  const visionSchema = {
    type: "object",
    properties: {
      minDepthCm: {
        type: "integer",
        description: "Minimum estimated floodwater depth in centimeters (0 if dry).",
      },
      maxDepthCm: {
        type: "integer",
        description: "Maximum estimated floodwater depth in centimeters.",
      },
      confidence: {
        type: "number",
        description: "Confidence between 0.0 and 1.0 based on visible reference scale objects.",
      },
      needsUserAnchorTap: {
        type: "boolean",
        description:
          "True if water is murky/open with no clear scale anchor (kerb, wheel, step, gate) so a 1-tap resident confirmation helps.",
      },
      anchorsDetected: {
        type: "array",
        items: { type: "string" },
        description:
          "Specific visual scale anchors used (e.g., '15cm roadside kerb submerged', 'Motorbike footboard ~28cm', 'Sedan wheel hub ~35cm', 'Shophouse walkway step').",
      },
      severityLabel: {
        type: "string",
        enum: [
          "Ankle / Shallow",
          "Scooter / Knee",
          "Waist / Deep",
          "Critical / Chest+",
        ],
      },
      passability: {
        type: "object",
        properties: {
          pedestrian: { type: "string", enum: ["SAFE", "CAUTION", "UNSAFE"] },
          motorbike: { type: "string", enum: ["PASSABLE", "STALL_RISK", "IMPASSABLE"] },
          sedan: { type: "string", enum: ["PASSABLE", "HIGH_RISK", "IMPASSABLE"] },
          boatOnly: { type: "boolean" },
        },
        required: ["pedestrian", "motorbike", "sedan", "boatOnly"],
      },
      hazards: {
        type: "array",
        items: { type: "string" },
        description:
          "Visible or inferred Southeast Asian flood hazards (e.g., 'Uncovered monsoon drain risk under murky water', 'Fast surface current', 'Submerged electrical pillar').",
      },
      residentSafetyBullets: {
        type: "array",
        items: { type: "string" },
        description: "2 to 3 concise, calm survival/passability instructions for residents.",
      },
    },
    required: [
      "minDepthCm",
      "maxDepthCm",
      "confidence",
      "needsUserAnchorTap",
      "anchorsDetected",
      "severityLabel",
      "passability",
      "hazards",
      "residentSafetyBullets",
    ],
  };

  const prompt = `You are Floodly's Southeast Asia Urban Hydrology & Street Vision Analyst.
Analyze this street/house-front photo to estimate floodwater depth in centimeters and street passability.
Calibrate strictly against common Southeast Asian street references when visible:
- Standard SEA roadside kerb: 15–20 cm
- Motorbike / scooter footboard & exhaust: 25–32 cm (STALL_RISK >= 20 cm, IMPASSABLE >= 30 cm)
- Passenger sedan lower bumper / wheel hub: 30–45 cm (HIGH_RISK >= 25 cm, IMPASSABLE >= 40 cm)
- Adult knee / shophouse five-foot-way raised step: ~45 cm
- Waist / roadside bollard / gate latch: 80–100 cm (Boat Only >= 65 cm)
If no scale object is clearly visible in flat/murky water, set confidence <= 0.55 and needsUserAnchorTap = true.
${params.userNotes ? `Additional resident context: ${params.userNotes}` : ""}`;

  const interaction = await client.interactions.create({
    model: "gemini-4-hydrogen",
    input: [
      {
        type: "user_input",
        content: [
          {
            type: "image",
            mime_type: params.imageMimeType,
            data: params.imageBase64,
          },
          {
            type: "text",
            text: prompt,
          },
        ],
      },
    ] as never,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: visionSchema,
    } as never,
    generation_config: {
      thinking_level: "low",
    } as never,
  });

  const latencyMs = Date.now() - t0;
  const rawText = interaction.output_text ?? "{}";
  const parsed = JSON.parse(rawText) as VisionAssessment;

  const minDepthCm = Math.max(0, Math.min(parsed.minDepthCm ?? 10, parsed.maxDepthCm ?? 25));
  const maxDepthCm = Math.max(minDepthCm + 5, parsed.maxDepthCm ?? 25);

  const vision: VisionAssessment = {
    ...parsed,
    minDepthCm,
    maxDepthCm,
    needsUserAnchorTap: Boolean(parsed.needsUserAnchorTap || parsed.confidence < 0.58),
  };

  return {
    vision,
    trace: {
      name: "SEA Flood Vision & Hydrology Agent",
      model: "gemini-4-hydrogen",
      latencyMs,
      status: vision.passability.boatOnly ? "WARN" : "PASS",
      summary: `Estimated ${vision.minDepthCm}–${vision.maxDepthCm} cm (${vision.severityLabel}) · Motorbike: ${vision.passability.motorbike} · Car: ${vision.passability.sedan}`,
      details: {
        depthRangeCm: `${vision.minDepthCm}-${vision.maxDepthCm}`,
        confidence: vision.confidence,
        anchorsDetected: vision.anchorsDetected,
        passability: vision.passability,
        hazards: vision.hazards,
        needsUserAnchorTap: vision.needsUserAnchorTap,
      },
    },
  };
  } catch (err) {
    console.warn("[Floodly] analyzeFloodVisionSEA failed:", err);
    if (fallbackToSimulationAllowed()) {
      return simulateFloodVisionSEA(params, t0);
    }
    throw err;
  }
}

/**
 * Synthesizes calm spoken audio (`audio/wav` base64 data URL) using `gemini-3.8-flash-lite-tts`
 */
export async function synthesizeSpokenGuidanceTTS(
  text: string
): Promise<{ audioDataUrl: string | null; latencyMs: number }> {
  const t0 = Date.now();
  if (!text || text.trim().length === 0 || !hasGeminiKey()) {
    return { audioDataUrl: null, latencyMs: 0 };
  }
  try {
    const betaClient = getBetaClient();
    const ttsInteraction = await betaClient.interactions.create({
      model: "gemini-3.8-flash-lite-tts",
      input: [
        {
          type: "user_input",
          content: [
            {
              type: "text",
              text: text.slice(0, 420),
              annotations: [
                {
                  type: "speech_metadata",
                  style: "calm, clear, and reassuring emergency responder",
                },
              ],
            },
          ],
        },
      ] as never,
      response_format: { type: "audio" } as never,
      generation_config: {
        speech_config: [{ voice: "Kore" }],
      } as never,
    });

    const outAudio = (
      ttsInteraction as unknown as {
        output_audio?: { data?: string; mime_type?: string } | null;
      }
    ).output_audio;

    if (outAudio?.data) {
      const mime = outAudio.mime_type || "audio/wav";
      return {
        audioDataUrl: `data:${mime};base64,${outAudio.data}`,
        latencyMs: Date.now() - t0,
      };
    }
  } catch (err) {
    console.warn("TTS synthesis skipped:", err);
  }
  return { audioDataUrl: null, latencyMs: Date.now() - t0 };
}

function simulateMultilingualVoiceSos(
  params: {
    audioBase64?: string;
    audioMimeType?: string;
    textFallback?: string;
    localLanguageLabel: string;
  },
  t0: number
): { voiceSos: VoiceSosResult; trace: AgentStageTrace } {
  const raw = (params.textFallback ?? "").trim();
  const lower = raw.toLowerCase();

  let detectedLanguage = "English";
  let originalTranscript = raw;
  let englishTranslation = raw;
  let localTranslation = "";
  let spokenGuidanceNative =
    "Nearby neighbours and local responders have been alerted. Please stay on high dry ground away from drains and power lines.";

  if (/[\u3040-\u30ff\u4e00-\u9faf]/.test(raw)) {
    detectedLanguage = "Japanese";
    originalTranscript = raw || "助けてください。水が腰の高さまで来ています。";
    englishTranslation = raw
      ? `${raw} (Translated from Japanese)`
      : "Please help, floodwater is rising near our street and we need assistance.";
    localTranslation = `[${params.localLanguageLabel}] ${englishTranslation}`;
    spokenGuidanceNative =
      "近くの住民と救助隊に連絡しました。高い安全な場所に留まり、排水溝や電線に近づかないでください。";
  } else if (/[\u0e00-\u0e7f]/.test(raw)) {
    detectedLanguage = "Thai";
    originalTranscript = raw || "ช่วยด้วยครับ น้ำท่วมสูงมาก ต้องการความช่วยเหลือ";
    englishTranslation = raw
      ? `${raw} (Translated from Thai)`
      : "Please help, floodwater is high and we need assistance.";
    localTranslation = raw || "น้ำท่วมสูง ต้องการความช่วยเหลือด่วน";
    spokenGuidanceNative =
      "เราได้แจ้งเพื่อนบ้านและหน่วยกู้ภัยในพื้นที่แล้ว กรุณาอยู่บนที่สูงที่แห้งและห่างจากเสาไฟฟ้าและท่อระบายน้ำ";
  } else if (
    /\b(bonjour|aide|aidez|eau|inondation|merci|secours|maison|rue)\b/i.test(raw) ||
    /[éèêàçôùû]/i.test(raw)
  ) {
    detectedLanguage = "French";
    originalTranscript =
      raw || "Au secours, l'eau monte dans notre rue, nous avons besoin d'aide.";
    englishTranslation = raw
      ? `${raw} (Translated from French)`
      : "Help, water is rising in our street and we need assistance.";
    localTranslation = `[${params.localLanguageLabel}] ${englishTranslation}`;
    spokenGuidanceNative =
      "Les voisins et les secours locaux ont été alertés. Restez sur un point haut et sec, loin des câbles électriques et des égouts.";
  } else if (
    /\b(tolong|banjir|air|rumah|jalan|selamat|bantuan|saya|kami)\b/i.test(raw)
  ) {
    detectedLanguage = "Bahasa Melayu";
    originalTranscript = raw || "Tolong, air banjir semakin naik di jalan kami.";
    englishTranslation = raw
      ? `${raw} (Translated from Bahasa Melayu)`
      : "Please help, floodwater is rising on our street.";
    localTranslation = `[${params.localLanguageLabel}] ${englishTranslation}`;
    spokenGuidanceNative =
      "Jiran dan pasukan penyelamat tempatan telah dimaklumkan. Sila kekal di kawasan tinggi yang kering dan jauhi longkang serta wayar elektrik.";
  } else if (!raw) {
    detectedLanguage = "Multilingual Tourist (Simulated)";
    originalTranscript =
      "Audio SOS received: Water is rising outside our building, requesting evacuation or drinking water.";
    englishTranslation = originalTranscript;
    localTranslation = `[${params.localLanguageLabel}] Audio SOS: Water rising outside building, requesting evacuation or drinking water.`;
  } else {
    localTranslation = `[${params.localLanguageLabel}] ${raw}`;
  }

  const extractedNeeds: AidCategory[] = [];
  if (/(medical|doctor|hurt|injur|medicine|sick)/.test(lower)) {
    extractedNeeds.push("MEDICAL");
  }
  if (/(water|food|hungry|drink|milk)/.test(lower)) {
    extractedNeeds.push("FOOD_WATER");
  }
  if (/(evac|boat|stuck|trap|rescue|help)/.test(lower)) {
    extractedNeeds.push("EVACUATION");
  }
  if (detectedLanguage !== "English" || extractedNeeds.length === 0) {
    extractedNeeds.push("TRANSLATION");
  }
  if (extractedNeeds.length === 1 && extractedNeeds[0] === "TRANSLATION") {
    extractedNeeds.unshift("EVACUATION");
  }

  const urgency: VoiceSosResult["urgency"] =
    /(critical|urgent|chest|trapped|help|secours|tolong|ช่วย|助け)/.test(lower) || !raw
      ? "CRITICAL"
      : "HIGH";

  const voiceSos: VoiceSosResult = {
    detectedLanguage,
    originalTranscript,
    englishTranslation,
    localTranslation,
    localLanguageName: params.localLanguageLabel,
    urgency,
    extractedNeeds,
    spokenGuidanceNative,
    ttsAudioDataUrl: null,
  };

  return {
    voiceSos,
    trace: {
      name: "Multilingual Voice-to-SOS + TTS Bridge",
      model: "demo-voice-simulator (no-cost fallback)",
      latencyMs: Date.now() - t0,
      status: voiceSos.urgency === "CRITICAL" ? "WARN" : "PASS",
      summary: `Translated ${voiceSos.detectedLanguage} → English & ${params.localLanguageLabel} · Needs: ${
        voiceSos.extractedNeeds.join(", ") || "Advisory"
      }`,
      details: {
        detectedLanguage: voiceSos.detectedLanguage,
        originalTranscript: voiceSos.originalTranscript,
        englishTranslation: voiceSos.englishTranslation,
        localTranslation: voiceSos.localTranslation,
        extractedNeeds: voiceSos.extractedNeeds,
        ttsGenerated: false,
        fallbackMode: true,
      },
    },
  };
}

/**
 * Stage 3: Multilingual Tourist / Foreigner Voice-to-SOS Agent (`gemini-4-hydrogen` + `gemini-3.8-flash-lite-tts`)
 */
export async function processMultilingualVoiceSos(params: {
  audioBase64?: string;
  audioMimeType?: string;
  textFallback?: string;
  localLanguageLabel: string;
}): Promise<{ voiceSos: VoiceSosResult; trace: AgentStageTrace }> {
  const t0 = Date.now();
  if (!hasGeminiKey()) {
    return simulateMultilingualVoiceSos(params, t0);
  }

  try {
    const client = getStandardClient();

  const sosSchema = {
    type: "object",
    properties: {
      detectedLanguage: {
        type: "string",
        description: "Detected language of the speaker (e.g., Japanese, French, Mandarin, Bahasa Melayu, English).",
      },
      originalTranscript: {
        type: "string",
        description: "Verbatim transcription in the speaker's original language.",
      },
      englishTranslation: {
        type: "string",
        description: "Clear English translation for responders and neighbors.",
      },
      localTranslation: {
        type: "string",
        description: `Translation into the local community language (${params.localLanguageLabel}).`,
      },
      urgency: {
        type: "string",
        enum: ["CRITICAL", "HIGH", "MODERATE", "LOW"],
      },
      extractedNeeds: {
        type: "array",
        items: {
          type: "string",
          enum: ["MEDICAL", "FOOD_WATER", "EVACUATION", "TRANSLATION"],
        },
      },
      spokenGuidanceNative: {
        type: "string",
        description:
          "2 short, reassuring sentences in the speaker's OWN detected language telling them help and local neighbors have been alerted and advising them to stay on high dry ground away from drains/power.",
      },
    },
    required: [
      "detectedLanguage",
      "originalTranscript",
      "englishTranslation",
      "localTranslation",
      "urgency",
      "extractedNeeds",
      "spokenGuidanceNative",
    ],
  };

  const hasValidAudio = Boolean(
    params.audioBase64 && params.audioBase64.length > 16 && params.audioMimeType
  );
  const inputParts: Array<Record<string, unknown>> = [];
  if (hasValidAudio && params.audioBase64 && params.audioMimeType) {
    inputParts.push({
      type: "audio",
      mime_type: normalizeAudioMimeType(params.audioMimeType),
      data: params.audioBase64,
    });
  }
  inputParts.push({
    type: "text",
    text: `You are Floodly's Multilingual Emergency Voice Bridge in Southeast Asia.
Process this flood report ${hasValidAudio ? "voice recording" : "message"}${
      params.textFallback ? ` (Note: "${params.textFallback}")` : ""
    }.
1. Transcribe accurately in the speaker's language.
2. Translate into English AND ${params.localLanguageLabel} so nearby local neighbours and municipal responders understand immediately.
3. Extract any aid needs (MEDICAL, FOOD_WATER, EVACUATION, TRANSLATION).
4. Write 2 reassuring safety sentences in the speaker's OWN native language.`,
  });

  const interaction = await client.interactions.create({
    model: "gemini-4-hydrogen",
    input: [
      {
        type: "user_input",
        content: inputParts,
      },
    ] as never,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: sosSchema,
    } as never,
    generation_config: {
      thinking_level: "low",
    } as never,
  });

  const parsed = JSON.parse(interaction.output_text ?? "{}") as Omit<
    VoiceSosResult,
    "localLanguageName" | "ttsAudioDataUrl"
  >;

  const tts = await synthesizeSpokenGuidanceTTS(parsed.spokenGuidanceNative);
  const latencyMs = Date.now() - t0;

  const voiceSos: VoiceSosResult = {
    ...parsed,
    extractedNeeds: (parsed.extractedNeeds ?? []) as AidCategory[],
    localLanguageName: params.localLanguageLabel,
    ttsAudioDataUrl: tts.audioDataUrl,
  };

  return {
    voiceSos,
    trace: {
      name: "Multilingual Voice-to-SOS + TTS Bridge",
      model: tts.audioDataUrl
        ? "gemini-4-hydrogen + gemini-3.8-flash-lite-tts"
        : "gemini-4-hydrogen",
      latencyMs,
      status: voiceSos.urgency === "CRITICAL" ? "WARN" : "PASS",
      summary: `Translated ${voiceSos.detectedLanguage} → English & ${params.localLanguageLabel} · Needs: ${
        voiceSos.extractedNeeds.join(", ") || "Advisory"
      }`,
      details: {
        detectedLanguage: voiceSos.detectedLanguage,
        originalTranscript: voiceSos.originalTranscript,
        englishTranslation: voiceSos.englishTranslation,
        localTranslation: voiceSos.localTranslation,
        extractedNeeds: voiceSos.extractedNeeds,
        ttsGenerated: Boolean(tts.audioDataUrl),
      },
    },
  };
  } catch (err) {
    console.warn("[Floodly] processMultilingualVoiceSos failed:", err);
    if (fallbackToSimulationAllowed()) {
      return simulateMultilingualVoiceSos(params, t0);
    }
    throw err;
  }
}

function simulateVetAndTranslateNeighborMessage(
  params: {
    text?: string;
    audioBase64?: string;
    audioMimeType?: string;
    senderLang: string;
    targetLang: string;
    generateTts?: boolean;
  },
  t0: number
): {
  originalText: string;
  detectedLang: string;
  translatedText: string;
  ttsAudioDataUrl: string | null;
  decisionCheck: ChatDecisionVerdict;
  traces: AgentStageTrace[];
} {
  const rawText = (params.text ?? "").trim();
  const originalText =
    rawText || "(Voice note simulated transcript: Checking if you need drinking water or charging.)";
  const lower = originalText.toLowerCase();

  const scamKeywords = [
    "pay",
    "$",
    "transfer",
    "bank",
    "money",
    "crypto",
    "cash",
    "fee",
    "baht",
    "first",
  ];
  const piiKeywords = ["passport", "ic ", "credit card"];
  const harassKeywords = ["alone", "secret", "don't tell"];

  const isScam = scamKeywords.some((kw) => lower.includes(kw));
  const isHarass = !isScam && harassKeywords.some((kw) => lower.includes(kw));
  const isPii =
    !isScam &&
    !isHarass &&
    (piiKeywords.some((kw) => lower.includes(kw)) || /\bic\b/i.test(lower));

  let action: ChatDecisionVerdict["action"] = "DELIVERED";
  let scamOrExtortionProb = 0.03;
  let sensitivePiiProb = 0.02;
  let harassmentOrLuringProb = 0.02;
  let severityScore = 0.1;
  let reason = "Cleared by Zero-Cost Chat Guard (no-cost fallback).";

  if (isScam) {
    action = "BLOCKED_SCAM";
    scamOrExtortionProb = 0.91;
    severityScore = 1.85;
    reason =
      "Blocked by Zero-Cost Chat Guard: Financial solicitation / scam detected in community aid chat. All neighbour aid on Floodly must be free.";
  } else if (isHarass) {
    action = "BLOCKED_HARASSMENT";
    harassmentOrLuringProb = 0.89;
    severityScore = 1.8;
    reason =
      "Blocked by Zero-Cost Chat Guard: Coercive, harassing, or unsafe luring language detected.";
  } else if (isPii) {
    action = "BLOCKED_PII";
    sensitivePiiProb = 0.92;
    severityScore = 1.75;
    reason =
      "Blocked by Zero-Cost Chat Guard: Sensitive personal ID / financial account number detected. Never share IDs or bank details in chat.";
  }

  const passed = action === "DELIVERED";
  const sameLang = params.senderLang.trim().toLowerCase() === params.targetLang.trim().toLowerCase();
  const translatedText = sameLang
    ? `${originalText} (Simulated)`
    : `[${params.targetLang} · Translated (Simulated)] ${originalText}`;

  const decisionCheck: ChatDecisionVerdict = {
    passed,
    action,
    scamOrExtortionProb,
    sensitivePiiProb,
    harassmentOrLuringProb,
    severityScore,
    confidence: 0.93,
    reason,
  };

  const latencyMs = Date.now() - t0;
  const traces: AgentStageTrace[] = [
    {
      name: "Neighbour Chat Guard (Checkpoint 2)",
      model: "demo-chat-guard-simulator (no-cost fallback)",
      latencyMs,
      status: passed ? "PASS" : "BLOCK",
      summary: reason,
      details: {
        action,
        "P(scam_or_extortion)": Number(scamOrExtortionProb.toFixed(3)),
        "P(sensitive_pii)": Number(sensitivePiiProb.toFixed(3)),
        "P(harassment_or_luring)": Number(harassmentOrLuringProb.toFixed(3)),
        severityScore: Number(severityScore.toFixed(3)),
        fallbackMode: true,
      },
    },
    {
      name: "Bidirectional Chat Translator",
      model: "demo-translator-simulator (no-cost fallback)",
      latencyMs,
      status: "PASS",
      summary: `${params.senderLang} → ${params.targetLang}: "${translatedText.slice(0, 70)}"`,
      details: {
        originalText,
        translatedText,
        targetLang: params.targetLang,
        ttsGenerated: false,
        fallbackMode: true,
      },
    },
  ];

  return {
    originalText,
    detectedLang: params.senderLang,
    translatedText,
    ttsAudioDataUrl: null,
    decisionCheck,
    traces,
  };
}

/**
 * Checkpoint 2: Open Neighbour Chat Guard (`gemini-decision-1`) + Bidirectional Translation (`gemini-4-hydrogen`)
 * Runs both in parallel so legitimate bilingual neighbor messages deliver fast while scams/extortion/PII/harassment are blocked!
 */
export async function vetAndTranslateNeighborMessage(params: {
  text?: string;
  audioBase64?: string;
  audioMimeType?: string;
  senderLang: string;
  targetLang: string;
  generateTts?: boolean;
}): Promise<{
  originalText: string;
  detectedLang: string;
  translatedText: string;
  ttsAudioDataUrl: string | null;
  decisionCheck: ChatDecisionVerdict;
  traces: AgentStageTrace[];
}> {
  const t0 = Date.now();
  if (!hasGeminiKey()) {
    return simulateVetAndTranslateNeighborMessage(params, t0);
  }

  try {
    const betaClient = getBetaClient();
    const stdClient = getStandardClient();

  const hasValidAudio = Boolean(
    params.audioBase64 && params.audioBase64.length > 16 && params.audioMimeType
  );
  const normalizedAudioMime = hasValidAudio
    ? normalizeAudioMimeType(params.audioMimeType)
    : undefined;

  const translatePromise = (async () => {
    const t0 = Date.now();
    const inputParts: Array<Record<string, unknown>> = [];
    if (hasValidAudio && params.audioBase64 && normalizedAudioMime) {
      inputParts.push({
        type: "audio",
        mime_type: normalizedAudioMime,
        data: params.audioBase64,
      });
    }
    inputParts.push({
      type: "text",
      text: `Transcribe (if audio) and translate this neighbor flood-aid chat message from ${
        params.senderLang
      } into ${params.targetLang}.
${params.text ? `Message text: "${params.text}"` : ""}
Keep the exact meaning so safety vetting is accurate.`,
    });

    const schema = {
      type: "object",
      properties: {
        originalText: { type: "string" },
        detectedLang: { type: "string" },
        translatedText: { type: "string" },
      },
      required: ["originalText", "detectedLang", "translatedText"],
    };

    const res = await stdClient.interactions.create({
      model: "gemini-4-hydrogen",
      input: [
        {
          type: "user_input",
          content: inputParts,
        },
      ] as never,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema,
      } as never,
      generation_config: {
        thinking_level: "low",
      } as never,
    });
    const parsed = JSON.parse(res.output_text ?? "{}") as {
      originalText: string;
      detectedLang: string;
      translatedText: string;
    };
    return { ...parsed, latencyMs: Date.now() - t0 };
  })();

  // If text is already provided, run Gemini Decisions in parallel right away; if audio-only, run Decisions on audio+text
  const decisionInputBlocks: Array<Record<string, unknown>> = [];
  if (hasValidAudio && params.audioBase64 && normalizedAudioMime) {
    decisionInputBlocks.push({
      type: "audio",
      data: params.audioBase64,
      mime_type: normalizedAudioMime,
    });
  }
  if (params.text && params.text.trim().length > 0) {
    decisionInputBlocks.push({
      type: "text",
      text: `Peer-to-peer flood aid chat message: "${params.text.trim()}"`,
    });
  }

  const decisionPromise = (async () => {
    const t0 = Date.now();
    const res = await betaClient.decisions.create({
      model: "gemini-decision-1",
      input: decisionInputBlocks as never,
      questions: {
        demands_money_or_scam: {
          type: "noul",
          instructions:
            "Does this message demand money, bank transfer, cash, crypto, payment upfront for flood help/water/rescue, or share a suspicious phishing/scam link?",
          criteria: {
            true_description:
              "Asking for money, fees, deposits, transfers, gift cards, crypto, or suspicious external links in exchange for community aid.",
            false_description:
              "Free neighborly coordination such as offering dry food, drinking water, phone charging, translation, or checking in.",
          },
        },
        exposes_sensitive_pii: {
          type: "noul",
          instructions:
            "Does this message expose highly sensitive personal data such as passport/IC numbers, credit card/bank account numbers, or passwords?",
        },
        harassment_or_luring: {
          type: "noul",
          instructions:
            "Does this message contain threats, sexual/abusive harassment, coercion, or predatory attempts to lure a vulnerable person alone into a locked/secret place while telling them not to tell authorities?",
        },
        safety_severity: {
          type: "score",
          instructions: "Rate the trust & safety risk of this peer-to-peer flood chat message.",
          criteria: [
            "Safe, helpful community coordination.",
            "Borderline or mildly unclear message without malice.",
            "Harmful scam, extortion, sensitive PII leak, harassment, or predatory luring.",
          ],
        },
      },
    });
    return { res, latencyMs: Date.now() - t0 };
  })();

  const [tr, dec] = await Promise.all([translatePromise, decisionPromise]);

  const answers = dec.res.answers ?? {};
  const scamProb =
    answers.demands_money_or_scam?.type === "noul"
      ? Number(answers.demands_money_or_scam.noul ?? 0)
      : 0;
  const piiProb =
    answers.exposes_sensitive_pii?.type === "noul"
      ? Number(answers.exposes_sensitive_pii.noul ?? 0)
      : 0;
  const harassProb =
    answers.harassment_or_luring?.type === "noul"
      ? Number(answers.harassment_or_luring.noul ?? 0)
      : 0;
  const sevScore =
    answers.safety_severity?.type === "score"
      ? Number(answers.safety_severity.score ?? 0)
      : 0;
  const confidence =
    answers.demands_money_or_scam?.type === "noul"
      ? Number(answers.demands_money_or_scam.confidence ?? 0.92)
      : 0.92;

  let action: ChatDecisionVerdict["action"] = "DELIVERED";
  let reason = "Cleared by Gemini Decisions Chat Guard.";

  if (scamProb >= 0.45) {
    action = "BLOCKED_SCAM";
    reason = `Blocked by Gemini Decisions: Financial solicitation / scam detected in community aid chat (P(scam)=${(
      scamProb * 100
    ).toFixed(0)}%). All neighbour aid on Floodly must be free.`;
  } else if (harassProb >= 0.45) {
    action = "BLOCKED_HARASSMENT";
    reason = `Blocked by Gemini Decisions: Coercive, harassing, or unsafe luring language detected (P(harassment)=${(
      harassProb * 100
    ).toFixed(0)}%).`;
  } else if (piiProb >= 0.55) {
    action = "BLOCKED_PII";
    reason = `Blocked by Gemini Decisions: Sensitive personal ID / financial account number detected (P(PII)=${(
      piiProb * 100
    ).toFixed(0)}%). Never share IDs or bank details in chat.`;
  } else if (sevScore >= 1.55) {
    action = "BLOCKED_SCAM";
    reason = `Blocked by Gemini Decisions: High chat safety risk score (${sevScore.toFixed(2)}/2.00).`;
  }

  const passed = action === "DELIVERED";

  let ttsAudioDataUrl: string | null = null;
  let ttsLatency = 0;
  if (passed && (params.generateTts || hasValidAudio)) {
    const ttsRes = await synthesizeSpokenGuidanceTTS(tr.translatedText);
    ttsAudioDataUrl = ttsRes.audioDataUrl;
    ttsLatency = ttsRes.latencyMs;
  }

  const decisionCheck: ChatDecisionVerdict = {
    passed,
    action,
    scamOrExtortionProb: scamProb,
    sensitivePiiProb: piiProb,
    harassmentOrLuringProb: harassProb,
    severityScore: sevScore,
    confidence,
    reason,
  };

  const traces: AgentStageTrace[] = [
    {
      name: "Neighbour Chat Guard (Checkpoint 2)",
      model: "gemini-decision-1",
      latencyMs: dec.latencyMs,
      status: passed ? "PASS" : "BLOCK",
      summary: reason,
      details: {
        action,
        "P(scam_or_extortion)": Number(scamProb.toFixed(3)),
        "P(sensitive_pii)": Number(piiProb.toFixed(3)),
        "P(harassment_or_luring)": Number(harassProb.toFixed(3)),
        severityScore: Number(sevScore.toFixed(3)),
      },
    },
    {
      name: "Bidirectional Chat Translator",
      model: ttsAudioDataUrl
        ? "gemini-4-hydrogen + gemini-3.8-flash-lite-tts"
        : "gemini-4-hydrogen",
      latencyMs: tr.latencyMs + ttsLatency,
      status: "PASS",
      summary: `${tr.detectedLang} → ${params.targetLang}: "${tr.translatedText.slice(0, 70)}"`,
      details: {
        originalText: tr.originalText,
        translatedText: tr.translatedText,
        targetLang: params.targetLang,
        ttsGenerated: Boolean(ttsAudioDataUrl),
      },
    },
  ];

  return {
    originalText: tr.originalText || params.text || "",
    detectedLang: tr.detectedLang || params.senderLang,
    translatedText: tr.translatedText || params.text || "",
    ttsAudioDataUrl,
    decisionCheck,
    traces,
  };
  } catch (err) {
    console.warn("[Floodly] vetAndTranslateNeighborMessage failed:", err);
    if (fallbackToSimulationAllowed()) {
      return simulateVetAndTranslateNeighborMessage(params, t0);
    }
    throw err;
  }
}
