export interface NavItem {
  label: string;
  href: string;
  sectionId?: string;
}

export const LANDING_NAV_ITEMS: NavItem[] = [
  { label: "Home", href: "/#home", sectionId: "home" },
  { label: "Features", href: "/#features", sectionId: "features" },
  { label: "How It Works", href: "/#how-it-works", sectionId: "how-it-works" },
  { label: "Live Demo", href: "/#fog-simulator", sectionId: "fog-simulator" },
  { label: "FAQ", href: "/#faq", sectionId: "faq" },
];

export const FOOTER_NAVIGATION = {
  product: [
    { label: "Journey Search", href: "/#journey-search" },
    { label: "Fog Mode Simulator", href: "/#fog-simulator" },
    { label: "Multimodal Comparison", href: "/#multimodal-comparison" },
    { label: "AI Mission Planner", href: "/#mission-planner" },
    { label: "Journey Digital Twin", href: "/#digital-twin" },
  ],
  resources: [
    { label: "How TripReflow Works", href: "/#how-it-works" },
    { label: "Interactive Guest Demo", href: "/demo" },
    { label: "Dashboard Preview", href: "/#dashboard-preview" },
    { label: "Frequently Asked Questions", href: "/#faq" },
  ],
  support: [
    { label: "Account Sign In", href: "/login" },
    { label: "Create Account", href: "/signup" },
    { label: "Password Assistance", href: "/forgot-password" },
  ],
  legal: [
    { label: "Privacy Policy", href: "/privacy" },
    { label: "Terms of Service", href: "/terms" },
  ],
} as const;

export type PlatformRoutePhase = "phase_1_active" | "phase_2_planned" | "phase_3_planned";

export interface PlatformRouteDescriptor {
  path: string;
  title: string;
  phase: PlatformRoutePhase;
  moduleRef: string;
}

/**
 * Architectural registry preserving all 20 planned application routes
 * so navigation guards and workspace routers scale cleanly in Phase 2 & 3.
 * Only `phase_1_active` routes are linked from public navigation.
 */
export const PLATFORM_ROUTE_REGISTRY: PlatformRouteDescriptor[] = [
  { path: "/", title: "Public Landing Experience", phase: "phase_1_active", moduleRef: "Core" },
  { path: "/demo", title: "Interactive Guest Workspace", phase: "phase_1_active", moduleRef: "Modules 01, 04, 09, 20" },
  { path: "/login", title: "Sign In", phase: "phase_1_active", moduleRef: "Cognito Auth Entry" },
  { path: "/signup", title: "Create Account", phase: "phase_1_active", moduleRef: "Cognito Registration Entry" },
  { path: "/forgot-password", title: "Account Recovery", phase: "phase_1_active", moduleRef: "Cognito Password Flow" },
  { path: "/dashboard", title: "Traveller Command Center", phase: "phase_2_planned", moduleRef: "Modules 03, 12, 17" },
  { path: "/plan", title: "Multimodal Journey Planner", phase: "phase_2_planned", moduleRef: "Modules 01, 08, 19" },
  { path: "/mission-planner", title: "AI Mission Planner", phase: "phase_3_planned", moduleRef: "Modules 02, 07" },
  { path: "/routes", title: "Interconnected Route Explorer", phase: "phase_2_planned", moduleRef: "Modules 19, 20, 21, 22" },
  { path: "/live-journey", title: "Journey Digital Twin", phase: "phase_2_planned", moduleRef: "Modules 03, 23, 27" },
  { path: "/recovery", title: "Disruption Recovery Center", phase: "phase_2_planned", moduleRef: "Modules 05, 06, 24, 25, 26" },
  { path: "/simulator", title: "Standalone What-If Simulator", phase: "phase_2_planned", moduleRef: "Module 09" },
  { path: "/weather", title: "Winter Fog & Corridor Weather", phase: "phase_2_planned", moduleRef: "Module 10" },
  { path: "/assistant", title: "Multilingual AI Travel Copilot", phase: "phase_3_planned", moduleRef: "Module 13" },
  { path: "/journeys", title: "Saved & Past Journeys", phase: "phase_2_planned", moduleRef: "Modules 01, 27" },
  { path: "/documents", title: "Ticket & PNR Vault", phase: "phase_3_planned", moduleRef: "Module 14" },
  { path: "/expenses", title: "Travel Financial & TDR Center", phase: "phase_2_planned", moduleRef: "Module 17" },
  { path: "/groups", title: "Family & Group Journeys", phase: "phase_3_planned", moduleRef: "Module 15" },
  { path: "/community", title: "Community Disruption Reports", phase: "phase_3_planned", moduleRef: "Module 16" },
  { path: "/notifications", title: "Smart Threshold Alerts", phase: "phase_3_planned", moduleRef: "Module 18" },
  { path: "/settings", title: "Preferences & Accessibility", phase: "phase_2_planned", moduleRef: "Personalized Pacing" },
];
