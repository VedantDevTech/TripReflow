import * as React from "react";
import { SectionHeader } from "@/components/shared/section-header";
import {
  SIGNATURE_FEATURES,
  type SignatureFeatureItem,
} from "@/data/demo/content";
import { cn } from "@/lib/utils";

function FeatureCustomIcon({
  iconKey,
  inverted = false,
}: {
  iconKey: SignatureFeatureItem["iconKey"];
  inverted?: boolean;
}) {
  const primaryStroke = inverted ? "#5CE6DA" : "#2563EB";
  const secondaryStroke = inverted ? "#FFFFFF" : "#081B33";

  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="h-6 w-6 shrink-0"
    >
      {iconKey === "connection_risk" && (
        <>
          <circle cx="7" cy="14" r="3" stroke={secondaryStroke} strokeWidth="2" />
          <circle cx="21" cy="14" r="3" stroke={primaryStroke} strokeWidth="2" />
          <path
            d="M10 14H18"
            stroke={primaryStroke}
            strokeWidth="2"
            strokeDasharray="2.5 2.5"
          />
          <path
            d="M14 7V11M14 17V21"
            stroke={secondaryStroke}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      )}
      {iconKey === "journey_recovery" && (
        <>
          <path
            d="M5 18H11C13.5 18 14.5 10 18 10H23"
            stroke={primaryStroke}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M19.5 6.5L23 10L19.5 13.5"
            stroke={primaryStroke}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="13.5" cy="18" r="2" fill={secondaryStroke} />
        </>
      )}
      {iconKey === "decision_window" && (
        <>
          <circle cx="14" cy="14" r="9.5" stroke={secondaryStroke} strokeWidth="2" />
          <path
            d="M14 9V14L17.5 16.5"
            stroke={primaryStroke}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </>
      )}
      {iconKey === "multihop_discovery" && (
        <>
          <circle cx="6" cy="19" r="2.5" fill={secondaryStroke} />
          <circle cx="14" cy="9" r="2.5" fill={primaryStroke} />
          <circle cx="22" cy="19" r="2.5" fill={primaryStroke} />
          <path
            d="M8 17L12.5 11M15.5 11L20 17"
            stroke={primaryStroke}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )}
      {iconKey === "rest_optimization" && (
        <>
          <path
            d="M18.5 17.5A6.5 6.5 0 0 1 10.5 9.5a6.5 6.5 0 1 0 8 8Z"
            stroke={primaryStroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M19 7H23L19 11H23"
            stroke={secondaryStroke}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {iconKey === "door_to_door_cost" && (
        <>
          <rect
            x="4.5"
            y="7.5"
            width="19"
            height="13"
            rx="3"
            stroke={secondaryStroke}
            strokeWidth="2"
          />
          <path
            d="M11 11.5H16.5M11 14H15.5M13 11.5C14.8 11.5 14.8 15 12.5 15L15.8 18"
            stroke={primaryStroke}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {iconKey === "weather_fog" && (
        <>
          <path
            d="M6 12H22M4 16H20M8 20H24"
            stroke={primaryStroke}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M9 8.5C10.2 6.8 12.2 6 14.5 6C17.5 6 19.8 7.6 20.5 9.5"
            stroke={secondaryStroke}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      )}
      {iconKey === "data_confidence" && (
        <>
          <rect x="6" y="16" width="3" height="6" rx="1" fill={secondaryStroke} />
          <rect x="12.5" y="12" width="3" height="10" rx="1" fill={primaryStroke} />
          <rect x="19" y="7" width="3" height="15" rx="1" fill={primaryStroke} />
        </>
      )}
      {iconKey === "intermediate_switch" && (
        <>
          <path
            d="M5 19H23"
            stroke={secondaryStroke}
            strokeWidth="1.8"
            strokeDasharray="3 3"
          />
          <path
            d="M5 19H12L17 9H23"
            stroke={primaryStroke}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="19" r="2.5" fill={primaryStroke} />
        </>
      )}
    </svg>
  );
}

export function SignatureFeaturesSection() {
  const heroPair = SIGNATURE_FEATURES.slice(0, 2);
  const middleTrio = SIGNATURE_FEATURES.slice(2, 5);
  const bottomQuartet = SIGNATURE_FEATURES.slice(5, 9);

  return (
    <section
      id="features"
      className="py-16 sm:py-24 border-b border-slate-200/80 bg-white"
    >
      <div className="container space-y-12">
        <SectionHeader
          eyebrow="Platform Capabilities"
          title="Built for the moments when schedules shift."
          description="Nine interconnected intelligence layers designed to make complex multi-leg journeys clear, resilient, and practical."
        />

        {/* Row 1: Editorial Split Bento Highlights (2 Prominent Cards) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {heroPair.map((feat, idx) => {
            const isNavyCard = idx === 0;
            return (
              <div
                key={feat.id}
                className={cn(
                  "lg:col-span-6 rounded-2xl border p-6 sm:p-8 flex flex-col justify-between gap-6",
                  isNavyCard
                    ? "border-brand-midnight bg-brand-midnight text-white shadow-card"
                    : "border-slate-200 bg-brand-ice text-brand-ink shadow-subtle"
                )}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div
                      className={cn(
                        "flex h-11 w-11 items-center justify-center rounded-xl border",
                        isNavyCard
                          ? "border-white/15 bg-white/10"
                          : "border-slate-200 bg-white shadow-subtle"
                      )}
                    >
                      <FeatureCustomIcon
                        iconKey={feat.iconKey}
                        inverted={isNavyCard}
                      />
                    </div>
                    <span
                      className={cn(
                        "text-xs font-semibold uppercase tracking-wider",
                        isNavyCard
                          ? "text-[#5CE6DA]"
                          : "text-brand-tealAccessible"
                      )}
                    >
                      {feat.category}
                    </span>
                  </div>

                  <h3
                    className={cn(
                      "text-xl font-semibold sm:text-2xl",
                      isNavyCard ? "text-white" : "text-brand-midnight"
                    )}
                  >
                    {feat.title}
                  </h3>
                  <p
                    className={cn(
                      "text-sm leading-relaxed sm:text-base",
                      isNavyCard ? "text-slate-300" : "text-brand-slate"
                    )}
                  >
                    {feat.description}
                  </p>
                </div>

                <div
                  className={cn(
                    "flex items-center justify-between border-t pt-4 text-xs font-medium",
                    isNavyCard
                      ? "border-white/10 text-slate-300"
                      : "border-slate-200/90 text-brand-midnight"
                  )}
                >
                  <span>{feat.highlightDetail}</span>
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      isNavyCard ? "bg-brand-teal" : "bg-brand-royal"
                    )}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Row 2: Balanced 3-Column Architectural Cards */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {middleTrio.map((feat) => (
            <div
              key={feat.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle transition-colors hover:border-brand-royal/35"
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-brand-ice">
                    <FeatureCustomIcon iconKey={feat.iconKey} />
                  </div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-royal">
                    {feat.category}
                  </span>
                </div>
                <h3 className="text-lg font-semibold text-brand-midnight">
                  {feat.title}
                </h3>
                <p className="text-sm leading-relaxed text-brand-slate">
                  {feat.description}
                </p>
              </div>

              <p className="mt-5 border-t border-slate-100 pt-3 text-xs font-semibold text-brand-tealAccessible">
                {feat.highlightDetail}
              </p>
            </div>
          ))}
        </div>

        {/* Row 3: Compact 4-Column Operational Strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {bottomQuartet.map((feat) => (
            <div
              key={feat.id}
              className="rounded-xl border border-slate-200/90 bg-brand-ice/60 p-5 space-y-3"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white">
                  <FeatureCustomIcon iconKey={feat.iconKey} />
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-slate">
                  {feat.category}
                </span>
              </div>
              <h3 className="text-base font-semibold text-brand-midnight">
                {feat.title}
              </h3>
              <p className="text-xs leading-relaxed text-brand-slate">
                {feat.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
