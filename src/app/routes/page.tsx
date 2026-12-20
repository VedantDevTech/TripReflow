import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "Route Explorer" };

export default function RoutesPage() {
  return <AuthenticatedSectionPage section="routes" />;
}
