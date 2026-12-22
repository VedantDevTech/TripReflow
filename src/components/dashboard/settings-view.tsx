"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Check,
  CheckCircle2,
  Globe,
  Info,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  Moon,
  Palette,
  Shield,
  SlidersHorizontal,
  Sun,
  UserRound,
} from "lucide-react";
import { EmergencyContactsPanel } from "@/components/dashboard/emergency-contacts-panel";
import { useTheme } from "@/components/shared/theme-provider";
import { Button } from "@/components/ui/button";
import {
  JOURNEY_PRIORITY_OPTIONS,
  LANGUAGE_OPTIONS,
  LUGGAGE_OPTIONS,
  ONBOARDING_MODE_OPTIONS,
  THEME_OPTIONS,
  TIMEZONE_OPTIONS,
  WALKING_PACE_OPTIONS,
} from "@/config/preferences-options";
import type {
  JourneyPriorityOption,
  LuggagePreference,
  SupportedLanguageCode,
  ThemePreference,
  TravelClassPreference,
  TravelPreferencesRecord,
  UserProfileRecord,
  WalkingPacePreference,
} from "@/types/account";
import type { TransportMode } from "@/types/journey";
import { cn } from "@/lib/utils";

interface SettingsViewProps {
  isGuestMode?: boolean;
  dynamoConfigured?: boolean;
  initialProfile: UserProfileRecord;
  initialPreferences: TravelPreferencesRecord;
  onGuestUpdateProfile?: (next: UserProfileRecord) => void;
  onGuestUpdatePreferences?: (next: TravelPreferencesRecord) => void;
}

