import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "Plan Journey" };

export default function PlanPage() {
  return <AuthenticatedSectionPage section="plan" />;
}
