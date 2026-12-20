import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "What-If Simulator" };

export default function SimulatorPage() {
  return <AuthenticatedSectionPage section="simulator" />;
}
