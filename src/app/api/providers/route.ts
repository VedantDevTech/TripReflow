import { NextResponse } from "next/server";
import { listProviderDescriptors } from "@/lib/providers/registry";

/**
 * GET /api/providers
 * Exposes non-sensitive integration readiness, capabilities, and authorization models
 * for all 10 domain provider adapters (never exposes secret values).
 */
export async function GET() {
  const providers = listProviderDescriptors();
  return NextResponse.json(
    {
      ok: true,
      timestampISO: new Date().toISOString(),
      providers,
    },
    {
      headers: { "Cache-Control": "no-store" },
    }
  );
}
