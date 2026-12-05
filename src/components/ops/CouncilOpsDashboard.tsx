"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Database,
  ExternalLink,
  FileText,
  Languages,
  MapPin,
  Navigation,
  PhoneCall,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Truck,
  Users,
  Volume2,
  Waves,
  Wifi,
} from "lucide-react";
import { FloodGoogleMap } from "@/components/FloodGoogleMap";
import { AgentXRayDrawer } from "@/components/ops/AgentXRayDrawer";
import {
  syncMutationToFirestoreAndTabs,
  useFloodlyRealtime,
} from "@/lib/realtime-client";
import type {
  AgentTraceEvent,
  AidCategory,
  AidStatus,
  CorridorTrend,
  FloodReport,
  PassabilityTiers,
} from "@/lib/types";

interface CorridorSummary {
  corridorId: string;
  corridorName: string;
  neighborhood: string;
  city: string;
  trend: CorridorTrend;
  reportCount: number;
  maxDepthCm: number;
  minDepthCm: number;
  worstMotorbike: PassabilityTiers["motorbike"];
  worstSedan: PassabilityTiers["sedan"];
  anyBoatOnly: boolean;
  openSosCount: number;
  topReportId: string;
  latestAt: string;
}

type QueueFilter = "ALL" | "URGENT_SOS" | "RISING" | "DISPATCHED" | "RESOLVED";

const MOTORBIKE_RANK: Record<PassabilityTiers["motorbike"], number> = {
  PASSABLE: 0,
  STALL_RISK: 1,
  IMPASSABLE: 2,
};

const SEDAN_RANK: Record<PassabilityTiers["sedan"], number> = {
  PASSABLE: 0,
  HIGH_RISK: 1,
  IMPASSABLE: 2,
};

const TREND_RANK: Record<CorridorTrend, number> = {
  RISING: 2,
  STABLE: 1,
  RECEDING: 0,
};

function computeUrgencyScore(report: FloodReport): number {
  const isResolved = report.aidRequest.status === "RESOLVED";
  if (isResolved) return -1000 + new Date(report.updatedAt).getTime() / 1e13;

  let score = 0;
  const cats = report.aidRequest.categories ?? [];
  if (cats.includes("MEDICAL")) score += 120;
  if (cats.includes("EVACUATION")) score += 110;
  if (report.visionAssessment.passability.boatOnly) score += 95;
  if (report.voiceSos?.urgency === "CRITICAL") score += 90;
  else if (report.voiceSos?.urgency === "HIGH") score += 50;
  if (report.corridorTrend === "RISING") score += 70;
  if (report.aidRequest.needed && report.aidRequest.status === "OPEN") score += 60;
  else if (report.aidRequest.needed && report.aidRequest.status === "MATCHED") score += 35;
  else if (report.aidRequest.status === "DISPATCHED") score += 15;
  if (report.safetyDecision.verdict === "ALLOW_WITH_WARNING") score += 45;
  score += Math.min(80, report.visionAssessment.maxDepthCm * 0.7);
  return score;
}

function formatRelativeTime(iso: string): string {
  try {
    const diffMs = Date.now() - new Date(iso).getTime();
    if (diffMs < 45_000) return "Just now";
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return new Date(iso).toLocaleDateString();
  } catch {
    return "";
  }
}

function formatClockTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function getCategoryStyle(cat: AidCategory): { label: string; classes: string } {
  switch (cat) {
    case "MEDICAL":
      return {
        label: "MEDICAL",
        classes: "bg-red-100 text-red-800 border-red-200",
      };
    case "EVACUATION":
      return {
        label: "EVACUATION",
        classes: "bg-rose-100 text-rose-800 border-rose-200",
      };
    case "FOOD_WATER":
      return {
        label: "FOOD / WATER",
        classes: "bg-amber-100 text-amber-800 border-amber-200",
      };
    case "TRANSLATION":
      return {
        label: "TRANSLATION",
        classes: "bg-indigo-100 text-indigo-800 border-indigo-200",
      };
  }
}

function getAidStatusBadge(status: AidStatus): { label: string; classes: string } {
  switch (status) {
    case "OPEN":
      return {
        label: "SOS OPEN",
        classes: "bg-red-600 text-white",
      };
    case "MATCHED":
      return {
        label: "NEIGHBOUR MATCHED",
        classes: "bg-emerald-600 text-white",
      };
    case "DISPATCHED":
      return {
        label: "TEAM DISPATCHED",
        classes: "bg-blue-600 text-white",
      };
    case "RESOLVED":
      return {
        label: "RESOLVED",
        classes: "bg-slate-600 text-white",
      };
    default:
      return {
        label: "MONITORING",
        classes: "bg-slate-200 text-slate-700",
      };
  }
}

function TrendBadge({ trend }: { trend: CorridorTrend }) {
  if (trend === "RISING") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 text-[11px] font-bold">
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600" />
        </span>
        ↑ RISING
      </span>
    );
  }
  if (trend === "RECEDING") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
        ↓ RECEDING
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold">
      → STABLE
    </span>
  );
}

