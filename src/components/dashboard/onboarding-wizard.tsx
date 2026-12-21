"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  Compass,
  Info,
  Loader2,
  SlidersHorizontal,
  TrainFront,
  UserRound,
} from "lucide-react";
import { TripReflowLogo } from "@/components/branding/tripreflow-logo";
import { useTheme } from "@/components/shared/theme-provider";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_TRAVEL_PREFERENCES,
  JOURNEY_PRIORITY_OPTIONS,
  LANGUAGE_OPTIONS,
  LUGGAGE_OPTIONS,
  ONBOARDING_MODE_OPTIONS,
  TIMEZONE_OPTIONS,
  WALKING_PACE_OPTIONS,
} from "@/config/preferences-options";
import type {
  JourneyPriorityOption,
  LuggagePreference,
  SupportedLanguageCode,
  WalkingPacePreference,
} from "@/types/account";
import type { TransportMode } from "@/types/journey";
import { cn } from "@/lib/utils";

interface OnboardingWizardProps {
  initialName: string;
  initialEmail: string;
  initialHomeCity?: string;
  dynamoConfigured: boolean;
}

const STEPS = [
  { id: 1, title: "Personal info", icon: UserRound },
  { id: 2, title: "Transport modes", icon: TrainFront },
  { id: 3, title: "Journey priorities", icon: Compass },
  { id: 4, title: "Comfort & alerts", icon: SlidersHorizontal },
] as const;

