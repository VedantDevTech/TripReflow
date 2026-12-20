import { describe, expect, it } from "vitest";
import {
  FOOTER_NAVIGATION,
  LANDING_NAV_ITEMS,
  PLATFORM_ROUTE_REGISTRY,
} from "@/config/navigation";
import { MULTIMODAL_COMPARISON_OPTIONS } from "@/data/demo/multimodal";
import {
  FOUNDER_MISSION_ITINERARY,
  MISSION_OPTIMIZATION_METRICS,
} from "@/data/demo/mission-planner";
import {
  HOW_IT_WORKS_STEPS,
  LANDING_FAQ_ITEMS,
  PROBLEM_SOLUTION_STORIES,
  SIGNATURE_FEATURES,
} from "@/data/demo/content";
import {
  DIGITAL_TWIN_SCENARIOS,
  HERO_CORRIDOR_DEMO,
  HERO_STATION_SPOTS,
} from "@/data/demo/digital-twin";

const VALID_ACTIVE_PATHS = new Set([
  "/",
  "/demo",
  "/login",
  "/signup",
  "/forgot-password",
  "/privacy",
  "/terms",
]);

const VALID_LANDING_ANCHORS = new Set([
  "#home",
  "#journey-search",
  "#fog-simulator",
  "#multimodal-comparison",
  "#mission-planner",
  "#digital-twin",
  "#features",
  "#how-it-works",
  "#dashboard-preview",
  "#faq",
]);

function isValidHref(href: string): boolean {
  if (VALID_ACTIVE_PATHS.has(href)) return true;
  if (href.startsWith("/#")) {
    return VALID_LANDING_ANCHORS.has(href.slice(1));
  }
  return false;
}

describe("Navigation & Route Architecture Integrity", () => {
  it("ensures every header and footer navigation link resolves to an active Phase 1 route or section anchor", () => {
    for (const item of LANDING_NAV_ITEMS) {
      expect(isValidHref(item.href)).toBe(true);
    }

    const footerLinks = [
      ...FOOTER_NAVIGATION.product,
      ...FOOTER_NAVIGATION.resources,
      ...FOOTER_NAVIGATION.support,
      ...FOOTER_NAVIGATION.legal,
    ];

    for (const link of footerLinks) {
      expect(isValidHref(link.href)).toBe(true);
    }
  });

  it("preserves all 20 required future and active application routes in the platform registry", () => {
    const registeredPaths = new Set(PLATFORM_ROUTE_REGISTRY.map((r) => r.path));
    const requiredRoutes = [
      "/login",
      "/signup",
      "/dashboard",
      "/plan",
      "/mission-planner",
      "/routes",
      "/live-journey",
      "/recovery",
      "/simulator",
      "/weather",
      "/assistant",
      "/journeys",
      "/documents",
      "/expenses",
      "/groups",
      "/community",
      "/notifications",
      "/settings",
      "/demo",
    ];

    for (const path of requiredRoutes) {
      expect(registeredPaths.has(path)).toBe(true);
    }
  });
});

describe("Landing Section Dataset Completeness", () => {
  it("contains all 6 required multimodal combinations marked as illustrative demo data", () => {
    const labels = MULTIMODAL_COMPARISON_OPTIONS.map((o) => o.combinationLabel);
    expect(labels).toEqual([
      "Train + Train",
      "Bus + Train",
      "Train + Flight",
      "Bus + Bus",
      "Train + Train + Bus",
      "Cab + Flight + Cab",
    ]);

    for (const option of MULTIMODAL_COMPARISON_OPTIONS) {
      expect(option.isIllustrativeDemo).toBe(true);
    }
  });

  it("satisfies the ₹1,500 budget cap and 9-stage structure in the Founder Mission Planner preview", () => {
    expect(FOUNDER_MISSION_ITINERARY).toHaveLength(9);
    const summedSpend = FOUNDER_MISSION_ITINERARY.reduce(
      (sum, step) => sum + step.costINR,
      0
    );
    expect(summedSpend).toBe(MISSION_OPTIMIZATION_METRICS.totalEstimatedCostINR);
    expect(summedSpend).toBeLessThanOrEqual(1500);
  });

  it("provides all 3 problem stories, 9 signature features, 4 workflow steps, and 9 FAQ items", () => {
    expect(PROBLEM_SOLUTION_STORIES).toHaveLength(3);
    expect(SIGNATURE_FEATURES).toHaveLength(9);
    expect(HOW_IT_WORKS_STEPS).toHaveLength(4);
    expect(LANDING_FAQ_ITEMS).toHaveLength(9);
  });

  it("enforces Phase 2A human-friendly traveller terminology across hero and digital twin datasets", () => {
    expect(HERO_CORRIDOR_DEMO.badge).toBe("Interactive Journey Demo");
    expect(DIGITAL_TWIN_SCENARIOS.normal.label).toBe("On time");
    expect(HERO_STATION_SPOTS).toHaveLength(5);

    const serializedPublicDemoText = JSON.stringify({
      HERO_CORRIDOR_DEMO,
      DIGITAL_TWIN_SCENARIOS,
      PROBLEM_SOLUTION_STORIES,
      SIGNATURE_FEATURES,
      LANDING_FAQ_ITEMS,
    });
    expect(serializedPublicDemoText).not.toContain("Cab Bridge");
    expect(serializedPublicDemoText).not.toContain("Nominal Operations");
    expect(serializedPublicDemoText).not.toContain("Amazon Cognito");
    expect(serializedPublicDemoText).not.toContain("Amazon Bedrock");
  });
});
