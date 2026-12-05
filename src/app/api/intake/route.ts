import { NextResponse } from "next/server";
import {
  analyzeFloodVisionSEA,
  evaluateUploadSafetyWithDecisions,
  processMultilingualVoiceSos,
  stripDataUrlPrefix,
} from "@/lib/gemini";
import {
  buildRegionalCivicBrief,
  computeCorridorId,
  detectSeaRegion,
  fuzzPublicCoordinates,
} from "@/lib/sea-regimes";
import {
  appendAgentTrace,
  saveFloodReport,
  updateFloodReport,
} from "@/lib/server-store";
import type {
  AgentStageTrace,
  AidCategory,
  FloodReport,
  LowConfidenceDepthTap,
} from "@/lib/types";

export async function POST(req: Request) {
  const startedAt = Date.now();
  try {
    const body = (await req.json()) as {
      reporterId: string;
      reporterName: string;
      preferredLanguage?: string;
      lat: number;
      lng: number;
      streetName?: string;
      neighborhood?: string;
      city?: string;
      country?: string;
      imageDataUrl: string;
      audioDataUrl?: string | null;
      notes?: string;
      aidNeeded?: boolean;
      aidCategories?: AidCategory[];
    };

    if (!body.imageDataUrl) {
      return NextResponse.json(
        { error: "Street or house-front flood photo is required." },
        { status: 400 }
      );
    }

    const lat = Number.isFinite(body.lat) ? body.lat : 1.3048;
    const lng = Number.isFinite(body.lng) ? body.lng : 103.8318;
    const region = detectSeaRegion(lat, lng);
    const img = stripDataUrlPrefix(body.imageDataUrl);
    const parsedAud = body.audioDataUrl ? stripDataUrlPrefix(body.audioDataUrl) : null;
    const aud =
      parsedAud && parsedAud.base64 && parsedAud.base64.length >= 16 ? parsedAud : null;

    // Run Gemini Vision, Gemini Decisions Upload Gate, and Gemini Audio SOS IN PARALLEL (<3s target)
    const [safetyRes, visionRes, voiceRes] = await Promise.all([
      evaluateUploadSafetyWithDecisions({
        imageBase64: img.base64,
        imageMimeType: img.mimeType,
        userNotes: body.notes,
      }),
      analyzeFloodVisionSEA({
        imageBase64: img.base64,
        imageMimeType: img.mimeType,
        userNotes: body.notes,
      }),
      aud || (body.notes && body.notes.trim().length > 0)
        ? processMultilingualVoiceSos({
            audioBase64: aud?.base64,
            audioMimeType: aud?.mimeType,
            textFallback: body.notes,
            localLanguageLabel: region.localLanguage,
          })
        : Promise.resolve(null),
    ]);

    const reportId = `rpt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const totalLatencyMs = Date.now() - startedAt;

    const stages: AgentStageTrace[] = [safetyRes.trace, visionRes.trace];
    if (voiceRes) {
      stages.push(voiceRes.trace);
    }

    // If Gemini Decisions blocks upload (non-flood meme/spam/unsafe), log trace to /ops X-Ray & reject public publish
    if (safetyRes.decision.verdict === "BLOCK") {
      const blockedTrace = appendAgentTrace({
        id: `trace-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: nowIso,
        workflow: "INTAKE",
        reportId,
        totalLatencyMs,
        finalOutcome: "BLOCKED",
        headline: `Blocked non-flood / unsafe upload from ${body.reporterName || "Resident"}`,
        stages,
      });

      return NextResponse.json(
        {
          ok: false,
          blocked: true,
          safetyDecision: safetyRes.decision,
          trace: blockedTrace,
        },
        { status: 200 }
      );
    }

    const fuzzed = fuzzPublicCoordinates(lat, lng, reportId);
    const streetLabel =
      body.streetName && body.streetName.trim().length > 0
        ? body.streetName.trim()
        : "Current Street Sector";

    const publicLocation = {
      lat: fuzzed.lat,
      lng: fuzzed.lng,
      streetName: streetLabel,
      neighborhood: body.neighborhood?.trim() || "Monsoon Watch Zone",
      city: body.city?.trim() || region.country,
      country: body.country?.trim() || region.country,
    };

    const mergedCategories = Array.from(
      new Set<AidCategory>([
        ...(body.aidCategories ?? []),
        ...(voiceRes?.voiceSos.extractedNeeds ?? []),
      ])
    );
    const aidNeeded = Boolean(body.aidNeeded || mergedCategories.length > 0);

    const corridorId = computeCorridorId(lat, lng, streetLabel);
    const corridorName =
      streetLabel !== "Current Street Sector"
        ? `${streetLabel} Corridor`
        : `${publicLocation.city} Sector (${fuzzed.lat.toFixed(3)}, ${fuzzed.lng.toFixed(3)})`;

    const regionalBrief = buildRegionalCivicBrief({
      lat,
      lng,
      publicLocation,
      minDepthCm: visionRes.vision.minDepthCm,
      maxDepthCm: visionRes.vision.maxDepthCm,
      anchors: visionRes.vision.anchorsDetected,
      hazards: visionRes.vision.hazards,
      aidCategories: mergedCategories,
      englishSummary: voiceRes?.voiceSos.englishTranslation || body.notes,
    });

    const draftReport: FloodReport = {
      id: reportId,
      createdAt: nowIso,
      updatedAt: nowIso,
      reporterId: body.reporterId || "resident-live",
      reporterName: body.reporterName || "Resident",
      preferredLanguage:
        voiceRes?.voiceSos.detectedLanguage || body.preferredLanguage || "English",
      publicLocation,
      preciseLocation: { lat, lng },
      corridorId,
      corridorName,
      corridorTrend: "STABLE",
      corridorReportCount: 1,
      imageDataUrl: body.imageDataUrl,
      hasVoiceNote: Boolean(aud),
      userAnchorOverride: null,
      visionAssessment: visionRes.vision,
      safetyDecision: safetyRes.decision,
      voiceSos: voiceRes?.voiceSos ?? null,
      aidRequest: {
        needed: aidNeeded,
        categories: mergedCategories,
        notes: voiceRes?.voiceSos.englishTranslation || body.notes || "",
        status: aidNeeded ? "OPEN" : "NONE",
        matchedHelperId: null,
        matchedHelperName: null,
        councilDispatchedAt: null,
      },
      regionalBrief,
    };

    const savedReport = saveFloodReport(draftReport);

    stages.push({
      name: "Street Corridor Coordinator",
      model: "corridor-hydrology-aggregator",
      latencyMs: 8,
      status: savedReport.corridorTrend === "RISING" ? "WARN" : "PASS",
      summary: `Corridor "${savedReport.corridorName}" trend: ${savedReport.corridorTrend} (${savedReport.corridorReportCount} report${
        savedReport.corridorReportCount === 1 ? "" : "s"
      })`,
      details: {
        corridorId: savedReport.corridorId,
        corridorTrend: savedReport.corridorTrend,
        corridorReportCount: savedReport.corridorReportCount,
        fuzzedPublicCoords: savedReport.publicLocation,
      },
    });

    const trace = appendAgentTrace({
      id: `trace-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: nowIso,
      workflow: "INTAKE",
      reportId: savedReport.id,
      totalLatencyMs: Date.now() - startedAt,
      finalOutcome:
        savedReport.safetyDecision.verdict === "ALLOW_WITH_WARNING"
          ? "PUBLISHED_WITH_WARNING"
          : "PUBLISHED",
      headline: `${savedReport.publicLocation.streetName}: ${savedReport.visionAssessment.minDepthCm}–${savedReport.visionAssessment.maxDepthCm} cm (${savedReport.corridorTrend})`,
      stages,
    });

    return NextResponse.json({
      ok: true,
      blocked: false,
      report: savedReport,
      trace,
    });
  } catch (err) {
    console.error("Intake pipeline error:", err);
    const message = err instanceof Error ? err.message : "Flood intake failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * PATCH /api/intake
 * Supports:
 * 1) 1-Tap Low-Confidence User Anchor Override ("ANKLE" | "SCOOTER" | "KNEE" | "WAIST_PLUS")
 * 2) Toggling / updating "I Need Help" categories after seeing the AI Flood Card
 */
export async function PATCH(req: Request) {
  const startedAt = Date.now();
  try {
    const body = (await req.json()) as {
      reportId: string;
      anchorTap?: LowConfidenceDepthTap;
      aidNeeded?: boolean;
      aidCategories?: AidCategory[];
      notes?: string;
    };

    if (!body.reportId) {
      return NextResponse.json({ error: "reportId is required" }, { status: 400 });
    }

    const ANCHOR_MAP: Record<
      LowConfidenceDepthTap,
      {
        min: number;
        max: number;
        label: FloodReport["visionAssessment"]["severityLabel"];
        anchorText: string;
        passability: FloodReport["visionAssessment"]["passability"];
      }
    > = {
      ANKLE: {
        min: 8,
        max: 15,
        label: "Ankle / Shallow",
        anchorText: "Resident 1-tap check: Below ankle / roadside kerb (~10–15 cm)",
        passability: {
          pedestrian: "CAUTION",
          motorbike: "PASSABLE",
          sedan: "PASSABLE",
          boatOnly: false,
        },
      },
      SCOOTER: {
        min: 22,
        max: 32,
        label: "Scooter / Knee",
        anchorText: "Resident 1-tap check: Reaching scooter footboard (~25–30 cm)",
        passability: {
          pedestrian: "CAUTION",
          motorbike: "IMPASSABLE",
          sedan: "HIGH_RISK",
          boatOnly: false,
        },
      },
      KNEE: {
        min: 40,
        max: 55,
        label: "Scooter / Knee",
        anchorText: "Resident 1-tap check: Knee-deep / gate step (~45 cm)",
        passability: {
          pedestrian: "UNSAFE",
          motorbike: "IMPASSABLE",
          sedan: "IMPASSABLE",
          boatOnly: false,
        },
      },
      WAIST_PLUS: {
        min: 75,
        max: 105,
        label: "Critical / Chest+",
        anchorText: "Resident 1-tap check: Waist-deep or higher (>75 cm)",
        passability: {
          pedestrian: "UNSAFE",
          motorbike: "IMPASSABLE",
          sedan: "IMPASSABLE",
          boatOnly: true,
        },
      },
    };

    const updated = updateFloodReport(body.reportId, (curr) => {
      let nextVision = curr.visionAssessment;
      let userOverride = curr.userAnchorOverride;

      if (body.anchorTap && ANCHOR_MAP[body.anchorTap]) {
        const preset = ANCHOR_MAP[body.anchorTap];
        userOverride = body.anchorTap;
        nextVision = {
          ...curr.visionAssessment,
          minDepthCm: preset.min,
          maxDepthCm: preset.max,
          confidence: 0.9,
          needsUserAnchorTap: false,
          severityLabel: preset.label,
          passability: preset.passability,
          anchorsDetected: [
            preset.anchorText,
            ...curr.visionAssessment.anchorsDetected.filter(
              (a) => !a.startsWith("Resident 1-tap")
            ),
          ],
        };
      }

      const nextCategories =
        body.aidCategories !== undefined ? body.aidCategories : curr.aidRequest.categories;
      const nextNeeded =
        body.aidNeeded !== undefined ? body.aidNeeded : nextCategories.length > 0;

      const updatedBrief = buildRegionalCivicBrief({
        lat: curr.preciseLocation.lat,
        lng: curr.preciseLocation.lng,
        publicLocation: curr.publicLocation,
        minDepthCm: nextVision.minDepthCm,
        maxDepthCm: nextVision.maxDepthCm,
        anchors: nextVision.anchorsDetected,
        hazards: nextVision.hazards,
        aidCategories: nextCategories,
        englishSummary: body.notes ?? curr.aidRequest.notes,
      });

      return {
        ...curr,
        updatedAt: new Date().toISOString(),
        userAnchorOverride: userOverride,
        visionAssessment: nextVision,
        aidRequest: {
          ...curr.aidRequest,
          needed: nextNeeded,
          categories: nextCategories,
          notes: body.notes !== undefined ? body.notes : curr.aidRequest.notes,
          status:
            nextNeeded && curr.aidRequest.status === "NONE"
              ? "OPEN"
              : !nextNeeded
              ? "NONE"
              : curr.aidRequest.status,
        },
        regionalBrief: updatedBrief,
      };
    });

    if (!updated) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    const trace = appendAgentTrace({
      id: `trace-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      workflow: "ANCHOR_TAP",
      reportId: updated.id,
      totalLatencyMs: Date.now() - startedAt,
      finalOutcome: "UPDATED",
      headline: `Updated ${updated.publicLocation.streetName} (${updated.visionAssessment.minDepthCm}–${updated.visionAssessment.maxDepthCm} cm · Corridor ${updated.corridorTrend})`,
      stages: [
        {
          name: "Resident Anchor Calibration & Aid Update",
          model: "corridor-hydrology-aggregator",
          latencyMs: Date.now() - startedAt,
          status: "PASS",
          summary: `Depth ${updated.visionAssessment.minDepthCm}–${updated.visionAssessment.maxDepthCm} cm · Aid: ${
            updated.aidRequest.needed ? updated.aidRequest.categories.join(", ") : "None"
          }`,
          details: {
            anchorTap: body.anchorTap ?? null,
            aidCategories: updated.aidRequest.categories,
            corridorTrend: updated.corridorTrend,
          },
        },
      ],
    });

    return NextResponse.json({ ok: true, report: updated, trace });
  } catch (err) {
    console.error("PATCH intake error:", err);
    return NextResponse.json({ error: "Failed updating report" }, { status: 500 });
  }
}
