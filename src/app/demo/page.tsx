import type { Metadata } from "next";
import { GuestDemoHub } from "@/components/dashboard/guest-demo-hub";

export const metadata: Metadata = {
  title: "Interactive Guest Demo — Demo Workspace",
  description:
    "Explore Scenario A (Winter Fog & Missed Connections), Scenario B (Smart Journey Simulator — Mumbai to Pune Overnight Journey), and the full TripReflow travel workspace without registration.",
};

export default function DemoPage() {
  return <GuestDemoHub />;
}
