"use server";

// Transporte compartilhado de cartões: GET/HEAD têm prazo e repetição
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
import { runServerAction } from "@/lib/server-action";
import type {
  CardInput,
  CardPurchaseInput,
  CreditCard,
  CardInvoice,
} from "@/models/card.model";

async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  noStore();
  const token = await getServerToken();
  if (!token) throw createSessionExpiredError();
  const context = `${method} /cards${path}`;
  const fallback = "Não foi possível atualizar o cartão. Tente novamente.";
  try {
    const response = await backendFetch(
      `${getServerBackendUrl()}/cards${path}`,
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

function refresh() {
  for (const tag of [
    "cards",
    "fixed-expenses",
    "fixed-expense",
    "notifications",
    "forecast",
    "transactions",
    "dashboard",
    "calendar",
    "budgets",
    "monthlyComparison",
    "sixMonthComparison",
  ])
    revalidateTag(tag);
  for (const path of [
    "/cards",
    "/fixed-expenses",
    "/transactions",
    "/dashboard",
    "/calendar",
    "/comparative",
  ])
    revalidatePath(path);
}

export async function getCards() {
  return request<CreditCard[]>("");
}

export async function getCard(id: string) {
  return request<CreditCard>(`/${encodeURIComponent(id)}`);
}

export async function createCard(
  input: CardInput,
): Promise<ActionResult<CreditCard>> {
  return runServerAction(
    async () => {
      const result = await request<CreditCard>("", "POST", input);
      refresh();
      return result;
    },
    {
      context: "POST /cards",
      fallback: "Não foi possível cadastrar o cartão. Tente novamente.",
    },
  );
}

export async function removeCard(
  id: string,
): Promise<ActionResult<{ message: string }>> {
  return runServerAction(
    async () => {
      const result = await request<{ message: string }>(
        `/${encodeURIComponent(id)}`,
        "DELETE",
      );
      refresh();
      return result;
    },
    {
      context: `DELETE /cards/${id}`,
      fallback: "Não foi possível remover o cartão. Tente novamente.",
    },
  );
}

export async function createCardPurchase(
  id: string,
  input: CardPurchaseInput,
): Promise<ActionResult<{ id: string }>> {
  return runServerAction(
    async () => {
      const result = await request<{ id: string }>(
        `/${encodeURIComponent(id)}/purchases`,
        "POST",
        input,
      );
      refresh();
      return result;
    },
    {
      context: `POST /cards/${id}/purchases`,
      fallback: "Não foi possível registrar a compra no cartão. Tente novamente.",
    },
  );
}

export async function payCardInvoice(
  id: string,
  cycle: string,
  date: string,
): Promise<ActionResult<CardInvoice>> {
  return runServerAction(
    async () => {
      const result = await request<CardInvoice>(
        `/${encodeURIComponent(id)}/invoices/${encodeURIComponent(cycle)}/pay`,
        "POST",
        { date },
      );
      refresh();
      return result;
    },
    {
      context: `POST /cards/${id}/invoices/${cycle}/pay`,
      fallback: "Não foi possível pagar a fatura. Tente novamente.",
    },
  );
}

/** Atualiza todas as telas financeiras após o cancelamento da compra. */
export async function refundCardPurchase(
  id: string,
  purchaseId: string,
): Promise<ActionResult<{ returnedAmount?: number }>> {
  return runServerAction(
    async () => {
      const result = await request<{ returnedAmount?: number }>(
        `/${encodeURIComponent(id)}/purchases/${encodeURIComponent(purchaseId)}/refund`,
        "POST",
      );
      refresh();
      return result;
    },
    {
      context: `POST /cards/${id}/purchases/${purchaseId}/refund`,
      fallback: "Não foi possível estornar a compra. Tente novamente.",
    },
  );
}
