"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";

import { createTransactionAction } from "@/actions/transaction/create-transaction-action";
import { deleteTransactionAction } from "@/actions/transaction/delete-transaction-action";
import { getTransactions } from "@/actions/transaction/transactions";
import { updateTransactionAction } from "@/actions/transaction/update-transaction-action";
import type {
  PaginatedTransactions,
  Transaction,
} from "@/models/transaction.model";
import { queryKeys } from "@/hooks/queries/query-keys";
import {
  resolveClientErrorMessage,
  unwrapActionResult,
} from "@/lib/action-result";

/**
 * Atualiza os dados em memória após a mutação; as actions revalidam o cache do Next.
 * O prefixo transactions alcança páginas, buscas, totais e saldo acumulado.
 */
function invalidateTransactionViews(
  queryClient: ReturnType<typeof useQueryClient>,
) {
  queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all() });
  queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  queryClient.invalidateQueries({ queryKey: queryKeys.budgets.all() });
}

export function useTransactions(
  page: number,
  initialData?: PaginatedTransactions,
) {
  return useQuery({
    queryKey: queryKeys.transactions.page(page),
    queryFn: () => getTransactions(page),
    initialData,
  });
}

export function useCreateTransaction() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (transaction: Transaction) =>
      unwrapActionResult(await createTransactionAction(transaction)),
    onSuccess: (created) => {
      toast.success(
        created.paymentMethod === "CREDIT"
          ? "Compra registrada no cartão."
          : "Transação criada com sucesso!",
      );
      invalidateTransactionViews(queryClient);
    },
    onError: (error: unknown) =>
      toast.error(
        resolveClientErrorMessage(
          error,
          "Não foi possível criar a transação. Tente novamente.",
        ),
      ),
  });

  return {
    createTransaction: mutation.mutate,
    createTransactionAsync: mutation.mutateAsync,
    isLoading: mutation.isPending,
    error: mutation.error
      ? resolveClientErrorMessage(
          mutation.error,
          "Não foi possível criar a transação. Tente novamente.",
        )
      : "",
  };
}

export function useUpdateTransaction() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (payload: { id: string; transaction: Transaction }) =>
      unwrapActionResult(await updateTransactionAction(payload)),
    onSuccess: () => {
      toast.success("Transação atualizada com sucesso!");
      invalidateTransactionViews(queryClient);
    },
    onError: (error: unknown) =>
      toast.error(
        resolveClientErrorMessage(
          error,
          "Não foi possível atualizar a transação. Tente novamente.",
        ),
      ),
  });

  return {
    updateTransaction: mutation.mutate,
    updateTransactionAsync: mutation.mutateAsync,
    isLoading: mutation.isPending,
    error: mutation.error
      ? resolveClientErrorMessage(
          mutation.error,
          "Não foi possível atualizar a transação. Tente novamente.",
        )
      : "",
  };
}

export function useDeleteTransaction() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (id: string) => {
      unwrapActionResult(await deleteTransactionAction(id));
    },
    onSuccess: () => {
      invalidateTransactionViews(queryClient);
    },
  });

  return {
    deleteTransaction: mutation.mutateAsync,
    isLoading: mutation.isPending,
  };
}
