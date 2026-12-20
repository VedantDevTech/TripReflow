"use client";

import * as React from "react";
import {
  Activity,
  Bot,
  CloudFog,
  Compass,
  CreditCard,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/shared/section-header";
import { DASHBOARD_PREVIEW_DATA } from "@/data/demo/dashboard";
import { cn, formatINR } from "@/lib/utils";

const COPILOT_TRANSLATIONS: Record<
  string,
  { question: string; reply: string }
> = {
  English: {
    question:
      "If my morning train from Pune gets delayed by 45 minutes in Lonavala fog, do I lose my Delhi train?",
    reply:
      "With a 45-minute delay, you would reach Mumbai Central at 10:15 AM and miss the 20-minute transfer for your 10:30 AM train by 5 minutes. Instead, get off early at Kalyan at 09:27 AM and take a ₹640 connecting cab to Vasai Road to catch the same Delhi train at 11:20 AM.",
  },
  हिन्दी: {
    question:
      "यदि पुणे से मेरी सुबह की ट्रेन लोनावाला कोहरे में 45 मिनट लेट हो जाती है, तो क्या मेरी दिल्ली ट्रेन छूट जाएगी?",
    reply:
      "45 मिनट की देरी से मुंबई सेंट्रल पर 5 मिनट की कमी होगी (आगमन 10:15 AM बनाम 10:30 AM प्रस्थान)। आप कल्याण जंक्शन पर 09:27 AM पर उतरकर ₹640 कैब द्वारा वसई रोड से 11:20 AM पर वही दिल्ली ट्रेन पकड़ सकते हैं।",
  },
  मराठी: {
    question:
      "पुण्याहून सुटणारी माझी सकाळची ट्रेन लोणावळा धुक्यामुळे ४५ मिनिटे उशिरा धावली तर दिल्लीची ट्रेन चुकेल का?",
    reply:
      "४५ मिनिटांच्या उशिरामुळे मुंबई सेंट्रलवर ५ मिनिटे कमी पडतील (आगमन १०:१५ AM विरुद्ध १०:३० AM प्रस्थान). तुम्ही कल्याण जंक्शनला ०९:२७ AM वाजता उतरून ₹६४० कॅबने वसई रोडवरून ११:२० AM ला तीच दिल्ली ट्रेन पकडू शकता.",
  },
};

export function DashboardPreviewSection() {
  const [selectedLang, setSelectedLang] = React.useState<string>("English");
  const activeConvo =
    COPILOT_TRANSLATIONS[selectedLang] ?? COPILOT_TRANSLATIONS.English!;

  return (
    <section
      id="dashboard-preview"
      className="py-16 sm:py-24 border-b border-slate-200/80 bg-white"
    >
      <div className="container space-y-10">
        <SectionHeader
          eyebrow="Traveller Dashboard Preview"
          title="Your whole trip—timelines, weather, budget, and backups—in one calm view."
          description="Track upcoming transfers, corridor fog conditions, total trip expenses in rupees, and helpful travel guidance in English, Hindi, or Marathi."
          demoNotice="Sample Traveller View"
        />

        {/* Realistic Application Shell */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-brand-ice shadow-elevated">
          {/* App Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-brand-midnight px-5 py-3.5 text-white">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-600" />
                <span className="h-2.5 w-2.5 rounded-full bg-slate-600" />
                <span className="h-2.5 w-2.5 rounded-full bg-brand-teal" />
              </div>
              <span className="text-xs font-medium text-slate-300">
                {DASHBOARD_PREVIEW_DATA.workspaceLabel}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-md bg-white/10 px-2.5 py-1 font-mono text-[11px] text-[#5CE6DA]">
                {DASHBOARD_PREVIEW_DATA.upcomingJourney.id}
              </span>
              <Badge variant="safe">
                {DASHBOARD_PREVIEW_DATA.upcomingJourney.statusBadge}
              </Badge>
            </div>
          </div>

          {/* Dashboard Body Grid */}
          <div className="grid grid-cols-1 gap-5 p-5 sm:p-6 lg:grid-cols-12">
            {/* Column 1: Upcoming Journey + Active Timeline */}
            <div className="lg:col-span-5 space-y-5">
              {/* Upcoming Journey Summary */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-subtle space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-brand-royal">
                      <Compass className="h-3.5 w-3.5" />
                      Upcoming Connected Journey
                    </span>
                    <h3 className="mt-1 text-base font-semibold text-brand-midnight">
                      {DASHBOARD_PREVIEW_DATA.upcomingJourney.title}
                    </h3>
                  </div>
                  <span className="rounded-lg bg-brand-ice px-2.5 py-1 font-mono text-xs font-bold text-brand-midnight tabular-nums">
                    {DASHBOARD_PREVIEW_DATA.upcomingJourney.resilienceScore}/100
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-xs tabular-nums">
                  <div>
                    <span className="block text-[10px] text-brand-slate">Date</span>
                    <span className="font-semibold text-brand-ink">
                      {DASHBOARD_PREVIEW_DATA.upcomingJourney.dateLabel}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-brand-slate">Depart</span>
                    <span className="font-semibold text-brand-ink">
                      {DASHBOARD_PREVIEW_DATA.upcomingJourney.departureLabel}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-brand-slate">Arrive</span>
                    <span className="font-semibold text-brand-ink">
                      {DASHBOARD_PREVIEW_DATA.upcomingJourney.arrivalLabel}
                    </span>
                  </div>
                </div>
              </div>

              {/* Active Journey Timeline */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-subtle space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-brand-midnight">
                    Active Journey Timeline
                  </span>
                  <span className="text-[11px] text-brand-slate">IST</span>
                </div>

                <div className="space-y-3">
                  {DASHBOARD_PREVIEW_DATA.activeTimeline.map((item) => (
                    <div
                      key={item.title}
                      className="flex items-start gap-3 rounded-lg border border-slate-100 bg-brand-ice/60 p-3"
                    >
                      <span className="font-mono text-xs font-semibold text-brand-royal shrink-0 tabular-nums">
                        {item.time}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-brand-midnight">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-brand-slate">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Column 2: Connection Risk, Weather & Expenses */}
            <div className="lg:col-span-4 space-y-5">
              {/* Connection Risk & Recommended Alternatives */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-subtle space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-midnight">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Connection Risk & Standby
                  </span>
                  <Badge variant="safe">+40m Net Buffer</Badge>
                </div>

                <div className="space-y-2">
                  {DASHBOARD_PREVIEW_DATA.standbyAlternatives.map((alt) => (
                    <div
                      key={alt.title}
                      className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-brand-ice/70 px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-brand-midnight">
                          {alt.title}
                        </p>
                        <p className="text-[11px] text-brand-slate">
                          {alt.trigger}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-brand-midnight tabular-nums">
                        +{formatINR(alt.deltaCostINR)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Corridor Weather Snapshot */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-subtle space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-midnight">
                    <CloudFog className="h-4 w-4 text-brand-royal" />
                    Corridor Weather Conditions
                  </span>
                  <Badge variant="demo">Demo Weather</Badge>
                </div>
                <div className="space-y-1 text-xs">
                  <p className="font-medium text-brand-ink">
                    Pune–Mumbai: {DASHBOARD_PREVIEW_DATA.weatherSnapshot.puneMumbaiStatus}
                  </p>
                  <p className="font-medium text-amber-800">
                    Delhi Approach: {DASHBOARD_PREVIEW_DATA.weatherSnapshot.delhiApproachStatus}
                  </p>
                </div>
                <p className="text-[11px] leading-relaxed text-brand-slate">
                  {DASHBOARD_PREVIEW_DATA.weatherSnapshot.advisory}
                </p>
              </div>

              {/* Expense Summary */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-subtle space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-midnight">
                    <CreditCard className="h-4 w-4 text-brand-tealAccessible" />
                    Travel Expense Summary
                  </span>
                  <span className="text-sm font-bold text-brand-midnight tabular-nums">
                    {formatINR(DASHBOARD_PREVIEW_DATA.expenses.plannedTotalINR)}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {DASHBOARD_PREVIEW_DATA.expenses.categories.map((cat) => (
                    <div
                      key={cat.label}
                      className="flex items-center justify-between text-xs tabular-nums"
                    >
                      <span className="text-brand-slate">{cat.label}</span>
                      <span className="font-medium text-brand-ink">
                        {formatINR(cat.amountINR)} ({cat.sharePercent}%)
                      </span>
                    </div>
                  ))}
                </div>

                <p className="border-t border-slate-100 pt-2 text-[11px] text-brand-slate">
                  {DASHBOARD_PREVIEW_DATA.expenses.tdrNote}
                </p>
              </div>
            </div>

            {/* Column 3: Multilingual AI Assistant Preview */}
            <div className="lg:col-span-3 flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-subtle space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-midnight">
                    <Bot className="h-4 w-4 text-brand-royal" />
                    AI Copilot Preview
                  </span>
                  <Badge variant="demo">Scripted</Badge>
                </div>

                {/* Language Selector */}
                <div className="flex items-center gap-1 rounded-lg bg-brand-ice p-1">
                  {DASHBOARD_PREVIEW_DATA.copilotPreview.supportedLocales.map(
                    (locale) => (
                      <button
                        key={locale}
                        type="button"
                        onClick={() => setSelectedLang(locale)}
                        className={cn(
                          "flex-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors",
                          selectedLang === locale
                            ? "bg-brand-midnight text-white"
                            : "text-brand-slate hover:text-brand-ink"
                        )}
                      >
                        {locale}
                      </button>
                    )
                  )}
                </div>

                {/* Conversation Bubbles */}
                <div className="space-y-2.5 pt-1">
                  <div className="rounded-xl rounded-tr-sm bg-brand-ice p-3 text-xs leading-relaxed text-brand-ink">
                    {activeConvo.question}
                  </div>
                  <div className="rounded-xl rounded-tl-sm border border-brand-tealAccessible/25 bg-[#F2FCFA] p-3 text-xs leading-relaxed text-brand-midnight">
                    {activeConvo.reply}
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3 flex items-center gap-1.5 text-[11px] text-brand-slate">
                <Activity className="h-3.5 w-3.5 text-brand-tealAccessible shrink-0" />
                <span>Sample preview • Live multilingual assistant coming soon</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
