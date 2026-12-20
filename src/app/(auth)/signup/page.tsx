import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/shared/auth-shell";
import { SignupForm } from "@/components/shared/auth-forms";
import { getServerIntegrationReadiness } from "@/lib/aws/config";

export const metadata: Metadata = {
  title: "Create Account",
  description: "Prepare your TripReflow account or try the interactive Guest Demo.",
};

export default function SignupPage() {
  const readiness = getServerIntegrationReadiness();

  return (
    <AuthShell
      title="Create your account"
      subtitle="Set up your traveller profile or explore the interactive demo without signing up."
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
      <SignupForm googleConfigured={readiness.cognitoGoogleOAuth} />
    </AuthShell>
  );
}
