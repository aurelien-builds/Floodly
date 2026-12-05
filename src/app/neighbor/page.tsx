import type { Metadata } from "next";
import { UnifiedCommunityApp } from "@/components/community/UnifiedCommunityApp";

export const metadata: Metadata = {
  title: "Floodly Community — Report, Map & Help Nearby",
  description:
    "Snap street flood conditions, check motorbike and street passability, and connect safely with nearby neighbours who need help or translation.",
};

export default function NeighborPage() {
  return <UnifiedCommunityApp defaultTab="help" />;
}
