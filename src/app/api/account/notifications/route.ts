import { NextResponse } from "next/server";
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

const notificationPrefsSchema = z.object({
  settings: z.object({
    disruptionAlerts: z.boolean(),
    decisionWindowReminders: z.boolean(),
    weatherAdvisories: z.boolean(),
    departureReminders: z.boolean(),
    quietHoursDuringSleep: z.boolean(),
    channels: z.object({
      inApp: z.boolean(),
      email: z.boolean(),
      sms: z.boolean(),
    }),
  }),
  alertEmail: z.string().trim().email().optional(),
  alertPhoneE164: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/, "Enter phone in E.164 format (e.g. +919876543210)")
    .optional(),
  smsConsentGranted: z.boolean().default(false),
  smsConsentTimestampISO: z.string().optional(),
  quietHoursStart24: z.string().regex(/^\d{2}:\d{2}$/).default("23:00"),
  quietHoursEnd24: z.string().regex(/^\d{2}:\d{2}$/).default("06:00"),
});

const markReadSchema = z.union([
  z.object({ action: z.literal("mark_all_read") }),
  z.object({
    action: z.literal("mark_read"),
    notificationId: z.string().trim().min(1).max(120),
    createdAtISO: z.string().trim().min(10).max(64),
  }),
]);

export async function GET() {
  const auth = await requireAuthenticatedApiSession();
  if (!auth.ok) return auth.response;

  if (!dynamoTravelRepository.isConfigured) {
    return NextResponse.json({
      configured: false,
      preferences: null,
      notifications: [],
    });
  }

  try {
    const [preferences, notifications] = await Promise.all([
      dynamoTravelRepository.getNotificationPreferences(auth.session.sub),
      dynamoTravelRepository.listNotifications(auth.session.sub),
    ]);
    return NextResponse.json({
      configured: true,
      preferences: preferences ? stripInternalDbKeys(preferences) : null,
      notifications: stripInternalDbKeysList(notifications),
    });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not load notification data.");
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

  const parsed = notificationPrefsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ?? "Invalid notification preferences.",
      },
      { status: 400 }
    );
  }

  try {
    const saved = await dynamoTravelRepository.upsertNotificationPreferences(
      guard.session.sub,
      parsed.data
    );
    return NextResponse.json({
      ok: true,
      preferences: stripInternalDbKeys(saved),
    });
  } catch (err) {
    return mapAccountRepositoryError(
      err,
      "Could not save notification preferences."
    );
  }
}

export async function PATCH(request: Request) {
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

  const parsed = markReadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "Invalid notification action." },
      { status: 400 }
    );
  }

  try {
    if (parsed.data.action === "mark_all_read") {
      const updatedCount =
        await dynamoTravelRepository.markAllNotificationsRead(
          guard.session.sub
        );
      return NextResponse.json({ ok: true, updatedCount });
    }

    await dynamoTravelRepository.markNotificationRead(
      guard.session.sub,
      parsed.data.createdAtISO,
      parsed.data.notificationId
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return mapAccountRepositoryError(
      err,
      "Could not update notification status."
    );
  }
}
