import type { AutoDebitMethod, FixedExpense } from "@/models/fixed-expense.model";

export const AUTO_DEBIT_METHOD_LABELS: Record<AutoDebitMethod, string> = {
  AUTOMATIC_PIX: "Pix automático",
  DEBIT: "Débito",
  CREDIT: "Cartão de crédito",
};

/** Monta o rótulo público de modalidade do débito automático para listas e calendário. */
export function formatAutoDebitBadge(
  enabled?: boolean | null,
  method?: AutoDebitMethod | null,
): string | null {
  if (!enabled || !method) return null;
  return `Débito automático · ${AUTO_DEBIT_METHOD_LABELS[method]}`;
}

/**
 * Indica se há uma falha ativa de débito automático para o ciclo atual da despesa.
 * Falhas de ciclos antigos já renovados ou despesas já quitadas não são destacadas.
 */
export function hasActiveAutoDebitFailure(
  expense: Pick<
    FixedExpense,
    "isPaid" | "dueDate" | "lastAutoDebitFailedDueDate"
  >,
): boolean {
  if (expense.isPaid || !expense.lastAutoDebitFailedDueDate) return false;
  return (
    expense.lastAutoDebitFailedDueDate.slice(0, 10) ===
    expense.dueDate.slice(0, 10)
  );
}
