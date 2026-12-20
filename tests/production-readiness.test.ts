import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GET as getHealth } from "@/app/api/health/route";
import { SITE_CONFIG } from "@/config/site";
import {
  LANDING_FAQ_ITEMS,
  PROBLEM_SOLUTION_STORIES,
} from "@/data/demo/content";
import {
  FOUNDER_MISSION_ITINERARY,
  FOUNDER_MISSION_PROMPT,
  MISSION_CONSTRAINTS_SUMMARY,
} from "@/data/demo/mission-planner";
import { DEMO_STATIONS } from "@/data/demo/stations";
import {
  DEFAULT_HACKATHON_SIM_INPUT,
  simulateHackathonMission,
} from "@/features/simulation/hackathon-mission-sim";
import {
  getServerAuthConfig,
  getServerDynamoConfig,
  getServerIntegrationReadiness,
} from "@/lib/aws/config";
import { getGuestDemoSnapshot } from "@/lib/db/demo-provider";

describe("Phase 3B — Production Readiness, Domain & Health Endpoint", () => {
  it("configures official production domain tripreflow.vedantai.me and Guest Demo URL", () => {
    expect(SITE_CONFIG.url).toBe("https://tripreflow.vedantai.me");
    expect(SITE_CONFIG.guestDemoUrl).toBe("https://tripreflow.vedantai.me/demo");
    expect(SITE_CONFIG.repoUrl).toBe(
      "https://github.com/VedantDevTech/TripReflow"
    );
    expect(SITE_CONFIG.localUrl).toBe("http://localhost:3001");
  });

  it("removes all outdated velourastores.in domain references from env templates and setup docs", () => {
    const repoRoot = process.cwd();
    const filesToAudit = [
      ".env.example",
      ".env.production.example",
      "src/app/api/auth/callback/cognito/route.ts",
      "docs/AUTH_SETUP.md",
      "docs/AWS_SETUP.md",
      "docs/EC2_DEPLOYMENT.md",
    ];

    for (const relPath of filesToAudit) {
      const content = fs.readFileSync(path.join(repoRoot, relPath), "utf8");
      expect(content).not.toContain("velourastores.in");
      expect(content).toContain("tripreflow.vedantai.me");
    }
  });

  it("verifies EC2 deployment suite binds strictly to 127.0.0.1:3001 and uses LF bash scripts", () => {
    const repoRoot = process.cwd();
    const pm2ConfigRaw = fs.readFileSync(
      path.join(repoRoot, "ecosystem.config.cjs"),
      "utf8"
    );
    expect(pm2ConfigRaw).toContain('name: "tripreflow"');
    expect(pm2ConfigRaw).toContain('cwd: "/var/www/tripreflow"');
    expect(pm2ConfigRaw).toContain("start -H 127.0.0.1 -p 3001");
    expect(pm2ConfigRaw).not.toContain("0.0.0.0:3001");

    const nginxRaw = fs.readFileSync(
      path.join(repoRoot, "deploy/nginx/tripreflow.conf"),
      "utf8"
    );
    expect(nginxRaw).toContain("server_name tripreflow.vedantai.me;");
    expect(nginxRaw).toContain("proxy_pass http://127.0.0.1:3001;");

    const scripts = [
      "deploy/setup-ubuntu.sh",
      "deploy/deploy.sh",
      "deploy/update.sh",
      "deploy/rollback.sh",
    ];
    for (const scriptPath of scripts) {
      const scriptContent = fs.readFileSync(
        path.join(repoRoot, scriptPath),
        "utf8"
      );
      expect(scriptContent.startsWith("#!/usr/bin/env bash\n")).toBe(true);
      expect(scriptContent).not.toContain("\r\n");
      expect(scriptContent).toContain("set -euo pipefail");
    }
  });

  it("returns strictly non-sensitive health payload on GET /api/health without leaking environment secrets", async () => {
    const prevSecret = process.env.AUTH_SESSION_SECRET;
    const prevAwsSecret = process.env.AWS_SECRET_ACCESS_KEY;
    process.env.AUTH_SESSION_SECRET = "TOP_SECRET_CANARY_TOKEN_VALUE_998877";
    process.env.AWS_SECRET_ACCESS_KEY = "AWS_SUPER_SECRET_CANARY_KEY_554433";

    try {
      const response = await getHealth();
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toContain("no-store");

      const rawBody = await response.text();
      expect(rawBody).not.toContain("TOP_SECRET_CANARY_TOKEN_VALUE_998877");
      expect(rawBody).not.toContain("AWS_SUPER_SECRET_CANARY_KEY_554433");

      const payload = JSON.parse(rawBody) as Record<string, unknown>;
      expect(Object.keys(payload).sort()).toEqual([
        "application",
        "status",
        "timestamp",
        "version",
      ]);
      expect(payload.application).toBe("TripReflow");
      expect(payload.status).toBe("operational");
      expect(payload.version).toBe(SITE_CONFIG.version);
      expect(typeof payload.timestamp).toBe("string");
      expect(Number.isNaN(Date.parse(payload.timestamp as string))).toBe(false);
    } finally {
      if (prevSecret === undefined) {
        delete process.env.AUTH_SESSION_SECRET;
      } else {
        process.env.AUTH_SESSION_SECRET = prevSecret;
      }
      if (prevAwsSecret === undefined) {
        delete process.env.AWS_SECRET_ACCESS_KEY;
      } else {
        process.env.AWS_SECRET_ACCESS_KEY = prevAwsSecret;
      }
    }
  });

  it("handles missing optional AWS credentials gracefully without crashing server readiness checks", () => {
    const savedEnv = { ...process.env };
    try {
      delete process.env.COGNITO_USER_POOL_ID;
      delete process.env.COGNITO_CLIENT_ID;
      delete process.env.COGNITO_CLIENT_SECRET;
      delete process.env.COGNITO_DOMAIN;
      delete process.env.AUTH_SESSION_SECRET;
      delete process.env.DYNAMODB_MAIN_TABLE;
      delete process.env.AWS_ACCESS_KEY_ID;
      delete process.env.AWS_SECRET_ACCESS_KEY;
      process.env.NEXT_PUBLIC_APP_URL = "https://tripreflow.vedantai.me";

      const authCfg = getServerAuthConfig();
      expect(authCfg.isEmailAuthReady).toBe(false);
      expect(authCfg.isGoogleOAuthReady).toBe(false);
      expect(authCfg.redirectUri).toBe(
        "https://tripreflow.vedantai.me/api/auth/callback/cognito"
      );
      expect(authCfg.logoutUri).toBe("https://tripreflow.vedantai.me/login");

      const dynamoCfg = getServerDynamoConfig();
      expect(dynamoCfg.isReady).toBe(false);

      const readiness = getServerIntegrationReadiness();
      expect(readiness.cognitoEmailAuth).toBe(false);
      expect(readiness.dynamoDbPersistence).toBe(false);
      expect(readiness.openMeteoLiveWeather).toBe(true);
    } finally {
      process.env = savedEnv;
    }
  });

  it("ensures customer-facing demo datasets, simulation outputs, and UI components use generalized commercial TravelTech terminology", () => {
    const bannedUiTerms = [
      /\bEDM\b/i,
      /\bTechfest\b/i,
      /\bCoditas\b/i,
      /\bGoogle Hackathon\b/i,
      /\bGemini Sprint\b/i,
      /\bIIT Bombay\b/i,
      /\bGuest Judge\b/i,
      /\bJudge Scenarios\b/i,
      /\bJudge Workspace\b/i,
      /\bFounder Journey\b/i,
      /\bFounder Scenario\b/i,
    ];

    expect(FOUNDER_MISSION_PROMPT).toContain(
      "I have an evening event in Mumbai that ends at 10 PM and an important business meeting in Pune tomorrow at 9 AM."
    );

    const guestSnapshot = getGuestDemoSnapshot();
    const stationDisplayStrings = DEMO_STATIONS.flatMap((s) => [
      s.name,
      ...(s.nearbyConnectors?.map((c) => c.summary) ?? []),
    ]);

    const baselineSim = simulateHackathonMission(DEFAULT_HACKATHON_SIM_INPUT);
    const disruptedSim = simulateHackathonMission({
      ...DEFAULT_HACKATHON_SIM_INPUT,
      edmLateMinutes: 90,
      missedAlarm: true,
      metroDisruption: true,
      budgetLimitINR: 1200,
    });

    const visiblePayloads = JSON.stringify({
      FOUNDER_MISSION_PROMPT,
      FOUNDER_MISSION_ITINERARY,
      MISSION_CONSTRAINTS_SUMMARY,
      PROBLEM_SOLUTION_STORIES,
      LANDING_FAQ_ITEMS,
      stationDisplayStrings,
      profile: guestSnapshot.profile,
      journeyTitlesAndNames: guestSnapshot.journeys.map((j) => ({
        title: j.title,
        originName: j.originName,
        destinationName: j.destinationName,
      })),
      notifications: guestSnapshot.notifications.map((n) => ({
        title: n.title,
        message: n.message,
      })),
      expenses: guestSnapshot.expenses.map((e) => e.label),
      history: guestSnapshot.history.map((h) => ({
        title: h.title,
        detail: h.detail,
      })),
      baselineHeadline: baselineSim.headline,
      baselineRecommendation: baselineSim.recommendation,
      baselineSteps: baselineSim.steps.map((s) => ({
        from: s.from,
        to: s.to,
        note: s.note,
      })),
      disruptedHeadline: disruptedSim.headline,
      disruptedRecommendation: disruptedSim.recommendation,
      disruptedAlternatives: disruptedSim.allEvaluatedAlternatives.map((a) => ({
        title: a.title,
        summary: a.summary,
        rejectionReason: a.rejectionReason,
      })),
    });

    for (const pattern of bannedUiTerms) {
      expect(visiblePayloads).not.toMatch(pattern);
    }

    expect(visiblePayloads).toContain("Event Venue, Powai");
    expect(visiblePayloads).toContain("Office, Pune");

    const repoRoot = process.cwd();
    const uiFilesToCheck = [
      "src/app/demo/page.tsx",
      "src/components/dashboard/guest-scenarios-panel.tsx",
      "src/components/dashboard/guest-demo-hub.tsx",
      "src/components/dashboard/dashboard-shell.tsx",
      "src/components/landing/mission-planner-section.tsx",
      "src/components/dashboard/weather-intelligence-view.tsx",
    ];

    for (const relPath of uiFilesToCheck) {
      const srcText = fs.readFileSync(path.join(repoRoot, relPath), "utf8");
      for (const pattern of bannedUiTerms) {
        expect(srcText, `Unexpected match ${pattern} in ${relPath}`).not.toMatch(
          pattern
        );
      }
    }

    const scenariosPanelText = fs.readFileSync(
      path.join(repoRoot, "src/components/dashboard/guest-scenarios-panel.tsx"),
      "utf8"
    );
    expect(scenariosPanelText).toContain("Winter Fog &amp; Missed Connections");
    expect(scenariosPanelText).toContain("Smart Journey Simulator");
    expect(scenariosPanelText).toContain("Event Delay");
    expect(scenariosPanelText).toContain("Available Rest Duration");
    expect(scenariosPanelText).toContain("Destination Arrival");
  });

  it("supports dynamic Required Arrival Time and Missed Connection controls in Smart Journey Simulator", () => {
    const forcedMiss = simulateHackathonMission({
      ...DEFAULT_HACKATHON_SIM_INPUT,
      forceMissedConnection: true,
    });
    expect(forcedMiss.missedThaneExpress).toBe(true);

    const stricterDeadline = simulateHackathonMission({
      ...DEFAULT_HACKATHON_SIM_INPUT,
      requiredArrivalMinutesFromMidnight: 495, // 08:15 AM
    });
    // Baseline arrives at 08:21 AM -> misses a stricter 08:15 AM required arrival time by 6m
    expect(stricterDeadline.meetsReportingDeadline).toBe(false);
    expect(stricterDeadline.headline).toContain("08:15 AM required arrival time");
  });
});
