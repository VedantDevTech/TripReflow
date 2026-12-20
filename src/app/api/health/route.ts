import { NextResponse } from "next/server";
import { SITE_CONFIG } from "@/config/site";

export const dynamic = "force-dynamic";

/**
 * Lightweight, non-sensitive production health check for Nginx, PM2, and EC2 deployment scripts.
 * Strictly returns ONLY application name, operational status, version, and ISO timestamp.
 * Never returns environment variable values, host internals, or secrets.
 */
export async function GET() {
  return NextResponse.json(
    {
      application: SITE_CONFIG.name,
      status: "operational",
      version: SITE_CONFIG.version,
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
