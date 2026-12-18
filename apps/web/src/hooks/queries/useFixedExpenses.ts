"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";

import { createFixedExpenseAction } from "@/actions/fixed-expense/create-fixed-expense-action";
import { deleteFixedExpenseAction } from "@/actions/fixed-expense/delete-fixed-expense-action";
import { markFixedExpenseAsPaidAction } from "@/actions/fixed-expense/mark-fixed-expense-as-paid-action";
import { getFixedExpenses } from "@/actions/fixed-expense/fixed-expenses";
import { updateFixedExpenseAction } from "@/actions/fixed-expense/update-fixed-expense-action";
import { useCategories } from "@/providers/category-provider";
import type {
  FixedExpense,
  FixedExpensePaymentResult,
} from "@/models/fixed-expense.model";
import { queryKeys } from "@/hooks/queries/query-keys";
import {
  resolveClientErrorMessage,
  unwrapActionResult,
} from "@/lib/action-result";

function invalidateFixedExpenseViews(
  queryClient: ReturnType<typeof useQueryClient>,
) {
  queryClient.invalidateQueries({ queryKey: queryKeys.fixedExpenses.all() });
  // A API já força a avaliação após mutações; recarregamos o sininho sem
  // aguardar o intervalo periódico nem depender da navegação do usuário.
  queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all() });
}

function invalidatePaymentViews(
  queryClient: ReturnType<typeof useQueryClient>,
) {
  invalidateFixedExpenseViews(queryClient);
  queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all() });
  queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  queryClient.invalidateQueries({ queryKey: queryKeys.budgets.all() });
  queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.summary() });
  queryClient.invalidateQueries({
    queryKey: queryKeys.dashboard.monthlyComparison(),
  });
  queryClient.invalidateQueries({
    queryKey: queryKeys.dashboard.sixMonthComparison(),
  });
}

export function useFixedExpenses(initialData?: FixedExpense[]) {
  return useQuery({
    queryKey: queryKeys.fixedExpenses.all(),
    queryFn: getFixedExpenses,
    initialData,
  });
}

export function useCreateFixedExpense() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (data: Omit<FixedExpense, "id">) =>
      unwrapActionResult(await createFixedExpenseAction(data)),
    onSuccess: () => {
      toast.success("Despesa fixa criada com sucesso!");
      invalidatePaymentViews(queryClient);
    },
    onError: (error: unknown) => {
      toast.error(
        resolveClientErrorMessage(
          error,
          "Não foi possível criar a despesa fixa. Tente novamente.",
        ),
      );
    },
  });

  return {
    createFixedExpense: mutation.mutateAsync,
    isLoading: mutation.isPending,
  };
}

export function useDeleteFixedExpense() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (id: string) => {
      unwrapActionResult(await deleteFixedExpenseAction(id));
    },
    onSuccess: () => {
      invalidateFixedExpenseViews(queryClient);
    },
  });

  return {
    deleteFixedExpense: mutation.mutateAsync,
    isLoading: mutation.isPending,
  };
}

export function useUpdateFixedExpense() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (payload: {
      id: string;
      fixedExpense: Omit<FixedExpense, "id">;
    }) => unwrapActionResult(await updateFixedExpenseAction(payload)),
    onSuccess: () => {
      toast.success("Despesa fixa atualizada com sucesso!");
      invalidatePaymentViews(queryClient);
    },
    onError: (error: unknown) => {
      toast.error(
        resolveClientErrorMessage(
          error,
          "Não foi possível atualizar a despesa fixa. Tente novamente.",
        ),
      );
    },
  });

  return {
    updateFixedExpense: mutation.mutateAsync,
    isLoading: mutation.isPending,
  };
}

export function useMarkFixedExpenseAsPaid() {
  const { categoryLabel } = useCategories();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async ({ id, isPaid }: { id: string; isPaid: boolean }) =>
      unwrapActionResult(await markFixedExpenseAsPaidAction({ id, isPaid })),
    onSuccess: (result) => {
      toast.success(getPaymentSuccessMessage(result, categoryLabel));
      invalidatePaymentViews(queryClient);
    },
    onError: (error: unknown) => {
      toast.error(
        resolveClientErrorMessage(
          error,
          "Não foi possível atualizar o pagamento da despesa fixa. Tente novamente.",
        ),
      );
    },
  });

  return {
    markAsPaid: mutation.mutateAsync,
    isLoading: mutation.isPending,
  };
}

function getPaymentSuccessMessage(
  result: FixedExpensePaymentResult,
  categoryLabel: (id: string) => string,
) {
  const transaction = result.transaction;
  const isPaid = result.fixedExpense.isPaid;

  if (!isPaid) {
    return "Pagamento desmarcado e transação removida.";
  }

  if (result.fixedExpense.paidCardPurchaseId)
    return "Compra registrada no cartão. Pague as parcelas nas faturas.";

  if (transaction) {
    const category = categoryLabel(transaction.category);

    return `Despesa paga e transação de ${category} criada.`;
  }

  return "Despesa marcada como paga.";
}