function PassabilityPill({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  const isBad = value === "IMPASSABLE" || value === "UNSAFE";
  const isWarn = value === "STALL_RISK" || value === "HIGH_RISK" || value === "CAUTION";
  const classes = isBad
    ? "bg-red-50 text-red-700 border-red-200"
    : isWarn
    ? "bg-amber-50 text-amber-800 border-amber-200"
    : "bg-emerald-50 text-emerald-700 border-emerald-200";
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${classes}`}
    >
      <span className="text-slate-500 font-medium">{label}:</span>
      <span>{value.replace("_", " ")}</span>
    </span>
  );
}

export function CouncilOpsDashboard() {
  const { reports, threads, messages, traces, storageMode, loading, refresh } =
    useFloodlyRealtime();

  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [selectedCorridorId, setSelectedCorridorId] = useState<string | null>(null);
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("ALL");

  const [xrayOpen, setXrayOpen] = useState<boolean>(false);
  const [xrayPinned, setXrayPinned] = useState<boolean>(false);

  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [resetting, setResetting] = useState<boolean>(false);
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [expandedBriefs, setExpandedBriefs] = useState<Record<string, boolean>>({});
  const [copiedBriefId, setCopiedBriefId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    title: string;
  } | null>(null);

  // Aggregate corridors by corridorId
  const corridors = useMemo<CorridorSummary[]>(() => {
    const map = new Map<string, FloodReport[]>();
    for (const r of reports) {
      const key = r.corridorId || r.corridorName || r.publicLocation.streetName;
      const list = map.get(key) ?? [];
      list.push(r);
      map.set(key, list);
    }

    const result: CorridorSummary[] = [];
    for (const [corridorId, items] of map.entries()) {
      const sortedByUrgency = [...items].sort(
        (a, b) => computeUrgencyScore(b) - computeUrgencyScore(a)
      );
      const top = sortedByUrgency[0];
      let worstTrend: CorridorTrend = "STABLE";
      let maxDepthCm = 0;
      let minDepthCm = Number.POSITIVE_INFINITY;
      let worstMotorbike: PassabilityTiers["motorbike"] = "PASSABLE";
      let worstSedan: PassabilityTiers["sedan"] = "PASSABLE";
      let anyBoatOnly = false;
      let openSosCount = 0;
      let latestAt = items[0].createdAt;

      for (const r of items) {
        if (TREND_RANK[r.corridorTrend] > TREND_RANK[worstTrend]) {
          worstTrend = r.corridorTrend;
        } else if (items.every((x) => x.corridorTrend === "RECEDING")) {
          worstTrend = "RECEDING";
        }
        if (r.visionAssessment.maxDepthCm > maxDepthCm) {
          maxDepthCm = r.visionAssessment.maxDepthCm;
        }
        if (r.visionAssessment.minDepthCm < minDepthCm) {
          minDepthCm = r.visionAssessment.minDepthCm;
        }
        if (
          MOTORBIKE_RANK[r.visionAssessment.passability.motorbike] >
          MOTORBIKE_RANK[worstMotorbike]
        ) {
          worstMotorbike = r.visionAssessment.passability.motorbike;
        }
        if (
          SEDAN_RANK[r.visionAssessment.passability.sedan] >
          SEDAN_RANK[worstSedan]
        ) {
          worstSedan = r.visionAssessment.passability.sedan;
        }
        if (r.visionAssessment.passability.boatOnly) anyBoatOnly = true;
        if (r.aidRequest.needed && r.aidRequest.status !== "RESOLVED") {
          openSosCount += 1;
        }
        if (new Date(r.createdAt).getTime() > new Date(latestAt).getTime()) {
          latestAt = r.createdAt;
        }
      }

      result.push({
        corridorId,
        corridorName: top.corridorName || top.publicLocation.streetName,
        neighborhood: top.publicLocation.neighborhood,
        city: top.publicLocation.city,
        trend: worstTrend,
        reportCount: items.length,
        maxDepthCm,
        minDepthCm: Number.isFinite(minDepthCm) ? minDepthCm : 0,
        worstMotorbike,
        worstSedan,
        anyBoatOnly,
        openSosCount,
        topReportId: top.id,
        latestAt,
      });
    }

    return result.sort((a, b) => {
      if (TREND_RANK[b.trend] !== TREND_RANK[a.trend]) {
        return TREND_RANK[b.trend] - TREND_RANK[a.trend];
      }
      if (b.openSosCount !== a.openSosCount) {
        return b.openSosCount - a.openSosCount;
      }
      if (b.maxDepthCm !== a.maxDepthCm) {
        return b.maxDepthCm - a.maxDepthCm;
      }
      return b.reportCount - a.reportCount;
    });
  }, [reports]);

  // KPI metrics
  const kpis = useMemo(() => {
    const activeReports = reports.filter(
      (r) => r.aidRequest.status !== "RESOLVED"
    ).length;
    const risingCorridors = corridors.filter((c) => c.trend === "RISING").length;
    const openSosRequests = reports.filter(
      (r) => r.aidRequest.needed && r.aidRequest.status !== "RESOLVED"
    ).length;
    const safetyBlocks = traces.filter(
      (t) => t.finalOutcome === "BLOCKED"
    ).length;
    return {
      totalReports: reports.length,
      activeReports,
      risingCorridors,
      openSosRequests,
      safetyBlocks,
    };
  }, [reports, corridors, traces]);

  // Map reports (filtered by selected corridor if active, otherwise all)
  const mapReports = useMemo(() => {
    if (!selectedCorridorId) return reports;
    return reports.filter((r) => r.corridorId === selectedCorridorId);
  }, [reports, selectedCorridorId]);

  // Priority sorted triage queue
  const prioritizedReports = useMemo(() => {
    return [...reports]
      .filter((r) => {
        if (selectedCorridorId && r.corridorId !== selectedCorridorId) {
          return false;
        }
        if (queueFilter === "URGENT_SOS") {
          return (
            r.aidRequest.status !== "RESOLVED" &&
            (r.aidRequest.needed ||
              r.visionAssessment.passability.boatOnly ||
              r.voiceSos?.urgency === "CRITICAL")
          );
        }
        if (queueFilter === "RISING") {
          return r.corridorTrend === "RISING";
        }
        if (queueFilter === "DISPATCHED") {
          return r.aidRequest.status === "DISPATCHED";
        }
        if (queueFilter === "RESOLVED") {
          return r.aidRequest.status === "RESOLVED";
        }
        return true;
      })
      .sort((a, b) => {
        const diff = computeUrgencyScore(b) - computeUrgencyScore(a);
        if (Math.abs(diff) > 0.001) return diff;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [reports, selectedCorridorId, queueFilter]);

  async function handleUpdateStatus(reportId: string, status: AidStatus) {
    setBusyReportId(reportId);
    setActionError(null);
    try {
      const res = await fetch("/api/ops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_status",
          reportId,
          status,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        report?: FloodReport;
        trace?: AgentTraceEvent;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to update incident status");
      }
      await syncMutationToFirestoreAndTabs({
        report: data.report,
        trace: data.trace,
      });
      await refresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Council dispatch update failed"
      );
    } finally {
      setBusyReportId(null);
    }
  }

  async function handleResetDemo() {
    setResetting(true);
    setActionError(null);
    try {
      const res = await fetch("/api/ops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });
      if (!res.ok) {
        throw new Error("Failed to reset demo data");
      }
      await syncMutationToFirestoreAndTabs({ reset: true });
      setSelectedReportId(null);
      setSelectedCorridorId(null);
      setConfirmReset(false);
      await refresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Reset failed"
      );
    } finally {
      setResetting(false);
    }
  }

  async function handleCopyBrief(reportId: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBriefId(reportId);
      setTimeout(() => {
        setCopiedBriefId((curr) => (curr === reportId ? null : curr));
      }, 2200);
    } catch {
      // ignore clipboard denial
    }
  }

  function handleSelectCorridor(corridor: CorridorSummary) {
    if (selectedCorridorId === corridor.corridorId) {
      setSelectedCorridorId(null);
    } else {
      setSelectedCorridorId(corridor.corridorId);
      setSelectedReportId(corridor.topReportId);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex">
      {/* Main Command Center Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Command Header */}
        <header className="sticky top-0 z-30 bg-slate-950 text-white border-b border-slate-800 shadow-md">
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            {/* Brand & Live Status */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-blue-700 flex items-center justify-center shadow-lg shadow-sky-950/60 shrink-0">
                <Radio className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-white truncate">
                    Floodly Council Command
                  </h1>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Live EOC
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 truncate">
                  Exact-GPS Municipal Flood Triage · Street Corridors · AI Safety Telemetry
                </p>
              </div>
            </div>

            {/* Right Controls */}
            <div className="flex items-center flex-wrap gap-2">
              {/* Storage Sync Badge */}
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold ${
                  storageMode === "FIRESTORE"
                    ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-300"
                    : "bg-sky-500/10 border-sky-500/35 text-sky-300"
                }`}
              >
                {storageMode === "FIRESTORE" ? (
                  <Database className="w-3.5 h-3.5" />
                ) : (
                  <Wifi className="w-3.5 h-3.5" />
                )}
                <span>
                  {storageMode === "FIRESTORE"
                    ? "Cloud Firestore Live"
                    : "Local Real-Time Sync"}
                </span>
              </div>

              {/* Presenter Split-View Link */}
              <Link
                href="/stage"
                target="_top"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
                <span>Presenter Split-View</span>
              </Link>

              {/* Gemini Agent & Decisions X-Ray Toggle */}
              <button
                type="button"
                onClick={() => setXrayOpen((prev) => !prev)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all ${
                  xrayOpen
                    ? "bg-gradient-to-r from-fuchsia-600 to-sky-600 border-fuchsia-400/50 text-white shadow-lg shadow-fuchsia-950/40"
                    : "bg-slate-900 hover:bg-slate-800 border-fuchsia-500/45 text-fuchsia-200"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Gemini X-Ray</span>
                <span className="px-1.5 py-0.2 rounded-full bg-black/35 text-[10px] font-mono font-bold tabular-nums">
                  {traces.length}
                </span>
              </button>

              {/* Discreet Reset Demo Map (1-click confirmation) */}
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 text-[11px] font-medium transition-colors"
                  title="Clear all reports, chats, and traces for a fresh demo retake"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span className="hidden sm:inline">Reset Demo Map</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-red-950/90 border border-red-500/60">
                  <span className="text-[11px] font-semibold text-red-200">
                    Clear all?
                  </span>
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={() => void handleResetDemo()}
                    className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold disabled:opacity-60"
                  >
                    {resetting ? "Resetting..." : "Confirm"}
                  </button>
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={() => setConfirmReset(false)}
                    className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px]"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Container */}
        <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
          {actionError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-800 flex items-center justify-between gap-2">
              <span className="font-medium">{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="text-red-600 font-bold hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* KPI Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* Active Street Reports */}
            <div className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Active Street Reports
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">
                  {kpis.activeReports}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {kpis.totalReports} total across {corridors.length} corridor
                  {corridors.length === 1 ? "" : "s"}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center shrink-0">
                <Waves className="w-5 h-5 text-sky-600" />
              </div>
            </div>

            {/* Rising Corridors */}
            <div
              className={`rounded-2xl bg-white border shadow-sm p-4 flex items-start justify-between gap-3 ${
                kpis.risingCorridors > 0
                  ? "border-red-300 ring-1 ring-red-100"
                  : "border-slate-200/90"
              }`}
            >
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Rising Corridors
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <p
                    className={`text-2xl sm:text-3xl font-extrabold tabular-nums ${
                      kpis.risingCorridors > 0 ? "text-red-600" : "text-slate-900"
                    }`}
                  >
                    {kpis.risingCorridors}
                  </p>
                  {kpis.risingCorridors > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-bold animate-pulse">
                      ↑ SURGE
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Depth trend increasing ≥6cm
                </p>
              </div>
              <div
                className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                  kpis.risingCorridors > 0
                    ? "bg-red-50 border-red-200"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <Activity
                  className={`w-5 h-5 ${
                    kpis.risingCorridors > 0 ? "text-red-600" : "text-slate-500"
                  }`}
                />
              </div>
            </div>

            {/* Open SOS Requests */}
            <div
              className={`rounded-2xl bg-white border shadow-sm p-4 flex items-start justify-between gap-3 ${
                kpis.openSosRequests > 0
                  ? "border-amber-300 ring-1 ring-amber-100"
                  : "border-slate-200/90"
              }`}
            >
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Open SOS Requests
                </p>
                <p
                  className={`text-2xl sm:text-3xl font-extrabold mt-1 tabular-nums ${
                    kpis.openSosRequests > 0 ? "text-amber-600" : "text-slate-900"
                  }`}
                >
                  {kpis.openSosRequests}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {threads.length} active neighbour aid chat
                  {threads.length === 1 ? "" : "s"}
                </p>
              </div>
              <div
                className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                  kpis.openSosRequests > 0
                    ? "bg-amber-50 border-amber-200"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <AlertTriangle
                  className={`w-5 h-5 ${
                    kpis.openSosRequests > 0 ? "text-amber-600" : "text-slate-500"
                  }`}
                />
              </div>
            </div>

            {/* Safety Gate Blocks */}
            <button
              type="button"
              onClick={() => setXrayOpen(true)}
              className="text-left rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 shadow-sm p-4 flex items-start justify-between gap-3 transition-colors"
            >
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Safety Gate Blocks
                </p>
                <p
                  className={`text-2xl sm:text-3xl font-extrabold mt-1 tabular-nums ${
                    kpis.safetyBlocks > 0 ? "text-fuchsia-700" : "text-slate-900"
                  }`}
                >
                  {kpis.safetyBlocks}
                </p>
                <p className="text-[11px] text-fuchsia-700 font-medium mt-0.5">
                  Click to inspect {traces.length} Gemini traces →
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-fuchsia-50 border border-fuchsia-200 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5 text-fuchsia-600" />
              </div>
            </button>
          </section>

          {/* Exact Google Map + Street Corridor Intelligence */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Exact-GPS Map Panel */}
            <div className="lg:col-span-7 xl:col-span-8 rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-extrabold text-slate-900">
                      Exact-GPS Municipal Flood Map
                    </h2>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-bold">
                      <Navigation className="w-2.5 h-2.5" />
                      Council Precision GPS
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Unlike public maps (~75m fuzzed), Council Command displays exact reporter GPS coordinates for dispatch.
                  </p>
                </div>

                {selectedCorridorId && (
                  <button
                    type="button"
                    onClick={() => setSelectedCorridorId(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-700"
                  >
                    Corridor Filter Active · Clear ×
                  </button>
                )}
              </div>

              <FloodGoogleMap
                reports={mapReports}
                usePreciseCoordinates={true}
                selectedReportId={selectedReportId}
                onSelectReport={(r) => setSelectedReportId(r.id)}
                heightClassName="h-[440px]"
              />

              {/* Compact Depth Legend */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-600">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
                    Shallow (&lt;18cm)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    Scooter Risk (18–34cm)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-orange-600" />
                    Impassable (35–64cm)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                    Critical / Boat Only (65cm+)
                  </span>
                </div>
                <span className="text-slate-400 font-mono">
                  {mapReports.length} pin{mapReports.length === 1 ? "" : "s"} plotted
                </span>
              </div>
            </div>

            {/* Street Corridor Intelligence Panel */}
            <div className="lg:col-span-5 xl:col-span-4 rounded-2xl bg-white border border-slate-200 shadow-sm p-4 flex flex-col max-h-[545px]">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 shrink-0">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Street Corridor Intelligence
                  </h2>
                  <p className="text-xs text-slate-500">
                    Grouped by street corridor · click to focus map
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold tabular-nums">
                  {corridors.length}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto pt-3 space-y-2.5 pr-0.5">
                {loading && corridors.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400">
                    Connecting to live street telemetry...
                  </div>
                ) : corridors.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center space-y-1.5">
                    <Waves className="w-6 h-6 text-slate-400 mx-auto" />
                    <p className="text-xs font-bold text-slate-700">
                      No active flooded corridors
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Corridor clusters automatically appear and track rising/receding water levels as residents submit street photos.
                    </p>
                  </div>
                ) : (
                  corridors.map((corridor) => {
                    const isSelected = selectedCorridorId === corridor.corridorId;
                    return (
                      <button
                        key={corridor.corridorId}
                        type="button"
                        onClick={() => handleSelectCorridor(corridor)}
                        className={`w-full text-left rounded-xl border p-3 transition-all space-y-2 ${
                          isSelected
                            ? "border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/20"
                            : corridor.trend === "RISING"
                            ? "border-red-200 bg-red-50/30 hover:border-red-300"
                            : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900 truncate">
                              {corridor.corridorName}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {corridor.neighborhood}
                              {corridor.city ? ` · ${corridor.city}` : ""}
                            </p>
                          </div>
                          <TrendBadge trend={corridor.trend} />
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-slate-900 tabular-nums">
                              Peak {corridor.maxDepthCm} cm
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-600 font-medium">
                              {corridor.reportCount} report
                              {corridor.reportCount === 1 ? "" : "s"}
                            </span>
                          </div>
                          {corridor.openSosCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold">
                              {corridor.openSosCount} SOS
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <PassabilityPill
                            label="Motorbike"
                            value={corridor.worstMotorbike}
                          />
                          <PassabilityPill
                            label="Sedan"
                            value={corridor.worstSedan}
                          />
                          {corridor.anyBoatOnly && (
                            <span className="px-1.5 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-extrabold">
                              BOAT ONLY
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </section>

          {/* Priority Incident & Triage Queue */}
          <section className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <span>Priority Incident &amp; Triage Queue</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-xs font-bold tabular-nums">
                    {prioritizedReports.length}
                  </span>
                </h2>
                <p className="text-xs text-slate-500">
                  Auto-ranked by life-safety priority: Medical &amp; Evacuation SOS → Boat-Only → Rising Corridors → Depth
                </p>
              </div>

              {/* Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200 shadow-sm">
                {(
                  [
                    { id: "ALL", label: "All" },
                    { id: "URGENT_SOS", label: "Urgent / SOS" },
                    { id: "RISING", label: "Rising" },
                    { id: "DISPATCHED", label: "Dispatched" },
                    { id: "RESOLVED", label: "Resolved" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setQueueFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      queueFilter === tab.id
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {prioritizedReports.length === 0 ? (
              <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-10 text-center space-y-2">
                <ShieldCheck className="w-8 h-8 text-emerald-500 mx-auto" />
                <p className="text-sm font-bold text-slate-800">
                  {reports.length === 0
                    ? "Command Queue Clear — Waiting for Resident Reports"
                    : "No incidents match the selected filter"}
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {reports.length === 0
                    ? "Submit a street flood photo or Voice SOS from the Resident portal (/) to see real-time corridor aggregation, exact GPS coordinates, and Gemini Decisions telemetry appear here."
                    : "Clear the corridor or status filter above to inspect all active incidents."}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {prioritizedReports.map((report) => {
                  const isSelected = selectedReportId === report.id;
                  const statusBadge = getAidStatusBadge(report.aidRequest.status);
                  const isBriefExpanded = Boolean(expandedBriefs[report.id]);
                  const isBusy = busyReportId === report.id;
                  const isResolved = report.aidRequest.status === "RESOLVED";
                  const isDispatched = report.aidRequest.status === "DISPATCHED";

                  const linkedThreads = threads.filter(
                    (t) => t.reportId === report.id
                  );
                  const linkedMessagesCount = messages.filter(
                    (m) => m.reportId === report.id
                  ).length;

                  const isHighPriority =
                    !isResolved &&
                    (report.aidRequest.categories.includes("MEDICAL") ||
                      report.aidRequest.categories.includes("EVACUATION") ||
                      report.visionAssessment.passability.boatOnly ||
                      report.voiceSos?.urgency === "CRITICAL");

                  return (
                    <article
                      key={report.id}
                      onClick={() => setSelectedReportId(report.id)}
                      className={`rounded-2xl bg-white border shadow-sm overflow-hidden transition-all ${
                        isSelected
                          ? "border-blue-600 ring-2 ring-blue-500/20"
                          : isHighPriority
                          ? "border-red-300"
                          : isResolved
                          ? "border-slate-200 opacity-80"
                          : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      {/* Top Priority Header Strip */}
                      <div
                        className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${
                          isHighPriority
                            ? "bg-red-50/80 border-red-200"
                            : isResolved
                            ? "bg-slate-50 border-slate-200"
                            : "bg-slate-50/80 border-slate-100"
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wide ${statusBadge.classes}`}
                          >
                            {statusBadge.label}
                          </span>
                          <TrendBadge trend={report.corridorTrend} />
                          {report.visionAssessment.passability.boatOnly && (
                            <span className="px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-extrabold">
                              BOAT ONLY
                            </span>
                          )}
                          {report.aidRequest.categories.map((cat) => {
                            const style = getCategoryStyle(cat);
                            return (
                              <span
                                key={cat}
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${style.classes}`}
                              >
                                {style.label}
                              </span>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-3 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Clock className="w-3 h-3" />
                            {formatRelativeTime(report.createdAt)} (
                            {formatClockTime(report.createdAt)})
                          </span>
                          <span className="font-mono text-slate-400 hidden sm:inline">
                            {report.id}
                          </span>
                        </div>
                      </div>

                      {/* Main Card Body */}
                      <div className="p-4 grid grid-cols-1 xl:grid-cols-12 gap-4">
                        {/* Column 1: Photo + Exact GPS + Depth */}
                        <div className="xl:col-span-4 space-y-3">
                          <div className="relative rounded-xl overflow-hidden bg-slate-900 border border-slate-200 aspect-[16/10]">
                            {report.imageDataUrl ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setLightboxImage({
                                    src: report.imageDataUrl,
                                    title: `${report.publicLocation.streetName} (${report.visionAssessment.minDepthCm}–${report.visionAssessment.maxDepthCm} cm)`,
                                  });
                                }}
                                className="w-full h-full block group"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={report.imageDataUrl}
                                  alt={`Flood photo at ${report.publicLocation.streetName}`}
                                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                                />
                              </button>
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                                No street photo
                              </div>
                            )}

                            {/* Depth Overlay Pill */}
                            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
                              <span className="px-2.5 py-1 rounded-lg bg-slate-950/85 backdrop-blur text-white text-xs font-extrabold shadow">
                                {report.visionAssessment.minDepthCm}–
                                {report.visionAssessment.maxDepthCm} cm ·{" "}
                                {report.visionAssessment.severityLabel}
                              </span>
                              <span className="px-2 py-1 rounded-lg bg-slate-950/80 text-sky-300 text-[10px] font-mono font-bold">
                                {Math.round(report.visionAssessment.confidence * 100)}% conf
                              </span>
                            </div>
                          </div>

                          {/* Exact GPS Coordinates */}
                          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-blue-700">
                                <MapPin className="w-3 h-3" />
                                Exact GPS Coordinates
                              </div>
                              <p className="text-xs font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                                {report.preciseLocation.lat.toFixed(5)},{" "}
                                {report.preciseLocation.lng.toFixed(5)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedReportId(report.id);
                              }}
                              className="shrink-0 px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[11px] font-bold text-blue-700 transition-colors"
                            >
                              Locate Pin
                            </button>
                          </div>

                          {/* Reporter Danger Warning if triggered */}
                          {report.safetyDecision.reporterDangerWarning && (
                            <div className="rounded-xl bg-amber-50 border border-amber-300 p-2.5 flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                              <p className="text-[11px] text-amber-900 leading-snug font-medium">
                                {report.safetyDecision.reporterDangerWarning}
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Column 2: Street Context, Anchors, Voice SOS, Neighbour Match */}
                        <div className="xl:col-span-5 space-y-3">
                          <div>
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <h3 className="text-base font-extrabold text-slate-900">
                                {report.publicLocation.streetName}
                              </h3>
                              {report.userAnchorOverride && (
                                <span className="px-2 py-0.5 rounded-full bg-cyan-50 border border-cyan-200 text-cyan-800 text-[10px] font-bold">
                                  Anchor Tap: {report.userAnchorOverride}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {report.publicLocation.neighborhood},{" "}
                              {report.publicLocation.city},{" "}
                              {report.publicLocation.country} · Corridor:{" "}
                              <strong className="text-slate-700">
                                {report.corridorName}
                              </strong>{" "}
                              ({report.corridorReportCount} report
                              {report.corridorReportCount === 1 ? "" : "s"}) ·
                              Reporter:{" "}
                              <strong className="text-slate-700">
                                {report.reporterName}
                              </strong>
                            </p>
                          </div>

                          {/* Passability Summary */}
                          <div className="flex flex-wrap gap-1.5">
                            <PassabilityPill
                              label="Walk"
                              value={report.visionAssessment.passability.pedestrian}
                            />
                            <PassabilityPill
                              label="Motorbike"
                              value={report.visionAssessment.passability.motorbike}
                            />
                            <PassabilityPill
                              label="Sedan"
                              value={report.visionAssessment.passability.sedan}
                            />
                          </div>

                          {/* Visual Anchors & Hazards */}
                          <div className="space-y-1.5">
                            {report.visionAssessment.anchorsDetected.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                  Visual Anchors:
                                </span>
                                {report.visionAssessment.anchorsDetected.map(
                                  (anchor, i) => (
                                    <span
                                      key={i}
                                      className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium"
                                    >
                                      {anchor}
                                    </span>
                                  )
                                )}
                              </div>
                            )}

                            {report.visionAssessment.hazards.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-red-600">
                                  Hazards:
                                </span>
                                {report.visionAssessment.hazards.map((h, i) => (
                                  <span
                                    key={i}
                                    className="px-2 py-0.5 rounded-md bg-red-50 border border-red-100 text-red-700 text-[11px] font-medium"
                                  >
                                    {h}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Multilingual Voice SOS Card */}
                          {report.voiceSos && (
                            <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3 space-y-2">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-950">
                                  <Languages className="w-3.5 h-3.5 text-indigo-600" />
                                  Voice SOS · Detected: {report.voiceSos.detectedLanguage}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                                    report.voiceSos.urgency === "CRITICAL"
                                      ? "bg-red-600 text-white"
                                      : report.voiceSos.urgency === "HIGH"
                                      ? "bg-orange-500 text-white"
                                      : "bg-indigo-200 text-indigo-900"
                                  }`}
                                >
                                  {report.voiceSos.urgency}
                                </span>
                              </div>

                              <div className="space-y-1.5 text-xs">
                                <div className="rounded-lg bg-white/90 border border-indigo-100 px-2.5 py-1.5">
                                  <span className="text-[10px] font-bold uppercase text-indigo-500 block">
                                    Original ({report.voiceSos.detectedLanguage})
                                  </span>
                                  <p className="text-slate-800 italic">
                                    &ldquo;{report.voiceSos.originalTranscript}&rdquo;
                                  </p>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                  <div className="rounded-lg bg-white/90 border border-indigo-100 px-2.5 py-1.5">
                                    <span className="text-[10px] font-bold uppercase text-slate-500 block">
                                      English Translation
                                    </span>
                                    <p className="text-slate-900 font-medium">
                                      {report.voiceSos.englishTranslation}
                                    </p>
                                  </div>
                                  <div className="rounded-lg bg-white/90 border border-indigo-100 px-2.5 py-1.5">
                                    <span className="text-[10px] font-bold uppercase text-slate-500 block">
                                      Local ({report.voiceSos.localLanguageName})
                                    </span>
                                    <p className="text-slate-900 font-medium">
                                      {report.voiceSos.localTranslation}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              {report.voiceSos.ttsAudioDataUrl && (
                                <div className="pt-1 flex items-center gap-2">
                                  <Volume2 className="w-4 h-4 text-indigo-700 shrink-0" />
                                  <audio
                                    controls
                                    src={report.voiceSos.ttsAudioDataUrl}
                                    className="w-full h-8"
                                  />
                                </div>
                              )}
                            </div>
                          )}

                          {/* Resident Notes & Neighbour Match Status */}
                          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                            {report.aidRequest.notes && (
                              <p className="text-xs text-slate-700">
                                <span className="font-bold text-slate-900">
                                  Resident Note:
                                </span>{" "}
                                {report.aidRequest.notes}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-1.5">
                                <Users className="w-3.5 h-3.5 text-slate-500" />
                                {report.aidRequest.matchedHelperName ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Neighbour Matched:{" "}
                                    {report.aidRequest.matchedHelperName}
                                  </span>
                                ) : report.aidRequest.needed ? (
                                  <span className="text-amber-700 font-semibold text-[11px]">
                                    No neighbour helper matched yet
                                  </span>
                                ) : (
                                  <span className="text-slate-500 text-[11px]">
                                    Advisory flood report (no SOS requested)
                                  </span>
                                )}
                              </div>
                              {linkedThreads.length > 0 && (
                                <span className="text-[11px] text-slate-500 font-mono">
                                  {linkedThreads.length} chat · {linkedMessagesCount}{" "}
                                  msg{linkedMessagesCount === 1 ? "" : "s"}
                                </span>
                              )}
                            </div>
                            {report.aidRequest.councilDispatchedAt && (
                              <p className="text-[11px] text-blue-700 font-semibold flex items-center gap-1">
                                <Truck className="w-3.5 h-3.5" />
                                Rescue / Drain Team dispatched at{" "}
                                {formatClockTime(
                                  report.aidRequest.councilDispatchedAt
                                )}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Column 3: Civic Brief & 1-Click Council Actions */}
                        <div className="xl:col-span-3 flex flex-col justify-between gap-3 xl:border-l xl:border-slate-100 xl:pl-4">
                          {/* Regional Civic Brief */}
                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                  <FileText className="w-3 h-3" />
                                  Regional Civic Brief
                                </div>
                                <p className="text-xs font-bold text-slate-900 truncate mt-0.5">
                                  {report.regionalBrief.agencyName}
                                </p>
                                <p className="text-[11px] text-slate-600 flex items-center gap-1 mt-0.5">
                                  <PhoneCall className="w-3 h-3 text-slate-400" />
                                  {report.regionalBrief.civicChannelLabel} ·{" "}
                                  <strong>
                                    {report.regionalBrief.emergencyNumber}
                                  </strong>
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedBriefs((prev) => ({
                                    ...prev,
                                    [report.id]: !isBriefExpanded,
                                  }));
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 transition-colors"
                              >
                                {isBriefExpanded ? (
                                  <>
                                    Hide Brief <ChevronUp className="w-3.5 h-3.5" />
                                  </>
                                ) : (
                                  <>
                                    View Brief <ChevronDown className="w-3.5 h-3.5" />
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleCopyBrief(
                                    report.id,
                                    report.regionalBrief.formattedBriefText
                                  );
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold transition-colors"
                              >
                                {copiedBriefId === report.id ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-400" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    Copy
                                  </>
                                )}
                              </button>
                            </div>

                            {isBriefExpanded && (
                              <pre className="mt-2 p-2.5 rounded-lg bg-slate-950 text-slate-100 text-[10px] font-mono whitespace-pre-wrap break-words max-h-52 overflow-y-auto leading-relaxed">
                                {report.regionalBrief.formattedBriefText}
                              </pre>
                            )}
                          </div>

                          {/* 1-Click Council Action Buttons */}
                          <div className="space-y-2">
                            <button
                              type="button"
                              disabled={isBusy || isDispatched || isResolved}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleUpdateStatus(report.id, "DISPATCHED");
                              }}
                              className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-extrabold shadow-sm transition-all ${
                                isDispatched
                                  ? "bg-blue-100 text-blue-800 border border-blue-200 cursor-default"
                                  : isResolved
                                  ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                                  : "bg-blue-600 hover:bg-blue-700 text-white active:scale-[0.99]"
                              }`}
                            >
                              <Truck className="w-4 h-4" />
                              <span>
                                {isBusy
                                  ? "Updating..."
                                  : isDispatched
                                  ? "Team Dispatched"
                                  : "Dispatch Rescue / Drain Team"}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={isBusy || isResolved}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleUpdateStatus(report.id, "RESOLVED");
                              }}
                              className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                                isResolved
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 cursor-default"
                                  : "bg-white hover:bg-emerald-50 text-slate-800 hover:text-emerald-800 border-slate-300 hover:border-emerald-300"
                              }`}
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>
                                {isResolved ? "Marked Resolved" : "Mark Resolved"}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      </div>

      {/* Collapsible / Pinnable Gemini Agent & Decisions X-Ray Drawer */}
      <AgentXRayDrawer
        traces={traces}
        open={xrayOpen}
        pinned={xrayPinned}
        onClose={() => setXrayOpen(false)}
        onTogglePin={() => setXrayPinned((p) => !p)}
        selectedReportId={selectedReportId}
      />

      {/* Lightbox for Full-Res Street Flood Inspection */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="max-w-3xl w-full bg-slate-900 rounded-2xl overflow-hidden border border-slate-700 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 flex items-center justify-between border-b border-slate-800">
              <p className="text-xs font-bold text-white truncate">
                {lightboxImage.title}
              </p>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="text-xs font-bold text-slate-300 hover:text-white px-2 py-1 rounded bg-slate-800"
              >
                Close
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxImage.src}
              alt={lightboxImage.title}
              className="w-full max-h-[75vh] object-contain bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}
