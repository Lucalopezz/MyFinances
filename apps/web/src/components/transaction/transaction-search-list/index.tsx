"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";

import { searchTransactionsAction } from "@/actions/transaction/search-transactions";
import {
  ActionFailureError,
  resolveClientErrorMessage,
  unwrapActionResult,
} from "@/lib/action-result";
import { ResponsiveList } from "@/components/common/responsive-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCategories } from "@/providers/category-provider";
import { queryKeys } from "@/hooks/queries/query-keys";
import { useDebitCards } from "@/hooks/queries/useDebitCards";
import { useDeleteTransaction } from "@/hooks/queries/useTransactions";
import { formatDebitCardLabel } from "@/utils/debit-card";
import type {
  TransactionSearchFilters,
  TransactionSearchPage,
} from "@/models/transaction.model";
import {
  DesktopTransactionRow,
  MobileTransactionCard,
  getTransactionKey,
} from "@/components/transaction/transaction-list";
import { TransactionExport } from "@/components/transaction/transaction-export";
import { TransactionImport } from "@/components/transaction/transaction-import";
import { transactionMonthUrl } from "@/lib/transaction-month";

type SearchListProps = {
  month: string;
  filters: TransactionSearchFilters;
  initialPage: TransactionSearchPage | null;
  initialError?: string;
  exportsAvailable: boolean;
  exportMode: "direct" | "queued";
};

