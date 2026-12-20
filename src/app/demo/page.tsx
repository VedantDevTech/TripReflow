import type { Metadata } from "next";
import { DemoWorkspaceClient } from "@/components/landing/demo-workspace-client";
import { Footer } from "@/components/layout/footer";

export const metadata: Metadata = {
  title: "Interactive Guest Demo",
  description:
    "Explore TripReflow's Fog Mode connection simulator, multi-hop route search, and Journey Digital Twin without signing in.",
};

export default function DemoPage() {
  return (
    <>
      <main id="main-content" className="flex-1">
        <DemoWorkspaceClient />
      </main>
      <Footer />
    </>
  );
}
