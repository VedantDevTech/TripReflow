import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms for using TripReflow's journey planning and delay simulation tools.",
};

export default function TermsPage() {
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
              Platform Guidelines
            </span>
            <h1 className="text-3xl font-semibold tracking-tight text-brand-midnight">
              Terms of Service
            </h1>
            <p className="text-sm text-brand-slate">
              Last Updated: December 2026 • TripReflow
            </p>
          </div>

          <div className="space-y-6 text-sm leading-relaxed text-brand-slate">
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-brand-midnight">
                1. Sample Schedules &amp; Fares
              </h2>
              <p>
                Routes, departure times, platform numbers, and fares marked as sample or demo data are illustrative examples designed to show how TripReflow compares connected journeys and calculates transfer cushions. Please confirm live schedules and station announcements with your transport operator before travelling.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-brand-midnight">
                2. Travel Planning Guidance
              </h2>
              <p>
                TripReflow provides transfer timing estimates, weather notes, and alternative route comparisons to help you plan ahead. Actual train, flight, bus, and cab timings depend on real-world operating conditions.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-brand-midnight">
                3. Independent Platform
              </h2>
              <p>
                TripReflow is an independent travel planning platform and is not affiliated with Indian Railways, IRCTC, metro authorities, or airlines. Ticket purchases are not processed directly on TripReflow during this preview.
              </p>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
