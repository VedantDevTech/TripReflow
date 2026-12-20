"use client";

import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Info, Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  forgotPasswordSchema,
  loginFormSchema,
  signupFormSchema,
  type ForgotPasswordFormValues,
  type LoginFormValues,
  type SignupFormValues,
} from "@/lib/validation/schemas";
import { cn } from "@/lib/utils";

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

export function LoginForm({
  cognitoConfigured = false,
  googleConfigured = false,
}: {
  cognitoConfigured?: boolean;
  googleConfigured?: boolean;
}) {
  const [showPassword, setShowPassword] = React.useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    mode: "onTouched",
    defaultValues: { email: "", password: "", rememberMe: false },
  });

  const { isSubmitting, errors } = form.formState;

  const onSubmit = async () => {
    form.resetField("password");
    setStatusMessage(
      "Account sign-in will be enabled in the next release. Use Guest Demo below to explore TripReflow right away."
    );
  };

  const handleGoogleClick = () => {
    if (!googleConfigured) return;
    setIsGoogleLoading(true);
    setStatusMessage("Connecting to Google Sign-In...");
  };

  return (
    <div className="space-y-4">
      <Button
        type="button"
        variant="outline"
        disabled={!googleConfigured || isGoogleLoading || isSubmitting}
        onClick={handleGoogleClick}
        className="h-11 w-full justify-between px-4"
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
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
            Soon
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
            className="block text-xs font-semibold text-brand-midnight mb-1.5"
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
              "h-11 w-full rounded-xl border bg-brand-ice/60 px-3.5 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2",
              errors.email
                ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20"
            )}
          />
          {errors.email && (
            <p
              id="login-email-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-600"
            >
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-brand-midnight"
            >
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-brand-royal hover:underline"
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
                "h-11 w-full rounded-xl border bg-brand-ice/60 pl-3.5 pr-10 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2",
                errors.password
                  ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                  : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20"
              )}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-brand-slate transition-colors hover:bg-slate-100 hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal"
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
              className="mt-1 text-xs font-medium text-rose-600"
            >
              {errors.password.message}
            </p>
          )}
        </div>

        {/* Remember Me */}
        <div className="flex items-center justify-between">
          <label
            htmlFor="login-remember"
            className="inline-flex items-center gap-2 text-xs font-medium text-brand-slate cursor-pointer select-none"
          >
            <input
              id="login-remember"
              type="checkbox"
              disabled={!cognitoConfigured}
              {...form.register("rememberMe")}
              className="h-4 w-4 rounded border-slate-300 text-brand-royal focus:ring-brand-royal disabled:opacity-50"
            />
            <span>Remember me on this device</span>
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
              Sign In (Available Soon)
            </>
          )}
        </Button>
      </form>

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2 rounded-xl border border-slate-200 bg-brand-ice p-3 text-xs leading-relaxed text-brand-ink"
        >
          <Info className="h-4 w-4 text-brand-royal shrink-0 mt-0.5" />
          <span>{statusMessage}</span>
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
  const [showPassword, setShowPassword] = React.useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const form = useForm<SignupFormValues>({
    resolver: zodResolver(signupFormSchema),
    mode: "onTouched",
    defaultValues: { fullName: "", email: "", homeCity: "", password: "" },
  });

  const { isSubmitting, errors } = form.formState;

  const onSubmit = async () => {
    form.resetField("password");
    setStatusMessage(
      "Account registration will open in our next release. Passwords are never saved locally."
    );
  };

  const handleGoogleClick = () => {
    if (!googleConfigured) return;
    setIsGoogleLoading(true);
    setStatusMessage("Connecting to Google...");
  };

  return (
    <div className="space-y-4">
      <Button
        type="button"
        variant="outline"
        disabled={!googleConfigured || isGoogleLoading || isSubmitting}
        onClick={handleGoogleClick}
        className="h-11 w-full justify-between px-4"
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
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
            Soon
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
            className="block text-xs font-semibold text-brand-midnight mb-1"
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
              "h-11 w-full rounded-xl border bg-brand-ice/60 px-3.5 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2",
              errors.fullName
                ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20"
            )}
          />
          {errors.fullName && (
            <p
              id="signup-name-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-600"
            >
              {errors.fullName.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="signup-email"
              className="block text-xs font-semibold text-brand-midnight mb-1"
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
                "h-11 w-full rounded-xl border bg-brand-ice/60 px-3.5 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2",
                errors.email
                  ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                  : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20"
              )}
            />
            {errors.email && (
              <p
                id="signup-email-error"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-600"
              >
                {errors.email.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="signup-city"
              className="block text-xs font-semibold text-brand-midnight mb-1"
            >
              Home city
            </label>
            <input
              id="signup-city"
              type="text"
              placeholder="e.g. Pune"
              aria-invalid={Boolean(errors.homeCity)}
              aria-describedby={
                errors.homeCity ? "signup-city-error" : undefined
              }
              {...form.register("homeCity")}
              className={cn(
                "h-11 w-full rounded-xl border bg-brand-ice/60 px-3.5 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2",
                errors.homeCity
                  ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                  : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20"
              )}
            />
            {errors.homeCity && (
              <p
                id="signup-city-error"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-600"
              >
                {errors.homeCity.message}
              </p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="signup-password"
            className="block text-xs font-semibold text-brand-midnight mb-1"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="signup-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="8+ chars, 1 uppercase, 1 number"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={
                errors.password ? "signup-password-error" : undefined
              }
              {...form.register("password")}
              className={cn(
                "h-11 w-full rounded-xl border bg-brand-ice/60 pl-3.5 pr-10 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2",
                errors.password
                  ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                  : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20"
              )}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-brand-slate transition-colors hover:bg-slate-100 hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal"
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
              id="signup-password-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-600"
            >
              {errors.password.message}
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
              Create Account (Available Soon)
            </>
          )}
        </Button>
      </form>

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2 rounded-xl border border-slate-200 bg-brand-ice p-3 text-xs leading-relaxed text-brand-ink"
        >
          <Info className="h-4 w-4 text-brand-royal shrink-0 mt-0.5" />
          <span>{statusMessage}</span>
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
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const form = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: "onTouched",
    defaultValues: { email: "" },
  });

  const { isSubmitting, errors } = form.formState;

  const onSubmit = async () => {
    setStatusMessage(
      "Password reset emails will be available once personal accounts open in the next release."
    );
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        noValidate
        className="space-y-4"
      >
        <div>
          <label
            htmlFor="reset-email"
            className="block text-xs font-semibold text-brand-midnight mb-1.5"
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
            {...form.register("email")}
            className={cn(
              "h-11 w-full rounded-xl border bg-brand-ice/60 px-3.5 text-sm text-brand-ink transition-colors placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2",
              errors.email
                ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                : "border-slate-200 focus:border-brand-royal focus:ring-brand-royal/20"
            )}
          />
          {errors.email && (
            <p
              id="reset-email-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-600"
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
              Sending instructions...
            </>
          ) : cognitoConfigured ? (
            "Send Reset Instructions"
          ) : (
            <>
              <Lock className="h-3.5 w-3.5" />
              Password Reset (Available Soon)
            </>
          )}
        </Button>
      </form>

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2 rounded-xl border border-slate-200 bg-brand-ice p-3 text-xs leading-relaxed text-brand-ink"
        >
          <Info className="h-4 w-4 text-brand-royal shrink-0 mt-0.5" />
          <span>{statusMessage}</span>
        </div>
      )}
    </div>
  );
}
