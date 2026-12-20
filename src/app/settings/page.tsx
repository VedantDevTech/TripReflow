import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "Settings & Profile" };

export default function SettingsPage() {
  return <AuthenticatedSectionPage section="settings" />;
}
