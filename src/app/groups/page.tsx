import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "Family & Groups" };

export default function GroupsPage() {
  return <AuthenticatedSectionPage section="groups" />;
}
