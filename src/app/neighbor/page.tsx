import type { Metadata } from "next";
import { NeighborPortal } from "@/components/neighbor/NeighborPortal";

export const metadata: Metadata = {
  title: "Neighbour Helper — Floodly",
  description:
    "View live neighbourhood flood conditions, check motorbike and street passability, and connect safely with nearby residents who need help or translation.",
};

export default function NeighborPage() {
  return <NeighborPortal />;
}
