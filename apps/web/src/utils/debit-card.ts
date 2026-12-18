import type { DebitCard } from "@/models/card.model";

/**
 * Monta um rótulo legível para seletores e listas, preservando o indicador de
 * arquivamento para vínculos históricos já gravados.
 */
export function formatDebitCardLabel(
  card: Pick<DebitCard, "name" | "lastFourDigits" | "archived">,
): string {
  const digits = card.lastFourDigits ? ` •••• ${card.lastFourDigits}` : "";
  const archived = card.archived ? " (arquivado)" : "";
  return `${card.name}${digits}${archived}`;
}

/**
 * Monta o selo discreto exibido em transações e despesas fixas vinculadas a um
 * cartão de débito, usando fallback seguro enquanto o catálogo não carrega.
 */
export function formatDebitCardBadge(
  debitCardId: string | null | undefined,
  cards: DebitCard[],
): string | null {
  if (!debitCardId) return null;
  const card = cards.find((item) => item.id === debitCardId);
  if (!card) return "Cartão de débito";
  return `Débito · ${formatDebitCardLabel(card)}`;
}
