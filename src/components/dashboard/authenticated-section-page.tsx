import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { SettingsView } from "@/components/dashboard/settings-view";
import { WorkspaceSectionRenderer } from "@/components/dashboard/workspace-sections";
import type { WorkspaceSectionId } from "@/config/dashboard-nav";
import { requireAuthenticatedWorkspace } from "@/lib/auth/workspace-context";

export async function AuthenticatedSectionPage({
  section,
}: {
  section: Exclude<WorkspaceSectionId, "dashboard">;
}) {
  const workspace = await requireAuthenticatedWorkspace();
  const unreadCount = workspace.notifications.filter((n) => !n.isRead).length;

  return (
    <DashboardShell
      mode="authenticated"
      userDisplayName={
        workspace.profile.preferredName || workspace.profile.fullName
      }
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
      {section === "settings" ? (
        <SettingsView
          isGuestMode={false}
          dynamoConfigured={workspace.dynamoConfigured}
          initialProfile={workspace.profile}
          initialPreferences={workspace.preferences}
        />
      ) : (
        <WorkspaceSectionRenderer
          section={section}
          mode="authenticated"
          journeys={workspace.journeys}
          expenses={workspace.expenses}
          notifications={workspace.notifications}
          favourites={workspace.favourites}
          recentSearches={workspace.recentSearches}
          defaultBudgetINR={workspace.preferences.defaultBudgetINR}
        />
      )}
    </DashboardShell>
  );
}
