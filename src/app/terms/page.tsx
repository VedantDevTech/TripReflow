import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms governing the use of TripReflow's planning and simulation platform.",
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
            Back to Home
          </Link>

          <div className="space-y-3 border-b border-slate-200 pb-6">
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-tealAccessible">
              Platform Terms • Phase 1
            </span>
            <h1 className="text-3xl font-semibold tracking-tight text-brand-midnight">
              Terms of Service
            </h1>
            <p className="text-sm text-brand-slate">
              Last Updated: December 2026 • Product: TripReflow
            </p>
          </div>

          <div className="space-y-6 text-sm leading-relaxed text-brand-slate">
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-brand-midnight">
                1. Illustrative Demonstration Data
              </h2>
              <p>
                Schedules, fares, platform numbers, and recovery routes labeled as demonstration data in Phase 1 are illustrative examples intended to showcase TripReflow&apos;s connection arithmetic and multimodal workflow. Always verify official carrier timetables and station announcements before travelling.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-brand-midnight">
                2. Decision Advisory Scope
              </h2>
              <p>
                TripReflow provides transfer margin calculations, data-confidence indicators, and route comparisons as planning aids. Actual transit operations remain subject to railway, airline, municipal bus, and weather conditions beyond TripReflow&apos;s control.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-brand-midnight">
                3. Ticketing &amp; Carrier Independence
              </h2>
              <p>
                TripReflow is an independent TravelTech software platform and is not affiliated with Indian Railways, IRCTC, municipal metro corporations, or commercial airlines. Automated ticket booking is not performed in Phase 1.
              </p>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
