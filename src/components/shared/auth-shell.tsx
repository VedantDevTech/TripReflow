import * as React from "react";
import Link from "next/link";
import { ArrowLeft, PlayCircle, ShieldCheck } from "lucide-react";
import { TripReflowLogo } from "@/components/branding/tripreflow-logo";
import { Button } from "@/components/ui/button";
import { SITE_CONFIG } from "@/config/site";

interface AuthShellProps {
  title: string;
  subtitle: string;
  cognitoConfigured: boolean;
  children: React.ReactNode;
  footerPrompt: React.ReactNode;
}

export function AuthShell({
  title,
  subtitle,
  cognitoConfigured,
  children,
  footerPrompt,
}: AuthShellProps) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-brand-ice">
      {/* Left Brand Context Panel */}
      <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-brand-midnight p-10 text-white xl:p-12">
        <div className="space-y-8">
          <Link
            href="/"
            className="inline-block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
          >
            <TripReflowLogo variant="dark" size="md" />
          </Link>

          <div className="space-y-4 pt-6">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#5CE6DA]">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-teal" />
              {SITE_CONFIG.identityLabel}
            </span>
            <h1 className="text-3xl font-semibold tracking-tight leading-tight">
              {SITE_CONFIG.tagline}
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Monitor connected rail, air, bus, and metro itineraries with transparent buffer arithmetic and intermediate-hub recovery guidance.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#5CE6DA]">
              <PlayCircle className="h-4 w-4" />
              <span>Evaluating TripReflow right now?</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              Guest Demo mode requires zero authentication and unlocks the full Fog Mode What-If Simulator, Multi-Hop Search, and Digital Twin preview.
            </p>
            <Button
              size="sm"
              asChild
              className="w-full bg-brand-teal text-brand-midnight font-semibold hover:bg-[#00CBB9]"
            >
              <Link href="/demo">Launch Instant Guest Demo</Link>
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-brand-teal shrink-0" />
          <span>
            Amazon Cognito authentication architecture • Passwords are never stored locally.
          </span>
        </div>
      </div>

      {/* Right Form Container */}
      <main
        id="main-content"
        className="lg:col-span-7 flex flex-col justify-between p-5 sm:p-8 lg:p-12"
      >
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-slate transition-colors hover:text-brand-midnight"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Homepage
          </Link>

          <div className="lg:hidden">
            <TripReflowLogo variant="light" size="sm" />
          </div>
        </div>

        <div className="mx-auto my-8 w-full max-w-md space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <h2 className="text-2xl font-semibold tracking-tight text-brand-midnight">
                {title}
              </h2>
              <p className="text-sm text-brand-slate">{subtitle}</p>
            </div>

            {!cognitoConfigured && (
              <div
                role="status"
                className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs leading-relaxed text-amber-950"
              >
                <strong className="font-semibold">
                  Provider Configuration Notice:
                </strong>{" "}
                Amazon Cognito &amp; Google OAuth credentials are not configured in this Phase 1 local environment. Input validation is active; use{" "}
                <Link
                  href="/demo"
                  className="font-semibold underline underline-offset-2 text-brand-royal"
                >
                  Guest Demo Access
                </Link>{" "}
                to explore all interactive modules immediately.
              </div>
            )}

            {children}

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-2.5 text-brand-slate">
                  Or continue without an account
                </span>
              </div>
            </div>

            <Button variant="secondary" asChild className="w-full">
              <Link href="/demo">
                <PlayCircle className="h-4 w-4 text-brand-tealAccessible" />
                Enter Guest Demo Workspace
              </Link>
            </Button>
          </div>

          <div className="text-center text-xs text-brand-slate">
            {footerPrompt}
          </div>
        </div>

        <div className="text-center text-[11px] text-brand-slate">
          <Link href="/privacy" className="hover:underline">
            Privacy Policy
          </Link>{" "}
          •{" "}
          <Link href="/terms" className="hover:underline">
            Terms of Service
          </Link>
        </div>
      </main>
    </div>
  );
}
