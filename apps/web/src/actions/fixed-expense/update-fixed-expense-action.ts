"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";

import { updateFixedExpense } from "@/actions/fixed-expense/fixed-expenses";
import type { FixedExpense } from "@/models/fixed-expense.model";
import type { ActionResult } from "@/lib/action-result";
import { actionFail, runServerAction } from "@/lib/server-action";

type UpdateFixedExpensePayload =
  | FormData
  | {
      id: string;
      fixedExpense: Omit<FixedExpense, "id">;
    };

function isFormData(payload: UpdateFixedExpensePayload): payload is FormData {
  return typeof (payload as FormData).get === "function";
}

export async function updateFixedExpenseAction(
  payload: UpdateFixedExpensePayload,
): Promise<ActionResult<FixedExpense | null>> {
  const id = isFormData(payload) ? (payload.get("id") as string) : payload.id;

  if (!id) {
    return actionFail("Não foi possível identificar a despesa fixa para atualizar.");
  }

  return runServerAction(
    async () => {
      const fixedExpenseData = isFormData(payload)
        ? {
            name: payload.get("name") as string,
            amount: parseFloat(payload.get("amount") as string),
            category: String(payload.get("category") ?? ""),
            dueDate: payload.get("dueDate") as string,
            recurrence: payload.get("recurrence") as string,
          }
        : payload.fixedExpense;

      const updated = await updateFixedExpense(id, fixedExpenseData);

      revalidateTag("fixed-expenses");
      revalidateTag("fixed-expense");
      revalidateTag("notifications");
      revalidateTag("forecast");
      revalidateTag("transactions");
      revalidateTag("dashboard");
      revalidateTag("budgets");
      revalidateTag("monthlyComparison");
      revalidateTag("sixMonthComparison");
      revalidateTag("cards");
      revalidateTag("calendar");
      revalidatePath("/fixed-expenses");
      revalidatePath("/transactions");
      revalidatePath("/dashboard");
      revalidatePath("/calendar");
      revalidatePath("/cards");
      revalidatePath("/comparative");

      if (isFormData(payload)) {
        redirect("/fixed-expenses");
      }

      return updated;
    },
    {
      context: `PATCH /fixed-expenses/${id}`,
      fallback: "Não foi possível atualizar a despesa fixa. Tente novamente.",
    },
  );
}