export function SettingsView({
  isGuestMode = false,
  dynamoConfigured = false,
  initialProfile,
  initialPreferences,
  onGuestUpdateProfile,
  onGuestUpdatePreferences,
}: SettingsViewProps) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  const [preferredName, setPreferredName] = React.useState(
    initialProfile.preferredName
  );
  const [fullName, setFullName] = React.useState(initialProfile.fullName);
  const [homeCity, setHomeCity] = React.useState(
    initialProfile.homeCity || ""
  );
  const [preferredLanguage, setPreferredLanguage] =
    React.useState<SupportedLanguageCode>(initialProfile.preferredLanguage);
  const [timeZone, setTimeZone] = React.useState(initialProfile.timeZone);

  const [preferredModes, setPreferredModes] = React.useState<TransportMode[]>(
    initialPreferences.preferredModes
  );
  const [primaryPriority, setPrimaryPriority] =
    React.useState<JourneyPriorityOption>(initialPreferences.primaryPriority);
  const [transferBuffer, setTransferBuffer] = React.useState<number>(
    initialPreferences.preferredTransferBufferMinutes
  );
  const [walkingPace, setWalkingPace] = React.useState<WalkingPacePreference>(
    initialPreferences.walkingPace
  );
  const [luggagePreference, setLuggagePreference] =
    React.useState<LuggagePreference>(initialPreferences.luggagePreference);
  const [defaultTravelClass, setDefaultTravelClass] =
    React.useState<TravelClassPreference>(
      initialPreferences.defaultTravelClass ?? "ac_3tier"
    );
  const [defaultBudgetINR, setDefaultBudgetINR] = React.useState<string>(
    initialPreferences.defaultBudgetINR !== undefined
      ? String(initialPreferences.defaultBudgetINR)
      : ""
  );
  const [accessibility, setAccessibility] = React.useState(
    initialPreferences.accessibility
  );
  const [notifications, setNotifications] = React.useState(
    initialPreferences.notifications
  );
  const [privacy, setPrivacy] = React.useState(initialPreferences.privacy);

  const [isSaving, setIsSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: "success" | "info" | "error";
    text: string;
  } | null>(null);

  const toggleModeGroup = (mappedModes: TransportMode[]) => {
    setPreferredModes((prev) => {
      const allPresent = mappedModes.every((m) => prev.includes(m));
      if (allPresent) {
        const next = prev.filter((m) => !mappedModes.includes(m));
        return next.length > 0 ? next : prev;
      }
      return Array.from(new Set([...prev, ...mappedModes]));
    });
  };

  const handleThemeSelect = (nextTheme: ThemePreference) => {
    setTheme(nextTheme);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (isGuestMode) {
      const nowISO = new Date().toISOString();
      onGuestUpdateProfile?.({
        ...initialProfile,
        preferredName: preferredName.trim() || "Guest Explorer",
        fullName: fullName.trim() || "Guest Traveller (Demo)",
        homeCity: homeCity.trim() || "Pune",
        preferredLanguage,
        timeZone,
        theme,
        updatedAtISO: nowISO,
      });
      onGuestUpdatePreferences?.({
        ...initialPreferences,
        preferredModes,
        primaryPriority,
        preferredTransferBufferMinutes: transferBuffer,
        walkingPace,
        luggagePreference,
        defaultTravelClass,
        defaultBudgetINR:
          defaultBudgetINR.trim() !== ""
            ? Math.max(0, Number(defaultBudgetINR) || 0)
            : undefined,
        accessibility,
        notifications,
        privacy,
        updatedAtISO: nowISO,
      });
      setFeedback({
        tone: "success",
        text: "Updated your isolated Guest Demo preferences and appearance.",
      });
      return;
    }

    setIsSaving(true);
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
          fullName: fullName.trim(),
          homeCity: homeCity.trim(),
          preferredLanguage,
          timeZone,
          theme,
          onboardingCompleted: true,
        }),
      });

      if (!profileRes.ok) {
        const err = (await profileRes.json()) as {
          code?: string;
          message?: string;
        };
        setFeedback({
          tone: err.code === "DATABASE_NOT_CONFIGURED" ? "info" : "error",
          text:
            err.message ??
            "Could not persist profile settings. Appearance changes are still saved locally.",
        });
        setIsSaving(false);
        return;
      }

      const profileData = (await profileRes.json()) as {
        persistedToDatabase?: boolean;
      };

      const prefsRes = await fetch("/api/account/preferences", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify({
          preferredModes,
          primaryPriority,
          preferredTransferBufferMinutes: transferBuffer,
          walkingPace,
          luggagePreference,
          defaultTravelClass,
          defaultBudgetINR:
            defaultBudgetINR.trim() !== ""
              ? Math.max(0, Number(defaultBudgetINR) || 0)
              : undefined,
          accessibility,
          notifications,
          privacy,
        }),
      });

      if (!prefsRes.ok) {
        const err = (await prefsRes.json()) as { message?: string };
        setFeedback({
          tone: "error",
          text: err.message ?? "Could not save travel preferences.",
        });
        setIsSaving(false);
        return;
      }

      if (profileData.persistedToDatabase === false) {
        setFeedback({
          tone: "info",
          text: "Saved for your current browser session only. Permanent cross-device storage activates once Amazon DynamoDB is configured.",
        });
      } else {
        setFeedback({
          tone: "success",
          text: "All profile, travel, notification, and privacy settings saved to your account.",
        });
      }
      router.refresh();
    } catch {
      setFeedback({
        tone: "error",
        text: "Network error while saving settings.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleGlobalLogout = async () => {
    if (isGuestMode) {
      router.push("/");
      return;
    }
    try {
      const csrfRes = await fetch("/api/auth/csrf", { cache: "no-store" });
      const csrfData = (await csrfRes.json()) as { csrfToken?: string };
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "x-csrf-token": csrfData.csrfToken ?? "" },
      });
    } finally {
      router.push("/login");
      router.refresh();
    }
  };

  return (
    <form onSubmit={handleSaveSettings} className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Settings &amp; Profile
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage your personal details, appearance, transfer buffers, alerts, and privacy controls.
          </p>
        </div>

        <Button type="submit" disabled={isSaving}>
          {isSaving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            "Save Changes"
          )}
        </Button>
      </div>

      {!isGuestMode && !dynamoConfigured && (
        <div className="flex items-start gap-2.5 rounded-xl border border-border bg-card p-3.5 text-xs text-muted-foreground">
          <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
          <span>
            Appearance (<code className="font-mono text-foreground">Light / Dark / System</code>) persists immediately on this device. Cloud persistence for profile &amp; travel preferences activates once <code className="font-mono text-foreground">DYNAMODB_MAIN_TABLE</code> is configured.
          </span>
        </div>
      )}

      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          className={cn(
            "flex items-center gap-2.5 rounded-xl border p-3.5 text-xs font-medium",
            feedback.tone === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-foreground"
              : feedback.tone === "error"
                ? "border-destructive/30 bg-destructive/10 text-destructive"
                : "border-border bg-card text-foreground"
          )}
        >
          {feedback.tone === "success" ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          ) : (
            <Info className="h-4 w-4 text-primary shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. APPEARANCE (LIGHT / DARK / SYSTEM) */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-4">
        <div className="flex items-center gap-2.5">
          <Palette className="h-4 w-4 text-primary" />
          <h2 className="text-base font-semibold">Appearance</h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {THEME_OPTIONS.map((opt) => {
            const selected = theme === opt.value;
            const ThemeIcon =
              opt.value === "dark"
                ? Moon
                : opt.value === "system"
                  ? Laptop
                  : Sun;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={selected}
                onClick={() => handleThemeSelect(opt.value)}
                className={cn(
                  "flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-all",
                  selected
                    ? "border-primary bg-primary/10 shadow-subtle"
                    : "border-border bg-background hover:bg-secondary/60"
                )}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <ThemeIcon className="h-4 w-4 text-primary" />
                    <span>{opt.label}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{opt.detail}</p>
                </div>
                {selected && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="h-3 w-3" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. PERSONAL INFORMATION & LANGUAGE */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-4">
        <div className="flex items-center gap-2.5">
          <UserRound className="h-4 w-4 text-primary" />
          <h2 className="text-base font-semibold">
            Personal Information &amp; Language
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="settings-preferred-name"
              className="block text-xs font-semibold mb-1.5"
            >
              Preferred name
            </label>
            <input
              id="settings-preferred-name"
              type="text"
              value={preferredName}
              onChange={(e) => setPreferredName(e.target.value)}
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <div>
            <label
              htmlFor="settings-full-name"
              className="block text-xs font-semibold mb-1.5"
            >
              Full name
            </label>
            <input
              id="settings-full-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <div>
            <label
              htmlFor="settings-email"
              className="block text-xs font-semibold mb-1.5"
            >
              Account email
            </label>
            <input
              id="settings-email"
              type="email"
              readOnly
              value={initialProfile.email}
              className="h-11 w-full rounded-xl border border-border bg-secondary/60 px-3.5 text-sm text-muted-foreground cursor-not-allowed"
            />
          </div>

          <div>
            <label
              htmlFor="settings-city"
              className="block text-xs font-semibold mb-1.5"
            >
              Home city
            </label>
            <input
              id="settings-city"
              type="text"
              value={homeCity}
              onChange={(e) => setHomeCity(e.target.value)}
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <div>
            <label
              htmlFor="settings-language"
              className="inline-flex items-center gap-1.5 text-xs font-semibold mb-1.5"
            >
              <Globe className="h-3.5 w-3.5 text-primary" />
              Language selection
            </label>
            <select
              id="settings-language"
              value={preferredLanguage}
              onChange={(e) =>
                setPreferredLanguage(e.target.value as SupportedLanguageCode)
              }
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {lang.label} — {lang.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="settings-timezone"
              className="block text-xs font-semibold mb-1.5"
            >
              Time zone
            </label>
            <select
              id="settings-timezone"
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
      </section>

      {/* 3. TRAVEL PREFERENCES */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-5">
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal className="h-4 w-4 text-primary" />
          <h2 className="text-base font-semibold">Travel Preferences</h2>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold">Preferred transport modes</p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {ONBOARDING_MODE_OPTIONS.map((opt) => {
              const active = opt.mappedModes.every((m) =>
                preferredModes.includes(m)
              );
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleModeGroup(opt.mappedModes)}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors",
                    active
                      ? "border-primary bg-primary/10 text-foreground font-semibold"
                      : "border-border bg-background text-muted-foreground hover:bg-secondary/60"
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                  {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="settings-priority"
              className="block text-xs font-semibold mb-1.5"
            >
              Default route priority
            </label>
            <select
              id="settings-priority"
              value={primaryPriority}
              onChange={(e) =>
                setPrimaryPriority(e.target.value as JourneyPriorityOption)
              }
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm"
            >
              {JOURNEY_PRIORITY_OPTIONS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="settings-pace"
              className="block text-xs font-semibold mb-1.5"
            >
              Station walking pace
            </label>
            <select
              id="settings-pace"
              value={walkingPace}
              onChange={(e) =>
                setWalkingPace(e.target.value as WalkingPacePreference)
              }
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm"
            >
              {WALKING_PACE_OPTIONS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="settings-luggage"
              className="block text-xs font-semibold mb-1.5"
            >
              Typical luggage
            </label>
            <select
              id="settings-luggage"
              value={luggagePreference}
              onChange={(e) =>
                setLuggagePreference(e.target.value as LuggagePreference)
              }
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm"
            >
              {LUGGAGE_OPTIONS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="settings-travel-class"
              className="block text-xs font-semibold mb-1.5"
            >
              Default travel class
            </label>
            <select
              id="settings-travel-class"
              value={defaultTravelClass}
              onChange={(e) =>
                setDefaultTravelClass(e.target.value as TravelClassPreference)
              }
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm"
            >
              <option value="general">General / Unreserved</option>
              <option value="sleeper">Sleeper (SL)</option>
              <option value="ac_3tier">AC 3-Tier (3A)</option>
              <option value="ac_2tier">AC 2-Tier (2A)</option>
              <option value="economy">Flight Economy</option>
              <option value="business">Flight Business</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="settings-budget"
              className="block text-xs font-semibold mb-1.5"
            >
              Default trip budget (₹)
            </label>
            <input
              id="settings-budget"
              type="number"
              min={0}
              value={defaultBudgetINR}
              onChange={(e) => setDefaultBudgetINR(e.target.value)}
              placeholder="e.g. 5000"
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm font-mono"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="settings-buffer" className="font-semibold">
              Preferred connection transfer buffer
            </label>
            <span className="font-mono font-semibold text-primary tabular-nums">
              {transferBuffer} minutes
            </span>
          </div>
          <input
            id="settings-buffer"
            type="range"
            min={10}
            max={60}
            step={5}
            value={transferBuffer}
            onChange={(e) => setTransferBuffer(Number(e.target.value))}
            className="w-full accent-brand-royal"
          />
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs pt-1">
          {(
            [
              ["stepFreeAccess", "Prefer step-free access at terminals"],
              ["elevatorRequired", "Require lift / escalator transfers"],
              ["minimalPlatformChanges", "Minimize foot-overbridge switches"],
              ["wheelchairAssistance", "Wheelchair boarding assistance"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="inline-flex items-center gap-2 cursor-pointer">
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
      </section>

      {/* 4. NOTIFICATION & PRIVACY PREFERENCES */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-4">
          <div className="flex items-center gap-2.5">
            <Bell className="h-4 w-4 text-primary" />
            <h2 className="text-base font-semibold">Notification Preferences</h2>
          </div>

          <div className="space-y-2.5 text-xs">
            {(
              [
                ["disruptionAlerts", "Connection risk & live delay warnings"],
                ["decisionWindowReminders", "Last safe decision cutoff reminders"],
                ["weatherAdvisories", "Winter fog & corridor visibility alerts"],
                ["departureReminders", "Leave-now & boarding reminders"],
                ["quietHoursDuringSleep", "Mute non-critical alerts during sleep blocks"],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3.5 py-2.5 cursor-pointer"
              >
                <span>{label}</span>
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
              </label>
            ))}
          </div>

          <div className="flex flex-wrap gap-4 pt-1 text-xs">
            {(
              [
                ["inApp", "In-app banner"],
                ["email", "Email"],
                ["sms", "SMS (Phase 3 SNS)"],
              ] as const
            ).map(([channelKey, label]) => (
              <label key={channelKey} className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifications.channels[channelKey]}
                  onChange={(e) =>
                    setNotifications((prev) => ({
                      ...prev,
                      channels: {
                        ...prev.channels,
                        [channelKey]: e.target.checked,
                      },
                    }))
                  }
                  className="h-4 w-4 rounded border-input text-primary"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </section>

        <div className="space-y-6">
          {/* PRIVACY */}
          <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-4">
            <div className="flex items-center gap-2.5">
              <Shield className="h-4 w-4 text-primary" />
              <h2 className="text-base font-semibold">Privacy Preferences</h2>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3.5 py-2.5 cursor-pointer">
                <span>Allow read-only live journey link sharing with family</span>
                <input
                  type="checkbox"
                  checked={privacy.allowLiveJourneyLinkSharing}
                  onChange={(e) =>
                    setPrivacy((prev) => ({
                      ...prev,
                      allowLiveJourneyLinkSharing: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-input text-primary"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3.5 py-2.5 cursor-pointer">
                <span>Share anonymized station transfer timing feedback</span>
                <input
                  type="checkbox"
                  checked={privacy.shareAnonymousDelayTelemetry}
                  onChange={(e) =>
                    setPrivacy((prev) => ({
                      ...prev,
                      shareAnonymousDelayTelemetry: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-input text-primary"
                />
              </label>
            </div>
          </section>

          {/* ACCOUNT MANAGEMENT */}
          <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-3.5">
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-4 w-4 text-primary" />
              <h2 className="text-base font-semibold">Account Management</h2>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              {isGuestMode
                ? "You are currently exploring the isolated Guest Demo workspace. Create a personal account once Cognito is configured to sync journeys across devices."
                : "Your session is protected with encrypted HTTP-only cookies and Cognito subject ownership verification."}
            </p>

            <div className="flex flex-wrap gap-2.5">
              {!isGuestMode && (
                <Button variant="outline" size="sm" asChild>
                  <Link href="/forgot-password">Reset Password</Link>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleGlobalLogout}
              >
                <LogOut className="h-3.5 w-3.5" />
                {isGuestMode ? "Exit Guest Demo" : "Sign Out Everywhere"}
              </Button>
            </div>
          </section>
        </div>
      </div>

      <EmergencyContactsPanel
        isGuestMode={isGuestMode}
        dynamoConfigured={dynamoConfigured}
      />
    </form>
  );
}
