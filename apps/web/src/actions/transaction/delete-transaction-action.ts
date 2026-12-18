"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import { deleteTransaction } from "@/actions/transaction/transactions";
import type { ActionResult } from "@/lib/action-result";
import { actionFail, runServerAction } from "@/lib/server-action";

export async function deleteTransactionAction(
  id: string,
): Promise<ActionResult<true>> {
  if (!id) {
    return actionFail("Não foi possível identificar a transação para excluir.");
  }

  return runServerAction(
    async () => {
      const success = await deleteTransaction(id);

      if (!success) {
        throw new Error("Falha ao excluir transação");
      }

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

      return true as const;
    },
    {
      context: `DELETE /transactions/${id}`,
      fallback: "Não foi possível excluir a transação. Tente novamente.",
    },
  );
}
