import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/shared/auth-shell";
import { SignupForm } from "@/components/shared/auth-forms";
import { getServerIntegrationReadiness } from "@/lib/aws/config";

export const metadata: Metadata = {
  title: "Create Account",
  description: "Create your TripReflow account or try the interactive Guest Demo.",
};

export default function SignupPage() {
  const readiness = getServerIntegrationReadiness();

  return (
    <AuthShell
      title="Create your account"
      subtitle="Save connected journeys and delay alerts, or try our Guest Demo first."
      cognitoConfigured={readiness.cognitoEmailAuth}
      footerPrompt={
        <>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-brand-royal hover:underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      <SignupForm
        cognitoConfigured={readiness.cognitoEmailAuth}
        googleConfigured={readiness.cognitoGoogleOAuth}
      />
    </AuthShell>
  );
}
