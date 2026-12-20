import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/shared/auth-shell";
import { LoginForm } from "@/components/shared/auth-forms";
import { getServerIntegrationReadiness } from "@/lib/aws/config";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to TripReflow or continue directly to the Guest Demo workspace.",
};

export default function LoginPage() {
  const readiness = getServerIntegrationReadiness();

  return (
    <AuthShell
      title="Sign in to TripReflow"
      subtitle="Access saved journeys and alerts, or launch Guest Demo immediately."
      cognitoConfigured={readiness.cognitoEmailAuth}
      footerPrompt={
        <>
          New to TripReflow?{" "}
          <Link
            href="/signup"
            className="font-semibold text-brand-royal hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      <LoginForm googleConfigured={readiness.cognitoGoogleOAuth} />
    </AuthShell>
  );
}
