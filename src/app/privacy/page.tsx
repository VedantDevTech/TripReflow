import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How TripReflow handles traveller information, demo state, and cloud security.",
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
            Back to Home
          </Link>

          <div className="space-y-3 border-b border-slate-200 pb-6">
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-tealAccessible">
              Informational Policy • Phase 1
            </span>
            <h1 className="text-3xl font-semibold tracking-tight text-brand-midnight">
              Privacy Policy
            </h1>
            <p className="text-sm text-brand-slate">
              Effective Date: December 2026 • Product: TripReflow
            </p>
          </div>

          <div className="space-y-6 text-sm leading-relaxed text-brand-slate">
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-brand-midnight">
                1. Zero-Data Guest Demonstration Mode
              </h2>
              <p>
                During Phase 1 evaluation, all interactive search queries, What-If Simulator delay sliders, and multimodal comparisons execute locally against curated demonstration datasets without persisting personal travel history to external servers.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-brand-midnight">
                2. Authentication &amp; Credential Handling
              </h2>
              <p>
                Authentication screens validate input formats locally and do not store passwords in browser localStorage, cookies, or client memory. Production identity management is architected for Amazon Cognito with server-side session cookies.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-brand-midnight">
                3. Planned Cloud Storage &amp; Ticket Documents
              </h2>
              <p>
                When persistent journeys and ticket uploads launch in future phases, itinerary records will reside in encrypted Amazon DynamoDB tables and ticket files in private Amazon S3 buckets within the configured AWS region, accessible strictly to the authenticated account holder.
              </p>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
