import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Clock, PlayCircle, ShieldCheck } from "lucide-react";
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
      {/* Left Brand & Subtle Route Illustration Panel */}
      <div className="relative hidden lg:flex lg:col-span-5 flex-col justify-between overflow-hidden bg-brand-midnight p-10 text-white xl:p-12">
        {/* Subtle Ambient Background Route Geometry */}
        <svg
          viewBox="0 0 480 640"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
        >
          <path
            d="M -20 520 C 90 500, 150 420, 210 340 C 270 260, 350 220, 500 180"
            stroke="#17375E"
            strokeWidth="2"
            strokeDasharray="4 6"
          />
          <path
            d="M 40 580 C 130 530, 175 450, 225 360"
            stroke="#3B82F6"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M 225 360 C 245 270, 325 235, 430 205"
            stroke="#00B8A9"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="225" cy="360" r="6" fill="#00B8A9" />
          <circle cx="275" cy="335" r="4" fill="#64748B" />
        </svg>

        {/* Top Logo */}
        <div className="relative z-10">
          <Link
            href="/"
            className="inline-block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
          >
            <TripReflowLogo variant="dark" size="md" />
          </Link>
        </div>

        {/* Vertically Centered Brand Story & Route Card */}
        <div className="relative z-10 my-auto py-8 space-y-7">
          <div className="space-y-3.5">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#5CE6DA]">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-teal" />
              {SITE_CONFIG.identityLabel}
            </span>
            <h1 className="text-3xl font-semibold tracking-tight leading-[1.15] xl:text-[2.15rem]">
              Plans Change.{" "}
              <span className="block text-[#5CE6DA]">Journeys Continue.</span>
            </h1>
            <p className="max-w-sm text-sm leading-relaxed text-slate-300">
              Plan connected trips across trains, flights, buses, and local rides—with clear transfer alerts and smart backup routes when delays happen.
            </p>
          </div>

          {/* Subtle Connected Route Illustration Card */}
          <div className="rounded-2xl border border-white/12 bg-white/[0.05] p-5 backdrop-blur-sm space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">
                Connected Route Protection
              </span>
              <span className="rounded-full bg-[#00B8A9]/20 px-2.5 py-0.5 text-[11px] font-medium text-[#5CE6DA]">
                Sample Preview
              </span>
            </div>

            <svg
              viewBox="0 0 360 88"
              fill="none"
              aria-hidden="true"
              className="w-full h-auto"
            >
              <line
                x1="28"
                y1="62"
                x2="136"
                y2="62"
                stroke="#3B82F6"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <line
                x1="136"
                y1="62"
                x2="224"
                y2="62"
                stroke="#475569"
                strokeWidth="2"
                strokeDasharray="4 4"
              />
              <path
                d="M 136 62 C 162 24, 212 24, 244 46 L 332 24"
                stroke="#00B8A9"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <path
                d="M 324 19 L 333 24 L 326 31"
                stroke="#00B8A9"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="28" cy="62" r="5" fill="#FFFFFF" stroke="#3B82F6" strokeWidth="2" />
              <circle cx="136" cy="62" r="5.5" fill="#00B8A9" stroke="#FFFFFF" strokeWidth="2" />
              <circle cx="182" cy="62" r="3.8" fill="#FB7185" />
              <circle cx="244" cy="46" r="5" fill="#081B33" stroke="#5CE6DA" strokeWidth="2" />

              <text x="28" y="80" textAnchor="middle" fill="#CBD5E1" fontSize="9.5" fontWeight="500">
                Origin
              </text>
              <text x="136" y="80" textAnchor="middle" fill="#5CE6DA" fontSize="9.5" fontWeight="600">
                Early Switch
              </text>
              <text x="244" y="66" textAnchor="middle" fill="#CBD5E1" fontSize="9.5" fontWeight="500">
                Re-board
              </text>
              <text x="320" y="14" textAnchor="end" fill="#FFFFFF" fontSize="9.5" fontWeight="600">
                On-time Arrival
              </text>
            </svg>

            <div className="flex items-center justify-between border-t border-white/10 pt-3.5">
              <span className="text-xs text-slate-300">
                Want to explore without signing in?
              </span>
              <Link
                href="/demo"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5CE6DA] hover:underline"
              >
                <PlayCircle className="h-3.5 w-3.5" />
                Open Guest Demo
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Reassurance Footer */}
        <div className="relative z-10 flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-brand-teal shrink-0" />
          <span>
            Privacy-first design • Passwords are never saved in your browser.
          </span>
        </div>
      </div>

      {/* Right Form Container */}
      <main
        id="main-content"
        className="lg:col-span-7 flex flex-col justify-between p-5 sm:p-8 lg:p-10 xl:p-12 dark:bg-slate-950"
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 -ml-2 text-xs font-semibold text-brand-slate transition-colors hover:bg-white hover:text-brand-midnight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to homepage
          </Link>

          <div className="lg:hidden">
            <TripReflowLogo variant="light" size="sm" />
          </div>
        </div>

        {/* Vertically Centered Form Card */}
        <div className="mx-auto my-auto py-6 w-full max-w-[27rem] space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8 space-y-5 dark:border-slate-800 dark:bg-slate-900/90">
            <div className="space-y-1.5">
              <h2 className="text-2xl font-semibold tracking-tight text-brand-midnight dark:text-white">
                {title}
              </h2>
              <p className="text-sm text-brand-slate dark:text-slate-400">{subtitle}</p>
            </div>

            {/* Compact, User-Friendly Availability Pill */}
            {!cognitoConfigured && (
              <div
                role="status"
                className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-brand-ice px-3.5 py-2.5 text-xs text-brand-slate dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
              >
                <span className="inline-flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-brand-royal shrink-0" />
                  <span>Account sign-in awaits cloud setup — Guest Demo is ready.</span>
                </span>
                <Link
                  href="/demo"
                  className="shrink-0 font-semibold text-brand-royal hover:underline dark:text-blue-400"
                >
                  Try Demo
                </Link>
              </div>
            )}

            {children}

            <div className="relative py-0.5">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-slate-200 dark:border-slate-800" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-2.5 text-brand-slate dark:bg-slate-900 dark:text-slate-400">
                  Or explore right away
                </span>
              </div>
            </div>

            <Button variant="secondary" asChild className="h-11 w-full font-semibold">
              <Link href="/demo">
                <PlayCircle className="h-4 w-4 text-brand-tealAccessible" />
                Continue with Guest Demo
              </Link>
            </Button>
          </div>

          <div className="text-center text-xs text-brand-slate dark:text-slate-400">
            {footerPrompt}
          </div>
        </div>

        <div className="text-center text-[11px] text-brand-slate dark:text-slate-500">
          <Link href="/privacy" className="hover:text-brand-midnight hover:underline dark:hover:text-slate-300">
            Privacy Policy
          </Link>{" "}
          •{" "}
          <Link href="/terms" className="hover:text-brand-midnight hover:underline dark:hover:text-slate-300">
            Terms of Service
          </Link>
        </div>
      </main>
    </div>
  );
}
