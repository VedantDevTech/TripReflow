import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingWizard } from "@/components/dashboard/onboarding-wizard";
import {
  getServerSession,
  getTemporarySessionAccountState,
} from "@/lib/auth/session";
import { dynamoTravelRepository } from "@/lib/db/dynamodb-repository";

export const metadata: Metadata = {
  title: "Personalize Your Travel Setup",
  description: "Set your TripReflow transport, transfer, and notification preferences.",
};

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getServerSession();
  if (!session) {
    redirect("/login?next=%2Fonboarding");
  }

  const resolvedParams = searchParams ? await searchParams : {};
  const isExplicitEdit = resolvedParams?.edit === "1";

  let initialHomeCity = "Pune";
  let alreadyCompleted = session.onboardingCompleted;

  if (dynamoTravelRepository.isConfigured) {
    const existing = await dynamoTravelRepository.getUserProfile(session.sub);
    if (existing?.homeCity) {
      initialHomeCity = existing.homeCity;
    }
    if (existing?.onboardingCompleted) {
      alreadyCompleted = true;
    }
  } else {
    const tempState = await getTemporarySessionAccountState(session.sub);
    if (tempState?.profile?.homeCity) {
      initialHomeCity = tempState.profile.homeCity;
    }
    if (tempState?.profile?.onboardingCompleted) {
      alreadyCompleted = true;
    }
  }

  if (alreadyCompleted && !isExplicitEdit) {
    redirect("/dashboard");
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
