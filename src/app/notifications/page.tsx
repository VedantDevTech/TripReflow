import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return <AuthenticatedSectionPage section="notifications" />;
}
