import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/shared/auth-shell";
import { ForgotPasswordForm } from "@/components/shared/auth-forms";
import { getServerIntegrationReadiness } from "@/lib/aws/config";

export const metadata: Metadata = {
  title: "Password Recovery",
  description: "Recover access to your TripReflow account.",
};

export default function ForgotPasswordPage() {
  const readiness = getServerIntegrationReadiness();

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your registered email address for Cognito password recovery."
      cognitoConfigured={readiness.cognitoEmailAuth}
      footerPrompt={
        <>
          Remembered your credentials?{" "}
          <Link
            href="/login"
            className="font-semibold text-brand-royal hover:underline"
          >
            Return to Sign In
          </Link>
        </>
      }
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
