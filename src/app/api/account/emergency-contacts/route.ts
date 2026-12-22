import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  mapAccountRepositoryError,
  requireAuthenticatedApiSession,
  requireMutatingAccountApiGuard,
} from "@/lib/auth/account-api-guard";
import { dynamoTravelRepository } from "@/lib/db/dynamodb-repository";
import {
  stripInternalDbKeys,
  stripInternalDbKeysList,
} from "@/lib/db/sanitize";

const emergencyContactSchema = z.object({
  contactId: z.string().trim().min(2).max(80),
  contactName: z.string().trim().min(2).max(120),
  relationship: z.string().trim().min(2).max(60),
  phoneE164: z
    .string()
    .trim()
    .regex(
      /^\+[1-9]\d{7,14}$/,
      "Enter phone in international E.164 format (e.g. +919876543210)"
    ),
  email: z.string().trim().email().optional(),
  notifyOnSevereDisruption: z.boolean().default(true),
  notifyOnMissedLastConnection: z.boolean().default(true),
  consentGranted: z.boolean(),
  consentStatement: z.string().trim().min(10).max(400),
  consentTimestampISO: z.string().trim().min(10).max(64),
});

export async function GET() {
  const auth = await requireAuthenticatedApiSession();
  if (!auth.ok) return auth.response;

  if (!dynamoTravelRepository.isConfigured) {
    return NextResponse.json({ configured: false, contacts: [] });
  }

  try {
    const contacts = await dynamoTravelRepository.listEmergencyContacts(
      auth.session.sub
    );
    return NextResponse.json({
      configured: true,
      contacts: stripInternalDbKeysList(contacts),
    });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not load emergency contacts.");
  }
}

export async function POST(request: Request) {
  const guard = await requireMutatingAccountApiGuard(request);
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = emergencyContactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ?? "Invalid emergency contact details.",
      },
      { status: 400 }
    );
  }

  try {
    const saved = await dynamoTravelRepository.upsertEmergencyContact(
      guard.session.sub,
      parsed.data
    );
    return NextResponse.json({
      ok: true,
      contact: stripInternalDbKeys(saved),
    });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not save emergency contact.");
  }
}

export async function DELETE(request: NextRequest) {
  const guard = await requireMutatingAccountApiGuard(request);
  if (!guard.ok) return guard.response;

  const contactId = request.nextUrl.searchParams.get("contactId")?.trim();
  if (!contactId) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "Missing contactId parameter." },
      { status: 400 }
    );
  }

  try {
    await dynamoTravelRepository.deleteEmergencyContact(
      guard.session.sub,
      contactId
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not delete emergency contact.");
  }
}
