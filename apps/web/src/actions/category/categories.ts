"use server";

// Transporte compartilhado de categorias e regras: GET/HEAD têm prazo e repetição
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
  Category,
  CategoryRule,
  CategoryResolution,
} from "@/models/category.model";
import {
  categorySchema,
  ruleSchema,
  type CategoryInput,
  type RuleInput,
} from "@/schemas/category.schema";
import type { TransactionType } from "@/constants/transaction-categories";

async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  noStore();
  const token = await getServerToken();
  if (!token) throw createSessionExpiredError();
  const context = `${method} ${path}`;
  const fallback =
    "Não foi possível acessar categorias e regras. Tente novamente.";
  try {
    const response = await backendFetch(`${getServerBackendUrl()}${path}`, {
      method,
      headers: createJsonHeaders(token),
      cache: "no-store",
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok)
      throw await createApiError(response, { context, fallback });
    return (await response.json()) as T;
  } catch (error) {
    throw createRequestError(error, { context, fallback });
  }
}

function revalidate() {
  for (const tag of [
    "categories",
    "category-rules",
    "transactions",
    "transaction",
    "dashboard",
    "budgets",
    "fixed-expenses",
    "fixed-expense",
    "monthlyComparison",
    "sixMonthComparison",
  ])
    revalidateTag(tag);
  for (const path of [
    "/calendar",
    "/config",
    "/dashboard",
    "/transactions",
    "/fixed-expenses",
    "/comparative",
  ])
    revalidatePath(path);
}

export async function getCategories() {
  return request<Category[]>("/categories");
}

export async function getCategoryRules() {
  return request<CategoryRule[]>("/category-rules");
}

export async function getCategoryRulesAction(): Promise<
  ActionResult<CategoryRule[]>
> {
  return runServerAction(() => getCategoryRules(), {
    context: "GET /category-rules",
    fallback: "Não foi possível carregar as regras automáticas. Tente novamente.",
  });
}

export async function saveCategory(
  input: CategoryInput,
  id?: string,
): Promise<ActionResult<Category>> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) {
    return actionFail(
      parsed.error.issues[0]?.message ?? "Confira os dados da categoria.",
    );
  }
  const { type, ...editable } = parsed.data;
  return runServerAction(
    async () => {
      const result = await request<Category>(
        id ? `/categories/${encodeURIComponent(id)}` : "/categories",
        id ? "PATCH" : "POST",
        id ? editable : { ...editable, type },
      );
      revalidate();
      return result;
    },
    {
      context: id ? `PATCH /categories/${id}` : "POST /categories",
      fallback: "Não foi possível salvar a categoria. Tente novamente.",
    },
  );
}

export async function archiveCategory(
  id: string,
  archived: boolean,
): Promise<ActionResult<Category>> {
  return runServerAction(
    async () => {
      const result = await request<Category>(
        `/categories/${encodeURIComponent(id)}`,
        "PATCH",
        { archived },
      );
      revalidate();
      return result;
    },
    {
      context: `PATCH /categories/${id}`,
      fallback: "Não foi possível atualizar a categoria. Tente novamente.",
    },
  );
}

export async function saveCategoryRule(
  input: RuleInput,
  id?: string,
): Promise<ActionResult<CategoryRule>> {
  const parsed = ruleSchema.safeParse(input);
  if (!parsed.success) {
    return actionFail(
      parsed.error.issues[0]?.message ?? "Confira os dados da regra.",
    );
  }
  return runServerAction(
    async () => {
      const result = await request<CategoryRule>(
        id ? `/category-rules/${encodeURIComponent(id)}` : "/category-rules",
        id ? "PATCH" : "POST",
        parsed.data,
      );
      revalidate();
      return result;
    },
    {
      context: id ? `PATCH /category-rules/${id}` : "POST /category-rules",
      fallback: "Não foi possível salvar a regra. Tente novamente.",
    },
  );
}

export async function setCategoryRuleEnabled(
  id: string,
  enabled: boolean,
): Promise<ActionResult<CategoryRule>> {
  return runServerAction(
    async () => {
      const result = await request<CategoryRule>(
        `/category-rules/${encodeURIComponent(id)}`,
        "PATCH",
        { enabled },
      );
      revalidate();
      return result;
    },
    {
      context: `PATCH /category-rules/${id}`,
      fallback: "Não foi possível atualizar a regra. Tente novamente.",
    },
  );
}

export async function deleteCategoryRule(
  id: string,
): Promise<ActionResult<true>> {
  return runServerAction(
    async () => {
      await request(`/category-rules/${encodeURIComponent(id)}`, "DELETE");
      revalidate();
      return true as const;
    },
    {
      context: `DELETE /category-rules/${id}`,
      fallback: "Não foi possível excluir a regra. Tente novamente.",
    },
  );
}

export async function testCategoryRule(
  input: RuleInput,
  description: string,
): Promise<ActionResult<{ matches: boolean; category: string | null }>> {
  const parsed = ruleSchema.safeParse(input);
  if (!parsed.success) {
    return actionFail(
      parsed.error.issues[0]?.message ?? "Confira os dados da regra.",
    );
  }
  return runServerAction(
    () =>
      request<{ matches: boolean; category: string | null }>(
        "/category-rules/test",
        "POST",
        { ...parsed.data, description },
      ),
    {
      context: "POST /category-rules/test",
      fallback: "Não foi possível testar a regra agora. Tente novamente.",
    },
  );
}

export async function suggestCategory(
  type: TransactionType,
  description: string,
) {
  return request<CategoryResolution>("/categories/resolve", "POST", {
    type,
    description,
  });
}
