import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingWizard } from "@/components/dashboard/onboarding-wizard";
import { getServerSession } from "@/lib/auth/session";
import { dynamoTravelRepository } from "@/lib/db/dynamodb-repository";

export const metadata: Metadata = {
  title: "Personalize Your Travel Setup",
  description: "Set your TripReflow transport, transfer, and notification preferences.",
};

export default async function OnboardingPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login?next=%2Fonboarding");
  }

  let initialHomeCity = "Pune";
  if (dynamoTravelRepository.isConfigured) {
    const existing = await dynamoTravelRepository.getUserProfile(session.sub);
    if (existing?.homeCity) {
      initialHomeCity = existing.homeCity;
    }
  }

  return (
    <OnboardingWizard
      initialName={session.name}
      initialEmail={session.email}
      initialHomeCity={initialHomeCity}
      dynamoConfigured={dynamoTravelRepository.isConfigured}
    />
  );
}
