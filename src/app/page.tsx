import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { HeroSection } from "@/components/landing/hero-section";
import { JourneySearchSection } from "@/components/landing/journey-search-section";
import { ProblemSolutionSection } from "@/components/landing/problem-solution-section";
import { FogSimulatorSection } from "@/components/landing/fog-simulator-section";
import { MultimodalComparisonSection } from "@/components/landing/multimodal-comparison-section";
import { MissionPlannerSection } from "@/components/landing/mission-planner-section";
import { DigitalTwinSection } from "@/components/landing/digital-twin-section";
import { SignatureFeaturesSection } from "@/components/landing/signature-features-section";
import { HowItWorksSection } from "@/components/landing/how-it-works-section";
import { DashboardPreviewSection } from "@/components/landing/dashboard-preview-section";
import { FaqSection } from "@/components/landing/faq-section";
import { FinalCtaSection } from "@/components/landing/final-cta-section";

export default function HomePage() {
  return (
    <>
      <Navbar />
      <main id="main-content" className="flex-1">
        <HeroSection />
        <JourneySearchSection />
        <ProblemSolutionSection />
        <FogSimulatorSection />
        <MultimodalComparisonSection />
        <MissionPlannerSection />
        <DigitalTwinSection />
        <SignatureFeaturesSection />
        <HowItWorksSection />
        <DashboardPreviewSection />
        <FaqSection />
        <FinalCtaSection />
      </main>
      <Footer />
    </>
  );
}
