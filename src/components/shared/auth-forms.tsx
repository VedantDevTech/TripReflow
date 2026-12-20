"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Loader2,
  Lock,
  MailCheck,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  evaluatePasswordStrength,
  forgotPasswordSchema,
  loginFormSchema,
  resetPasswordConfirmSchema,
  signupFormSchema,
  verifyEmailCodeSchema,
  type ForgotPasswordFormValues,
  type LoginFormValues,
  type ResetPasswordConfirmValues,
  type SignupFormValues,
  type VerifyEmailCodeFormValues,
} from "@/lib/validation/schemas";
import { validateSafeRedirectPath } from "@/lib/auth/redirect";
import { cn } from "@/lib/utils";

const RESEND_COOLDOWN_SECONDS = 45;

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_not_configured:
    "Google Sign-In requires Amazon Cognito federation settings to be configured.",
  oauth_provider_denied:
    "Google Sign-In was cancelled before completion. You can try again or use Guest Demo.",
  oauth_missing_params:
    "Incomplete sign-in response received. Please start Google Sign-In again.",
  oauth_state_mismatch:
    "Your sign-in session expired for security reasons. Please try again.",
  oauth_exchange_failed:
    "Could not complete Google Sign-In right now. Please try again shortly.",
};

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 shrink-0">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

function useCsrfToken(enabled: boolean) {
  const [csrfToken, setCsrfToken] = React.useState<string>("");

  React.useEffect(() => {
    if (!enabled) return;
    let active = true;
    fetch("/api/auth/csrf", { method: "GET", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { csrfToken?: string } | null) => {
        if (active && data?.csrfToken) {
          setCsrfToken(data.csrfToken);
        }
      })
      .catch(() => {
        // Handled gracefully when submitting
      });
    return () => {
      active = false;
    };
  }, [enabled]);

  const ensureToken = React.useCallback(async (): Promise<string> => {
    if (csrfToken) return csrfToken;
    const res = await fetch("/api/auth/csrf", { method: "GET", cache: "no-store" });
    const data = (await res.json()) as { csrfToken?: string };
    const nextToken = data.csrfToken ?? "";
    setCsrfToken(nextToken);
    return nextToken;
  }, [csrfToken]);

  return { csrfToken, ensureToken };
}

