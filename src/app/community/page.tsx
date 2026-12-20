import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "Community Reports" };

export default function CommunityPage() {
  return <AuthenticatedSectionPage section="community" />;
}
