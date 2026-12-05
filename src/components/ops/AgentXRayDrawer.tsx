"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Pin,
  PinOff,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
  AlertTriangle,
} from "lucide-react";
import type { AgentStageTrace, AgentTraceEvent } from "@/lib/types";

export interface AgentXRayDrawerProps {
  traces: AgentTraceEvent[];
  open: boolean;
  pinned?: boolean;
  mode?: "drawer" | "inline";
  onClose?: () => void;
  onTogglePin?: () => void;
  selectedReportId?: string | null;
}

type WorkflowFilter =
  | "ALL"
  | "INTAKE"
  | "CHAT_GUARD"
  | "ANCHOR_TAP"
  | "OPS_DISPATCH"
  | "BLOCKED_ONLY";

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

function getWorkflowBadge(workflow: AgentTraceEvent["workflow"]): {
  label: string;
  classes: string;
} {
  switch (workflow) {
    case "INTAKE":
      return {
        label: "INTAKE",
        classes: "bg-sky-500/15 text-sky-300 border-sky-500/30",
      };
    case "CHAT_GUARD":
      return {
        label: "CHAT_GUARD",
        classes: "bg-violet-500/15 text-violet-300 border-violet-500/30",
      };
    case "ANCHOR_TAP":
      return {
        label: "ANCHOR_TAP",
        classes: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
      };
    case "OPS_DISPATCH":
      return {
        label: "OPS_DISPATCH",
        classes: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
      };
  }
}

function getOutcomeBadge(outcome: AgentTraceEvent["finalOutcome"]): {
  label: string;
  classes: string;
} {
  switch (outcome) {
    case "PUBLISHED":
      return {
        label: "PUBLISHED",
        classes: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
      };
    case "PUBLISHED_WITH_WARNING":
      return {
        label: "PUBLISHED_WITH_WARNING",
        classes: "bg-amber-500/15 text-amber-300 border-amber-500/35",
      };
    case "BLOCKED":
      return {
        label: "BLOCKED",
        classes: "bg-rose-500/20 text-rose-300 border-rose-500/40",
      };
    case "UPDATED":
      return {
        label: "UPDATED",
        classes: "bg-blue-500/15 text-blue-300 border-blue-500/35",
      };
  }
}

function getStageStatusStyle(status: AgentStageTrace["status"]): {
  badge: string;
  dot: string;
} {
  if (status === "BLOCK") {
    return {
      badge: "bg-rose-500/20 text-rose-300 border-rose-500/40",
      dot: "bg-rose-500",
    };
  }
  if (status === "WARN") {
    return {
      badge: "bg-amber-500/20 text-amber-300 border-amber-500/40",
      dot: "bg-amber-400",
    };
  }
  return {
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
    dot: "bg-emerald-400",
  };
}

function getModelBadgeClasses(model: string): string {
  const lower = model.toLowerCase();
  if (lower.includes("decision")) {
    return "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/35";
  }
  if (lower.includes("tts")) {
    return "bg-teal-500/15 text-teal-300 border-teal-500/35";
  }
  if (lower.includes("hydrogen") || lower.includes("gemini")) {
    return "bg-sky-500/15 text-sky-300 border-sky-500/35";
  }
  return "bg-slate-700/70 text-slate-300 border-slate-600";
}

function isProbabilityMetric(key: string, val: unknown): val is number {
  if (typeof val !== "number" || Number.isNaN(val)) return false;
  if (key.startsWith("P(") && key.endsWith(")")) return true;
  if (key === "confidence" && val >= 0 && val <= 1) return true;
  return false;
}

function isRiskProbabilityKey(key: string): boolean {
  const k = key.toLowerCase();
  return (
    k.includes("danger") ||
    k.includes("scam") ||
    k.includes("extortion") ||
    k.includes("pii") ||
    k.includes("harassment") ||
    k.includes("luring")
  );
}

function getProbBarColor(key: string, value: number): string {
  if (isRiskProbabilityKey(key)) {
    if (value >= 0.45) return "bg-rose-500";
    if (value >= 0.25) return "bg-amber-400";
    return "bg-emerald-400";
  }
  // Positive metrics like P(genuine_flood) or confidence
  if (value >= 0.7) return "bg-emerald-400";
  if (value >= 0.4) return "bg-amber-400";
  return "bg-rose-500";
}

function formatDetailValue(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "boolean") return val ? "true" : "false";
  if (typeof val === "number") return Number.isInteger(val) ? String(val) : val.toFixed(3);
  if (typeof val === "string") return val;
  if (Array.isArray(val)) {
    if (val.length === 0) return "[]";
    return val.map((item) => (typeof item === "string" ? item : JSON.stringify(item))).join(" · ");
  }
  return JSON.stringify(val);
}

