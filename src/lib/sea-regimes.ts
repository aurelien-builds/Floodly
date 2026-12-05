import type { GeoPoint, RegionalCivicBrief } from "./types";

interface SeaRegionPreset {
  country: string;
  countryCode: string;
  localLanguage: string;
  agencyName: string;
  emergencyNumber: string;
  civicChannelLabel: string;
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number };
}

const SEA_REGIONS: SeaRegionPreset[] = [
  {
    country: "Singapore",
    countryCode: "SG",
    localLanguage: "English / Bahasa Melayu",
    agencyName: "SCDF & PUB Flood Ops",
    emergencyNumber: "995 / 1800-CALL-PUB",
    civicChannelLabel: "PUB OneService / SCDF Dispatch",
    bounds: { minLat: 1.15, maxLat: 1.48, minLng: 103.6, maxLng: 104.1 },
  },
  {
    country: "Malaysia",
    countryCode: "MY",
    localLanguage: "Bahasa Melayu",
    agencyName: "NADMA / JPS & Bomba (MERS 999)",
    emergencyNumber: "999",
    civicChannelLabel: "Majlis Perbandaran / JPS Flood Line",
    bounds: { minLat: 1.2, maxLat: 7.5, minLng: 99.5, maxLng: 119.5 },
  },
  {
    country: "Indonesia",
    countryCode: "ID",
    localLanguage: "Bahasa Indonesia",
    agencyName: "BPBD & Basarnas (112)",
    emergencyNumber: "112",
    civicChannelLabel: "BPBD Posko Banjir / JAKI",
    bounds: { minLat: -11.0, maxLat: 6.0, minLng: 95.0, maxLng: 141.0 },
  },
  {
    country: "Thailand",
    countryCode: "TH",
    localLanguage: "Thai (ภาษาไทย)",
    agencyName: "DDPM Disaster Hotline & Tourist Police",
    emergencyNumber: "1784 / 1155",
    civicChannelLabel: "BMA Flood Center / Traffy Fondue",
    bounds: { minLat: 5.6, maxLat: 20.5, minLng: 97.3, maxLng: 105.7 },
  },
  {
    country: "Philippines",
    countryCode: "PH",
    localLanguage: "Tagalog / English",
    agencyName: "NDRRMC / LGU Rescue (911)",
    emergencyNumber: "911",
    civicChannelLabel: "Barangay DRRMO Flood Desk",
    bounds: { minLat: 4.5, maxLat: 21.2, minLng: 116.9, maxLng: 126.6 },
  },
];

export function detectSeaRegion(lat: number, lng: number): SeaRegionPreset {
  for (const r of SEA_REGIONS) {
    if (
      lat >= r.bounds.minLat &&
      lat <= r.bounds.maxLat &&
      lng >= r.bounds.minLng &&
      lng <= r.bounds.maxLng
    ) {
      return r;
    }
  }
  // Default SEA monsoon preset (Kuala Lumpur / Singapore corridor)
  return {
    country: "Southeast Asia",
    countryCode: "SEA",
    localLanguage: "Bahasa Melayu / English",
    agencyName: "Municipal Flood & Civil Defence Desk",
    emergencyNumber: "999 / 995",
    civicChannelLabel: "Regional Council Flood WhatsApp",
    bounds: { minLat: -15, maxLat: 25, minLng: 90, maxLng: 145 },
  };
}

/**
 * Fuzzes exact coordinates by ~65-85m deterministic offset per report ID
 * so public maps show street-block location without exposing exact unit/doorway.
 */
export function fuzzPublicCoordinates(
  lat: number,
  lng: number,
  seed: string
): { lat: number; lng: number } {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  const angle = ((Math.abs(hash) % 360) * Math.PI) / 180;
  const radiusMeters = 75;
  const dLat = (radiusMeters * Math.cos(angle)) / 111_320;
  const dLng =
    (radiusMeters * Math.sin(angle)) / (111_320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  return {
    lat: Number((lat + dLat).toFixed(5)),
    lng: Number((lng + dLng).toFixed(5)),
  };
}

/**
 * Computes ~250m grid corridor key so multiple reports along the same flooded road
 * aggregate into RISING / STABLE / RECEDING trend intelligence.
 */
export function computeCorridorId(lat: number, lng: number, streetName?: string): string {
  if (streetName && streetName.trim().length > 3 && streetName !== "Current Street Sector") {
    return `corridor-${streetName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
  }
  const gridLat = (Math.round(lat * 400) / 400).toFixed(4);
  const gridLng = (Math.round(lng * 400) / 400).toFixed(4);
  return `sector-${gridLat}-${gridLng}`;
}

export function buildRegionalCivicBrief(params: {
  lat: number;
  lng: number;
  publicLocation: GeoPoint;
  minDepthCm: number;
  maxDepthCm: number;
  anchors: string[];
  hazards: string[];
  aidCategories: string[];
  englishSummary?: string;
}): RegionalCivicBrief {
  const region = detectSeaRegion(params.lat, params.lng);
  const needsLine =
    params.aidCategories.length > 0
      ? `URGENT NEEDS: ${params.aidCategories.join(", ")}`
      : "STATUS: Street Flood Report (No immediate rescue requested)";
  const hazardsLine =
    params.hazards.length > 0 ? `Hazards: ${params.hazards.join("; ")}` : "Hazards: Standing floodwater";
  const anchorsLine =
    params.anchors.length > 0 ? `Scale Anchors: ${params.anchors.join(", ")}` : "Scale Anchors: Visual estimate";

  const formattedBriefText = [
    `[FLOODLY VERIFIED CIVIC BRIEF — ${region.agencyName}]`,
    `Location: ${params.publicLocation.streetName}, ${params.publicLocation.city} (${params.lat.toFixed(5)}, ${params.lng.toFixed(5)})`,
    `Estimated Depth: ${params.minDepthCm}–${params.maxDepthCm} cm (${anchorsLine})`,
    hazardsLine,
    needsLine,
    params.englishSummary ? `Note: ${params.englishSummary}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    countryCode: region.countryCode,
    agencyName: region.agencyName,
    emergencyNumber: region.emergencyNumber,
    civicChannelLabel: region.civicChannelLabel,
    formattedBriefText,
  };
}
