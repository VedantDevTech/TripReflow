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
    >
      <DashboardHome
        mode="authenticated"
        profile={workspace.profile}
        journeys={workspace.journeys}
        notifications={workspace.notifications}
        expenses={workspace.expenses}
        history={workspace.history}
      />
    </DashboardShell>
  );
}
