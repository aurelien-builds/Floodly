import { NextResponse } from "next/server";
import { stripDataUrlPrefix, vetAndTranslateNeighborMessage } from "@/lib/gemini";
import {
  appendAgentTrace,
  appendChatMessage,
  getSnapshot,
  updateFloodReport,
  upsertAidThread,
} from "@/lib/server-store";
import type { AidThread, ChatMessage, PersonaRole } from "@/lib/types";

export async function POST(req: Request) {
  const startedAt = Date.now();
  try {
    const body = (await req.json()) as
      | {
          action: "join";
          reportId: string;
          helperId: string;
          helperName: string;
          helperLang: string;
        }
      | {
          action: "message";
          threadId: string;
          senderId: string;
          senderName: string;
          senderRole: PersonaRole;
          senderLang: string;
          text?: string;
          audioDataUrl?: string | null;
          generateTts?: boolean;
        };

    if (body.action === "join") {
      const snap = getSnapshot();
      const report = snap.reports.find((r) => r.id === body.reportId);
      if (!report) {
        return NextResponse.json({ error: "Report not found" }, { status: 404 });
      }

      const existing = snap.threads.find(
        (t) => t.reportId === body.reportId && t.helperId === body.helperId
      );

      if (existing) {
        return NextResponse.json({ ok: true, thread: existing, report });
      }

      const nowIso = new Date().toISOString();
      const thread: AidThread = {
        id: `thr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        reportId: report.id,
        createdAt: nowIso,
        updatedAt: nowIso,
        residentId: report.reporterId,
        residentName: report.reporterName,
        residentLang: report.preferredLanguage || "English",
        helperId: body.helperId,
        helperName: body.helperName,
        helperLang: body.helperLang || "English",
        streetSummary: `${report.publicLocation.streetName} (${report.visionAssessment.minDepthCm}–${report.visionAssessment.maxDepthCm} cm)`,
        categories:
          report.aidRequest.categories.length > 0
            ? report.aidRequest.categories
            : ["TRANSLATION"],
        status: "ACTIVE",
      };

      const savedThread = upsertAidThread(thread);
      const updatedReport = updateFloodReport(report.id, (curr) => ({
        ...curr,
        updatedAt: nowIso,
        aidRequest: {
          ...curr.aidRequest,
          needed: true,
          status: curr.aidRequest.status === "DISPATCHED" ? "DISPATCHED" : "MATCHED",
          matchedHelperId: body.helperId,
          matchedHelperName: body.helperName,
        },
      }));

      return NextResponse.json({
        ok: true,
        thread: savedThread,
        report: updatedReport ?? report,
      });
    }

    if (body.action === "message") {
      const snap = getSnapshot();
      const thread = snap.threads.find((t) => t.id === body.threadId);
      if (!thread) {
        return NextResponse.json({ error: "Chat thread not found" }, { status: 404 });
      }

      const parsedAud = body.audioDataUrl ? stripDataUrlPrefix(body.audioDataUrl) : null;
      const aud =
        parsedAud && parsedAud.base64 && parsedAud.base64.length >= 16 ? parsedAud : null;

      if ((!body.text || body.text.trim().length === 0) && !aud) {
        return NextResponse.json(
          { error: "Message text or voice recording is required." },
          { status: 400 }
        );
      }

      const targetLang =
        body.senderRole === "RESIDENT" ? thread.helperLang : thread.residentLang;

      const vetted = await vetAndTranslateNeighborMessage({
        text: body.text,
        audioBase64: aud?.base64,
        audioMimeType: aud?.mimeType,
        senderLang: body.senderLang || "English",
        targetLang: targetLang || "English",
        generateTts: Boolean(body.generateTts || aud),
      });

      const nowIso = new Date().toISOString();
      const trace = appendAgentTrace({
        id: `trace-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: nowIso,
        workflow: "CHAT_GUARD",
        reportId: thread.reportId,
        threadId: thread.id,
        totalLatencyMs: Date.now() - startedAt,
        finalOutcome: vetted.decisionCheck.passed ? "PUBLISHED" : "BLOCKED",
        headline: vetted.decisionCheck.passed
          ? `Protected Chat (${vetted.detectedLang} → ${targetLang}): Cleared`
          : `Gemini Decisions BLOCKED ${vetted.decisionCheck.action} from ${body.senderName}`,
        stages: vetted.traces,
      });

      // Do NOT deliver blocked scam/extortion/PII/harassment messages into the neighbor room!
      if (!vetted.decisionCheck.passed) {
        return NextResponse.json({
          ok: false,
          blocked: true,
          decisionCheck: vetted.decisionCheck,
          trace,
        });
      }

      const chatMsg: ChatMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        threadId: thread.id,
        reportId: thread.reportId,
        createdAt: nowIso,
        senderId: body.senderId,
        senderRole: body.senderRole,
        senderName: body.senderName,
        originalText: vetted.originalText,
        originalLang: vetted.detectedLang,
        translatedText: vetted.translatedText,
        targetLang,
        hasVoiceInput: Boolean(aud),
        ttsAudioDataUrl: vetted.ttsAudioDataUrl,
        decisionCheck: vetted.decisionCheck,
      };

      const savedMsg = appendChatMessage(chatMsg);

      return NextResponse.json({
        ok: true,
        blocked: false,
        message: savedMsg,
        trace,
      });
    }

    return NextResponse.json({ error: "Unsupported chat action" }, { status: 400 });
  } catch (err) {
    console.error("Chat Guard API error:", err);
    const message = err instanceof Error ? err.message : "Chat delivery failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
