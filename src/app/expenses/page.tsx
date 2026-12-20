import type { Metadata } from "next";
import { AuthenticatedSectionPage } from "@/components/dashboard/authenticated-section-page";

export const metadata: Metadata = { title: "Travel Expenses" };

export default function ExpensesPage() {
  return <AuthenticatedSectionPage section="expenses" />;
}
