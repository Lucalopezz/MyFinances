"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { FixedExpense } from "@/models/fixed-expense.model";
import { TableCell, TableRow } from "@/components/ui/table";
import {
  useDeleteFixedExpense,
  useMarkFixedExpenseAsPaid,
} from "@/hooks/queries/useFixedExpenses";
import { MobileListCard } from "@/components/common/mobile-list-card";
import { ResponsiveList } from "@/components/common/responsive-list";
import { RowActions } from "@/components/common/row-actions";
import { StatusBadge } from "@/components/common/status-badge";
import { Dialog } from "@/components/ui/dialog";
import { FixedExpenseDialog } from "@/components/fixed-expense/fixed-expense-dialog";
import { useCategories } from "@/providers/category-provider";
import { useDebitCards } from "@/hooks/queries/useDebitCards";
import type { DebitCard } from "@/models/card.model";
import { formatDebitCardBadge } from "@/utils/debit-card";
import {
  formatAutoDebitBadge,
  hasActiveAutoDebitFailure,
} from "@/utils/auto-debit";
import { formatCurrency, formatShortDate } from "@/utils/formatters";

interface FixedExpenseListProps {
  fixedExpenses: FixedExpense[];
  highlightedExpenseId?: string;
}

export function FixedExpenseList({
  fixedExpenses,
  highlightedExpenseId,
}: FixedExpenseListProps) {
  const searchParams = useSearchParams();
  const listContainerRef = useRef<HTMLDivElement>(null);
  const { deleteFixedExpense } = useDeleteFixedExpense();
  const { markAsPaid } = useMarkFixedExpenseAsPaid();
  const { data: debitCards = [] } = useDebitCards();

  // `useSearchParams` garante atualização imediata quando o usuário já está em
  // `/fixed-expenses` e clica em outra notificação no sino; `highlightedExpenseId`
  // serve como fallback inicial do Server Component e de testes isolados.
  const activeHighlightId =
    searchParams?.get("highlight") ?? highlightedExpenseId ?? null;

  useEffect(() => {
    if (!activeHighlightId || !listContainerRef.current) return;

    const matches = Array.from(
      listContainerRef.current.querySelectorAll<HTMLElement>(
        '[data-highlighted="true"]',
      ),
    );
    if (matches.length === 0) return;

    // A lista monta desktop e mobile juntos; prioriza o elemento efetivamente visível.
    const visibleTarget =
      matches.find((element) => element.offsetParent !== null) ?? matches[0];
    visibleTarget.scrollIntoView?.({ behavior: "smooth", block: "center" });
  }, [activeHighlightId, fixedExpenses.length]);

  return (
    <div ref={listContainerRef}>
      <ResponsiveList
        items={fixedExpenses}
        getKey={getFixedExpenseKey}
        renderDesktopRow={(expense) => (
          <DesktopFixedExpenseRow
            expense={expense}
            debitCards={debitCards}
            deleteAction={deleteFixedExpense}
            markAsPaidAction={markAsPaid}
            isHighlighted={Boolean(
              activeHighlightId && expense.id === activeHighlightId,
            )}
          />
        )}
        renderMobileCard={(expense) => (
          <MobileFixedExpenseCard
            expense={expense}
            debitCards={debitCards}
            deleteAction={deleteFixedExpense}
            markAsPaidAction={markAsPaid}
            isHighlighted={Boolean(
              activeHighlightId && expense.id === activeHighlightId,
            )}
          />
        )}
      />
    </div>
  );
}

