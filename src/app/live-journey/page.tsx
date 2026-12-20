import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "Live Journey" };

export default function LiveJourneyPage() {
  return <AuthenticatedSectionPage section="live-journey" />;
}
