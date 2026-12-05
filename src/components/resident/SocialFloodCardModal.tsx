"use client";

import React, { useRef, useState } from "react";
import { toPng } from "html-to-image";
import {
  X,
  Download,
  Share2,
  Copy,
  Check,
  ShieldCheck,
  Droplets,
  AlertTriangle,
  MapPin,
  Clock,
  Footprints,
  Bike,
  Car,
  Ship,
  Loader2,
} from "lucide-react";
import type { FloodReport } from "@/lib/types";

interface SocialFloodCardModalProps {
  report: FloodReport;
  onClose: () => void;
}

function formatPedestrianLabel(
  val: FloodReport["visionAssessment"]["passability"]["pedestrian"]
): { text: string; pillClass: string } {
  if (val === "SAFE") {
    return {
      text: "Safe",
      pillClass: "bg-emerald-500/20 text-emerald-200 border-emerald-400/40",
    };
  }
  if (val === "CAUTION") {
    return {
      text: "Caution",
      pillClass: "bg-amber-500/20 text-amber-200 border-amber-400/40",
    };
  }
  return {
    text: "Unsafe",
    pillClass: "bg-red-500/25 text-red-200 border-red-400/40",
  };
}

function formatMotorbikeLabel(
  val: FloodReport["visionAssessment"]["passability"]["motorbike"]
): { text: string; pillClass: string } {
  if (val === "PASSABLE") {
    return {
      text: "Passable",
      pillClass: "bg-emerald-500/20 text-emerald-200 border-emerald-400/40",
    };
  }
  if (val === "STALL_RISK") {
    return {
      text: "Stall Risk",
      pillClass: "bg-amber-500/20 text-amber-200 border-amber-400/40",
    };
  }
  return {
    text: "Impassable",
    pillClass: "bg-red-500/25 text-red-200 border-red-400/40",
  };
}

function formatCarLabel(
  val: FloodReport["visionAssessment"]["passability"]["sedan"]
): { text: string; pillClass: string } {
  if (val === "PASSABLE") {
    return {
      text: "Passable",
      pillClass: "bg-emerald-500/20 text-emerald-200 border-emerald-400/40",
    };
  }
  if (val === "HIGH_RISK") {
    return {
      text: "High Risk",
      pillClass: "bg-amber-500/20 text-amber-200 border-amber-400/40",
    };
  }
  return {
    text: "Impassable",
    pillClass: "bg-red-500/25 text-red-200 border-red-400/40",
  };
}

function formatTrend(trend: FloodReport["corridorTrend"]): {
  label: string;
  classes: string;
} {
  if (trend === "RISING") {
    return {
      label: "↑ Rising",
      classes: "bg-red-500 text-white",
    };
  }
  if (trend === "RECEDING") {
    return {
      label: "↓ Receding",
      classes: "bg-emerald-500 text-white",
    };
  }
  return {
    label: "→ Stable",
    classes: "bg-sky-500 text-white",
  };
}

