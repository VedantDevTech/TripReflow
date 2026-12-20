import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GET as getHealth } from "@/app/api/health/route";
import { SITE_CONFIG } from "@/config/site";
import {
  getServerAuthConfig,
  getServerDynamoConfig,
  getServerIntegrationReadiness,
} from "@/lib/aws/config";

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
});
