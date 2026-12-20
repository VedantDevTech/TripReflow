import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "Help & Support" };

export default function HelpPage() {
  return <AuthenticatedSectionPage section="help" />;
}
