import { FixedExpenseSummary } from "@/components/fixed-expense/fixed-expense-summary";
import { FixedExpenseDialogButton } from "@/components/fixed-expense/fixed-expense-dialog-button";
import { getFixedExpenses } from "@/actions/fixed-expense/fixed-expenses";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface FixedExpensesPageProps {
  searchParams?: Promise<{ highlight?: string }>;
}

export default async function FixedExpenses({
  searchParams,
}: FixedExpensesPageProps) {
  const [fixedExpenses, resolvedParams] = await Promise.all([
    getFixedExpenses(),
    searchParams ?? Promise.resolve<{ highlight?: string }>({}),
  ]);

  return (
    <div>
      <h2 className="text-xl font-semibold mb-6 dark:text-white">
        Minhas despesas fixas
      </h2>
      <FixedExpenseSummary
        fixedExpenses={fixedExpenses}
        highlightedExpenseId={resolvedParams.highlight}
      />
      <div className="mt-6">
        <FixedExpenseDialogButton />
      </div>
    </div>
  );
}