/** Lista uma página por cursor; filtros aplicados ficam na URL e a API calcula a busca. */
export function TransactionSearchList({
  month,
  filters,
  initialPage,
  initialError,
  exportsAvailable,
  exportMode,
}: SearchListProps) {
  const { categories } = useCategories();
  const { data: debitCards = [] } = useDebitCards();
  const router = useRouter();
  // O rascunho só vira uma busca ao enviar o formulário. A rota remonta esta lista
  // quando os filtros aplicados mudam, reiniciando a paginação e seu histórico.
  const [draft, setDraft] = useState(filters);
  const [cursor, setCursor] = useState<string | undefined>();
  // A API fornece apenas o próximo cursor; guardamos os anteriores para voltar.
  // A string vazia representa a primeira página, cuja consulta não envia cursor.
  const [history, setHistory] = useState<string[]>([]);
  useEffect(() => setDraft(filters), [filters]);

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: queryKeys.transactions.search(filters, cursor),
    queryFn: async () => {
      const page = unwrapActionResult(
        await searchTransactionsAction(filters, cursor),
      );
      if (!page)
        throw new ActionFailureError(
          "A busca de transações ainda não está disponível.",
        );
      return page;
    },
    // A leitura inicial do servidor pertence só à primeira página. Reutilizá-la
    // com outro cursor exibiria registros da página errada no cache dessa consulta.
    initialData: !cursor ? (initialPage ?? undefined) : undefined,
    retry: false,
  });
  const { deleteTransaction } = useDeleteTransaction();

  function updateFilter(key: keyof TransactionSearchFilters, value: string) {
    setDraft((current) => ({ ...current, [key]: value || undefined }));
  }

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(transactionMonthUrl(month, draft));
  }

  const hasFilters = Boolean(
    filters.type || filters.category || filters.debitCardId || filters.search,
  );
  const message = isError
    ? resolveClientErrorMessage(
        error,
        "Não foi possível buscar as transações. Tente novamente.",
      )
    : !data
      ? initialError
      : null;

  return (
    <section className="space-y-4" aria-labelledby="transactions-list-title">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 id="transactions-list-title" className="text-xl font-semibold">
            Transações
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Busque nas transações do mês selecionado. Os totais incluem todas as
            páginas.
          </p>
          {exportsAvailable ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              A exportação inclui todas as transações e é independente desta
              busca.
            </p>
          ) : (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              A exportação está temporariamente indisponível.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <TransactionImport />
          {exportsAvailable && <TransactionExport mode={exportMode} />}
        </div>
      </div>

      <form
        onSubmit={submitFilters}
        className="grid gap-3 rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900 md:grid-cols-2 lg:grid-cols-4"
      >
        <label>
          <span className="mb-1 block text-xs font-medium">Buscar</span>
          <span className="relative block">
            <Search
              className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400"
              aria-hidden="true"
            />
            <Input
              value={draft.search ?? ""}
              maxLength={100}
              onChange={(event) => updateFilter("search", event.target.value)}
              placeholder="Descrição ou categoria"
              className="pl-9"
            />
          </span>
        </label>
        <div>
          <span className="mb-1 block text-xs font-medium">Tipo</span>
          <Select
            value={draft.type ?? "ALL"}
            onValueChange={(value) =>
              setDraft((current) => ({
                ...current,
                type:
                  value === "ALL" ? undefined : (value as "INCOME" | "EXPENSE"),
                category: undefined,
              }))
            }
          >
            <SelectTrigger aria-label="Filtrar por tipo">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos os tipos</SelectItem>
              <SelectItem value="INCOME">Entradas</SelectItem>
              <SelectItem value="EXPENSE">Saídas</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <span className="mb-1 block text-xs font-medium">Categoria</span>
          <Select
            value={draft.category ?? "ALL"}
            onValueChange={(value) =>
              updateFilter("category", value === "ALL" ? "" : value)
            }
          >
            <SelectTrigger aria-label="Filtrar por categoria">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todas as categorias</SelectItem>
              {categories
                .filter(
                  (category) => !draft.type || category.type === draft.type,
                )
                .map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.name}
                    {category.archived ? " (arquivada)" : ""}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <span className="mb-1 block text-xs font-medium">
            Cartão de débito
          </span>
          <Select
            value={draft.debitCardId ?? "ALL"}
            onValueChange={(value) =>
              updateFilter("debitCardId", value === "ALL" ? "" : value)
            }
          >
            <SelectTrigger aria-label="Filtrar por cartão de débito">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos os cartões</SelectItem>
              {debitCards.map((card) => (
                <SelectItem key={card.id} value={card.id}>
                  {formatDebitCardLabel(card)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap gap-2 md:col-span-2 lg:col-span-4">
          <Button type="submit">Aplicar filtros</Button>
          {hasFilters && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setDraft({
                  startDate: filters.startDate,
                  endDate: filters.endDate,
                });
                router.push(transactionMonthUrl(month));
              }}
            >
              <X aria-hidden="true" /> Limpar filtros
            </Button>
          )}
        </div>
      </form>

      {message ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 p-4 text-sm text-red-700 dark:border-red-900 dark:text-red-300"
        >
          {message}{" "}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
          >
            Tentar novamente
          </Button>
        </div>
      ) : null}
      {isPending ? (
        <p className="text-sm text-gray-500">Buscando transações...</p>
      ) : null}
      {data ? (
        <>
          <p
            className="text-sm text-gray-500 dark:text-gray-400"
            aria-live="polite"
          >
            {data.data.length} transações nesta página
            {data.hasMore ? " · há mais resultados" : " · fim dos resultados"}
          </p>
          <ResponsiveList
            items={data.data}
            getKey={getTransactionKey}
            emptyState={
              <div className="rounded-lg border border-dashed p-8 text-center text-sm text-gray-500">
                Nenhuma transação encontrada.
              </div>
            }
            renderDesktopRow={(transaction) => (
              <DesktopTransactionRow
                transaction={transaction}
                handleDelete={deleteTransaction}
                debitCards={debitCards}
              />
            )}
            renderMobileCard={(transaction) => (
              <MobileTransactionCard
                transaction={transaction}
                handleDelete={deleteTransaction}
                debitCards={debitCards}
              />
            )}
          />
          {(history.length > 0 || data.hasMore) && (
            <nav
              className="flex items-center justify-between border-t pt-4"
              aria-label="Paginação de transações"
            >
              <Button
                type="button"
                variant="outline"
                disabled={history.length === 0}
                onClick={() => {
                  setCursor(history.at(-1) || undefined);
                  setHistory(history.slice(0, -1));
                }}
              >
                Anterior
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!data.hasMore || !data.nextCursor}
                onClick={() => {
                  setHistory([...history, cursor ?? ""]);
                  setCursor(data.nextCursor ?? undefined);
                }}
              >
                Próxima
              </Button>
            </nav>
          )}
        </>
      ) : null}
    </section>
  );
}