function PasswordStrengthMeter({ password }: { password: string }) {
  const strength = evaluatePasswordStrength(password);
  if (!password) return null;

  const toneColors: Record<0 | 1 | 2 | 3 | 4, string> = {
    0: "bg-rose-500",
    1: "bg-rose-500",
    2: "bg-amber-500",
    3: "bg-brand-royal",
    4: "bg-emerald-600",
  };

  const textColors: Record<0 | 1 | 2 | 3 | 4, string> = {
    0: "text-rose-600 dark:text-rose-400",
    1: "text-rose-600 dark:text-rose-400",
    2: "text-amber-700 dark:text-amber-400",
    3: "text-brand-royal dark:text-blue-400",
    4: "text-emerald-700 dark:text-emerald-400",
  };

  const filledSegments = password.length < 8 ? 1 : Math.max(1, strength.score);

  return (
    <div className="mt-2 space-y-1.5" aria-live="polite">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-brand-slate dark:text-slate-400">
          Password strength
        </span>
        <span className={cn("font-semibold", textColors[strength.score])}>
          {strength.label}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((step) => (
          <div
            key={step}
            className={cn(
              "h-1.5 rounded-full transition-colors",
              step <= filledSegments
                ? toneColors[strength.score]
                : "bg-slate-200 dark:bg-slate-700"
            )}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-brand-slate dark:text-slate-400">
        <span className={cn(strength.checks.minLength && "text-emerald-700 dark:text-emerald-400 font-medium")}>
          {strength.checks.minLength ? "✓" : "•"} 8+ chars
        </span>
        <span className={cn(strength.checks.hasUpper && "text-emerald-700 dark:text-emerald-400 font-medium")}>
          {strength.checks.hasUpper ? "✓" : "•"} Uppercase
        </span>
        <span className={cn(strength.checks.hasLower && "text-emerald-700 dark:text-emerald-400 font-medium")}>
          {strength.checks.hasLower ? "✓" : "•"} Lowercase
        </span>
        <span className={cn(strength.checks.hasNumber && "text-emerald-700 dark:text-emerald-400 font-medium")}>
          {strength.checks.hasNumber ? "✓" : "•"} Number
        </span>
      </div>
    </div>
  );
}

function EmailVerificationPanel({
  email,
  destinationHint,
  cognitoConfigured,
  ensureCsrfToken,
  onVerified,
  onBack,
}: {
  email: string;
  destinationHint?: string;
  cognitoConfigured: boolean;
  ensureCsrfToken: () => Promise<string>;
  onVerified: () => void;
  onBack: () => void;
}) {
  const [cooldown, setCooldown] = React.useState(RESEND_COOLDOWN_SECONDS);
  const [isResending, setIsResending] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: "info" | "error" | "success";
    text: string;
  } | null>(
    destinationHint
      ? {
          tone: "info",
          text: `We sent a 6-digit verification code to ${destinationHint}.`,
        }
      : {
          tone: "info",
          text: `Enter the 6-digit verification code sent to ${email}.`,
        }
  );

  const form = useForm<VerifyEmailCodeFormValues>({
    resolver: zodResolver(verifyEmailCodeSchema),
    mode: "onTouched",
    defaultValues: { email, code: "" },
  });

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const { isSubmitting, errors } = form.formState;

  const onSubmit = async (values: VerifyEmailCodeFormValues) => {
    if (!cognitoConfigured) return;
    setFeedback(null);
    try {
      const token = await ensureCsrfToken();
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": token,
        },
        body: JSON.stringify({
          email: values.email,
          code: values.code,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || !data.ok) {
        setFeedback({
          tone: "error",
          text: data.message ?? "Could not verify that code. Please try again.",
        });
        return;
      }

      setFeedback({
        tone: "success",
        text: data.message ?? "Email verified! You can sign in now.",
      });
      onVerified();
    } catch {
      setFeedback({
        tone: "error",
        text: "Network error while verifying code. Please try again.",
      });
    }
  };

  const handleResend = async () => {
    if (!cognitoConfigured || cooldown > 0 || isResending) return;
    setIsResending(true);
    setFeedback(null);
    try {
      const token = await ensureCsrfToken();
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": token,
        },
        body: JSON.stringify({
          email,
          action: "resend",
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || !data.ok) {
        setFeedback({
          tone: "error",
          text: data.message ?? "Unable to resend verification code right now.",
        });
      } else {
        setCooldown(RESEND_COOLDOWN_SECONDS);
        setFeedback({
          tone: "info",
          text: data.message ?? "A fresh 6-digit verification code has been sent.",
        });
      }
    } catch {
      setFeedback({
        tone: "error",
        text: "Network error while requesting a new code.",
      });
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2.5 rounded-xl border border-brand-royal/20 bg-brand-royal/5 p-3 text-xs text-brand-midnight dark:border-blue-500/30 dark:bg-blue-950/40 dark:text-slate-200">
        <MailCheck className="h-4 w-4 text-brand-royal shrink-0" />
        <div>
          <p className="font-semibold">Verify your email address</p>
          <p className="text-brand-slate dark:text-slate-400">{email}</p>
        </div>
      </div>

      <form
        onSubmit={form.handleSubmit(onSubmit)}
        noValidate
        className="space-y-4"
      >
        <input type="hidden" {...form.register("email")} />

        <div>
          <label
            htmlFor="verify-code"
            className="block text-xs font-semibold text-brand-midnight dark:text-slate-200 mb-1.5"
          >
            6-digit verification code
          </label>
          <input
            id="verify-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="123456"
            aria-invalid={Boolean(errors.code)}
            aria-describedby={errors.code ? "verify-code-error" : undefined}
            {...form.register("code")}
            className={cn(
              "h-11 w-full rounded-xl border bg-brand-ice/60 px-3.5 font-mono text-base tracking-[0.28em] text-brand-ink transition-colors placeholder:tracking-normal placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-900 dark:text-slate-100 dark:focus:bg-slate-900",
              errors.code
                ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20 dark:border-slate-700"
            )}
          />
          {errors.code && (
            <p
              id="verify-code-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {errors.code.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          disabled={!cognitoConfigured || isSubmitting}
          className="h-11 w-full"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Verifying code...
            </>
          ) : (
            "Verify Email"
          )}
        </Button>
      </form>

      <div className="flex items-center justify-between text-xs">
        <button
          type="button"
          onClick={onBack}
          className="font-medium text-brand-slate hover:text-brand-midnight dark:text-slate-400 dark:hover:text-white"
        >
          Change email
        </button>

        <button
          type="button"
          disabled={cooldown > 0 || isResending || !cognitoConfigured}
          onClick={handleResend}
          className="inline-flex items-center gap-1.5 font-semibold text-brand-royal hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", isResending && "animate-spin")} />
          {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          aria-live="polite"
          className={cn(
            "flex items-start gap-2 rounded-xl border p-3 text-xs leading-relaxed",
            feedback.tone === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
              : feedback.tone === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200"
                : "border-slate-200 bg-brand-ice text-brand-ink dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          )}
        >
          {feedback.tone === "success" ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <Info className="h-4 w-4 text-brand-royal shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
}

export function LoginForm({
  cognitoConfigured = false,
  googleConfigured = false,
}: {
  cognitoConfigured?: boolean;
  googleConfigured?: boolean;
}) {
  const router = useRouter();
  const { ensureToken } = useCsrfToken(cognitoConfigured);

  const [showPassword, setShowPassword] = React.useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = React.useState(false);
  const [nextPath, setNextPath] = React.useState<string>("/dashboard");
  const [pendingVerificationEmail, setPendingVerificationEmail] =
    React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    tone: "info" | "error" | "success";
    text: string;
  } | null>(null);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    mode: "onTouched",
    defaultValues: { email: "", password: "", rememberMe: false },
  });

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    setNextPath(validateSafeRedirectPath(params.get("next"), "/dashboard"));

    const errorCode = params.get("error");
    if (errorCode && OAUTH_ERROR_MESSAGES[errorCode]) {
      setFeedback({
        tone: "error",
        text: OAUTH_ERROR_MESSAGES[errorCode],
      });
    } else if (params.get("verified") === "1") {
      setFeedback({
        tone: "success",
        text: "Your email is verified. Sign in below to continue.",
      });
    }
  }, []);

  const { isSubmitting, errors } = form.formState;

  const onSubmit = async (values: LoginFormValues) => {
    if (!cognitoConfigured) {
      form.resetField("password");
      setFeedback({
        tone: "info",
        text: "Account sign-in requires Amazon Cognito credentials. Use Guest Demo below to explore TripReflow right away.",
      });
      return;
    }

    setFeedback(null);
    try {
      const token = await ensureToken();
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": token,
        },
        body: JSON.stringify({
          email: values.email,
          password: values.password,
          rememberMe: Boolean(values.rememberMe),
          nextPath,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        message?: string;
        redirectTo?: string;
      };

      form.resetField("password");

      if (!res.ok || !data.ok) {
        if (data.code === "EMAIL_NOT_VERIFIED") {
          setPendingVerificationEmail(values.email.trim().toLowerCase());
          return;
        }
        setFeedback({
          tone: "error",
          text: data.message ?? "Unable to sign in. Check your details and try again.",
        });
        return;
      }

      const safeDestination = validateSafeRedirectPath(
        data.redirectTo ?? nextPath,
        "/dashboard"
      );
      router.push(safeDestination);
      router.refresh();
    } catch {
      form.resetField("password");
      setFeedback({
        tone: "error",
        text: "Network error while signing in. Please try again.",
      });
    }
  };

  const handleGoogleClick = () => {
    if (!googleConfigured) return;
    setIsGoogleLoading(true);
    const rememberFlag = form.getValues("rememberMe") ? "1" : "0";
    const url = `/api/auth/oauth/google?next=${encodeURIComponent(
      nextPath
    )}&remember=${rememberFlag}`;
    window.location.assign(url);
  };

  if (pendingVerificationEmail) {
    return (
      <EmailVerificationPanel
        email={pendingVerificationEmail}
        cognitoConfigured={cognitoConfigured}
        ensureCsrfToken={ensureToken}
        onVerified={() => {
          const verifiedEmail = pendingVerificationEmail;
          setPendingVerificationEmail(null);
          form.setValue("email", verifiedEmail);
          setFeedback({
            tone: "success",
            text: "Email verified! Enter your password to finish signing in.",
          });
        }}
        onBack={() => setPendingVerificationEmail(null)}
      />
    );
  }

  return (
    <div className="space-y-4">
      <Button
        type="button"
        variant="outline"
        disabled={!googleConfigured || isGoogleLoading || isSubmitting}
        onClick={handleGoogleClick}
        className="h-11 w-full justify-between px-4 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <span className="inline-flex items-center gap-2.5">
          {isGoogleLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-brand-royal" />
          ) : (
            <GoogleIcon />
          )}
          <span>Continue with Google</span>
        </span>
        {!googleConfigured && (
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            Pending setup
          </span>
        )}
      </Button>

      <form
        onSubmit={form.handleSubmit(onSubmit)}
        noValidate
        className="space-y-4"
      >
        <div>
          <label
            htmlFor="login-email"
            className="block text-xs font-semibold text-brand-midnight dark:text-slate-200 mb-1.5"
          >
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "login-email-error" : undefined}
            {...form.register("email")}
            className={cn(
              "h-11 w-full rounded-xl border bg-brand-ice/60 px-3.5 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-900 dark:text-slate-100 dark:focus:bg-slate-900",
              errors.email
                ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20 dark:border-slate-700"
            )}
          />
          {errors.email && (
            <p
              id="login-email-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-brand-midnight dark:text-slate-200"
            >
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-brand-royal hover:underline dark:text-blue-400"
            >
              Forgot password?
            </Link>
          </div>

          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="At least 8 characters"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={
                errors.password ? "login-password-error" : undefined
              }
              {...form.register("password")}
              className={cn(
                "h-11 w-full rounded-xl border bg-brand-ice/60 pl-3.5 pr-10 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-900 dark:text-slate-100 dark:focus:bg-slate-900",
                errors.password
                  ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                  : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20 dark:border-slate-700"
              )}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-brand-slate transition-colors hover:bg-slate-100 hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal dark:text-slate-400 dark:hover:bg-slate-800"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>

          {errors.password && (
            <p
              id="login-password-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {errors.password.message}
            </p>
          )}
        </div>

        {/* Remember Me */}
        <div className="flex items-center justify-between">
          <label
            htmlFor="login-remember"
            className="inline-flex items-center gap-2 text-xs font-medium text-brand-slate dark:text-slate-300 cursor-pointer select-none"
          >
            <input
              id="login-remember"
              type="checkbox"
              disabled={!cognitoConfigured}
              {...form.register("rememberMe")}
              className="h-4 w-4 rounded border-slate-300 text-brand-royal focus:ring-brand-royal disabled:opacity-50"
            />
            <span>Remember me for 30 days</span>
          </label>
        </div>

        <Button
          type="submit"
          disabled={!cognitoConfigured || isSubmitting}
          className="h-11 w-full"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Signing in...
            </>
          ) : cognitoConfigured ? (
            "Sign In"
          ) : (
            <>
              <Lock className="h-3.5 w-3.5" />
              Sign In (Requires Cognito Setup)
            </>
          )}
        </Button>
      </form>

      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          aria-live="polite"
          className={cn(
            "flex items-start gap-2 rounded-xl border p-3 text-xs leading-relaxed",
            feedback.tone === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
              : feedback.tone === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200"
                : "border-slate-200 bg-brand-ice text-brand-ink dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          )}
        >
          {feedback.tone === "success" ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <Info className="h-4 w-4 text-brand-royal shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
}

export function SignupForm({
  cognitoConfigured = false,
  googleConfigured = false,
}: {
  cognitoConfigured?: boolean;
  googleConfigured?: boolean;
}) {
  const router = useRouter();
  const { ensureToken } = useCsrfToken(cognitoConfigured);

  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = React.useState(false);
  const [verificationState, setVerificationState] = React.useState<{
    email: string;
    destination?: string;
  } | null>(null);
  const [verifiedSuccess, setVerifiedSuccess] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: "info" | "error" | "success";
    text: string;
  } | null>(null);

  const form = useForm<SignupFormValues>({
    resolver: zodResolver(signupFormSchema),
    mode: "onTouched",
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
  });

  const watchedPassword = form.watch("password") ?? "";
  const { isSubmitting, errors } = form.formState;

  const onSubmit = async (values: SignupFormValues) => {
    if (!cognitoConfigured) {
      form.resetField("password");
      form.resetField("confirmPassword");
      setFeedback({
        tone: "info",
        text: "Account registration requires Amazon Cognito configuration. Passwords are never saved locally.",
      });
      return;
    }

    setFeedback(null);
    try {
      const token = await ensureToken();
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": token,
        },
        body: JSON.stringify(values),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        requiresVerification?: boolean;
        destination?: string;
        message?: string;
      };

      form.resetField("password");
      form.resetField("confirmPassword");

      if (!res.ok || !data.ok) {
        setFeedback({
          tone: "error",
          text:
            data.message ??
            "Could not create account right now. Please check your details.",
        });
        return;
      }

      if (data.requiresVerification) {
        setVerificationState({
          email: values.email.trim().toLowerCase(),
          destination: data.destination,
        });
      } else {
        router.push("/login?verified=1");
      }
    } catch {
      form.resetField("password");
      form.resetField("confirmPassword");
      setFeedback({
        tone: "error",
        text: "Network error while creating your account. Please try again.",
      });
    }
  };

  const handleGoogleClick = () => {
    if (!googleConfigured) return;
    setIsGoogleLoading(true);
    window.location.assign("/api/auth/oauth/google?next=%2Fonboarding");
  };

  if (verifiedSuccess) {
    return (
      <div className="space-y-4">
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs leading-relaxed text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200 space-y-2"
        >
          <div className="flex items-center gap-2 font-semibold text-sm">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>Email verified!</span>
          </div>
          <p>
            Your TripReflow account is ready. Sign in to personalize your travel preferences in 4 quick steps.
          </p>
        </div>

        <Button asChild className="h-11 w-full">
          <Link href="/login?verified=1">Continue to Sign In</Link>
        </Button>
      </div>
    );
  }

  if (verificationState) {
    return (
      <EmailVerificationPanel
        email={verificationState.email}
        destinationHint={verificationState.destination}
        cognitoConfigured={cognitoConfigured}
        ensureCsrfToken={ensureToken}
        onVerified={() => setVerifiedSuccess(true)}
        onBack={() => setVerificationState(null)}
      />
    );
  }

  return (
    <div className="space-y-4">
      <Button
        type="button"
        variant="outline"
        disabled={!googleConfigured || isGoogleLoading || isSubmitting}
        onClick={handleGoogleClick}
        className="h-11 w-full justify-between px-4 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <span className="inline-flex items-center gap-2.5">
          {isGoogleLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-brand-royal" />
          ) : (
            <GoogleIcon />
          )}
          <span>Continue with Google</span>
        </span>
        {!googleConfigured && (
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            Pending setup
          </span>
        )}
      </Button>

      <form
        onSubmit={form.handleSubmit(onSubmit)}
        noValidate
        className="space-y-3.5"
      >
        <div>
          <label
            htmlFor="signup-name"
            className="block text-xs font-semibold text-brand-midnight dark:text-slate-200 mb-1"
          >
            Full name
          </label>
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            placeholder="Aarav Kulkarni"
            aria-invalid={Boolean(errors.fullName)}
            aria-describedby={
              errors.fullName ? "signup-name-error" : undefined
            }
            {...form.register("fullName")}
            className={cn(
              "h-11 w-full rounded-xl border bg-brand-ice/60 px-3.5 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-900 dark:text-slate-100 dark:focus:bg-slate-900",
              errors.fullName
                ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20 dark:border-slate-700"
            )}
          />
          {errors.fullName && (
            <p
              id="signup-name-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {errors.fullName.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="signup-email"
            className="block text-xs font-semibold text-brand-midnight dark:text-slate-200 mb-1"
          >
            Email address
          </label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={
              errors.email ? "signup-email-error" : undefined
            }
            {...form.register("email")}
            className={cn(
              "h-11 w-full rounded-xl border bg-brand-ice/60 px-3.5 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-900 dark:text-slate-100 dark:focus:bg-slate-900",
              errors.email
                ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20 dark:border-slate-700"
            )}
          />
          {errors.email && (
            <p
              id="signup-email-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="signup-password"
            className="block text-xs font-semibold text-brand-midnight dark:text-slate-200 mb-1"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="signup-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="8+ chars, uppercase, lowercase & number"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={
                errors.password ? "signup-password-error" : undefined
              }
              {...form.register("password")}
              className={cn(
                "h-11 w-full rounded-xl border bg-brand-ice/60 pl-3.5 pr-10 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-900 dark:text-slate-100 dark:focus:bg-slate-900",
                errors.password
                  ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                  : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20 dark:border-slate-700"
              )}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-brand-slate transition-colors hover:bg-slate-100 hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal dark:text-slate-400 dark:hover:bg-slate-800"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
          <PasswordStrengthMeter password={watchedPassword} />
          {errors.password && (
            <p
              id="signup-password-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {errors.password.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="signup-confirm-password"
            className="block text-xs font-semibold text-brand-midnight dark:text-slate-200 mb-1"
          >
            Confirm password
          </label>
          <div className="relative">
            <input
              id="signup-confirm-password"
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Re-enter your password"
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={
                errors.confirmPassword ? "signup-confirm-error" : undefined
              }
              {...form.register("confirmPassword")}
              className={cn(
                "h-11 w-full rounded-xl border bg-brand-ice/60 pl-3.5 pr-10 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-900 dark:text-slate-100 dark:focus:bg-slate-900",
                errors.confirmPassword
                  ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                  : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20 dark:border-slate-700"
              )}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={
                showConfirmPassword
                  ? "Hide confirm password"
                  : "Show confirm password"
              }
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-brand-slate transition-colors hover:bg-slate-100 hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal dark:text-slate-400 dark:hover:bg-slate-800"
            >
              {showConfirmPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
          {errors.confirmPassword && (
            <p
              id="signup-confirm-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="signup-terms"
            className="inline-flex items-start gap-2.5 text-xs text-brand-slate dark:text-slate-300 cursor-pointer select-none"
          >
            <input
              id="signup-terms"
              type="checkbox"
              aria-invalid={Boolean(errors.acceptTerms)}
              aria-describedby={
                errors.acceptTerms ? "signup-terms-error" : undefined
              }
              {...form.register("acceptTerms")}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-royal focus:ring-brand-royal"
            />
            <span className="leading-relaxed">
              I agree to the{" "}
              <Link
                href="/terms"
                className="font-semibold text-brand-royal hover:underline dark:text-blue-400"
              >
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link
                href="/privacy"
                className="font-semibold text-brand-royal hover:underline dark:text-blue-400"
              >
                Privacy Policy
              </Link>
              .
            </span>
          </label>
          {errors.acceptTerms && (
            <p
              id="signup-terms-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {errors.acceptTerms.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          disabled={!cognitoConfigured || isSubmitting}
          className="h-11 w-full"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Creating account...
            </>
          ) : cognitoConfigured ? (
            "Create Account"
          ) : (
            <>
              <Lock className="h-3.5 w-3.5" />
              Create Account (Requires Cognito Setup)
            </>
          )}
        </Button>
      </form>

      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          aria-live="polite"
          className={cn(
            "flex items-start gap-2 rounded-xl border p-3 text-xs leading-relaxed",
            feedback.tone === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
              : "border-slate-200 bg-brand-ice text-brand-ink dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          )}
        >
          <Info className="h-4 w-4 text-brand-royal shrink-0 mt-0.5" />
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
}

export function ForgotPasswordForm({
  cognitoConfigured = false,
}: {
  cognitoConfigured?: boolean;
}) {
  const { ensureToken } = useCsrfToken(cognitoConfigured);

  const [step, setStep] = React.useState<"request" | "confirm" | "done">(
    "request"
  );
  const [targetEmail, setTargetEmail] = React.useState<string>("");
  const [cooldown, setCooldown] = React.useState(0);
  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: "info" | "error" | "success";
    text: string;
  } | null>(null);

  const requestForm = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: "onTouched",
    defaultValues: { email: "" },
  });

  const confirmForm = useForm<ResetPasswordConfirmValues>({
    resolver: zodResolver(resetPasswordConfirmSchema),
    mode: "onTouched",
    defaultValues: {
      email: "",
      code: "",
      newPassword: "",
      confirmNewPassword: "",
    },
  });

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const watchedNewPassword = confirmForm.watch("newPassword") ?? "";

  const handleRequestCode = async (values: ForgotPasswordFormValues) => {
    if (!cognitoConfigured) {
      setFeedback({
        tone: "info",
        text: "Password recovery requires Amazon Cognito configuration.",
      });
      return;
    }

    setFeedback(null);
    try {
      const token = await ensureToken();
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": token,
        },
        body: JSON.stringify({ email: values.email }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || !data.ok) {
        setFeedback({
          tone: "error",
          text: data.message ?? "Unable to send a reset code right now.",
        });
        return;
      }

      const normalized = values.email.trim().toLowerCase();
      setTargetEmail(normalized);
      confirmForm.setValue("email", normalized);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setStep("confirm");
      setFeedback({
        tone: "info",
        text:
          data.message ??
          "Enter the 6-digit recovery code sent to your email address.",
      });
    } catch {
      setFeedback({
        tone: "error",
        text: "Network error while requesting a reset code.",
      });
    }
  };

  const handleConfirmReset = async (values: ResetPasswordConfirmValues) => {
    if (!cognitoConfigured) return;
    setFeedback(null);
    try {
      const token = await ensureToken();
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": token,
        },
        body: JSON.stringify({
          action: "confirm_reset",
          email: values.email,
          code: values.code,
          newPassword: values.newPassword,
          confirmNewPassword: values.confirmNewPassword,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };

      confirmForm.resetField("newPassword");
      confirmForm.resetField("confirmNewPassword");

      if (!res.ok || !data.ok) {
        setFeedback({
          tone: "error",
          text: data.message ?? "Unable to update your password.",
        });
        return;
      }

      setStep("done");
    } catch {
      confirmForm.resetField("newPassword");
      confirmForm.resetField("confirmNewPassword");
      setFeedback({
        tone: "error",
        text: "Network error while updating your password.",
      });
    }
  };

  if (step === "done") {
    return (
      <div className="space-y-4">
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs leading-relaxed text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200 space-y-2"
        >
          <div className="flex items-center gap-2 font-semibold text-sm">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>Password updated</span>
          </div>
          <p>
            Your password has been reset securely. You can now sign in with your new password.
          </p>
        </div>

        <Button asChild className="h-11 w-full">
          <Link href="/login">Return to Sign In</Link>
        </Button>
      </div>
    );
  }

  if (step === "confirm") {
    const { isSubmitting, errors } = confirmForm.formState;
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 rounded-xl border border-brand-royal/20 bg-brand-royal/5 p-3 text-xs text-brand-midnight dark:border-blue-500/30 dark:bg-blue-950/40 dark:text-slate-200">
          <KeyRound className="h-4 w-4 text-brand-royal shrink-0" />
          <div>
            <p className="font-semibold">Set a new password</p>
            <p className="text-brand-slate dark:text-slate-400">{targetEmail}</p>
          </div>
        </div>

        <form
          onSubmit={confirmForm.handleSubmit(handleConfirmReset)}
          noValidate
          className="space-y-3.5"
        >
          <input type="hidden" {...confirmForm.register("email")} />

          <div>
            <label
              htmlFor="reset-code"
              className="block text-xs font-semibold text-brand-midnight dark:text-slate-200 mb-1"
            >
              6-digit recovery code
            </label>
            <input
              id="reset-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              aria-invalid={Boolean(errors.code)}
              aria-describedby={errors.code ? "reset-code-error" : undefined}
              {...confirmForm.register("code")}
              className={cn(
                "h-11 w-full rounded-xl border bg-brand-ice/60 px-3.5 font-mono text-base tracking-[0.28em] text-brand-ink transition-colors placeholder:tracking-normal placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-900 dark:text-slate-100",
                errors.code
                  ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                  : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20 dark:border-slate-700"
              )}
            />
            {errors.code && (
              <p
                id="reset-code-error"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                {errors.code.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="reset-new-password"
              className="block text-xs font-semibold text-brand-midnight dark:text-slate-200 mb-1"
            >
              New password
            </label>
            <div className="relative">
              <input
                id="reset-new-password"
                type={showNewPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="8+ chars, uppercase, lowercase & number"
                aria-invalid={Boolean(errors.newPassword)}
                aria-describedby={
                  errors.newPassword ? "reset-new-password-error" : undefined
                }
                {...confirmForm.register("newPassword")}
                className={cn(
                  "h-11 w-full rounded-xl border bg-brand-ice/60 pl-3.5 pr-10 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-900 dark:text-slate-100",
                  errors.newPassword
                    ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                    : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20 dark:border-slate-700"
                )}
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                aria-label={showNewPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-brand-slate transition-colors hover:bg-slate-100 hover:text-brand-ink dark:text-slate-400 dark:hover:bg-slate-800"
              >
                {showNewPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <PasswordStrengthMeter password={watchedNewPassword} />
            {errors.newPassword && (
              <p
                id="reset-new-password-error"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                {errors.newPassword.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="reset-confirm-password"
              className="block text-xs font-semibold text-brand-midnight dark:text-slate-200 mb-1"
            >
              Confirm new password
            </label>
            <input
              id="reset-confirm-password"
              type={showNewPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Re-enter new password"
              aria-invalid={Boolean(errors.confirmNewPassword)}
              aria-describedby={
                errors.confirmNewPassword
                  ? "reset-confirm-password-error"
                  : undefined
              }
              {...confirmForm.register("confirmNewPassword")}
              className={cn(
                "h-11 w-full rounded-xl border bg-brand-ice/60 px-3.5 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-900 dark:text-slate-100",
                errors.confirmNewPassword
                  ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                  : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20 dark:border-slate-700"
              )}
            />
            {errors.confirmNewPassword && (
              <p
                id="reset-confirm-password-error"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                {errors.confirmNewPassword.message}
              </p>
            )}
          </div>

          <Button
            type="submit"
            disabled={!cognitoConfigured || isSubmitting}
            className="h-11 w-full"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Updating password...
              </>
            ) : (
              "Save New Password"
            )}
          </Button>
        </form>

        <div className="flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => setStep("request")}
            className="font-medium text-brand-slate hover:text-brand-midnight dark:text-slate-400 dark:hover:text-white"
          >
            Change email
          </button>

          <button
            type="button"
            disabled={cooldown > 0 || !cognitoConfigured}
            onClick={() => handleRequestCode({ email: targetEmail })}
            className="font-semibold text-brand-royal hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
          >
            {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
          </button>
        </div>

        {feedback && (
          <div
            role={feedback.tone === "error" ? "alert" : "status"}
            aria-live="polite"
            className={cn(
              "flex items-start gap-2 rounded-xl border p-3 text-xs leading-relaxed",
              feedback.tone === "error"
                ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
                : "border-slate-200 bg-brand-ice text-brand-ink dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            )}
          >
            <Info className="h-4 w-4 text-brand-royal shrink-0 mt-0.5" />
            <span>{feedback.text}</span>
          </div>
        )}
      </div>
    );
  }

  const { isSubmitting, errors } = requestForm.formState;

  return (
    <div className="space-y-4">
      <form
        onSubmit={requestForm.handleSubmit(handleRequestCode)}
        noValidate
        className="space-y-4"
      >
        <div>
          <label
            htmlFor="reset-email"
            className="block text-xs font-semibold text-brand-midnight dark:text-slate-200 mb-1.5"
          >
            Account email address
          </label>
          <input
            id="reset-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "reset-email-error" : undefined}
            {...requestForm.register("email")}
            className={cn(
              "h-11 w-full rounded-xl border bg-brand-ice/60 px-3.5 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-900 dark:text-slate-100 dark:focus:bg-slate-900",
              errors.email
                ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20 dark:border-slate-700"
            )}
          />
          {errors.email && (
            <p
              id="reset-email-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {errors.email.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          disabled={!cognitoConfigured || isSubmitting}
          className="h-11 w-full"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Sending code...
            </>
          ) : cognitoConfigured ? (
            "Send 6-Digit Reset Code"
          ) : (
            <>
              <Lock className="h-3.5 w-3.5" />
              Password Reset (Requires Cognito Setup)
            </>
          )}
        </Button>
      </form>

      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          aria-live="polite"
          className={cn(
            "flex items-start gap-2 rounded-xl border p-3 text-xs leading-relaxed",
            feedback.tone === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
              : "border-slate-200 bg-brand-ice text-brand-ink dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          )}
        >
          <Info className="h-4 w-4 text-brand-royal shrink-0 mt-0.5" />
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
}
