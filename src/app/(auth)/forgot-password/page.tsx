import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/shared/auth-shell";
import { ForgotPasswordForm } from "@/components/shared/auth-forms";
import { getServerIntegrationReadiness } from "@/lib/aws/config";

export const metadata: Metadata = {
  title: "Reset Password",
  description: "Recover access to your TripReflow account.",
};

export default function ForgotPasswordPage() {
  const readiness = getServerIntegrationReadiness();

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your registered email address to receive a 6-digit recovery code."
      cognitoConfigured={readiness.cognitoEmailAuth}
      footerPrompt={
        <>
          Remembered your password?{" "}
          <Link
            href="/login"
            className="font-semibold text-brand-royal hover:underline"
          >
            Back to Sign In
          </Link>{" "}
          •{" "}
          <Link
            href="/signup"
            className="font-semibold text-brand-royal hover:underline"
          >
            Create account
          </Link>
        </>
      }
    >
      <ForgotPasswordForm cognitoConfigured={readiness.cognitoEmailAuth} />
    </AuthShell>
  );
}
