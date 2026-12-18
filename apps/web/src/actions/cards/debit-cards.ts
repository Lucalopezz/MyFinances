"use server";

// Transporte compartilhado de cartões de débito: leituras usam cache no-store
// e token exclusivamente no servidor; mutações revalidam as telas afetadas.
import { backendFetch } from "@/lib/backend-fetch";
import {
  revalidatePath,
  revalidateTag,
  unstable_noStore as noStore,
} from "next/cache";
import { createApiError, createRequestError } from "@/lib/api-error";
import { createJsonHeaders, getServerBackendUrl } from "@/lib/backend";
import { getServerToken } from "@/lib/serverAuth";
import type { DebitCard, DebitCardInput } from "@/models/card.model";

async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  noStore();
  const token = await getServerToken();
  if (!token) throw new Error("Sua sessão expirou. Entre novamente.");
  const context = `${method} /debit-cards${path}`;
  const fallback =
    "Não foi possível atualizar o cartão de débito. Tente novamente.";
  try {
    const response = await backendFetch(
      `${getServerBackendUrl()}/debit-cards${path}`,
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
    "debit-cards",
    "cards",
    "transactions",
    "fixed-expenses",
    "fixed-expense",
  ])
    revalidateTag(tag);
  for (const path of ["/cards", "/transactions", "/fixed-expenses"])
    revalidatePath(path);
}

export async function getDebitCards() {
  return request<DebitCard[]>("");
}

export async function createDebitCard(input: DebitCardInput) {
  const result = await request<DebitCard>("", "POST", input);
  refresh();
  return result;
}

export async function updateDebitCard(
  id: string,
  input: Partial<DebitCardInput>,
) {
  const result = await request<DebitCard>(
    `/${encodeURIComponent(id)}`,
    "PATCH",
    input,
  );
  refresh();
  return result;
}

export async function removeDebitCard(id: string) {
  const result = await request<{ message: string }>(
    `/${encodeURIComponent(id)}`,
    "DELETE",
  );
  refresh();
  return result;
}
