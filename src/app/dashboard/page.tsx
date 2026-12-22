import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardHome } from "@/components/dashboard/dashboard-home";
import { requireAuthenticatedWorkspace } from "@/lib/auth/workspace-context";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Your connected journeys, transfer risk monitor, and travel analytics.",
};

export default async function DashboardPage() {
  const workspace = await requireAuthenticatedWorkspace();
  const unreadCount = workspace.notifications.filter((n) => !n.isRead).length;

  return (
    <DashboardShell
      mode="authenticated"
      userDisplayName={workspace.profile.preferredName || workspace.profile.fullName}
      userEmail={workspace.profile.email}
      homeCity={workspace.profile.homeCity}
      unreadNotificationsCount={unreadCount}
      headerBanner={
        !workspace.dynamoConfigured ? (
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">
              Temporary session storage active:
            </span>{" "}
            Your profile preferences apply for this browser session. Permanent cross-device storage activates once Amazon DynamoDB is configured.
          </p>
        ) : undefined
      }
    >
      <DashboardHome
        mode="authenticated"
        profile={workspace.profile}
        journeys={workspace.journeys}
        notifications={workspace.notifications}
        expenses={workspace.expenses}
        history={workspace.history}
        favourites={workspace.favourites}
        recentSearches={workspace.recentSearches}
      />
    </DashboardShell>
  );
}
