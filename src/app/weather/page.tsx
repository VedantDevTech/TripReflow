import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "Weather Intelligence" };

export default function WeatherPage() {
  return <AuthenticatedSectionPage section="weather" />;
}