function buildShareSummaryText(report: FloodReport): string {
  const { visionAssessment, publicLocation, corridorTrend } = report;
  const trendLabel =
    corridorTrend === "RISING"
      ? "Rising"
      : corridorTrend === "RECEDING"
      ? "Receding"
      : "Stable";
  const timeStr = new Date(report.updatedAt || report.createdAt).toLocaleTimeString(
    [],
    { hour: "2-digit", minute: "2-digit" }
  );

  return [
    `Floodly Street Alert — ${publicLocation.streetName} (${publicLocation.city})`,
    `Depth: ${visionAssessment.minDepthCm}–${visionAssessment.maxDepthCm} cm (${visionAssessment.severityLabel}) · Trend: ${trendLabel}`,
    `Walk: ${visionAssessment.passability.pedestrian} | Motorbike: ${visionAssessment.passability.motorbike} | Car: ${visionAssessment.passability.sedan}${
      visionAssessment.passability.boatOnly ? " | Boat Only" : ""
    }`,
    visionAssessment.hazards.length > 0
      ? `Hazards: ${visionAssessment.hazards.slice(0, 2).join(", ")}`
      : null,
    `Updated ${timeStr} · Privacy-Fuzzed ~75m Street Zone`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function SocialFloodCardModal({
  report,
  onClose,
}: SocialFloodCardModalProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [busyAction, setBusyAction] = useState<"download" | "share" | null>(null);
  const [copied, setCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const walk = formatPedestrianLabel(report.visionAssessment.passability.pedestrian);
  const bike = formatMotorbikeLabel(report.visionAssessment.passability.motorbike);
  const car = formatCarLabel(report.visionAssessment.passability.sedan);
  const trend = formatTrend(report.corridorTrend);

  const formattedTimestamp = new Date(
    report.updatedAt || report.createdAt
  ).toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

  async function renderCardDataUrl(): Promise<string> {
    if (!cardRef.current) {
      throw new Error("Card element not ready");
    }
    return toPng(cardRef.current, {
      cacheBust: true,
      pixelRatio: 2,
      backgroundColor: "#0f172a",
    });
  }

  async function handleDownloadPng() {
    setBusyAction("download");
    setStatusMessage(null);
    try {
      const dataUrl = await renderCardDataUrl();
      const slug = report.publicLocation.streetName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 32);
      const link = document.createElement("a");
      link.download = `floodly-${slug || "street-alert"}.png`;
      link.href = dataUrl;
      link.click();
      setStatusMessage("Flood card saved as PNG — ready for WhatsApp or Stories.");
    } catch {
      setStatusMessage("Could not export PNG. Use Copy Summary below instead.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleNativeShare() {
    setBusyAction("share");
    setStatusMessage(null);
    const summaryText = buildShareSummaryText(report);

    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          const dataUrl = await renderCardDataUrl();
          const res = await fetch(dataUrl);
          const blob = await res.blob();
          const file = new File([blob], "floodly-street-alert.png", {
            type: "image/png",
          });

          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `Floodly Alert: ${report.publicLocation.streetName}`,
              text: summaryText,
              files: [file],
            });
            setStatusMessage("Shared flood alert card.");
            return;
          }
        } catch {
          // Fall through to text share if file sharing isn't supported
        }

        await navigator.share({
          title: `Floodly Alert: ${report.publicLocation.streetName}`,
          text: summaryText,
        });
        setStatusMessage("Shared street alert summary.");
        return;
      }

      // Fallback to clipboard copy if Web Share API is unavailable
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setStatusMessage("Summary copied — paste into WhatsApp, Telegram, or IG.");
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        // User cancelled share sheet
        return;
      }
      setStatusMessage("Share sheet unavailable. Try Download PNG or Copy Summary.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCopySummary() {
    setStatusMessage(null);
    try {
      await navigator.clipboard.writeText(buildShareSummaryText(report));
      setCopied(true);
      setStatusMessage("Street alert summary copied to clipboard.");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setStatusMessage("Could not access clipboard.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Shareable Flood Alert Card"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden my-auto border border-slate-200">
        {/* Modal Top Bar */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Share Street Flood Card
            </h2>
            <p className="text-[11px] text-slate-500">
              Formatted for WhatsApp groups, Telegram & Instagram Stories
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
            aria-label="Close share modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Branded Exportable Card Preview */}
        <div className="p-4 bg-slate-100">
          <div
            ref={cardRef}
            className="w-full rounded-2xl overflow-hidden bg-slate-950 text-white shadow-xl border border-slate-800"
          >
            {/* Card Header */}
            <div className="px-4 py-3 bg-gradient-to-r from-sky-600 via-blue-700 to-slate-900 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-white/15 backdrop-blur-xs flex items-center justify-center border border-white/25">
                  <Droplets className="w-4 h-4 text-sky-200" />
                </div>
                <div>
                  <div className="text-xs font-extrabold tracking-tight leading-none">
                    FLOODLY
                  </div>
                  <div className="text-[10px] text-sky-100/90 font-medium mt-0.5">
                    Verified Street Assessment
                  </div>
                </div>
              </div>

              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-300/40 text-emerald-200 text-[10px] font-semibold">
                <ShieldCheck className="w-3 h-3 shrink-0" />
                <span>Privacy ~75m Zone</span>
              </div>
            </div>

            {/* Street Photo Banner */}
            <div className="relative h-44 w-full bg-slate-900 overflow-hidden">
              {report.imageDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={report.imageDataUrl}
                  alt={report.publicLocation.streetName}
                  className="w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent" />

              <div className="absolute top-3 right-3 flex items-center gap-1.5">
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold shadow-md ${trend.classes}`}
                >
                  {trend.label}
                </span>
              </div>

              <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-sky-200 text-[11px] font-medium">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="truncate">{report.publicLocation.city}</span>
                  </div>
                  <h3 className="text-base font-extrabold text-white leading-tight truncate mt-0.5">
                    {report.publicLocation.streetName}
                  </h3>
                </div>

                <div className="text-right shrink-0 bg-slate-950/80 border border-white/15 rounded-xl px-3 py-1.5 backdrop-blur-xs">
                  <div className="text-lg font-black text-white leading-none">
                    {report.visionAssessment.minDepthCm}–
                    {report.visionAssessment.maxDepthCm}
                    <span className="text-xs font-bold text-sky-300 ml-0.5">cm</span>
                  </div>
                  <div className="text-[10px] text-slate-300 font-medium mt-0.5">
                    {report.visionAssessment.severityLabel}
                  </div>
                </div>
              </div>
            </div>

            {/* Passability Strip */}
            <div className="p-4 space-y-3 bg-slate-950">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-slate-900 border border-slate-800 p-2.5 text-center">
                  <div className="flex items-center justify-center gap-1 text-[10px] text-slate-400 font-semibold uppercase">
                    <Footprints className="w-3 h-3" />
                    <span>Walk</span>
                  </div>
                  <div
                    className={`mt-1.5 inline-block px-2 py-0.5 rounded-full text-[11px] font-bold border ${walk.pillClass}`}
                  >
                    {walk.text}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-900 border border-slate-800 p-2.5 text-center">
                  <div className="flex items-center justify-center gap-1 text-[10px] text-slate-400 font-semibold uppercase">
                    <Bike className="w-3 h-3" />
                    <span>Motorbike</span>
                  </div>
                  <div
                    className={`mt-1.5 inline-block px-2 py-0.5 rounded-full text-[11px] font-bold border ${bike.pillClass}`}
                  >
                    {bike.text}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-900 border border-slate-800 p-2.5 text-center">
                  <div className="flex items-center justify-center gap-1 text-[10px] text-slate-400 font-semibold uppercase">
                    <Car className="w-3 h-3" />
                    <span>Car</span>
                  </div>
                  <div
                    className={`mt-1.5 inline-block px-2 py-0.5 rounded-full text-[11px] font-bold border ${car.pillClass}`}
                  >
                    {car.text}
                  </div>
                </div>
              </div>

              {report.visionAssessment.passability.boatOnly && (
                <div className="px-3 py-2 rounded-xl bg-red-600/20 border border-red-500/40 text-red-200 text-xs font-bold flex items-center justify-center gap-1.5">
                  <Ship className="w-4 h-4 shrink-0" />
                  <span>Deep Water — Boat / High-Clearance Rescue Only</span>
                </div>
              )}

              {report.visionAssessment.hazards.length > 0 && (
                <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/25 flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                  <p className="text-[11px] text-amber-100 leading-snug">
                    {report.visionAssessment.hazards.slice(0, 2).join(" · ")}
                  </p>
                </div>
              )}

              {/* Card Footer */}
              <div className="pt-2 border-t border-slate-800/90 flex items-center justify-between text-[10px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formattedTimestamp}
                </span>
                <span className="font-semibold text-slate-300">
                  Safety Shield · Avoid Floodwater
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Export & Share Controls */}
        <div className="p-4 space-y-2.5 bg-white">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleDownloadPng}
              className="py-2.5 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              {busyAction === "download" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Save PNG Card</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleNativeShare}
              className="py-2.5 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              {busyAction === "share" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              <span>Share Now</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopySummary}
            className="w-full py-2.5 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-600" />
                <span className="text-emerald-700">Summary Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy Text Summary for WhatsApp</span>
              </>
            )}
          </button>

          {statusMessage && (
            <p className="text-[11px] text-center text-slate-600 pt-0.5">
              {statusMessage}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
