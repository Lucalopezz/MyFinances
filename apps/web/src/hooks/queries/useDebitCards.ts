"use client";

import { useQuery } from "@tanstack/react-query";
import { getDebitCards } from "@/actions/cards/debit-cards";
import type { DebitCard } from "@/models/card.model";
import { queryKeys } from "@/hooks/queries/query-keys";

/**
 * Consulta compartilhada de cartões de débito para exibir selos e filtros
 * em transações e despesas fixas sem disparar leituras repetidas por linha.
 */
export function useDebitCards(initialData?: DebitCard[]) {
  return useQuery({
    queryKey: queryKeys.debitCards.all(),
    queryFn: getDebitCards,
    initialData,
    staleTime: 60_000,
    retry: false,
  });
}