export function OnboardingWizard({
  initialName,
  initialEmail,
  initialHomeCity = "Pune",
  dynamoConfigured,
}: OnboardingWizardProps) {
  const router = useRouter();
  const { theme } = useTheme();

  const [step, setStep] = React.useState<1 | 2 | 3 | 4>(1);
  const [isSaving, setIsSaving] = React.useState(false);
  const [stepOneError, setStepOneError] = React.useState<string | null>(null);
  const [saveNotice, setSaveNotice] = React.useState<{
    tone: "error" | "info";
    message: string;
  } | null>(null);

  // Step 1
  const [preferredName, setPreferredName] = React.useState(
    initialName || "Traveller"
  );
  const [homeCity, setHomeCity] = React.useState(initialHomeCity);
  const [preferredLanguage, setPreferredLanguage] =
    React.useState<SupportedLanguageCode>("en-IN");
  const [timeZone, setTimeZone] = React.useState("Asia/Kolkata");

  // Step 2
  const [selectedModes, setSelectedModes] = React.useState<TransportMode[]>(
    DEFAULT_TRAVEL_PREFERENCES.preferredModes
  );

  // Step 3
  const [primaryPriority, setPrimaryPriority] =
    React.useState<JourneyPriorityOption>(
      DEFAULT_TRAVEL_PREFERENCES.primaryPriority
    );

  // Step 4
  const [transferBuffer, setTransferBuffer] = React.useState<number>(
    DEFAULT_TRAVEL_PREFERENCES.preferredTransferBufferMinutes
  );
  const [walkingPace, setWalkingPace] =
    React.useState<WalkingPacePreference>("standard");
  const [luggagePreference, setLuggagePreference] =
    React.useState<LuggagePreference>("cabin_light");
  const [accessibility, setAccessibility] = React.useState(
    DEFAULT_TRAVEL_PREFERENCES.accessibility
  );
  const [notifications, setNotifications] = React.useState(
    DEFAULT_TRAVEL_PREFERENCES.notifications
  );

  const isModeGroupSelected = (mappedModes: TransportMode[]) =>
    mappedModes.every((m) => selectedModes.includes(m));

  const toggleModeGroup = (mappedModes: TransportMode[]) => {
    setSelectedModes((prev) => {
      const allPresent = mappedModes.every((m) => prev.includes(m));
      if (allPresent) {
        const next = prev.filter((m) => !mappedModes.includes(m));
        return next.length > 0 ? next : prev;
      }
      const merged = new Set([...prev, ...mappedModes]);
      return Array.from(merged);
    });
  };

  const handleNextFromStep1 = () => {
    if (preferredName.trim().length < 1) {
      setStepOneError("Please enter what we should call you.");
      return;
    }
    if (homeCity.trim().length < 2) {
      setStepOneError("Please enter your home city (for example, Pune or Mumbai).");
      return;
    }
    setStepOneError(null);
    setStep(2);
  };

  const finishOnboarding = async () => {
    setIsSaving(true);
    setSaveNotice(null);

    try {
      const csrfRes = await fetch("/api/auth/csrf", { cache: "no-store" });
      const csrfJson = (await csrfRes.json()) as { csrfToken?: string };
      const csrfToken = csrfJson.csrfToken ?? "";

      const profileRes = await fetch("/api/account/profile", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify({
          preferredName: preferredName.trim(),
          fullName: initialName || preferredName.trim(),
          homeCity: homeCity.trim(),
          preferredLanguage,
          timeZone,
          theme,
          onboardingCompleted: true,
        }),
      });

      if (!profileRes.ok) {
        const errData = (await profileRes.json()) as {
          code?: string;
          message?: string;
        };
        if (errData.code === "DATABASE_NOT_CONFIGURED") {
          setSaveNotice({
            tone: "info",
            message:
              errData.message ??
              "Amazon DynamoDB is not configured yet—real user data is never saved to demo storage. You can proceed straight to your dashboard.",
          });
          setIsSaving(false);
          return;
        }
        setSaveNotice({
          tone: "error",
          message: errData.message ?? "Could not save onboarding profile.",
        });
        setIsSaving(false);
        return;
      }

      const prefsRes = await fetch("/api/account/preferences", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify({
          preferredModes: selectedModes,
          primaryPriority,
          preferredTransferBufferMinutes: transferBuffer,
          walkingPace,
          luggagePreference,
          accessibility,
          notifications,
          privacy: DEFAULT_TRAVEL_PREFERENCES.privacy,
        }),
      });

      if (!prefsRes.ok) {
        const errData = (await prefsRes.json()) as { message?: string };
        setSaveNotice({
          tone: "error",
          message:
            errData.message ?? "Could not save travel preferences right now.",
        });
        setIsSaving(false);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setSaveNotice({
        tone: "error",
        message: "Network error while saving your preferences.",
      });
      setIsSaving(false);
    }
  };

  const handleSkipOnboarding = async () => {
    setIsSaving(true);
    try {
      const csrfRes = await fetch("/api/auth/csrf", { cache: "no-store" });
      const csrfJson = (await csrfRes.json()) as { csrfToken?: string };
      const csrfToken = csrfJson.csrfToken ?? "";

      await fetch("/api/account/profile", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify({
          preferredName: preferredName.trim() || initialName || "Traveller",
          fullName: initialName || preferredName.trim() || "Traveller",
          homeCity: homeCity.trim().length >= 2 ? homeCity.trim() : "Pune",
          preferredLanguage,
          timeZone,
          theme,
          onboardingCompleted: true,
        }),
      });
    } catch {
      // Proceed to dashboard regardless so skip never traps the user
    } finally {
      router.push("/dashboard");
      router.refresh();
    }
  };

  return (
    <div className="min-h-screen bg-secondary/40 text-foreground flex flex-col">
      {/* Header */}
      <header className="border-b border-border bg-card/90 backdrop-blur">
        <div className="container mx-auto flex h-16 items-center justify-between gap-4">
          <Link href="/dashboard" className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <TripReflowLogo size="sm" />
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-muted-foreground">
              Signed in as <strong className="text-foreground">{initialEmail}</strong>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isSaving}
              onClick={handleSkipOnboarding}
            >
              Skip setup for now
            </Button>
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1 container mx-auto py-8 sm:py-12 max-w-3xl">
        {/* Step Progress Indicator */}
        <nav aria-label="Onboarding steps" className="mb-8">
          <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {STEPS.map((item) => {
              const Icon = item.icon;
              const isActive = step === item.id;
              const isDone = step > item.id;
              return (
                <li
                  key={item.id}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium transition-colors",
                    isActive
                      ? "border-primary bg-primary/10 text-foreground"
                      : isDone
                        ? "border-emerald-500/30 bg-emerald-500/10 text-foreground"
                        : "border-border bg-card text-muted-foreground"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : isDone
                          ? "bg-emerald-600 text-white"
                          : "bg-secondary text-muted-foreground"
                    )}
                  >
                    {isDone ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                  </span>
                  <span className="truncate">{item.title}</span>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-card space-y-6">
          {!dynamoConfigured && (
            <div className="flex items-start gap-2.5 rounded-xl border border-border bg-secondary/60 p-3.5 text-xs text-muted-foreground">
              <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <span>
                Temporary session mode: your onboarding preferences will apply for this browser session. Permanent cross-device cloud storage activates once <code className="font-mono text-foreground">DYNAMODB_MAIN_TABLE</code> is configured.
              </span>
            </div>
          )}

          {/* STEP 1 */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Step 1 of 4
                </p>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                  Welcome to TripReflow — let&apos;s tailor your trips
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Tell us your home city and language so transfer alerts and local departures match how you travel.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="onboard-preferred-name"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Preferred name
                  </label>
                  <input
                    id="onboard-preferred-name"
                    type="text"
                    value={preferredName}
                    onChange={(e) => setPreferredName(e.target.value)}
                    placeholder="e.g. Aarav"
                    className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div>
                  <label
                    htmlFor="onboard-home-city"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Home city
                  </label>
                  <input
                    id="onboard-home-city"
                    type="text"
                    value={homeCity}
                    onChange={(e) => setHomeCity(e.target.value)}
                    placeholder="e.g. Pune, Mumbai, Delhi"
                    className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div>
                  <label
                    htmlFor="onboard-language"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Preferred language
                  </label>
                  <select
                    id="onboard-language"
                    value={preferredLanguage}
                    onChange={(e) =>
                      setPreferredLanguage(e.target.value as SupportedLanguageCode)
                    }
                    className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  >
                    {LANGUAGE_OPTIONS.map((lang) => (
                      <option key={lang.value} value={lang.value}>
                        {lang.label} ({lang.nativeLabel})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="onboard-timezone"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Time zone
                  </label>
                  <select
                    id="onboard-timezone"
                    value={timeZone}
                    onChange={(e) => setTimeZone(e.target.value)}
                    className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  >
                    {TIMEZONE_OPTIONS.map((tz) => (
                      <option key={tz.value} value={tz.value}>
                        {tz.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {stepOneError && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {stepOneError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button type="button" onClick={handleNextFromStep1}>
                  Continue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Step 2 of 4 (Optional)
                </p>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight">
                  Which transport modes do you prefer?
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Select every mode you&apos;re comfortable combining on connected trips and backup routes.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {ONBOARDING_MODE_OPTIONS.map((opt) => {
                  const active = isModeGroupSelected(opt.mappedModes);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleModeGroup(opt.mappedModes)}
                      aria-pressed={active}
                      className={cn(
                        "flex flex-col items-start rounded-xl border p-3.5 text-left transition-all",
                        active
                          ? "border-primary bg-primary/10 shadow-subtle"
                          : "border-border bg-background hover:bg-secondary/60"
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{opt.label}</span>
                        <span
                          className={cn(
                            "flex h-5 w-5 items-center justify-center rounded-full border text-xs",
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border"
                          )}
                        >
                          {active && <Check className="h-3 w-3" />}
                        </span>
                      </div>
                      <span className="mt-1 text-xs text-muted-foreground leading-relaxed">
                        {opt.description}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(1)}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <div className="flex items-center gap-2.5">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setStep(3)}
                  >
                    Skip step
                  </Button>
                  <Button type="button" onClick={() => setStep(3)}>
                    Continue
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Step 3 of 4 (Optional)
                </p>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight">
                  What matters most when TripReflow ranks routes?
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  You can always switch this priority on individual searches later.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {JOURNEY_PRIORITY_OPTIONS.map((item) => {
                  const selected = primaryPriority === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setPrimaryPriority(item.value)}
                      aria-pressed={selected}
                      className={cn(
                        "flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-all",
                        selected
                          ? "border-primary bg-primary/10 shadow-subtle"
                          : "border-border bg-background hover:bg-secondary/60"
                      )}
                    >
                      <div>
                        <p className="text-sm font-semibold">{item.label}</p>
                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                          selected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border"
                        )}
                      >
                        {selected && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(2)}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <div className="flex items-center gap-2.5">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setStep(4)}
                  >
                    Skip step
                  </Button>
                  <Button type="button" onClick={() => setStep(4)}>
                    Continue
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4 */}
          {step === 4 && (
            <div className="space-y-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Step 4 of 4 (Optional)
                </p>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight">
                  Personal transfer &amp; alert preferences
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Set how much breathing room you prefer between connections and when we should notify you.
                </p>
              </div>

              {/* Transfer Buffer */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="onboard-buffer"
                    className="text-xs font-semibold"
                  >
                    Preferred station transfer buffer
                  </label>
                  <span className="rounded-lg bg-primary/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-primary tabular-nums">
                    {transferBuffer} min
                  </span>
                </div>
                <input
                  id="onboard-buffer"
                  type="range"
                  min={10}
                  max={60}
                  step={5}
                  value={transferBuffer}
                  onChange={(e) => setTransferBuffer(Number(e.target.value))}
                  className="w-full accent-brand-royal"
                />
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>10m (Quick switch)</span>
                  <span>25m (Balanced)</span>
                  <span>60m (Extra relaxed)</span>
                </div>
              </div>

              {/* Walking & Luggage */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold mb-2">
                    Walking pace at stations
                  </label>
                  <div className="space-y-2">
                    {WALKING_PACE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setWalkingPace(opt.value)}
                        className={cn(
                          "w-full rounded-xl border p-3 text-left transition-colors",
                          walkingPace === opt.value
                            ? "border-primary bg-primary/10"
                            : "border-border bg-background hover:bg-secondary/60"
                        )}
                      >
                        <p className="text-xs font-semibold">{opt.label}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {opt.detail}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-2">
                    Typical luggage
                  </label>
                  <div className="space-y-2">
                    {LUGGAGE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setLuggagePreference(opt.value)}
                        className={cn(
                          "w-full rounded-xl border p-3 text-left transition-colors",
                          luggagePreference === opt.value
                            ? "border-primary bg-primary/10"
                            : "border-border bg-background hover:bg-secondary/60"
                        )}
                      >
                        <p className="text-xs font-semibold">{opt.label}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {opt.detail}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Optional Accessibility */}
              <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-2.5">
                <p className="text-xs font-semibold">
                  Optional accessibility preferences
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                  {(
                    [
                      ["stepFreeAccess", "Prefer step-free station access"],
                      ["elevatorRequired", "Require lift / escalator transfers"],
                      ["minimalPlatformChanges", "Minimize foot-overbridge changes"],
                      ["wheelchairAssistance", "Wheelchair boarding assistance"],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="inline-flex items-center gap-2 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={accessibility[key]}
                        onChange={(e) =>
                          setAccessibility((prev) => ({
                            ...prev,
                            [key]: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-input text-primary"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Notifications */}
              <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Bell className="h-3.5 w-3.5 text-primary" />
                  <span>Smart travel alerts</span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                  {(
                    [
                      ["disruptionAlerts", "Connection risk & delay warnings"],
                      ["decisionWindowReminders", "Last safe decision reminders"],
                      ["weatherAdvisories", "Winter fog & weather alerts"],
                      ["quietHoursDuringSleep", "Respect quiet hours while sleeping"],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="inline-flex items-center gap-2 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={notifications[key]}
                        onChange={(e) =>
                          setNotifications((prev) => ({
                            ...prev,
                            [key]: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-input text-primary"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {saveNotice && (
                <div
                  role={saveNotice.tone === "error" ? "alert" : "status"}
                  className={cn(
                    "rounded-xl border p-3.5 text-xs leading-relaxed space-y-2",
                    saveNotice.tone === "error"
                      ? "border-destructive/30 bg-destructive/10 text-destructive"
                      : "border-border bg-secondary text-foreground"
                  )}
                >
                  <p>{saveNotice.message}</p>
                  {saveNotice.tone === "info" && (
                    <Button size="sm" asChild>
                      <Link href="/dashboard">Continue to Dashboard</Link>
                    </Button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(3)}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <div className="flex items-center gap-2.5">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={isSaving}
                    onClick={handleSkipOnboarding}
                  >
                    Skip &amp; open dashboard
                  </Button>
                  <Button
                    type="button"
                    disabled={isSaving}
                    onClick={finishOnboarding}
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving preferences...
                      </>
                    ) : (
                      "Save & Open Dashboard"
                    )}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
