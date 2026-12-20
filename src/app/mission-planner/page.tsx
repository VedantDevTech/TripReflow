import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "AI Mission Planner" };

export default function MissionPlannerPage() {
  return <AuthenticatedSectionPage section="mission-planner" />;
}
