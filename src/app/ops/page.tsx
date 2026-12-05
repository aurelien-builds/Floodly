import type { Metadata } from "next";
import { CouncilOpsDashboard } from "@/components/ops/CouncilOpsDashboard";

export const metadata: Metadata = {
  title: "Council Command & Safety X-Ray — Floodly",
  description:
    "Widescreen municipal flood operations dashboard with exact-GPS mapping, rising street corridor intelligence, rescue dispatch, and live Gemini Agent & Decisions X-Ray telemetry.",
};

export default function OpsPage() {
  return <CouncilOpsDashboard />;
}
