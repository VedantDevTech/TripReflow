"use client";

import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  forgotPasswordSchema,
  loginFormSchema,
  signupFormSchema,
  type ForgotPasswordFormValues,
  type LoginFormValues,
  type SignupFormValues,
} from "@/lib/validation/schemas";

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
  googleConfigured,
}: {
  googleConfigured: boolean;
}) {
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = () => {
    // Never store credentials or fake authenticated sessions when Cognito is unconfigured
    form.resetField("password");
    setStatusMessage(
      "Input format verified. Amazon Cognito User Pool credentials (COGNITO_USER_POOL_ID / COGNITO_CLIENT_ID) are required in .env.local to establish an authenticated session."
    );
  };

  return (
    <div className="space-y-4">
      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={() =>
          setStatusMessage(
            googleConfigured
              ? "Redirecting to federated Google OAuth..."
              : "Federated Google Sign-In requires GOOGLE_OAUTH_CLIENT_ID and Amazon Cognito Hosted UI configuration in .env.local."
          )
        }
      >
        <GoogleIcon />
        Continue with Google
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
            Email Address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            {...form.register("email")}
            className="h-11 w-full rounded-xl border border-slate-200 bg-brand-ice/60 px-3.5 text-sm text-brand-ink focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
          />
          {form.formState.errors.email && (
            <p className="mt-1 text-xs font-medium text-rose-600">
              {form.formState.errors.email.message}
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
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            placeholder="Minimum 8 characters"
            {...form.register("password")}
            className="h-11 w-full rounded-xl border border-slate-200 bg-brand-ice/60 px-3.5 text-sm text-brand-ink focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
          />
          {form.formState.errors.password && (
            <p className="mt-1 text-xs font-medium text-rose-600">
              {form.formState.errors.password.message}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full">
          Sign In with Email
        </Button>
      </form>

      {statusMessage && (
        <div
          role="alert"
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
  googleConfigured,
}: {
  googleConfigured: boolean;
}) {
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const form = useForm<SignupFormValues>({
    resolver: zodResolver(signupFormSchema),
    defaultValues: { fullName: "", email: "", homeCity: "", password: "" },
  });

  const onSubmit = () => {
    form.resetField("password");
    setStatusMessage(
      "Registration fields validated. Account provisioning will activate once Amazon Cognito User Pool variables are configured in Phase 2. Passwords are never saved locally."
    );
  };

  return (
    <div className="space-y-4">
      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={() =>
          setStatusMessage(
            googleConfigured
              ? "Redirecting to Google registration..."
              : "Google OAuth registration requires Amazon Cognito federated identity configuration in .env.local."
          )
        }
      >
        <GoogleIcon />
        Sign Up with Google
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
            Full Name
          </label>
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            placeholder="Aarav Kulkarni"
            {...form.register("fullName")}
            className="h-10 w-full rounded-xl border border-slate-200 bg-brand-ice/60 px-3.5 text-sm text-brand-ink focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
          />
          {form.formState.errors.fullName && (
            <p className="mt-1 text-xs font-medium text-rose-600">
              {form.formState.errors.fullName.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="signup-email"
              className="block text-xs font-semibold text-brand-midnight mb-1"
            >
              Email
            </label>
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              placeholder="you@domain.com"
              {...form.register("email")}
              className="h-10 w-full rounded-xl border border-slate-200 bg-brand-ice/60 px-3.5 text-sm text-brand-ink focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
            />
            {form.formState.errors.email && (
              <p className="mt-1 text-xs font-medium text-rose-600">
                {form.formState.errors.email.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="signup-city"
              className="block text-xs font-semibold text-brand-midnight mb-1"
            >
              Primary City
            </label>
            <input
              id="signup-city"
              type="text"
              placeholder="e.g. Pune"
              {...form.register("homeCity")}
              className="h-10 w-full rounded-xl border border-slate-200 bg-brand-ice/60 px-3.5 text-sm text-brand-ink focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
            />
            {form.formState.errors.homeCity && (
              <p className="mt-1 text-xs font-medium text-rose-600">
                {form.formState.errors.homeCity.message}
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
          <input
            id="signup-password"
            type="password"
            autoComplete="new-password"
            placeholder="8+ chars, 1 uppercase, 1 number"
            {...form.register("password")}
            className="h-10 w-full rounded-xl border border-slate-200 bg-brand-ice/60 px-3.5 text-sm text-brand-ink focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
          />
          {form.formState.errors.password && (
            <p className="mt-1 text-xs font-medium text-rose-600">
              {form.formState.errors.password.message}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full">
          Create TripReflow Account
        </Button>
      </form>

      {statusMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-slate-200 bg-brand-ice p-3 text-xs leading-relaxed text-brand-ink"
        >
          <Info className="h-4 w-4 text-brand-royal shrink-0 mt-0.5" />
          <span>{statusMessage}</span>
        </div>
      )}
    </div>
  );
}

export function ForgotPasswordForm() {
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const form = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = () => {
    setStatusMessage(
      "Email syntax verified. Verification-code dispatch requires Amazon Cognito SES/User Pool configuration in Phase 2."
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
            Account Email Address
          </label>
          <input
            id="reset-email"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            {...form.register("email")}
            className="h-11 w-full rounded-xl border border-slate-200 bg-brand-ice/60 px-3.5 text-sm text-brand-ink focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
          />
          {form.formState.errors.email && (
            <p className="mt-1 text-xs font-medium text-rose-600">
              {form.formState.errors.email.message}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full">
          Request Recovery Instructions
        </Button>
      </form>

      {statusMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-slate-200 bg-brand-ice p-3 text-xs leading-relaxed text-brand-ink"
        >
          <Info className="h-4 w-4 text-brand-royal shrink-0 mt-0.5" />
          <span>{statusMessage}</span>
        </div>
      )}
    </div>
  );
}
