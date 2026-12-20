import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "My Journeys" };

export default function JourneysPage() {
  return <AuthenticatedSectionPage section="journeys" />;
}
