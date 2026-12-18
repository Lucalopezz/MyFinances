"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import { createFixedExpense as createFixedExpenseService } from "@/actions/fixed-expense/fixed-expenses";
import { FixedExpense } from "@/models/fixed-expense.model";

export async function createFixedExpenseAction(data: Omit<FixedExpense, "id">) {
  const success = await createFixedExpenseService(data);

  if (!success) {
    throw new Error("Falha ao criar despesa fixa");
  }

  // Despesa em débito automático com vencimento hoje pode lançar transação ou compra no cartão imediatamente.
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

  return true;
}