function StageCard({ stage }: { stage: AgentStageTrace }) {
  const [showRaw, setShowRaw] = useState(false);
  const statusStyle = getStageStatusStyle(stage.status);

  const entries = Object.entries(stage.details ?? {});
  const probMetrics = entries.filter(([k, v]) => isProbabilityMetric(k, v)) as Array<
    [string, number]
  >;
  const scalarMetrics = entries.filter(([k, v]) => !isProbabilityMetric(k, v));

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full shrink-0 ${statusStyle.dot}`} />
            <span className="text-xs font-semibold text-slate-100 truncate">
              {stage.name}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold ${getModelBadgeClasses(
                stage.model
              )}`}
            >
              <Cpu className="w-2.5 h-2.5" />
              {stage.model}
            </span>
            <span className="text-[10px] font-mono text-slate-400">
              {stage.latencyMs}ms
            </span>
          </div>
        </div>
        <span
          className={`shrink-0 px-1.5 py-0.5 rounded border text-[10px] font-bold tracking-wide ${statusStyle.badge}`}
        >
          {stage.status}
        </span>
      </div>

      <p className="text-[11px] leading-relaxed text-slate-300">{stage.summary}</p>

      {/* Calibrated Probability Bars */}
      {probMetrics.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
          {probMetrics.map(([key, val]) => {
            const pct = Math.max(0, Math.min(100, Math.round(val * 100)));
            const barColor = getProbBarColor(key, val);
            return (
              <div key={key} className="space-y-0.5">
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="text-slate-300 truncate">{key}</span>
                  <span className="text-slate-100 font-semibold tabular-nums">
                    {val.toFixed(3)} ({pct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barColor}`}
                    style={{ width: `${Math.max(2, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Key non-probability details (compact chips + expandable details) */}
      {scalarMetrics.length > 0 && (
        <div className="pt-1 border-t border-slate-800/80">
          <div className="flex flex-wrap gap-1.5">
            {scalarMetrics.slice(0, showRaw ? scalarMetrics.length : 3).map(([k, v]) => {
              const formatted = formatDetailValue(v);
              const isShort = formatted.length <= 42;
              return (
                <div
                  key={k}
                  className={`${
                    isShort ? "inline-flex items-center gap-1" : "w-full block"
                  } rounded-md bg-slate-950/90 border border-slate-800 px-2 py-1 text-[10px] font-mono`}
                >
                  <span className="text-slate-400">{k}:</span>{" "}
                  <span className="text-slate-200 break-words">
                    {k === "severityScore" && typeof v === "number"
                      ? `${v.toFixed(2)} / 2.00`
                      : formatted}
                  </span>
                </div>
              );
            })}
          </div>
          {scalarMetrics.length > 3 && (
            <button
              type="button"
              onClick={() => setShowRaw((p) => !p)}
              className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-medium text-sky-400 hover:text-sky-300"
            >
              {showRaw ? (
                <>
                  Hide extra fields <ChevronUp className="w-3 h-3" />
                </>
              ) : (
                <>
                  Show {scalarMetrics.length - 3} more field
                  {scalarMetrics.length - 3 === 1 ? "" : "s"}{" "}
                  <ChevronDown className="w-3 h-3" />
                </>
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function AgentXRayDrawer({
  traces,
  open,
  pinned = false,
  mode = "drawer",
  onClose,
  onTogglePin,
  selectedReportId,
}: AgentXRayDrawerProps) {
  const [filter, setFilter] = useState<WorkflowFilter>("ALL");
  const [expandedTraceIds, setExpandedTraceIds] = useState<Record<string, boolean>>({});

  const filteredTraces = useMemo(() => {
    return traces.filter((t) => {
      if (filter === "ALL") return true;
      if (filter === "BLOCKED_ONLY") return t.finalOutcome === "BLOCKED";
      return t.workflow === filter;
    });
  }, [traces, filter]);

  const stats = useMemo(() => {
    const blockedCount = traces.filter((t) => t.finalOutcome === "BLOCKED").length;
    const sub3sCount = traces.filter((t) => t.totalLatencyMs < 3000).length;
    const avgLatency =
      traces.length > 0
        ? Math.round(
            traces.reduce((acc, t) => acc + t.totalLatencyMs, 0) / traces.length
          )
        : 0;
    return { blockedCount, sub3sCount, avgLatency };
  }, [traces]);

  const isInline = mode === "inline";

  if (!open && !isInline) return null;

  const drawerContent = (
    <aside
      className={`flex flex-col h-full min-h-0 bg-slate-950 text-slate-100 ${
        isInline ? "w-full" : "border-l border-slate-800 shadow-2xl"
      }`}
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/95 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-fuchsia-600 to-sky-500 flex items-center justify-center shadow-lg shadow-sky-900/30 shrink-0">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-bold text-white truncate">
                  Gemini Agent &amp; Decisions X-Ray
                </h2>
                <span className="px-1.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-500/40 text-sky-300 text-[10px] font-bold tabular-nums">
                  {traces.length} trace{traces.length === 1 ? "" : "s"}
                </span>
                {stats.blockedCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-bold tabular-nums">
                    {stats.blockedCount} blocked
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                Sub-3s stage latencies · Calibrated{" "}
                <code className="text-fuchsia-300">gemini-decision-1</code>{" "}
                safety gates
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {!isInline && onTogglePin && (
              <button
                type="button"
                onClick={onTogglePin}
                title={
                  pinned ? "Unpin drawer (overlay mode)" : "Pin open side-by-side"
                }
                className={`hidden xl:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                  pinned
                    ? "bg-sky-500/20 text-sky-300 border-sky-500/40"
                    : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
                }`}
              >
                {pinned ? (
                  <PinOff className="w-3.5 h-3.5" />
                ) : (
                  <Pin className="w-3.5 h-3.5" />
                )}
                <span>{pinned ? "Pinned" : "Pin"}</span>
              </button>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label={isInline ? "Return to Command Split" : "Close X-Ray drawer"}
                title={isInline ? "Return to Command Split" : "Close X-Ray drawer"}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Telemetry Summary Strip + Filter Pills */}
        <div
          className={`mt-2.5 flex flex-col gap-2 ${
            isInline ? "lg:flex-row lg:items-center lg:justify-between" : ""
          }`}
        >
          <div className="grid grid-cols-3 gap-2 shrink-0">
            <div className="rounded-lg bg-slate-950/90 border border-slate-800 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                Avg Speed
              </div>
              <div className="flex items-center gap-1 mt-0.5">
                <Zap
                  className={`w-3 h-3 ${
                    stats.avgLatency > 0 && stats.avgLatency < 3000
                      ? "text-emerald-400"
                      : "text-amber-400"
                  }`}
                />
                <span className="text-xs font-mono font-bold text-white tabular-nums">
                  {stats.avgLatency > 0 ? `${stats.avgLatency}ms` : "—"}
                </span>
              </div>
            </div>

            <div className="rounded-lg bg-slate-950/90 border border-slate-800 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                &lt;3s Traces
              </div>
              <div className="flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                <span className="text-xs font-mono font-bold text-emerald-300 tabular-nums">
                  {stats.sub3sCount}/{traces.length}
                </span>
              </div>
            </div>

            <div className="rounded-lg bg-slate-950/90 border border-slate-800 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                Gate Blocks
              </div>
              <div className="flex items-center gap-1 mt-0.5">
                <ShieldAlert
                  className={`w-3 h-3 ${
                    stats.blockedCount > 0 ? "text-rose-400" : "text-slate-500"
                  }`}
                />
                <span
                  className={`text-xs font-mono font-bold tabular-nums ${
                    stats.blockedCount > 0 ? "text-rose-300" : "text-slate-300"
                  }`}
                >
                  {stats.blockedCount}
                </span>
              </div>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "ALL", label: "All" },
                { id: "INTAKE", label: "Intake" },
                { id: "CHAT_GUARD", label: "Chat Guard" },
                { id: "ANCHOR_TAP", label: "Anchor Tap" },
                { id: "OPS_DISPATCH", label: "Ops" },
                { id: "BLOCKED_ONLY", label: `Blocked (${stats.blockedCount})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`px-2 py-1 rounded-md text-[10px] font-semibold transition-colors border ${
                  filter === item.id
                    ? item.id === "BLOCKED_ONLY"
                      ? "bg-rose-500/20 text-rose-200 border-rose-500/50"
                      : "bg-sky-500/20 text-sky-200 border-sky-500/50"
                    : "bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Traces Timeline */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5">
        {filteredTraces.length === 0 ? (
          <div className="max-w-xl mx-auto rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 p-6 text-center space-y-2.5">
            <div className="w-10 h-10 rounded-full bg-slate-800 mx-auto flex items-center justify-center">
              <Activity className="w-5 h-5 text-sky-400" />
            </div>
            <p className="text-xs font-semibold text-slate-200">
              Awaiting Live Gemini Telemetry
            </p>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Every resident photo upload, multilingual Voice SOS, neighbour chat
              guard check, and council dispatch streams here in real time with
              calibrated <code className="text-fuchsia-300">gemini-decision-1</code>{" "}
              probabilities (<code>P(genuine_flood)</code>,{" "}
              <code>P(imminent_reporter_danger)</code>,{" "}
              <code>P(scam_or_extortion)</code>, <code>P(exposed_pii)</code>) and
              sub-3s stage latencies.
            </p>
          </div>
        ) : (
          <div
            className={
              isInline
                ? "grid grid-cols-1 xl:grid-cols-2 gap-3 items-start"
                : "space-y-3"
            }
          >
            {filteredTraces.map((trace, idx) => {
              const wf = getWorkflowBadge(trace.workflow);
              const outcome = getOutcomeBadge(trace.finalOutcome);
              const isFast = trace.totalLatencyMs < 3000;
              const isSelectedMatch =
                Boolean(selectedReportId) && trace.reportId === selectedReportId;
              const isExpanded =
                expandedTraceIds[trace.id] !== undefined
                  ? expandedTraceIds[trace.id]
                  : idx < 4 || trace.finalOutcome === "BLOCKED" || isSelectedMatch;

              return (
                <div
                  key={trace.id}
                  className={`rounded-2xl border transition-colors ${
                    trace.finalOutcome === "BLOCKED"
                      ? "border-rose-500/45 bg-rose-950/15"
                      : isSelectedMatch
                      ? "border-sky-500/60 bg-sky-950/20"
                      : "border-slate-800 bg-slate-900/60"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedTraceIds((prev) => ({
                        ...prev,
                        [trace.id]: !isExpanded,
                      }))
                    }
                    className="w-full text-left p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold ${wf.classes}`}
                        >
                          {wf.label}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${outcome.classes}`}
                        >
                          {trace.finalOutcome === "BLOCKED" ? (
                            <ShieldAlert className="w-2.5 h-2.5" />
                          ) : trace.finalOutcome === "PUBLISHED_WITH_WARNING" ? (
                            <AlertTriangle className="w-2.5 h-2.5" />
                          ) : (
                            <ShieldCheck className="w-2.5 h-2.5" />
                          )}
                          {outcome.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold tabular-nums ${
                            isFast
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                              : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                          }`}
                        >
                          <Zap className="w-2.5 h-2.5" />
                          {trace.totalLatencyMs}ms
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </div>
                    </div>

                    <p className="text-xs font-semibold text-slate-100 leading-snug">
                      {trace.headline}
                    </p>

                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                      <span>
                        {trace.stages.length} stage
                        {trace.stages.length === 1 ? "" : "s"}
                        {isSelectedMatch ? " · Selected Incident" : ""}
                      </span>
                      <span>{formatTime(trace.createdAt)}</span>
                    </div>
                  </button>

                  {isExpanded && trace.stages.length > 0 && (
                    <div className="px-3 pb-3 space-y-2 border-t border-slate-800/70 pt-2.5">
                      {trace.stages.map((stage, stageIdx) => (
                        <StageCard
                          key={`${trace.id}-st-${stageIdx}`}
                          stage={stage}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer legend */}
      <div className="px-4 py-2 border-t border-slate-800 bg-slate-900/90 text-[10px] text-slate-400 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span className="font-mono">
          Checkpoints: <span className="text-fuchsia-300">gemini-decision-1</span>{" "}
          (P(genuine_flood) · P(imminent_reporter_danger) · P(scam_or_extortion) · P(exposed_pii))
        </span>
        <span className="font-mono">
          Multimodal: <span className="text-sky-300">gemini-4-hydrogen</span>
        </span>
      </div>
    </aside>
  );

  // Full-height inline mode inside the viewport-locked /ops workspace
  if (isInline) {
    return <div className="h-full w-full min-h-0 flex flex-col">{drawerContent}</div>;
  }

  // Pinned mode on xl+ screens: render docked side column; below xl render as overlay
  if (pinned) {
    return (
      <>
        <div className="hidden xl:block w-[420px] shrink-0 h-dvh sticky top-0">
          {drawerContent}
        </div>
        <div className="xl:hidden fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={onClose}
          />
          <div className="relative z-10 w-full max-w-[430px] h-full">
            {drawerContent}
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-[440px] h-full">
        {drawerContent}
      </div>
    </div>
  );
}
