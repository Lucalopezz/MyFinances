"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import { createTransaction } from "@/actions/transaction/transactions";
import type { Transaction } from "@/models/transaction.model";
import { createCardPurchase } from "@/actions/cards/cards";
import type { ActionResult } from "@/lib/action-result";
import { actionFail, actionOk, runServerAction } from "@/lib/server-action";

/** Direciona o formulário para lançamento realizado ou compra no cartão e revalida as telas. */
export async function createTransactionAction(
  transaction: Transaction,
): Promise<ActionResult<Transaction>> {
  if (
    transaction.type === "EXPENSE" &&
    transaction.paymentMethod === "CREDIT"
  ) {
    // A compra compromete as faturas; a despesa realizada só nasce no pagamento.
    // createCardPurchase já revalida o domínio de cartões e as telas financeiras.
    if (!transaction.cardId) {
      return actionFail("Selecione um cartão.");
    }
    const purchaseResult = await createCardPurchase(transaction.cardId, {
      description: transaction.description,
      amount: transaction.value,
      date: transaction.date,
      category: transaction.category,
      installments: transaction.installments ?? 1,
    });
    if (!purchaseResult.ok) {
      return purchaseResult;
    }
    return actionOk({ ...transaction, id: purchaseResult.data.id });
  }

  return runServerAction(
    async () => {
      // Débito e à vista criam uma transação comum imediata; apenas despesas aceitam debitCardId.
      const created = await createTransaction({
        value: transaction.value,
        date: transaction.date,
        category: transaction.category,
        description: transaction.description,
        type: transaction.type,
        ...(transaction.type === "EXPENSE" && transaction.debitCardId
          ? { debitCardId: transaction.debitCardId }
          : {}),
      });

      if (!created) {
        throw new Error("Falha ao criar transação");
      }

      // O lançamento afeta lista, indicadores, orçamento e projeções no servidor.
      // Os hooks de mutação invalidam separadamente o cache React Query no navegador.
      revalidateTag("transactions");
      revalidateTag("dashboard");
      revalidateTag("budgets");
      revalidateTag("monthlyComparison");
      revalidateTag("sixMonthComparison");
      revalidatePath("/transactions");
      revalidatePath("/dashboard");
      revalidatePath("/calendar");
      revalidateTag("calendar");
      revalidatePath("/comparative");

      return created;
    },
    {
      context: "POST /transactions",
      fallback: "Não foi possível criar a transação. Tente novamente.",
    },
  );
}
