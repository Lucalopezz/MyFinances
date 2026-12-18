"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import { markFixedExpenseAsPaid } from "@/actions/fixed-expense/fixed-expenses";
import type { FixedExpensePaymentResult } from "@/models/fixed-expense.model";
import type { ActionResult } from "@/lib/action-result";
import { actionFail, runServerAction } from "@/lib/server-action";

type MarkFixedExpenseAsPaidPayload =
  | FormData
  | {
      id: string;
      isPaid: boolean;
    };

function isFormData(
  payload: MarkFixedExpenseAsPaidPayload,
): payload is FormData {
  return typeof (payload as FormData).get === "function";
}

export async function markFixedExpenseAsPaidAction(
  payload: MarkFixedExpenseAsPaidPayload,
): Promise<ActionResult<FixedExpensePaymentResult>> {
  const id = isFormData(payload) ? (payload.get("id") as string) : payload.id;
  const isPaid = isFormData(payload)
    ? payload.get("isPaid") === "true"
    : payload.isPaid;

  if (!id) {
    return actionFail("Não foi possível identificar a despesa fixa.");
  }

  return runServerAction(
    async () => {
      const result = await markFixedExpenseAsPaid(id, isPaid);

      revalidateTag("cards");
      revalidatePath("/cards");
      revalidateTag("fixed-expenses");
      revalidateTag("notifications");
      revalidateTag("fixed-expense");
      revalidateTag("transactions");
      revalidateTag("transaction");
      revalidateTag("dashboard");
      revalidateTag("forecast");
      revalidateTag("budgets");
      revalidateTag("monthlyComparison");
      revalidateTag("sixMonthComparison");
      revalidatePath("/fixed-expenses");
      revalidatePath("/transactions");
      revalidatePath("/dashboard");
      revalidatePath("/calendar");
      revalidateTag("calendar");
      revalidatePath("/comparative");

      return result;
    },
    {
      context: `PATCH /fixed-expenses/${id}/payment`,
      fallback: "Não foi possível atualizar o pagamento da despesa fixa.",
    },
  );
}
