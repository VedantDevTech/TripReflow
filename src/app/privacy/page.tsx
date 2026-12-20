import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How TripReflow handles traveller information and protects your privacy.",
};

export default function PrivacyPage() {
  return (
    <>
      <Navbar />
      <main id="main-content" className="flex-1 bg-white py-14 sm:py-20">
        <div className="container max-w-3xl space-y-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-royal hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to homepage
          </Link>

          <div className="space-y-3 border-b border-slate-200 pb-6">
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-tealAccessible">
              Privacy &amp; Data Protection
            </span>
            <h1 className="text-3xl font-semibold tracking-tight text-brand-midnight">
              Privacy Policy
            </h1>
            <p className="text-sm text-brand-slate">
              Effective Date: December 2026 • TripReflow
            </p>
          </div>

          <div className="space-y-6 text-sm leading-relaxed text-brand-slate">
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-brand-midnight">
                1. Private Guest Demo Experience
              </h2>
              <p>
                You can search sample routes, test train delay scenarios, and compare travel options in Guest Demo mode without creating an account. Your search selections and simulator settings run right in your browser and are not shared with third parties.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-brand-midnight">
                2. Account Sign-In &amp; Password Safety
              </h2>
              <p>
                While personal accounts are being finalized for our next release, sign-in forms only check formatting and never store your email or password in your browser.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-brand-midnight">
                3. Saved Trips &amp; Travel Documents (Upcoming)
              </h2>
              <p>
                When personal accounts and ticket uploads launch, your saved journeys and uploaded tickets will be encrypted and accessible only to you—never sold or used for unrelated advertising.
              </p>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
