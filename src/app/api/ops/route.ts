import { NextResponse } from "next/server";
import {
  appendAgentTrace,
  resetAllDemoData,
  seedDemoData,
  updateFloodReport,
} from "@/lib/server-store";
import type { AidStatus } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: "seed" | "reset" | "update_status";
      reportId?: string;
      status?: AidStatus;
    };

    if (body.action === "seed") {
      const snap = seedDemoData();
      return NextResponse.json({ ok: true, snapshot: snap });
    }

    if (body.action === "reset") {
      const snap = resetAllDemoData();
      return NextResponse.json({ ok: true, snapshot: snap });
    }

    if (body.action === "update_status" && body.reportId && body.status) {
      const started = Date.now();
      const updated = updateFloodReport(body.reportId, (curr) => ({
        ...curr,
        updatedAt: new Date().toISOString(),
        aidRequest: {
          ...curr.aidRequest,
          status: body.status!,
          councilDispatchedAt:
            body.status === "DISPATCHED"
              ? new Date().toISOString()
              : curr.aidRequest.councilDispatchedAt,
        },
      }));

      if (!updated) {
        return NextResponse.json({ error: "Report not found" }, { status: 404 });
      }

      const trace = appendAgentTrace({
        id: `trace-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
        workflow: "OPS_DISPATCH",
        reportId: updated.id,
        totalLatencyMs: Date.now() - started,
        finalOutcome: "UPDATED",
        headline: `Council Ops marked ${updated.publicLocation.streetName} as ${body.status}`,
        stages: [
          {
            name: "Civic Command Dispatch",
            model: "council-ops",
            latencyMs: Date.now() - started,
            status: "PASS",
            summary: `Status updated to ${body.status} on corridor ${updated.corridorName}`,
            details: { reportId: updated.id, status: body.status },
          },
        ],
      });

      return NextResponse.json({ ok: true, report: updated, trace });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    console.error("Ops API error:", err);
    return NextResponse.json({ error: "Ops operation failed" }, { status: 500 });
  }
}
