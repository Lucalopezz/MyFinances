import { getCards } from "@/actions/cards/cards";
import { getDebitCards } from "@/actions/cards/debit-cards";
import { CardsContent } from "@/components/cards/cards-content";

export const dynamic = "force-dynamic";

export default async function CardsPage({
  searchParams,
}: {
  searchParams: Promise<{ cardId?: string; tab?: string }>;
}) {
  const { cardId, tab } = await searchParams;
  // Falhas na consulta principal de crédito seguem até error.tsx; a aba de débito
  // degrada de forma isolada para não impedir o pagamento de faturas se falhar.
  const [creditCards, debitResult] = await Promise.all([
    getCards(),
    getDebitCards()
      .then((items) => ({ items, error: undefined as string | undefined }))
      .catch(() => ({
        items: [],
        error: "Não foi possível carregar os cartões de débito.",
      })),
  ]);
  return (
    <CardsContent
      initialCards={creditCards}
      initialDebitCards={debitResult.items}
      initialDebitError={debitResult.error}
      initialSelectedId={cardId}
      initialTab={tab === "debit" ? "debit" : "credit"}
    />
  );
}
