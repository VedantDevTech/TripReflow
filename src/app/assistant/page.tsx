import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "AI Travel Copilot" };

export default function AssistantPage() {
  return <AuthenticatedSectionPage section="assistant" />;
}
