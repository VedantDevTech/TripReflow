import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "Travel Documents" };

export default function DocumentsPage() {
  return <AuthenticatedSectionPage section="documents" />;
}
