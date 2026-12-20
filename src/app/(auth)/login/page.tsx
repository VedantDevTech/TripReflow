import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/shared/auth-shell";
import { LoginForm } from "@/components/shared/auth-forms";
import { getServerIntegrationReadiness } from "@/lib/aws/config";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to TripReflow or continue directly to the Guest Demo.",
};

export default function LoginPage() {
  const readiness = getServerIntegrationReadiness();

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to view saved journeys, or continue straight to the Guest Demo."
      cognitoConfigured={readiness.cognitoEmailAuth}
      footerPrompt={
        <>
          Don&apos;t have an account yet?{" "}
          <Link
            href="/signup"
            className="font-semibold text-brand-royal hover:underline"
          >
            Create account
          </Link>
        </>
      }
    >
      <LoginForm
        cognitoConfigured={readiness.cognitoEmailAuth}
        googleConfigured={readiness.cognitoGoogleOAuth}
      />
    </AuthShell>
  );
}
