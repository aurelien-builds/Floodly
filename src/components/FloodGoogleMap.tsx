"use client";

import React, { useMemo, useState } from "react";
import {
  APIProvider,
  Map,
  AdvancedMarker,
  InfoWindow,
} from "@vis.gl/react-google-maps";
import type { FloodReport } from "@/lib/types";

export interface FloodGoogleMapProps {
  reports: FloodReport[];
  /** Only true on /ops Council Command; Resident & Neighbor always use fuzzed street-block coords */
  usePreciseCoordinates?: boolean;
  selectedReportId?: string | null;
  onSelectReport?: (report: FloodReport) => void;
  userCenter?: { lat: number; lng: number } | null;
  onPickLocation?: (coords: { lat: number; lng: number }) => void;
  heightClassName?: string;
}

const DEFAULT_SEA_CENTER = { lat: 13.7295, lng: 100.5785 };

function getMarkerBadgeClasses(report: FloodReport): {
  bg: string;
  ring: string;
  label: string;
} {
  const maxCm = report.visionAssessment.maxDepthCm;
  if (report.visionAssessment.passability.boatOnly || maxCm >= 65) {
    return {
      bg: "bg-red-600 text-white",
      ring: "ring-4 ring-red-500/40",
      label: `${report.visionAssessment.minDepthCm}–${maxCm}cm`,
    };
  }
  if (maxCm >= 35) {
    return {
      bg: "bg-orange-600 text-white",
      ring: "ring-4 ring-orange-500/35",
      label: `${report.visionAssessment.minDepthCm}–${maxCm}cm`,
    };
  }
  if (maxCm >= 18) {
    return {
      bg: "bg-amber-500 text-slate-950",
      ring: "ring-4 ring-amber-400/35",
      label: `${report.visionAssessment.minDepthCm}–${maxCm}cm`,
    };
  }
  return {
    bg: "bg-sky-600 text-white",
    ring: "ring-4 ring-sky-500/30",
    label: `${report.visionAssessment.minDepthCm}–${maxCm}cm`,
  };
}

function getTrendArrow(trend: FloodReport["corridorTrend"]): string {
  if (trend === "RISING") return "↑ Rising";
  if (trend === "RECEDING") return "↓ Receding";
  return "→ Stable";
}

export function FloodGoogleMap({
  reports,
  usePreciseCoordinates = false,
  selectedReportId,
  onSelectReport,
  userCenter,
  onPickLocation,
  heightClassName = "h-[360px]",
}: FloodGoogleMapProps) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";
  const [activeInfoId, setActiveInfoId] = useState<string | null>(null);

  const initialCenter = useMemo(() => {
    if (userCenter) return userCenter;
    if (reports.length > 0) {
      const first = reports[0];
      return usePreciseCoordinates
        ? first.preciseLocation
        : { lat: first.publicLocation.lat, lng: first.publicLocation.lng };
    }
    return DEFAULT_SEA_CENTER;
  }, [userCenter, reports, usePreciseCoordinates]);

  const activeReport = useMemo(
    () =>
      reports.find((r) => r.id === (selectedReportId ?? activeInfoId)) ?? null,
    [reports, selectedReportId, activeInfoId]
  );

  if (!apiKey) {
    return (
      <div
        className={`w-full ${heightClassName} rounded-2xl border border-slate-200 bg-slate-100 flex flex-col items-center justify-center p-6 text-center`}
      >
        <p className="text-sm font-semibold text-slate-800">
          Google Maps API Key Required
        </p>
        <p className="text-xs text-slate-600 mt-1 max-w-md">
          Set <code className="bg-white px-1.5 py-0.5 rounded">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> in{" "}
          <code className="bg-white px-1.5 py-0.5 rounded">.env.local</code> to render the live street flood map.
        </p>
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClassName} rounded-2xl overflow-hidden border border-slate-200 shadow-sm`}>
      <APIProvider apiKey={apiKey} region="TH" language="en">
        <Map
          defaultCenter={initialCenter}
          defaultZoom={14}
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={["gmp_git_agentskills_v1"]}
          gestureHandling="greedy"
          disableDefaultUI={false}
          streetViewControl={false}
          mapTypeControl={false}
          style={{ width: "100%", height: "100%" }}
          onClick={(ev) => {
            if (onPickLocation && ev.detail.latLng) {
              onPickLocation({
                lat: ev.detail.latLng.lat,
                lng: ev.detail.latLng.lng,
              });
            }
          }}
        >
          {userCenter && (
            <AdvancedMarker position={userCenter} title="Selected report point">
              <div className="w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-md ring-4 ring-blue-500/30" />
            </AdvancedMarker>
          )}

          {reports.map((report) => {
            const pos = usePreciseCoordinates
              ? report.preciseLocation
              : {
                  lat: report.publicLocation.lat,
                  lng: report.publicLocation.lng,
                };
            const badge = getMarkerBadgeClasses(report);
            const isSelected =
              report.id === selectedReportId || report.id === activeInfoId;

            return (
              <AdvancedMarker
                key={report.id}
                position={pos}
                onClick={() => {
                  setActiveInfoId(report.id);
                  onSelectReport?.(report);
                }}
              >
                <div
                  className={`cursor-pointer transition-transform ${
                    isSelected ? "scale-110 z-20" : "hover:scale-105"
                  } flex flex-col items-center`}
                >
                  <div
                    className={`px-2.5 py-1 rounded-full text-xs font-bold shadow-lg ${badge.bg} ${badge.ring} flex items-center gap-1 whitespace-nowrap`}
                  >
                    <span>{badge.label}</span>
                    {report.corridorTrend === "RISING" && (
                      <span className="bg-white/25 px-1 rounded text-[10px]">↑</span>
                    )}
                    {report.aidRequest.needed &&
                      report.aidRequest.status !== "RESOLVED" && (
                        <span className="bg-white text-red-700 px-1.5 py-0.2 rounded-full text-[10px] font-extrabold">
                          SOS
                        </span>
                      )}
                  </div>
                  <div className="w-2 h-2 rotate-45 -mt-1 bg-slate-900/80" />
                </div>
              </AdvancedMarker>
            );
          })}

          {activeReport && (
            <InfoWindow
              position={
                usePreciseCoordinates
                  ? activeReport.preciseLocation
                  : {
                      lat: activeReport.publicLocation.lat,
                      lng: activeReport.publicLocation.lng,
                    }
              }
              onCloseClick={() => setActiveInfoId(null)}
            >
              <div className="max-w-[230px] text-slate-900 p-0.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs truncate">
                    {activeReport.publicLocation.streetName}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      activeReport.corridorTrend === "RISING"
                        ? "bg-red-100 text-red-700"
                        : activeReport.corridorTrend === "RECEDING"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {getTrendArrow(activeReport.corridorTrend)}
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-700">
                  Depth: {activeReport.visionAssessment.minDepthCm}–
                  {activeReport.visionAssessment.maxDepthCm} cm (
                  {activeReport.visionAssessment.severityLabel})
                </p>
                <div className="text-[11px] text-slate-600 space-y-0.5">
                  <div>
                    Motorbike:{" "}
                    <strong>{activeReport.visionAssessment.passability.motorbike}</strong> · Car:{" "}
                    <strong>{activeReport.visionAssessment.passability.sedan}</strong>
                  </div>
                  {!usePreciseCoordinates && (
                    <div className="text-[10px] text-emerald-700 font-medium">
                      Privacy-fuzzed street zone (~75m)
                    </div>
                  )}
                </div>
              </div>
            </InfoWindow>
          )}
        </Map>
      </APIProvider>
    </div>
  );
}
