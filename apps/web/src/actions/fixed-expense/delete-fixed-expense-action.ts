"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import { deleteFixedExpense } from "@/actions/fixed-expense/fixed-expenses";
import type { ActionResult } from "@/lib/action-result";
import { actionFail, runServerAction } from "@/lib/server-action";

export async function deleteFixedExpenseAction(
  id: string | undefined,
): Promise<ActionResult<true>> {
  if (!id) {
    return actionFail("Não foi possível identificar a despesa fixa para excluir.");
  }

  return runServerAction(
    async () => {
      const success = await deleteFixedExpense(id);

      if (!success) {
        throw new Error("Falha ao excluir despesa fixa");
      }

      revalidateTag("fixed-expenses");
      revalidateTag("notifications");
      revalidateTag("forecast");
      revalidatePath("/fixed-expenses");
      revalidatePath("/dashboard");
      revalidatePath("/calendar");
      revalidateTag("calendar");

      return true as const;
    },
    {
      context: `DELETE /fixed-expenses/${id}`,
      fallback: "Não foi possível excluir a despesa fixa. Tente novamente.",
    },
  );
}
