export type ActionFieldErrors = Record<string, string | undefined>;

export type ActionSuccess<T = void> = {
  ok: true;
  data: T;
};

export type ActionFailure = {
  ok: false;
  message: string;
  fieldErrors?: ActionFieldErrors;
};

export type ActionResult<T = void> = ActionSuccess<T> | ActionFailure;

/**
 * Erro instanciado no client a partir de um `ActionFailure` já serializado pelo servidor.
 * Permite integração natural com React Query (`useMutation` / `useQuery`) e `try/catch`
 * preservando a mensagem pública em português sem depender de exceções através da fronteira
 * de Server Actions do Next.js (que são mascaradas em build de produção).
 */
export class ActionFailureError extends Error {
  readonly fieldErrors?: ActionFieldErrors;

  constructor(message: string, fieldErrors?: ActionFieldErrors) {
    super(message);
    this.name = "ActionFailureError";
    this.fieldErrors = fieldErrors;
  }
}

/**
 * Identifica textos internos de framework, rede ou banco que nunca devem ser
 * exibidos diretamente ao usuário final.
 */
const UNSAFE_TECHNICAL_MESSAGE_PATTERN =
  /Server Components render|specific message is omitted in production|digest property|NEXT_REDIRECT|NEXT_NOT_FOUND|Failed to fetch|Load failed|NetworkError|fetch failed|Unexpected token|JSON\.parse|ECONN|ETIMEDOUT|Prisma|MongoDB|TypeError|ReferenceError|SyntaxError|Cannot read propert|Bad Request|Unauthorized|Forbidden|Not Found|Internal Server Error|Validation failed|Expected .+received/i;

export function isUnsafeTechnicalMessage(message: string): boolean {
  return UNSAFE_TECHNICAL_MESSAGE_PATTERN.test(message);
}

export function isActionResult(value: unknown): value is ActionResult<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    "ok" in value &&
    typeof (value as { ok: unknown }).ok === "boolean"
  );
}

/**
 * Desempacota um `ActionResult<T>` no client.
 * Em sucesso devolve `data`; em falha lança `ActionFailureError` localmente no browser.
 */
export function unwrapActionResult<T>(result: ActionResult<T>): T {
  if (!result.ok) {
    throw new ActionFailureError(result.message, result.fieldErrors);
  }
  return result.data;
}

/**
 * Resolve uma mensagem segura em português no client.
 * - Preserva somente mensagens vindas de `ActionFailureError` (retornadas como dados
 *   serializáveis pela Server Action) após checagem defensiva contra textos técnicos.
 * - Qualquer outra exceção bruta (ex.: erro de rede, erro de transporte ou mensagem
 *   padrão de produção do Next.js) recebe sempre o `fallback` amigável da operação.
 */
export function resolveClientErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof ActionFailureError) {
    const clean = error.message.trim();
    if (clean && !isUnsafeTechnicalMessage(clean)) {
      return clean;
    }
    return fallback;
  }

  return fallback;
}
