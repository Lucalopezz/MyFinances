import "server-only";

import { createRequestError } from "@/lib/api-error";
import type { ActionFieldErrors, ActionResult } from "@/lib/action-result";

export function actionOk<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function actionFail(
  message: string,
  fieldErrors?: ActionFieldErrors,
): ActionResult<never> {
  return fieldErrors
    ? { ok: false, message, fieldErrors }
    : { ok: false, message };
}

function isNextControlFlowError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("digest" in error)) {
    return false;
  }
  const digest = (error as { digest?: unknown }).digest;
  return (
    typeof digest === "string" &&
    (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_NOT_FOUND"))
  );
}

/**
 * Executa uma Server Action garantindo retorno serializável (`ActionResult<T>`).
 * Falhas esperadas (`PublicApiError`) ou inesperadas nunca atravessam a fronteira
 * do Next.js como exceção lançada, evitando o mascaramento em produção.
 */
export async function runServerAction<T>(
  operation: () => Promise<T>,
  options: { context: string; fallback: string },
): Promise<ActionResult<T>> {
  try {
    const data = await operation();
    return { ok: true, data };
  } catch (error) {
    if (isNextControlFlowError(error)) {
      throw error;
    }

    const publicError = createRequestError(error, options);
    return { ok: false, message: publicError.message };
  }
}