function DesktopFixedExpenseRow({
  expense,
  debitCards,
  deleteAction,
  markAsPaidAction,
  isHighlighted,
}: {
  expense: FixedExpense;
  debitCards: DebitCard[];
  deleteAction: (id: string) => Promise<void>;
  markAsPaidAction: (payload: {
    id: string;
    isPaid: boolean;
  }) => Promise<unknown>;
  isHighlighted: boolean;
}) {
  const { categoryLabel } = useCategories();
  const debitCardBadge = formatDebitCardBadge(expense.debitCardId, debitCards);
  const autoDebitBadge = formatAutoDebitBadge(
    expense.autoDebitEnabled,
    expense.autoDebitMethod,
  );
  const autoDebitFailed = hasActiveAutoDebitFailure(expense);
  return (
    <TableRow
      data-highlighted={isHighlighted ? "true" : undefined}
      className={
        isHighlighted
          ? "border-b border-blue-200 bg-blue-50/90 hover:bg-blue-100/80 ring-1 ring-inset ring-blue-300/80 transition-colors dark:border-blue-800/80 dark:bg-blue-950/50 dark:hover:bg-blue-950/70 dark:ring-blue-700/70"
          : "border-b border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
      }
    >
      <TableCell
        className={`py-4 font-medium text-gray-900 dark:text-gray-100 ${
          isHighlighted
            ? "border-l-4 border-l-blue-600 pl-3 dark:border-l-blue-400"
            : ""
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span>{expense.name}</span>
          {isHighlighted && <HighlightedExpenseBadge />}
        </div>
        {autoDebitBadge && (
          <span className="mt-0.5 block text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {autoDebitBadge}
          </span>
        )}
        {expense.cardId && (
          <Link
            href={`/cards?cardId=${encodeURIComponent(expense.cardId)}`}
            className="block text-xs text-blue-500"
          >
            No cartão · {expense.cardInstallments ?? 1} parcela(s)
          </Link>
        )}
        {debitCardBadge && (
          <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
            {debitCardBadge}
          </span>
        )}
        {autoDebitFailed && (
          <p
            role="alert"
            className="mt-1 max-w-xs whitespace-normal text-xs font-normal text-red-600 dark:text-red-400"
          >
            Falha no débito automático:{" "}
            {expense.lastAutoDebitFailureReason ||
              "Revise a forma de pagamento ou pague manualmente."}
          </p>
        )}
      </TableCell>
      <TableCell className="py-4 whitespace-nowrap text-red-600 dark:text-red-400 font-medium">
        {formatCurrency(expense.amount)}
      </TableCell>
      <TableCell className="py-4 whitespace-nowrap text-gray-700 dark:text-gray-300">
        {formatShortDate(expense.dueDate)}
      </TableCell>
      <TableCell className="py-4 whitespace-nowrap text-gray-700 dark:text-gray-300">
        {categoryLabel(expense.category)}
      </TableCell>
      <TableCell className="py-4 whitespace-nowrap">
        <StatusBadge tone="blue">
          {expense.recurrence === "YEARLY" ? "Anual" : "Mensal"}
        </StatusBadge>
      </TableCell>
      <TableCell className="py-4 whitespace-nowrap">
        <FixedExpensePaymentBadge expense={expense} />
      </TableCell>
      <TableCell className="py-4 whitespace-nowrap">
        <FixedExpenseActions
          expense={expense}
          deleteAction={deleteAction}
          markAsPaidAction={markAsPaidAction}
        />
      </TableCell>
    </TableRow>
  );
}

function MobileFixedExpenseCard({
  expense,
  debitCards,
  deleteAction,
  markAsPaidAction,
  isHighlighted,
}: {
  expense: FixedExpense;
  debitCards: DebitCard[];
  deleteAction: (id: string) => Promise<void>;
  markAsPaidAction: (payload: {
    id: string;
    isPaid: boolean;
  }) => Promise<unknown>;
  isHighlighted: boolean;
}) {
  const { categoryLabel } = useCategories();
  const debitCardBadge = formatDebitCardBadge(expense.debitCardId, debitCards);
  const autoDebitBadge = formatAutoDebitBadge(
    expense.autoDebitEnabled,
    expense.autoDebitMethod,
  );
  const autoDebitFailed = hasActiveAutoDebitFailure(expense);
  return (
    <MobileListCard
      dataHighlighted={isHighlighted}
      className={
        isHighlighted
          ? "border-blue-500 bg-blue-50/85 ring-2 ring-blue-500/35 transition-colors dark:border-blue-400 dark:bg-blue-950/45 dark:ring-blue-400/35"
          : undefined
      }
      title={
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate">{expense.name}</span>
          {isHighlighted && <HighlightedExpenseBadge />}
        </div>
      }
      meta={`${expense.cardId ? "Renovação" : "Vencimento"}: ${formatShortDate(expense.dueDate)}${expense.cardId ? ` · ${expense.cardInstallments ?? 1} parcela(s) no cartão` : ""}${debitCardBadge ? ` · ${debitCardBadge}` : ""}`}
      amount={formatCurrency(expense.amount)}
      amountClassName="text-red-600 dark:text-red-400"
      footerLeft={
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="blue">
              {expense.recurrence === "YEARLY" ? "Anual" : "Mensal"}
            </StatusBadge>
            <StatusBadge tone="blue">
              {categoryLabel(expense.category)}
            </StatusBadge>
            <FixedExpensePaymentBadge expense={expense} />
            {autoDebitBadge && (
              <StatusBadge tone="green">{autoDebitBadge}</StatusBadge>
            )}
          </div>
          {autoDebitFailed && (
            <p
              role="alert"
              className="text-xs text-red-600 dark:text-red-400"
            >
              Falha no débito automático:{" "}
              {expense.lastAutoDebitFailureReason ||
                "Revise a forma de pagamento ou pague manualmente."}
            </p>
          )}
          {expense.cardId && (
            <Link
              href={`/cards?cardId=${encodeURIComponent(expense.cardId)}`}
              className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Ver cartão vinculado →
            </Link>
          )}
        </div>
      }
      actions={
        <FixedExpenseActions
          expense={expense}
          deleteAction={deleteAction}
          markAsPaidAction={markAsPaidAction}
        />
      }
    />
  );
}

function FixedExpenseActions({
  expense,
  deleteAction,
  markAsPaidAction,
}: {
  expense: FixedExpense;
  deleteAction: (id: string) => Promise<void>;
  markAsPaidAction: (payload: {
    id: string;
    isPaid: boolean;
  }) => Promise<unknown>;
}) {
  const [isEditOpen, setIsEditOpen] = useState(false);

  return (
    <>
      <RowActions
        onEdit={() => setIsEditOpen(true)}
        editDisabled={!expense.id}
        deleteId={expense.id}
        deleteAction={deleteAction}
        markAsPaidActive={expense.isPaid}
        markAsPaidDisabled={!expense.id || Boolean(expense.paidCardPurchaseId)}
        markAsPaidTitle={
          expense.cardId
            ? expense.isPaid
              ? "Contratação registrada; estorne na tela de cartões"
              : "Registrar compra no cartão"
            : expense.isPaid
              ? "Desmarcar como pago"
              : "Marcar como pago"
        }
        onMarkAsPaid={() =>
          expense.id &&
          markAsPaidAction({ id: expense.id, isPaid: !expense.isPaid })
        }
      />

      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        {/* A lista monta desktop e mobile juntos; formulários fechados não
            devem disparar uma leitura de cartões para cada versão da linha. */}
        {isEditOpen && (
          <FixedExpenseDialog setOpen={setIsEditOpen} fixedExpense={expense} />
        )}
      </Dialog>
    </>
  );
}

function FixedExpensePaymentBadge({ expense }: { expense: FixedExpense }) {
  if (expense.isPaid) {
    return (
      <StatusBadge tone="green">
        {expense.paidCardPurchaseId ? "Registrado no cartão" : "Pago"}
      </StatusBadge>
    );
  }
  if (hasActiveAutoDebitFailure(expense)) {
    return (
      <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800 dark:bg-red-950/60 dark:text-red-300">
        Falha no débito automático
      </span>
    );
  }
  return <StatusBadge tone="yellow">Pendente</StatusBadge>;
}

function HighlightedExpenseBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-2.5 py-0.5 text-xs font-medium text-white shadow-xs dark:bg-blue-500">
      <span
        className="size-1.5 rounded-full bg-white animate-pulse"
        aria-hidden="true"
      />
      Em destaque
    </span>
  );
}

function getFixedExpenseKey(expense: FixedExpense) {
  return expense.id || `${expense.name}-${expense.amount}`;
}
