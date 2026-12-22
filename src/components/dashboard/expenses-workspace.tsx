"use client";

import * as React from "react";
import {
  AlertTriangle,
  Download,
  Edit3,
  Loader2,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { accountApiFetch, generateClientRecordId } from "@/lib/account/client";
import type {
  ExpenseCategory,
  SavedJourneyRecord,
  TravelExpenseRecord,
} from "@/types/account";
import { cn, formatINR } from "@/lib/utils";

interface ExpensesWorkspaceProps {
  mode: "authenticated" | "guest";
  initialExpenses: TravelExpenseRecord[];
  journeys: SavedJourneyRecord[];
  defaultBudgetINR?: number;
}

const CATEGORY_OPTIONS: { value: ExpenseCategory; label: string; color: string }[] = [
  { value: "rail", label: "Train Tickets", color: "#2563EB" },
  { value: "flight", label: "Flights", color: "#0D2847" },
  { value: "bus", label: "Bus Tickets", color: "#00B8A9" },
  { value: "metro", label: "Metro", color: "#0284C7" },
  { value: "local_cab_auto", label: "Auto & Cab", color: "#64748B" },
  { value: "accommodation", label: "Accommodation", color: "#7C3AED" },
  { value: "food", label: "Food & Meals", color: "#EA580C" },
  { value: "miscellaneous", label: "Miscellaneous", color: "#94A3B8" },
  { value: "recovery_delta", label: "Backup Switches", color: "#DC2626" },
];

const CATEGORY_LABEL_MAP = Object.fromEntries(
  CATEGORY_OPTIONS.map((c) => [c.value, c.label])
) as Record<ExpenseCategory, string>;

const CATEGORY_COLOR_MAP = Object.fromEntries(
  CATEGORY_OPTIONS.map((c) => [c.value, c.color])
) as Record<ExpenseCategory, string>;

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? "");
  const neutralized = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function ExpensesWorkspace({
  mode,
  initialExpenses,
  journeys,
  defaultBudgetINR,
}: ExpensesWorkspaceProps) {
  const [expenses, setExpenses] = React.useState<TravelExpenseRecord[]>(
    initialExpenses
  );
  const [budgetINR, setBudgetINR] = React.useState<number>(
    defaultBudgetINR && defaultBudgetINR > 0 ? defaultBudgetINR : 5000
  );
  const [showForm, setShowForm] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: "success" | "error" | "info";
    text: string;
  } | null>(null);

  // Form fields (shared for Add & Edit)
  const [editingExpense, setEditingExpense] =
    React.useState<TravelExpenseRecord | null>(null);
  const [label, setLabel] = React.useState("");
  const [category, setCategory] = React.useState<ExpenseCategory>("rail");
  const [amountINR, setAmountINR] = React.useState("");
  const [estimatedAmountINR, setEstimatedAmountINR] = React.useState("");
  const [incurredDateISO, setIncurredDateISO] = React.useState(
    () => new Date().toISOString().slice(0, 10)
  );
  const [journeyId, setJourneyId] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [isRefundEligible, setIsRefundEligible] = React.useState(false);

  const totalActual = React.useMemo(
    () => expenses.reduce((s, e) => s + e.amountINR, 0),
    [expenses]
  );
  const totalEstimated = React.useMemo(
    () =>
      expenses.reduce((s, e) => s + (e.estimatedAmountINR ?? e.amountINR), 0),
    [expenses]
  );
  const budgetRemaining = budgetINR - totalActual;
  const isOverBudget = budgetRemaining < 0;

  const categoryChartData = React.useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    for (const exp of expenses) {
      map.set(exp.category, (map.get(exp.category) ?? 0) + exp.amountINR);
    }
    return Array.from(map.entries())
      .map(([cat, value]) => ({
        name: CATEGORY_LABEL_MAP[cat] ?? cat,
        category: cat,
        value,
      }))
      .sort((a, b) => b.value - a.value);
  }, [expenses]);

  const journeyBreakdown = React.useMemo(() => {
    const totals = new Map<string, { label: string; actual: number; estimated: number }>();
    for (const exp of expenses) {
      const key = exp.journeyId || "__unassigned";
      const matched = journeys.find((j) => j.journeyId === exp.journeyId);
      const entry = totals.get(key) ?? {
        label: matched ? matched.title : "General / Unlinked Expenses",
        actual: 0,
        estimated: 0,
      };
      entry.actual += exp.amountINR;
      entry.estimated += exp.estimatedAmountINR ?? exp.amountINR;
      totals.set(key, entry);
    }
    return Array.from(totals.values()).sort((a, b) => b.actual - a.actual);
  }, [expenses, journeys]);

  const resetForm = () => {
    setEditingExpense(null);
    setLabel("");
    setCategory("rail");
    setAmountINR("");
    setEstimatedAmountINR("");
    setIncurredDateISO(new Date().toISOString().slice(0, 10));
    setJourneyId("");
    setNotes("");
    setIsRefundEligible(false);
    setShowForm(false);
  };

  const openEditForm = (exp: TravelExpenseRecord) => {
    setEditingExpense(exp);
    setLabel(exp.label);
    setCategory(exp.category);
    setAmountINR(String(exp.amountINR));
    setEstimatedAmountINR(
      exp.estimatedAmountINR !== undefined ? String(exp.estimatedAmountINR) : ""
    );
    setIncurredDateISO(exp.incurredDateISO);
    setJourneyId(exp.journeyId ?? "");
    setNotes(exp.notes ?? "");
    setIsRefundEligible(Boolean(exp.isRefundEligible));
    setShowForm(true);
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amountINR);
    if (label.trim().length < 2) {
      setFeedback({ tone: "error", text: "Enter a short expense description." });
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setFeedback({ tone: "error", text: "Enter a valid non-negative amount." });
      return;
    }
    const numericEst =
      estimatedAmountINR.trim() !== "" ? Number(estimatedAmountINR) : undefined;

    const payload = {
      expenseId: editingExpense?.expenseId ?? generateClientRecordId("exp"),
      journeyId: journeyId || undefined,
      category,
      label: label.trim(),
      amountINR: numericAmount,
      estimatedAmountINR:
        numericEst !== undefined && Number.isFinite(numericEst) && numericEst >= 0
          ? numericEst
          : undefined,
      incurredDateISO,
      notes: notes.trim() || undefined,
      isRefundEligible,
    };

    if (mode === "guest") {
      if (editingExpense) {
        setExpenses((prev) =>
          prev.map((x) =>
            x.expenseId === editingExpense.expenseId
              ? { ...x, ...payload }
              : x
          )
        );
      } else {
        setExpenses((prev) => [
          { ...payload, ownerSub: "GUEST_DEMO_ISOLATED" },
          ...prev,
        ]);
      }
      resetForm();
      setFeedback({ tone: "info", text: "Updated in isolated Guest Demo session." });
      return;
    }

    setIsSaving(true);
    try {
      const res = editingExpense
        ? await accountApiFetch<{ expense: TravelExpenseRecord }>(
            "/api/account/expenses",
            {
              method: "PATCH",
              body: {
                ...payload,
                previousDateISO: editingExpense.incurredDateISO,
              },
            }
          )
        : await accountApiFetch<{ expense: TravelExpenseRecord }>(
            "/api/account/expenses",
            {
              method: "POST",
              body: payload,
            }
          );

      if (!res.ok || !res.data?.expense) {
        setFeedback({
          tone: "error",
          text: res.message ?? "Could not save expense.",
        });
        return;
      }

      if (editingExpense) {
        setExpenses((prev) =>
          prev.map((x) =>
            x.expenseId === editingExpense.expenseId ? res.data!.expense : x
          )
        );
      } else {
        setExpenses((prev) => [res.data!.expense, ...prev]);
      }
      resetForm();
      setFeedback({
        tone: "success",
        text: editingExpense ? "Expense updated." : "Expense recorded.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (exp: TravelExpenseRecord) => {
    if (mode === "guest") {
      setExpenses((prev) => prev.filter((x) => x.expenseId !== exp.expenseId));
      setFeedback({ tone: "info", text: "Removed from Guest Demo session." });
      return;
    }
    const res = await accountApiFetch(
      `/api/account/expenses?expenseId=${encodeURIComponent(
        exp.expenseId
      )}&incurredDateISO=${encodeURIComponent(exp.incurredDateISO)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      setFeedback({ tone: "error", text: res.message ?? "Could not delete expense." });
      return;
    }
    setExpenses((prev) => prev.filter((x) => x.expenseId !== exp.expenseId));
    setFeedback({ tone: "success", text: "Expense deleted." });
  };

  const handleExportCsv = () => {
    const header = [
      "Date",
      "Label",
      "Category",
      "Actual INR",
      "Estimated INR",
      "Journey",
      "Refund Eligible",
      "Notes",
    ];
    const rows = expenses.map((e) => {
      const journeyTitle =
        journeys.find((j) => j.journeyId === e.journeyId)?.title ?? "";
      return [
        escapeCsvCell(e.incurredDateISO),
        escapeCsvCell(e.label),
        escapeCsvCell(CATEGORY_LABEL_MAP[e.category] ?? e.category),
        escapeCsvCell(e.amountINR),
        escapeCsvCell(e.estimatedAmountINR ?? ""),
        escapeCsvCell(journeyTitle),
        escapeCsvCell(e.isRefundEligible ? "Yes" : "No"),
        escapeCsvCell(e.notes ?? ""),
      ].join(",");
    });
    const csvContent = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tripreflow-expenses-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Travel Expenses
          </h1>
          <p className="text-sm text-muted-foreground">
            Track tickets, accommodation, food, and local rides with budget checks and CSV export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {expenses.length > 0 && (
            <Button size="sm" variant="outline" onClick={handleExportCsv}>
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Expense
          </Button>
        </div>
      </div>

      {/* Budget Summary Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-subtle">
          <p className="text-xs text-muted-foreground">Actual Spend</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
            {formatINR(totalActual)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-subtle">
          <p className="text-xs text-muted-foreground">Estimated Total</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
            {formatINR(totalEstimated)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-subtle">
          <label
            htmlFor="expense-budget-input"
            className="text-xs text-muted-foreground"
          >
            Target Budget (₹)
          </label>
          <input
            id="expense-budget-input"
            type="number"
            min={0}
            value={budgetINR}
            onChange={(e) => setBudgetINR(Math.max(0, Number(e.target.value) || 0))}
            className="mt-1 h-8 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-sm font-semibold tabular-nums"
          />
        </div>
        <div
          className={cn(
            "rounded-2xl border p-4 shadow-subtle",
            isOverBudget
              ? "border-rose-500/40 bg-rose-500/10"
              : "border-emerald-500/35 bg-emerald-500/10"
          )}
        >
          <p className="text-xs flex items-center gap-1.5 font-medium">
            {isOverBudget && <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />}
            {isOverBudget ? "Over Budget" : "Budget Remaining"}
          </p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
            {isOverBudget
              ? `-${formatINR(Math.abs(budgetRemaining))}`
              : formatINR(budgetRemaining)}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          className={cn(
            "rounded-xl border p-3 text-xs font-medium",
            feedback.tone === "success"
              ? "border-emerald-500/30 bg-emerald-500/10"
              : feedback.tone === "error"
                ? "border-destructive/30 bg-destructive/10 text-destructive"
                : "border-border bg-card"
          )}
        >
          {feedback.text}
        </div>
      )}

      {/* Add / Edit Expense Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-primary/25 bg-card p-5 shadow-subtle space-y-4"
        >
          <h2 className="text-sm font-semibold">
            {editingExpense ? "Edit Expense" : "Record New Expense"}
          </h2>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Description
              </label>
              <input
                type="text"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Pune–Delhi 3AC Ticket"
                className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Date</label>
              <input
                type="date"
                required
                value={incurredDateISO}
                onChange={(e) => setIncurredDateISO(e.target.value)}
                className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Actual Amount (₹)
              </label>
              <input
                type="number"
                required
                min={0}
                step="0.01"
                value={amountINR}
                onChange={(e) => setAmountINR(e.target.value)}
                placeholder="0"
                className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Estimated Amount (₹ optional)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={estimatedAmountINR}
                onChange={(e) => setEstimatedAmountINR(e.target.value)}
                placeholder="For estimated vs actual"
                className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Link to Journey (optional)
              </label>
              <select
                value={journeyId}
                onChange={(e) => setJourneyId(e.target.value)}
                className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
              >
                <option value="">General / Unlinked</option>
                {journeys.map((j) => (
                  <option key={j.journeyId} value={j.journeyId}>
                    {j.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={isRefundEligible}
                onChange={(e) => setIsRefundEligible(e.target.checked)}
                className="h-4 w-4 rounded border-input"
              />
              <span>Mark eligible for refund / TDR review</span>
            </label>

            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={resetForm}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isSaving}>
                {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editingExpense ? "Save Update" : "Record Expense"}
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* Charts + Journey Breakdown */}
      {expenses.length > 0 && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-2xl border border-border bg-card p-5 shadow-subtle space-y-3">
            <h2 className="text-sm font-semibold">Category Spend Breakdown</h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(val: number) => [formatINR(val), "Spend"]}
                  />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {categoryChartData.map((entry) => (
                      <Cell
                        key={entry.category}
                        fill={CATEGORY_COLOR_MAP[entry.category] ?? "#2563EB"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 shadow-subtle space-y-3">
            <h2 className="text-sm font-semibold">Journey-Wise Breakdown</h2>
            <ul className="space-y-2.5 text-xs">
              {journeyBreakdown.map((row) => (
                <li
                  key={row.label}
                  className="rounded-xl border border-border bg-background p-3 space-y-1"
                >
                  <p className="font-semibold truncate">{row.label}</p>
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>Est: {formatINR(row.estimated)}</span>
                    <span className="font-mono font-semibold text-foreground tabular-nums">
                      Actual: {formatINR(row.actual)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Expense Ledger List */}
      {expenses.length > 0 ? (
        <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-subtle">
          <ul className="divide-y divide-border">
            {expenses.map((exp) => (
              <li
                key={exp.expenseId}
                className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between p-4 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-sm">{exp.label}</p>
                    <span className="rounded-md bg-secondary px-2 py-0.5 text-[10px] font-medium">
                      {CATEGORY_LABEL_MAP[exp.category] ?? exp.category}
                    </span>
                    {exp.isRefundEligible && (
                      <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                        Refund review
                      </span>
                    )}
                  </div>
                  <p className="text-muted-foreground">
                    {exp.incurredDateISO}
                    {exp.estimatedAmountINR !== undefined
                      ? ` • Estimated: ${formatINR(exp.estimatedAmountINR)}`
                      : ""}
                    {exp.notes ? ` • ${exp.notes}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-sm font-semibold tabular-nums mr-1">
                    {formatINR(exp.amountINR)}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Edit ${exp.label}`}
                    onClick={() => openEditForm(exp)}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    aria-label={`Delete ${exp.label}`}
                    onClick={() => handleDelete(exp)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center space-y-2">
          <Wallet className="h-8 w-8 text-primary mx-auto" />
          <h2 className="text-base font-semibold">No recorded expenses yet</h2>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Click Add Expense to track train, flight, bus, metro, accommodation, food, and local ride costs.
          </p>
        </div>
      )}
    </div>
  );
}
