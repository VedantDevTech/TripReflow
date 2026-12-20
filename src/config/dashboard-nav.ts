import {
  Activity,
  Bell,
  Bot,
  CloudFog,
  Compass,
  FileText,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  MapPin,
  MessageSquareWarning,
  RefreshCcwDot,
  Route,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type WorkspaceSectionId =
  | "dashboard"
  | "plan"
  | "mission-planner"
  | "routes"
  | "live-journey"
  | "weather"
  | "recovery"
  | "simulator"
  | "assistant"
  | "journeys"
  | "documents"
  | "expenses"
  | "groups"
  | "community"
  | "notifications"
  | "settings"
  | "help";

export interface DashboardNavItem {
  id: WorkspaceSectionId;
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
}

export interface DashboardNavGroup {
  groupLabel: string;
  items: DashboardNavItem[];
}

export const DASHBOARD_SIDEBAR_GROUPS: DashboardNavGroup[] = [
  {
    groupLabel: "OVERVIEW",
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
      },
    ],
  },
  {
    groupLabel: "PLAN",
    items: [
      {
        id: "plan",
        label: "Plan Journey",
        href: "/plan",
        icon: MapPin,
      },
      {
        id: "mission-planner",
        label: "AI Mission Planner",
        href: "/mission-planner",
        icon: Sparkles,
        badge: "Preview",
      },
      {
        id: "routes",
        label: "Route Explorer",
        href: "/routes",
        icon: Route,
      },
    ],
  },
  {
    groupLabel: "MONITOR",
    items: [
      {
        id: "live-journey",
        label: "Live Journey",
        href: "/live-journey",
        icon: Activity,
      },
      {
        id: "weather",
        label: "Weather Intelligence",
        href: "/weather",
        icon: CloudFog,
      },
      {
        id: "recovery",
        label: "Recovery Center",
        href: "/recovery",
        icon: RefreshCcwDot,
      },
    ],
  },
  {
    groupLabel: "INTELLIGENCE",
    items: [
      {
        id: "simulator",
        label: "What-If Simulator",
        href: "/simulator",
        icon: SlidersHorizontal,
      },
      {
        id: "assistant",
        label: "AI Travel Copilot",
        href: "/assistant",
        icon: Bot,
        badge: "Preview",
      },
    ],
  },
  {
    groupLabel: "PERSONAL",
    items: [
      {
        id: "journeys",
        label: "My Journeys",
        href: "/journeys",
        icon: FolderKanban,
      },
      {
        id: "documents",
        label: "Travel Documents",
        href: "/documents",
        icon: FileText,
        badge: "Soon",
      },
      {
        id: "expenses",
        label: "Travel Expenses",
        href: "/expenses",
        icon: Wallet,
      },
    ],
  },
  {
    groupLabel: "CONNECT",
    items: [
      {
        id: "groups",
        label: "Family & Groups",
        href: "/groups",
        icon: Users,
      },
      {
        id: "community",
        label: "Community Reports",
        href: "/community",
        icon: MessageSquareWarning,
        badge: "Preview",
      },
    ],
  },
  {
    groupLabel: "SYSTEM",
    items: [
      {
        id: "notifications",
        label: "Notifications",
        href: "/notifications",
        icon: Bell,
      },
      {
        id: "settings",
        label: "Settings",
        href: "/settings",
        icon: Settings,
      },
      {
        id: "help",
        label: "Help & Support",
        href: "/help",
        icon: HelpCircle,
      },
    ],
  },
];

export const MOBILE_BOTTOM_NAV_ITEMS: {
  id: WorkspaceSectionId;
  label: string;
  href: string;
  icon: LucideIcon;
}[] = [
  { id: "dashboard", label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { id: "plan", label: "Plan", href: "/plan", icon: Compass },
  { id: "live-journey", label: "Live", href: "/live-journey", icon: Activity },
  { id: "simulator", label: "Simulate", href: "/simulator", icon: SlidersHorizontal },
  { id: "settings", label: "Settings", href: "/settings", icon: Settings },
];
