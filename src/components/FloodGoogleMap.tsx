"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type * as LeafletNS from "leaflet";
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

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

function buildMarkerHtml(report: FloodReport, isSelected: boolean): string {
  const badge = getMarkerBadgeClasses(report);
  const risingHtml =
    report.corridorTrend === "RISING"
      ? `<span class="bg-white/25 px-1 rounded text-[10px]">↑</span>`
      : "";
  const sosHtml =
    report.aidRequest.needed && report.aidRequest.status !== "RESOLVED"
      ? `<span class="bg-white text-red-700 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none">SOS</span>`
      : "";

  return `
    <div style="transform: translate(-50%, -100%);" class="cursor-pointer transition-transform ${
      isSelected ? "scale-110" : "hover:scale-105"
    } flex flex-col items-center select-none">
      <div class="px-2.5 py-1 rounded-full text-xs font-bold shadow-lg ${badge.bg} ${badge.ring} flex items-center gap-1 whitespace-nowrap">
        <span>${escapeHtml(badge.label)}</span>
        ${risingHtml}
        ${sosHtml}
      </div>
      <div class="w-2 h-2 rotate-45 -mt-1 bg-slate-900/80"></div>
    </div>
  `;
}

function buildPopupHtml(
  report: FloodReport,
  usePreciseCoordinates: boolean
): string {
  const trendClass =
    report.corridorTrend === "RISING"
      ? "bg-red-100 text-red-700"
      : report.corridorTrend === "RECEDING"
      ? "bg-emerald-100 text-emerald-700"
      : "bg-slate-100 text-slate-700";

  const privacyHtml = !usePreciseCoordinates
    ? `<div class="text-[10px] text-emerald-700 font-medium">Privacy-fuzzed street zone (~75m)</div>`
    : "";

  return `
    <div class="min-w-[190px] max-w-[230px] text-slate-900 space-y-1.5 font-sans">
      <div class="flex items-center justify-between gap-2">
        <span class="font-bold text-xs truncate">${escapeHtml(
          report.publicLocation.streetName
        )}</span>
        <span class="text-[10px] font-bold px-1.5 py-0.5 rounded whitespace-nowrap ${trendClass}">
          ${escapeHtml(getTrendArrow(report.corridorTrend))}
        </span>
      </div>
      <p class="text-xs font-semibold text-slate-700 m-0">
        Depth: ${report.visionAssessment.minDepthCm}–${
    report.visionAssessment.maxDepthCm
  } cm (${escapeHtml(report.visionAssessment.severityLabel)})
      </p>
      <div class="text-[11px] text-slate-600 space-y-0.5">
        <div>
          Motorbike: <strong>${escapeHtml(
            report.visionAssessment.passability.motorbike
          )}</strong> · Car: <strong>${escapeHtml(
    report.visionAssessment.passability.sedan
  )}</strong>
        </div>
        ${privacyHtml}
      </div>
    </div>
  `;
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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletNS.Map | null>(null);
  const leafletRef = useRef<typeof LeafletNS | null>(null);
  const markersLayerRef = useRef<LeafletNS.LayerGroup | null>(null);
  const userLayerRef = useRef<LeafletNS.LayerGroup | null>(null);
  const markerByIdRef = useRef<Map<string, LeafletNS.Marker>>(new Map());
  const [mapReady, setMapReady] = useState(false);

  const onSelectReportRef = useRef(onSelectReport);
  onSelectReportRef.current = onSelectReport;

  const onPickLocationRef = useRef(onPickLocation);
  onPickLocationRef.current = onPickLocation;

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

  const initialCenterRef = useRef(initialCenter);

  // Initialize Leaflet map once on mount
  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    const container = containerRef.current;
    if (!container) return;

    (async () => {
      const L = await import("leaflet");
      if (cancelled || !containerRef.current) return;

      leafletRef.current = L;

      const map = L.map(containerRef.current, {
        center: [initialCenterRef.current.lat, initialCenterRef.current.lng],
        zoom: 14,
        zoomControl: true,
        attributionControl: true,
      });

      L.tileLayer(
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
          maxZoom: 19,
        }
      ).addTo(map);

      const markersLayer = L.layerGroup().addTo(map);
      const userLayer = L.layerGroup().addTo(map);

      mapRef.current = map;
      markersLayerRef.current = markersLayer;
      userLayerRef.current = userLayer;
      setMapReady(true);

      map.on("click", (ev: LeafletNS.LeafletMouseEvent) => {
        if (onPickLocationRef.current) {
          onPickLocationRef.current({
            lat: ev.latlng.lat,
            lng: ev.latlng.lng,
          });
        }
      });

      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => {
          map.invalidateSize({ animate: false });
        });
        resizeObserver.observe(container);
      }

      // Ensure initial layout inside iframes / tabs settles cleanly
      setTimeout(() => {
        if (!cancelled) {
          map.invalidateSize({ animate: false });
        }
      }, 150);
    })();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      markersLayerRef.current = null;
      userLayerRef.current = null;
      markerByIdRef.current.clear();
      setMapReady(false);
    };
  }, []);

  // Sync userCenter marker
  useEffect(() => {
    if (!mapReady) return;
    const L = leafletRef.current;
    const userLayer = userLayerRef.current;
    if (!L || !userLayer) return;

    userLayer.clearLayers();
    if (!userCenter) return;

    const userIcon = L.divIcon({
      className: "bg-transparent border-0",
      iconSize: [16, 16],
      iconAnchor: [8, 8],
      html: `
        <div class="relative flex items-center justify-center w-4 h-4">
          <span class="absolute inline-flex h-full w-full rounded-full bg-blue-500 opacity-50 animate-ping"></span>
          <span class="relative inline-flex w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-md ring-4 ring-blue-500/30"></span>
        </div>
      `,
    });

    L.marker([userCenter.lat, userCenter.lng], {
      icon: userIcon,
      title: "Selected report point",
      zIndexOffset: 500,
    }).addTo(userLayer);
  }, [mapReady, userCenter]);

  // Sync flood report markers
  useEffect(() => {
    if (!mapReady) return;
    const L = leafletRef.current;
    const markersLayer = markersLayerRef.current;
    if (!L || !markersLayer) return;

    markersLayer.clearLayers();
    markerByIdRef.current.clear();

    for (const report of reports) {
      const pos = usePreciseCoordinates
        ? report.preciseLocation
        : {
            lat: report.publicLocation.lat,
            lng: report.publicLocation.lng,
          };

      const isSelected = report.id === selectedReportId;

      const icon = L.divIcon({
        className: "bg-transparent border-0",
        iconSize: [0, 0],
        iconAnchor: [0, 0],
        popupAnchor: [0, -34],
        html: buildMarkerHtml(report, isSelected),
      });

      const marker = L.marker([pos.lat, pos.lng], {
        icon,
        zIndexOffset: isSelected ? 400 : 100,
      });

      marker.bindPopup(buildPopupHtml(report, usePreciseCoordinates), {
        closeButton: true,
        maxWidth: 250,
      });

      marker.on("click", () => {
        onSelectReportRef.current?.(report);
      });

      marker.addTo(markersLayer);
      markerByIdRef.current.set(report.id, marker);

      if (isSelected) {
        marker.openPopup();
      }
    }
  }, [mapReady, reports, usePreciseCoordinates, selectedReportId]);

  return (
    <div
      className={`relative w-full ${heightClassName} rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-slate-100`}
    >
      <div
        ref={containerRef}
        className={`w-full h-full ${onPickLocation ? "cursor-crosshair" : ""}`}
      />
      <div className="pointer-events-none absolute top-3 right-3 z-[500] rounded-full bg-white/90 backdrop-blur-sm border border-slate-200/80 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm flex items-center gap-1.5">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        <span>OpenStreetMap · Free Mode</span>
      </div>
    </div>
  );
}
