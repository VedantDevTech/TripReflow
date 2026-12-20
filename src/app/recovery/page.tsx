import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "Recovery Center" };

export default function RecoveryPage() {
  return <AuthenticatedSectionPage section="recovery" />;
}
