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

const expenseCategorySchema = z.enum([
  "rail",
  "flight",
  "bus",
  "metro",
  "local_cab_auto",
  "accommodation",
  "food",
  "miscellaneous",
  "recovery_delta",
]);

const expenseSchema = z.object({
  expenseId: z.string().trim().min(2).max(80),
  journeyId: z.string().trim().max(120).optional(),
  category: expenseCategorySchema,
  label: z.string().trim().min(2).max(160),
  amountINR: z.number().min(0).max(1_000_000),
  estimatedAmountINR: z.number().min(0).max(1_000_000).optional(),
  incurredDateISO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(300).optional(),
  isRefundEligible: z.boolean().optional(),
});

const patchExpenseSchema = expenseSchema.extend({
  previousDateISO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function GET() {
  const auth = await requireAuthenticatedApiSession();
  if (!auth.ok) return auth.response;

  if (!dynamoTravelRepository.isConfigured) {
    return NextResponse.json({ configured: false, expenses: [] });
  }

  try {
    const expenses = await dynamoTravelRepository.listExpenses(
      auth.session.sub
    );
    return NextResponse.json({
      configured: true,
      expenses: stripInternalDbKeysList(expenses),
    });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not load travel expenses.");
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

  const parsed = expenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid travel expense.",
      },
      { status: 400 }
    );
  }

  try {
    const saved = await dynamoTravelRepository.recordTravelExpense(
      guard.session.sub,
      parsed.data
    );
    return NextResponse.json({
      ok: true,
      expense: stripInternalDbKeys(saved),
    });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not record travel expense.");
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

  const parsed = patchExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid expense update.",
      },
      { status: 400 }
    );
  }

  try {
    const { previousDateISO, ...expenseData } = parsed.data;
    const saved = await dynamoTravelRepository.updateTravelExpense(
      guard.session.sub,
      previousDateISO,
      expenseData
    );
    return NextResponse.json({
      ok: true,
      expense: stripInternalDbKeys(saved),
    });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not update travel expense.");
  }
}

export async function DELETE(request: NextRequest) {
  const guard = await requireMutatingAccountApiGuard(request);
  if (!guard.ok) return guard.response;

  const incurredDateISO = request.nextUrl.searchParams
    .get("incurredDateISO")
    ?.trim();
  const expenseId = request.nextUrl.searchParams.get("expenseId")?.trim();

  if (!incurredDateISO || !expenseId) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Both incurredDateISO and expenseId are required.",
      },
      { status: 400 }
    );
  }

  try {
    await dynamoTravelRepository.deleteTravelExpense(
      guard.session.sub,
      incurredDateISO,
      expenseId
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not delete travel expense.");
  }
}
