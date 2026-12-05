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
  Columns2,
  Copy,
  Database,
  ExternalLink,
  FileText,
  Languages,
  ListChecks,
  Map as MapIcon,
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
type OpsViewMode = "SPLIT" | "MAP" | "QUEUE" | "XRAY";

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
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 text-[10px] font-bold shrink-0">
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-red-600" />
        </span>
        ↑ RISING
      </span>
    );
  }
  if (trend === "RECEDING") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-bold shrink-0">
        ↓ RECEDING
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold shrink-0">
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
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-semibold ${classes}`}
    >
      <span className="text-slate-500 font-medium">{label}:</span>
      <span>{value.replace("_", " ")}</span>
    </span>
  );
}

const QUEUE_FILTER_TABS: ReadonlyArray<{ id: QueueFilter; label: string }> = [
  { id: "ALL", label: "All" },
  { id: "URGENT_SOS", label: "Urgent / SOS" },
  { id: "RISING", label: "Rising" },
  { id: "DISPATCHED", label: "Dispatched" },
  { id: "RESOLVED", label: "Resolved" },
];

export function CouncilOpsDashboard() {
  const { reports, threads, messages, traces, storageMode, loading, refresh } =
    useFloodlyRealtime();

  const [activeMode, setActiveMode] = useState<OpsViewMode>("SPLIT");
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [selectedCorridorId, setSelectedCorridorId] = useState<string | null>(null);
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("ALL");

  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [resetting, setResetting] = useState<boolean>(false);
  const [seeding, setSeeding] = useState<boolean>(false);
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

  async function handleSeedDemo() {
    setSeeding(true);
    setActionError(null);
    try {
      const res = await fetch("/api/ops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "seed" }),
      });
      if (!res.ok) {
        throw new Error("Failed to reload demo dataset");
      }
      await syncMutationToFirestoreAndTabs({});
      setSelectedReportId(null);
      setSelectedCorridorId(null);
      setConfirmReset(false);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Reload demo failed");
    } finally {
      setSeeding(false);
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
      setActionError(err instanceof Error ? err.message : "Reset failed");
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

  function handleLocatePin(reportId: string) {
    setSelectedReportId(reportId);
    if (activeMode === "QUEUE") {
      setActiveMode("MAP");
    } else if (
      activeMode === "SPLIT" &&
      typeof window !== "undefined" &&
      window.innerWidth < 1280
    ) {
      setActiveMode("MAP");
    }
  }

  function renderIncidentCard(report: FloodReport, compact: boolean) {
    const isSelected = selectedReportId === report.id;
    const statusBadge = getAidStatusBadge(report.aidRequest.status);
    const isBriefExpanded = Boolean(expandedBriefs[report.id]);
    const isBusy = busyReportId === report.id;
    const isResolved = report.aidRequest.status === "RESOLVED";
    const isDispatched = report.aidRequest.status === "DISPATCHED";

    const linkedThreads = threads.filter((t) => t.reportId === report.id);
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
          className={`px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 ${
            isHighPriority
              ? "bg-red-50/80 border-red-200"
              : isResolved
              ? "bg-slate-50 border-slate-200"
              : "bg-slate-50/80 border-slate-100"
          }`}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wide ${statusBadge.classes}`}
            >
              {statusBadge.label}
            </span>
            <TrendBadge trend={report.corridorTrend} />
            {report.visionAssessment.passability.boatOnly && (
              <span className="px-1.5 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-extrabold">
                BOAT ONLY
              </span>
            )}
            {report.aidRequest.categories.map((cat) => {
              const style = getCategoryStyle(cat);
              return (
                <span
                  key={cat}
                  className={`px-1.5 py-0.5 rounded-md border text-[10px] font-extrabold ${style.classes}`}
                >
                  {style.label}
                </span>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[10px] text-slate-500">
            <span className="inline-flex items-center gap-1 font-mono">
              <Clock className="w-3 h-3" />
              {formatRelativeTime(report.createdAt)} ({formatClockTime(report.createdAt)})
            </span>
          </div>
        </div>

        {/* Main Card Body */}
        <div
          className={
            compact
              ? "p-3 space-y-2.5"
              : "p-3.5 sm:p-4 grid grid-cols-1 xl:grid-cols-12 gap-4"
          }
        >
          {/* Column 1: Photo + Exact GPS + Depth */}
          <div className={compact ? "space-y-2" : "xl:col-span-4 space-y-2.5"}>
            <div className={compact ? "flex gap-2.5 items-stretch" : "space-y-2.5"}>
              <div
                className={`relative rounded-xl overflow-hidden bg-slate-900 border border-slate-200 shrink-0 ${
                  compact ? "w-28 h-24 sm:w-32 sm:h-24" : "w-full aspect-[16/10]"
                }`}
              >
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
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                    />
                  </button>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-400">
                    No photo
                  </div>
                )}

                {/* Depth Overlay Pill */}
                <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1 pointer-events-none">
                  <span className="px-2 py-0.5 rounded-md bg-slate-950/85 backdrop-blur text-white text-[10px] font-extrabold shadow truncate">
                    {report.visionAssessment.minDepthCm}–
                    {report.visionAssessment.maxDepthCm} cm
                    {!compact && ` · ${report.visionAssessment.severityLabel}`}
                  </span>
                  {!compact && (
                    <span className="px-1.5 py-0.5 rounded-md bg-slate-950/80 text-sky-300 text-[10px] font-mono font-bold shrink-0">
                      {Math.round(report.visionAssessment.confidence * 100)}%
                    </span>
                  )}
                </div>
              </div>

              {compact && (
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <h3 className="text-sm font-extrabold text-slate-900 truncate">
                        {report.publicLocation.streetName}
                      </h3>
                      <span className="text-[10px] font-mono font-bold text-sky-700 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded shrink-0">
                        {Math.round(report.visionAssessment.confidence * 100)}%
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">
                      {report.publicLocation.neighborhood}
                      {report.publicLocation.city
                        ? `, ${report.publicLocation.city}`
                        : ""}{" "}
                      · {report.reporterName}
                    </p>
                  </div>

                  {/* Compact Exact GPS bar */}
                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-2 py-1 flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-slate-800 truncate tabular-nums">
                      <MapPin className="w-3 h-3 text-blue-600 shrink-0" />
                      {report.preciseLocation.lat.toFixed(4)},{" "}
                      {report.preciseLocation.lng.toFixed(4)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleLocatePin(report.id);
                      }}
                      className="shrink-0 px-2 py-0.5 rounded bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[10px] font-bold text-blue-700 transition-colors"
                    >
                      Locate Pin
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Full Exact GPS card in non-compact mode */}
            {!compact && (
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
                    handleLocatePin(report.id);
                  }}
                  className="shrink-0 px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[11px] font-bold text-blue-700 transition-colors"
                >
                  Locate Pin
                </button>
              </div>
            )}

            {/* Reporter Danger Warning if triggered */}
            {report.safetyDecision.reporterDangerWarning && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-2 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                <p className="text-[11px] text-amber-900 leading-snug font-medium">
                  {report.safetyDecision.reporterDangerWarning}
                </p>
              </div>
            )}
          </div>

          {/* Column 2: Street Context, Anchors, Voice SOS, Neighbour Match */}
          <div className={compact ? "space-y-2" : "xl:col-span-5 space-y-2.5"}>
            {!compact && (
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
                  {report.publicLocation.neighborhood}, {report.publicLocation.city},{" "}
                  {report.publicLocation.country} · Corridor:{" "}
                  <strong className="text-slate-700">{report.corridorName}</strong> (
                  {report.corridorReportCount} report
                  {report.corridorReportCount === 1 ? "" : "s"}) · Reporter:{" "}
                  <strong className="text-slate-700">{report.reporterName}</strong>
                </p>
              </div>
            )}

            {/* Passability Summary */}
            <div className="flex flex-wrap items-center gap-1.5">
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
              {compact && report.userAnchorOverride && (
                <span className="px-1.5 py-0.5 rounded-md bg-cyan-50 border border-cyan-200 text-cyan-800 text-[10px] font-bold">
                  Tap: {report.userAnchorOverride}
                </span>
              )}
            </div>

            {/* Visual Anchors & Hazards */}
            {(report.visionAssessment.anchorsDetected.length > 0 ||
              report.visionAssessment.hazards.length > 0) && (
              <div className="space-y-1">
                {report.visionAssessment.anchorsDetected.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Anchors:
                    </span>
                    {report.visionAssessment.anchorsDetected.map((anchor, i) => (
                      <span
                        key={i}
                        className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium"
                      >
                        {anchor}
                      </span>
                    ))}
                  </div>
                )}

                {report.visionAssessment.hazards.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-red-600">
                      Hazards:
                    </span>
                    {report.visionAssessment.hazards.map((h, i) => (
                      <span
                        key={i}
                        className="px-1.5 py-0.5 rounded bg-red-50 border border-red-100 text-red-700 text-[10px] font-medium"
                      >
                        {h}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Multilingual Voice SOS Card */}
            {report.voiceSos && (
              <div className="rounded-xl bg-indigo-50/75 border border-indigo-200 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-indigo-950">
                    <Languages className="w-3.5 h-3.5 text-indigo-600" />
                    Voice SOS · {report.voiceSos.detectedLanguage}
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

                <div className="space-y-1 text-[11px]">
                  <div className="rounded-lg bg-white/90 border border-indigo-100 px-2 py-1">
                    <span className="text-[9px] font-bold uppercase text-indigo-500 block">
                      Original ({report.voiceSos.detectedLanguage})
                    </span>
                    <p className="text-slate-800 italic">
                      &ldquo;{report.voiceSos.originalTranscript}&rdquo;
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                    <div className="rounded-lg bg-white/90 border border-indigo-100 px-2 py-1">
                      <span className="text-[9px] font-bold uppercase text-slate-500 block">
                        English
                      </span>
                      <p className="text-slate-900 font-medium">
                        {report.voiceSos.englishTranslation}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white/90 border border-indigo-100 px-2 py-1">
                      <span className="text-[9px] font-bold uppercase text-slate-500 block">
                        Local ({report.voiceSos.localLanguageName})
                      </span>
                      <p className="text-slate-900 font-medium">
                        {report.voiceSos.localTranslation}
                      </p>
                    </div>
                  </div>
                </div>

                {report.voiceSos.ttsAudioDataUrl && (
                  <div
                    className="pt-0.5 flex items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Volume2 className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                    <audio
                      controls
                      src={report.voiceSos.ttsAudioDataUrl}
                      className="w-full h-7"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Resident Notes & Neighbour Match Status */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-2 space-y-1.5">
              {report.aidRequest.notes && (
                <p className="text-[11px] text-slate-700">
                  <span className="font-bold text-slate-900">Resident Note:</span>{" "}
                  {report.aidRequest.notes}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  {report.aidRequest.matchedHelperName ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                      <CheckCircle2 className="w-3 h-3" />
                      Matched: {report.aidRequest.matchedHelperName}
                    </span>
                  ) : report.aidRequest.needed ? (
                    <span className="text-amber-700 font-semibold text-[11px]">
                      No neighbour helper matched yet
                    </span>
                  ) : (
                    <span className="text-slate-500 text-[11px]">
                      Advisory flood report (no SOS)
                    </span>
                  )}
                </div>
                {linkedThreads.length > 0 && (
                  <span className="text-[10px] text-slate-500 font-mono">
                    {linkedThreads.length} chat · {linkedMessagesCount} msg
                    {linkedMessagesCount === 1 ? "" : "s"}
                  </span>
                )}
              </div>
              {report.aidRequest.councilDispatchedAt && (
                <p className="text-[11px] text-blue-700 font-semibold flex items-center gap-1">
                  <Truck className="w-3.5 h-3.5" />
                  Rescue / Drain Team dispatched at{" "}
                  {formatClockTime(report.aidRequest.councilDispatchedAt)}
                </p>
              )}
            </div>
          </div>

          {/* Column 3: Regional Civic Brief & 1-Click Council Actions */}
          <div
            className={
              compact
                ? "space-y-2 pt-2 border-t border-slate-100"
                : "xl:col-span-3 flex flex-col justify-between gap-3 xl:border-l xl:border-slate-100 xl:pl-4"
            }
          >
            {/* Regional Civic Brief */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <FileText className="w-3 h-3" />
                    Regional Brief · {report.regionalBrief.emergencyNumber}
                  </div>
                  <p className="text-[11px] font-bold text-slate-900 truncate">
                    {report.regionalBrief.agencyName}
                  </p>
                  {!compact && (
                    <p className="text-[11px] text-slate-600 flex items-center gap-1 mt-0.5">
                      <PhoneCall className="w-3 h-3 text-slate-400" />
                      {report.regionalBrief.civicChannelLabel}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedBriefs((prev) => ({
                        ...prev,
                        [report.id]: !isBriefExpanded,
                      }));
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700 transition-colors"
                  >
                    {isBriefExpanded ? (
                      <>
                        Hide <ChevronUp className="w-3 h-3" />
                      </>
                    ) : (
                      <>
                        Brief <ChevronDown className="w-3 h-3" />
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
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold transition-colors"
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
              </div>

              {isBriefExpanded && (
                <pre className="p-2 rounded-lg bg-slate-950 text-slate-100 text-[10px] font-mono whitespace-pre-wrap break-words max-h-44 overflow-y-auto leading-relaxed">
                  {report.regionalBrief.formattedBriefText}
                </pre>
              )}
            </div>

            {/* 1-Click Council Action Buttons */}
            <div className={compact ? "grid grid-cols-2 gap-2" : "space-y-2"}>
              <button
                type="button"
                disabled={isBusy || isDispatched || isResolved}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleUpdateStatus(report.id, "DISPATCHED");
                }}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-extrabold shadow-sm transition-all ${
                  isDispatched
                    ? "bg-blue-100 text-blue-800 border border-blue-200 cursor-default"
                    : isResolved
                    ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                    : "bg-blue-600 hover:bg-blue-700 text-white active:scale-[0.99]"
                }`}
              >
                <Truck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {isBusy
                    ? "Updating..."
                    : isDispatched
                    ? "Team Dispatched"
                    : compact
                    ? "Dispatch Team"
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
                className={`w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-bold border transition-all ${
                  isResolved
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 cursor-default"
                    : "bg-white hover:bg-emerald-50 text-slate-800 hover:text-emerald-800 border-slate-300 hover:border-emerald-300"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {isResolved ? "Marked Resolved" : "Mark Resolved"}
                </span>
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  }

  function renderQueueEmptyState() {
    return (
      <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-8 text-center space-y-2">
        <ShieldCheck className="w-7 h-7 text-emerald-500 mx-auto" />
        <p className="text-sm font-bold text-slate-800">
          {reports.length === 0
            ? "Command Queue Clear — Waiting for Resident Reports"
            : "No incidents match the selected filter"}
        </p>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          {reports.length === 0
            ? "Submit a street flood photo or Voice SOS from the Resident portal (/), or restore the 15-scenario Bangkok monsoon demo pack in one click."
            : "Clear the corridor or status filter above to inspect all active incidents."}
        </p>
        {reports.length === 0 && (
          <div className="pt-2">
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedDemo()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{seeding ? "Loading Demo City..." : "Reload Demo Data"}</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  function renderMapLegend() {
    return (
      <div className="px-3 py-1.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-sky-600" />
            Shallow (&lt;18cm)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            Scooter (18–34cm)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-orange-600" />
            Impassable (35–64cm)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-red-600" />
            Boat Only (65cm+)
          </span>
        </div>
        <span className="text-slate-400 font-mono">
          {mapReports.length} pin{mapReports.length === 1 ? "" : "s"} plotted
        </span>
      </div>
    );
  }

  return (
    <div className="h-dvh w-full overflow-hidden flex flex-col bg-slate-100 text-slate-900">
      {/* 1. Compact Top Command Bar + Inline KPI Strip (~56px on desktop) */}
      <header className="shrink-0 z-30 bg-slate-950 text-white border-b border-slate-800 shadow-sm">
        <div className="min-h-[56px] px-3 sm:px-4 py-1.5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2">
          {/* Brand + Live EOC */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-500 to-blue-700 flex items-center justify-center shadow shadow-sky-950/60 shrink-0">
              <Radio className="w-4 h-4 text-white" />
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-xs sm:text-sm font-extrabold tracking-tight text-white truncate">
                Council Command
              </h1>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[9px] font-bold uppercase tracking-wider shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live EOC
              </span>
            </div>
          </div>

          {/* Inline KPI Pills Strip */}
          <div className="order-3 xl:order-2 w-full xl:w-auto flex items-center gap-1.5 overflow-x-auto pb-0.5 xl:pb-0">
            <button
              type="button"
              onClick={() => {
                setQueueFilter("ALL");
                setSelectedCorridorId(null);
                setActiveMode("QUEUE");
              }}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-slate-200 shrink-0 transition-colors"
              title={`${kpis.activeReports} active / ${kpis.totalReports} total street reports`}
            >
              <Waves className="w-3 h-3 text-sky-400" />
              <span className="text-slate-400">Reports</span>
              <span className="font-mono font-extrabold text-white tabular-nums">
                {kpis.activeReports}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setQueueFilter("RISING");
                setActiveMode("MAP");
              }}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-semibold shrink-0 transition-colors ${
                kpis.risingCorridors > 0
                  ? "bg-red-500/15 hover:bg-red-500/25 border-red-500/40 text-red-200"
                  : "bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300"
              }`}
              title="Corridors with rising water depth"
            >
              <Activity
                className={`w-3 h-3 ${
                  kpis.risingCorridors > 0 ? "text-red-400" : "text-slate-400"
                }`}
              />
              <span>↑ Rising</span>
              <span className="font-mono font-extrabold tabular-nums">
                {kpis.risingCorridors}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setQueueFilter("URGENT_SOS");
                setActiveMode("QUEUE");
              }}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-semibold shrink-0 transition-colors ${
                kpis.openSosRequests > 0
                  ? "bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-200"
                  : "bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300"
              }`}
              title={`${kpis.openSosRequests} open SOS · ${threads.length} neighbour aid chats`}
            >
              <AlertTriangle
                className={`w-3 h-3 ${
                  kpis.openSosRequests > 0 ? "text-amber-400" : "text-slate-400"
                }`}
              />
              <span>Open SOS</span>
              <span className="font-mono font-extrabold tabular-nums">
                {kpis.openSosRequests}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMode("XRAY")}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-semibold shrink-0 transition-colors ${
                kpis.safetyBlocks > 0
                  ? "bg-fuchsia-500/20 hover:bg-fuchsia-500/30 border-fuchsia-400/45 text-fuchsia-200"
                  : "bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300"
              }`}
              title="Blocked by Safety Gate — click to inspect Gemini X-Ray traces"
            >
              <ShieldAlert className="w-3 h-3 text-fuchsia-400" />
              <span className="hidden sm:inline">Blocked by Safety Gate</span>
              <span className="sm:hidden">Safety Gate</span>
              <span className="font-mono font-extrabold tabular-nums">
                {kpis.safetyBlocks}
              </span>
            </button>
          </div>

          {/* Right Utility Controls */}
          <div className="order-2 xl:order-3 flex items-center gap-1.5 shrink-0">
            {/* Storage Mode Badge */}
            <div
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold ${
                storageMode === "FIRESTORE"
                  ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-300"
                  : "bg-sky-500/10 border-sky-500/35 text-sky-300"
              }`}
              title={
                storageMode === "FIRESTORE"
                  ? "Cloud Firestore Live Sync"
                  : "Local Real-Time Sync"
              }
            >
              {storageMode === "FIRESTORE" ? (
                <Database className="w-3 h-3" />
              ) : (
                <Wifi className="w-3 h-3" />
              )}
              <span>{storageMode === "FIRESTORE" ? "Firestore" : "Live Sync"}</span>
            </div>

            {/* Stage Studio Link */}
            <Link
              href="/stage"
              target="_top"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold transition-colors"
              title="Open 3-screen Presenter Stage Studio"
            >
              <ExternalLink className="w-3 h-3 text-sky-400" />
              <span>/stage</span>
            </Link>

            {/* 1-Click Reload Demo Data Button */}
            <button
              type="button"
              disabled={seeding || resetting}
              onClick={() => void handleSeedDemo()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 text-[11px] font-bold transition-colors disabled:opacity-60"
              title="Restore full 15-scenario Bangkok monsoon demo dataset, bilingual chats, and Gemini X-Ray traces"
            >
              <Sparkles className="w-3 h-3 text-sky-300" />
              <span className="hidden sm:inline">
                {seeding ? "Loading..." : "Reload Demo Data"}
              </span>
              <span className="sm:hidden">{seeding ? "..." : "Demo"}</span>
            </button>

            {/* Confirmed Clear Map Button */}
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 text-[11px] font-medium transition-colors"
                title="Clear all reports, chats, and traces to empty for a fresh demo retake"
              >
                <RotateCcw className="w-3 h-3" />
                <span className="hidden sm:inline">Clear Map</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-red-950/90 border border-red-500/60">
                <span className="text-[10px] font-semibold text-red-200 px-0.5">
                  Clear all?
                </span>
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => void handleResetDemo()}
                  className="px-1.5 py-0.5 rounded bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold disabled:opacity-60"
                >
                  {resetting ? "..." : "Confirm"}
                </button>
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => setConfirmReset(false)}
                  className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Optional Slim Error Banner */}
      {actionError && (
        <div className="shrink-0 bg-red-50 border-b border-red-200 px-4 py-1.5 text-xs text-red-800 flex items-center justify-between gap-2">
          <span className="font-medium truncate">{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-red-700 font-bold hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 2. Viewport-Locked Workspace (flex-1 min-h-0 overflow-hidden) */}
      <main className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {/* VIEW 1: Command Split (Default on Desktop xl:grid-cols-12; focused Triage Queue on narrow/mobile) */}
        {activeMode === "SPLIT" && (
          <div className="flex-1 min-h-0 overflow-hidden grid grid-cols-1 xl:grid-cols-12">
            {/* Left Pane: Full-height Exact-GPS Map (xl+ desktop split) */}
            <section className="hidden xl:flex xl:col-span-7 flex-col min-h-0 overflow-hidden border-r border-slate-200 bg-white">
              <div className="px-3.5 py-2 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 bg-slate-50/70">
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-xs font-extrabold text-slate-900 truncate">
                    Exact-GPS Municipal Flood Map
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-bold shrink-0">
                    <Navigation className="w-2.5 h-2.5" />
                    Council Precision GPS
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {selectedCorridorId && (
                    <button
                      type="button"
                      onClick={() => setSelectedCorridorId(null)}
                      className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-semibold hover:bg-slate-700"
                    >
                      Corridor Filter · Clear ×
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveMode("MAP")}
                    className="px-2 py-0.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700"
                  >
                    Corridors ({corridors.length})
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 p-2 bg-slate-100/70">
                <FloodGoogleMap
                  reports={mapReports}
                  usePreciseCoordinates={true}
                  selectedReportId={selectedReportId}
                  onSelectReport={(r) => setSelectedReportId(r.id)}
                  heightClassName="h-full"
                />
              </div>

              {renderMapLegend()}
            </section>

            {/* Right Pane (Full width on <xl narrow/mobile, 5 cols on xl+): Independently Scrollable Priority Triage Queue */}
            <section className="col-span-1 xl:col-span-5 flex flex-col h-full min-h-0 overflow-hidden bg-slate-100">
              <div className="shrink-0 px-3 py-2 bg-white border-b border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                      Priority Triage Queue
                    </h2>
                    <span className="px-1.5 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold tabular-nums shrink-0">
                      {prioritizedReports.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {selectedCorridorId && (
                      <button
                        type="button"
                        onClick={() => setSelectedCorridorId(null)}
                        className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-semibold hover:bg-slate-700"
                      >
                        Clear Corridor ×
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveMode("MAP")}
                      className="xl:hidden inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-[10px] font-bold"
                    >
                      <MapIcon className="w-3 h-3" />
                      <span>Open Map</span>
                    </button>
                  </div>
                </div>

                {/* Compact Queue Filter Strip */}
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  {QUEUE_FILTER_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setQueueFilter(tab.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 transition-colors ${
                        queueFilter === tab.id
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
                {prioritizedReports.length === 0
                  ? renderQueueEmptyState()
                  : prioritizedReports.map((report) =>
                      renderIncidentCard(report, true)
                    )}
              </div>
            </section>
          </div>
        )}

        {/* VIEW 2: Live Map & Corridors */}
        {activeMode === "MAP" && (
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col lg:grid lg:grid-cols-12 gap-2.5 p-2.5 sm:p-3">
            {/* Full-height Exact-GPS Map */}
            <section className="flex-1 min-h-0 lg:col-span-8 xl:col-span-9 flex flex-col rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-3.5 py-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                    Exact-GPS Municipal Flood Map
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-bold shrink-0">
                    <Navigation className="w-2.5 h-2.5" />
                    Council Precision GPS
                  </span>
                </div>

                {selectedCorridorId && (
                  <button
                    type="button"
                    onClick={() => setSelectedCorridorId(null)}
                    className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-semibold hover:bg-slate-700"
                  >
                    Corridor Filter Active · Clear ×
                  </button>
                )}
              </div>

              <div className="flex-1 min-h-0 p-2 bg-slate-50">
                <FloodGoogleMap
                  reports={mapReports}
                  usePreciseCoordinates={true}
                  selectedReportId={selectedReportId}
                  onSelectReport={(r) => setSelectedReportId(r.id)}
                  heightClassName="h-full"
                />
              </div>

              {renderMapLegend()}
            </section>

            {/* Compact Side (lg+) / Bottom Floating Strip (<lg) Street Corridor Trend Panel */}
            <aside className="shrink-0 lg:col-span-4 xl:col-span-3 flex flex-col min-h-0 rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden max-h-[190px] lg:max-h-none lg:h-full">
              <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                    Street Corridor Trends
                  </h2>
                  <p className="text-[10px] text-slate-500 truncate">
                    Tap corridor to focus map &amp; filter pins
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold tabular-nums shrink-0">
                  {corridors.length}
                </span>
              </div>

              <div className="flex-1 min-h-0 p-2.5 flex lg:flex-col gap-2 overflow-x-auto lg:overflow-x-hidden lg:overflow-y-auto">
                {loading && corridors.length === 0 ? (
                  <div className="w-full py-6 text-center text-xs text-slate-400">
                    Connecting to live street telemetry...
                  </div>
                ) : corridors.length === 0 ? (
                  <div className="w-full rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center space-y-1">
                    <Waves className="w-5 h-5 text-slate-400 mx-auto" />
                    <p className="text-xs font-bold text-slate-700">
                      No active flooded corridors
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Corridors auto-group and track ↑ RISING / → STABLE / ↓ RECEDING levels as reports arrive.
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
                        className={`min-w-[235px] lg:min-w-0 lg:w-full text-left rounded-xl border p-2.5 transition-all space-y-1.5 shrink-0 ${
                          isSelected
                            ? "border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/20"
                            : corridor.trend === "RISING"
                            ? "border-red-200 bg-red-50/35 hover:border-red-300"
                            : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900 truncate">
                              {corridor.corridorName}
                            </p>
                            <p className="text-[10px] text-slate-500 truncate">
                              {corridor.neighborhood}
                              {corridor.city ? ` · ${corridor.city}` : ""}
                            </p>
                          </div>
                          <TrendBadge trend={corridor.trend} />
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <div className="flex items-center gap-1.5">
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

                        <div className="flex flex-wrap items-center gap-1">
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
            </aside>
          </div>
        )}

        {/* VIEW 3: Focused Full-Width Triage Queue */}
        {activeMode === "QUEUE" && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="shrink-0 px-3 sm:px-5 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                  Priority Incident &amp; Triage Queue
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-xs font-bold tabular-nums shrink-0">
                  {prioritizedReports.length}
                </span>
                {selectedCorridorId && (
                  <button
                    type="button"
                    onClick={() => setSelectedCorridorId(null)}
                    className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold hover:bg-blue-700 shrink-0"
                  >
                    Corridor Filter · Clear ×
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 overflow-x-auto">
                {QUEUE_FILTER_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setQueueFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 transition-colors ${
                      queueFilter === tab.id
                        ? "bg-slate-900 text-white shadow-sm"
                        : "text-slate-600 hover:bg-white/70"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4">
              <div className="max-w-[1520px] mx-auto space-y-3.5">
                {prioritizedReports.length === 0
                  ? renderQueueEmptyState()
                  : prioritizedReports.map((report) =>
                      renderIncidentCard(report, false)
                    )}
              </div>
            </div>
          </div>
        )}

        {/* VIEW 4: Full-Height Inline Gemini Agent & Decisions X-Ray */}
        {activeMode === "XRAY" && (
          <div className="flex-1 min-h-0 overflow-hidden">
            <AgentXRayDrawer
              mode="inline"
              open={true}
              traces={traces}
              selectedReportId={selectedReportId}
              onClose={() => setActiveMode("SPLIT")}
            />
          </div>
        )}
      </main>

      {/* 3. Sticky Bottom Command Shortcut Bar (h-14 shrink-0) */}
      <nav
        aria-label="Council Command Views"
        className="h-14 shrink-0 bg-slate-950 border-t border-slate-800 px-2 sm:px-4 z-30"
      >
        <div className="h-full max-w-5xl mx-auto grid grid-cols-4 gap-1 sm:gap-2 items-center">
          {/* Tab 1: Command Split */}
          <button
            type="button"
            onClick={() => setActiveMode("SPLIT")}
            className={`h-11 rounded-xl px-1.5 sm:px-3 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 transition-all border ${
              activeMode === "SPLIT"
                ? "bg-sky-500/20 text-sky-200 border-sky-400/45 shadow-inner"
                : "bg-transparent text-slate-400 border-transparent hover:text-slate-100 hover:bg-slate-900"
            }`}
          >
            <Columns2 className="w-4 h-4 shrink-0" />
            <span className="text-[10px] sm:text-xs font-bold truncate">
              Command Split
            </span>
          </button>

          {/* Tab 2: Map & Corridors */}
          <button
            type="button"
            onClick={() => setActiveMode("MAP")}
            className={`h-11 rounded-xl px-1.5 sm:px-3 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 transition-all border ${
              activeMode === "MAP"
                ? "bg-sky-500/20 text-sky-200 border-sky-400/45 shadow-inner"
                : "bg-transparent text-slate-400 border-transparent hover:text-slate-100 hover:bg-slate-900"
            }`}
          >
            <div className="relative flex items-center gap-1">
              <MapIcon className="w-4 h-4 shrink-0" />
              {kpis.risingCorridors > 0 && (
                <span className="sm:hidden px-1 rounded-full bg-red-600 text-white text-[9px] font-extrabold tabular-nums">
                  ↑{kpis.risingCorridors}
                </span>
              )}
            </div>
            <span className="text-[10px] sm:text-xs font-bold truncate">
              Map &amp; Corridors
            </span>
            {kpis.risingCorridors > 0 && (
              <span className="hidden sm:inline-flex items-center px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px] font-extrabold tabular-nums">
                ↑{kpis.risingCorridors}
              </span>
            )}
          </button>

          {/* Tab 3: Triage Queue */}
          <button
            type="button"
            onClick={() => setActiveMode("QUEUE")}
            className={`h-11 rounded-xl px-1.5 sm:px-3 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 transition-all border ${
              activeMode === "QUEUE"
                ? "bg-sky-500/20 text-sky-200 border-sky-400/45 shadow-inner"
                : "bg-transparent text-slate-400 border-transparent hover:text-slate-100 hover:bg-slate-900"
            }`}
          >
            <div className="relative flex items-center gap-1">
              <ListChecks className="w-4 h-4 shrink-0" />
              {kpis.openSosRequests > 0 && (
                <span className="sm:hidden px-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-extrabold tabular-nums">
                  {kpis.openSosRequests}
                </span>
              )}
            </div>
            <span className="text-[10px] sm:text-xs font-bold truncate">
              Triage Queue
            </span>
            <span
              className={`hidden sm:inline-flex items-center px-1.5 py-0.2 rounded-full text-[10px] font-extrabold tabular-nums ${
                kpis.openSosRequests > 0
                  ? "bg-amber-500 text-slate-950"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              {kpis.openSosRequests > 0
                ? `${kpis.openSosRequests} SOS`
                : kpis.activeReports}
            </span>
          </button>

          {/* Tab 4: Gemini X-Ray (live traces.length + blocked count badge) */}
          <button
            type="button"
            onClick={() => setActiveMode("XRAY")}
            className={`h-11 rounded-xl px-1.5 sm:px-3 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-all border ${
              activeMode === "XRAY"
                ? "bg-gradient-to-r from-fuchsia-600/35 to-sky-600/35 text-fuchsia-100 border-fuchsia-400/55 shadow-lg shadow-fuchsia-950/30"
                : "bg-transparent text-slate-300 border-transparent hover:text-fuchsia-200 hover:bg-slate-900"
            }`}
          >
            <div className="flex items-center gap-1">
              <Sparkles className="w-4 h-4 text-fuchsia-400 shrink-0" />
              <span className="sm:hidden px-1 rounded-full bg-slate-800 text-sky-300 text-[9px] font-mono font-bold tabular-nums">
                {traces.length}
              </span>
              {kpis.safetyBlocks > 0 && (
                <span className="sm:hidden px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-bold tabular-nums">
                  {kpis.safetyBlocks}
                </span>
              )}
            </div>
            <span className="text-[10px] sm:text-xs font-bold truncate">
              Gemini X-Ray
            </span>
            <div className="hidden sm:flex items-center gap-1 shrink-0">
              <span className="px-1.5 py-0.2 rounded-full bg-black/40 border border-slate-700 text-sky-300 text-[10px] font-mono font-bold tabular-nums">
                {traces.length}
              </span>
              {kpis.safetyBlocks > 0 && (
                <span
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold tabular-nums"
                  title={`${kpis.safetyBlocks} blocked by Safety Gate`}
                >
                  <ShieldAlert className="w-2.5 h-2.5" />
                  {kpis.safetyBlocks}
                </span>
              )}
            </div>
          </button>
        </div>
      </nav>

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
