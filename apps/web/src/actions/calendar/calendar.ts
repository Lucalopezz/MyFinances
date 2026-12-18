"use server";

// Transporte compartilhado de calendário: GET/HEAD têm prazo e repetição
// limitada em falhas transitórias; gravações continuam com envio único. URL,
// cookie e Authorization são tratados no servidor pelos consumidores abaixo.
// A política completa fica em backend-fetch.ts, sem duplicar timers neste domínio.
import { backendFetch } from "@/lib/backend-fetch";
import {
  revalidatePath,
  revalidateTag,
  unstable_noStore as noStore,
} from "next/cache";
import {
  createApiError,
  createRequestError,
  createSessionExpiredError,
} from "@/lib/api-error";
import { createJsonHeaders, getServerBackendUrl } from "@/lib/backend";
import { getServerToken } from "@/lib/serverAuth";
import type { ActionResult } from "@/lib/action-result";
import { actionFail, runServerAction } from "@/lib/server-action";
import type {
  FinancialCalendar,
  RecurringIncome,
  CalendarEvent,
} from "@/models/calendar.model";
import {
  recurringIncomeSchema,
  receiptSchema,
  type RecurringIncomeInput,
  type ReceiptInput,
} from "@/schemas/recurring-income.schema";

async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  noStore();
  const token = await getServerToken();
  if (!token) throw createSessionExpiredError();
  const context = `${method} ${path}`;
  const fallback = "Não foi possível atualizar o calendário. Tente novamente.";
  try {
    const response = await backendFetch(
      `${getServerBackendUrl()}/calendar${path}`,
      {
        method,
        headers: createJsonHeaders(token),
        cache: "no-store",
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      },
    );
    if (!response.ok)
      throw await createApiError(response, { context, fallback });
    return (await response.json()) as T;
  } catch (error) {
    throw createRequestError(error, { context, fallback });
  }
}

function revalidate() {
  for (const tag of [
    "calendar",
    "recurring-incomes",
    "transactions",
    "transaction",
    "dashboard",
    "forecast",
    "budgets",
    "monthlyComparison",
    "sixMonthComparison",
    "wishlist",
  ])
    revalidateTag(tag);
  for (const path of [
    "/calendar",
    "/dashboard",
    "/transactions",
    "/comparative",
    "/wishlist",
  ])
    revalidatePath(path);
}

export async function getFinancialCalendar(month: string) {
  return request<FinancialCalendar>(`?month=${encodeURIComponent(month)}`);
}

export async function getFinancialCalendarAction(
  month: string,
): Promise<ActionResult<FinancialCalendar>> {
  return runServerAction(() => getFinancialCalendar(month), {
    context: `GET /calendar?month=${month}`,
    fallback: "Não foi possível carregar o calendário. Tente novamente.",
  });
}

export async function getRecurringIncomes() {
  return request<RecurringIncome[]>("/incomes");
}

export async function getRecurringIncomesAction(): Promise<
  ActionResult<RecurringIncome[]>
> {
  return runServerAction(() => getRecurringIncomes(), {
    context: "GET /calendar/incomes",
    fallback: "Não foi possível carregar as receitas recorrentes. Tente novamente.",
  });
}

export async function saveRecurringIncome(
  input: RecurringIncomeInput,
  id?: string,
  revision?: number,
): Promise<ActionResult<RecurringIncome>> {
  const parsed = recurringIncomeSchema.safeParse(input);
  if (!parsed.success) {
    return actionFail(
      parsed.error.issues[0]?.message ??
        "Confira os dados da receita recorrente.",
    );
  }
  return runServerAction(
    async () => {
      const result = await request<RecurringIncome>(
        id ? `/incomes/${encodeURIComponent(id)}` : "/incomes",
        id ? "PATCH" : "POST",
        id ? { ...parsed.data, revision } : parsed.data,
      );
      revalidate();
      return result;
    },
    {
      context: id ? `PATCH /calendar/incomes/${id}` : "POST /calendar/incomes",
      fallback: "Não foi possível salvar a receita recorrente. Tente novamente.",
    },
  );
}

export async function pauseRecurringIncome(
  id: string,
  paused: boolean,
  revision: number,
): Promise<ActionResult<RecurringIncome>> {
  return runServerAction(
    async () => {
      const result = await request<RecurringIncome>(
        `/incomes/${encodeURIComponent(id)}`,
        "PATCH",
        { paused, revision },
      );
      revalidate();
      return result;
    },
    {
      context: `PATCH /calendar/incomes/${id}`,
      fallback: "Não foi possível alterar a receita recorrente. Tente novamente.",
    },
  );
}

export async function confirmIncome(
  event: Pick<CalendarEvent, "sourceId" | "dueDate">,
  input: ReceiptInput,
): Promise<ActionResult<CalendarEvent>> {
  const parsed = receiptSchema.safeParse(input);
  if (!parsed.success) {
    return actionFail(
      parsed.error.issues[0]?.message ?? "Confira os dados do recebimento.",
    );
  }
  return runServerAction(
    async () => {
      const result = await request<CalendarEvent>(
        `/incomes/${encodeURIComponent(event.sourceId)}/occurrences/${encodeURIComponent(event.dueDate)}/confirm`,
        "POST",
        parsed.data,
      );
      revalidate();
      return result;
    },
    {
      context: `POST /calendar/incomes/${event.sourceId}/confirm`,
      fallback: "Não foi possível confirmar o recebimento. Tente novamente.",
    },
  );
}
