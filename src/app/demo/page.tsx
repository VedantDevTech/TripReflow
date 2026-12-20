import type { Metadata } from "next";
import { GuestDemoHub } from "@/components/dashboard/guest-demo-hub";

export const metadata: Metadata = {
  title: "Guest Judge Demo Workspace",
  description:
    "Explore Scenario A (Official Fog Mode), Scenario B (IIT Bombay to Google Hackathon), and the full TripReflow SaaS dashboard without registration.",
};

export default function DemoPage() {
  return <GuestDemoHub />;
}
