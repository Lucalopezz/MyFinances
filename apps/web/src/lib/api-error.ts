import "server-only";

type ApiErrorOptions = {
  context: string;
  fallback: string;
  unauthorizedMessage?: string;
};

type ApiErrorBody = {
  message?: unknown;
  error?: unknown;
  details?: unknown;
};

// Distingue uma mensagem pública já normalizada de uma exceção bruta de
// transporte/parsing. createRequestError preserva essa mensagem, em vez de
// substituí-la por outro fallback ao passar por catch de uma action.
export class PublicApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PublicApiError";
  }
}

export function isPublicApiError(error: unknown): error is PublicApiError {
  return error instanceof Error && error.name === "PublicApiError";
}

export function createSessionExpiredError() {
  return new PublicApiError("Sua sessão expirou. Entre novamente.");
}

export function resolveServerErrorMessage(
  error: unknown,
  fallback: string,
): string {
  return isPublicApiError(error) && error.message.trim()
    ? error.message
    : fallback;
}

function asMessage(value: unknown): string | null {
  // Validações podem devolver um array de mensagens. Convertemos apenas texto
  // reconhecido, ignorando objetos/valores que não formam uma orientação pública.
  if (Array.isArray(value)) {
    const messages = value
      .map(asMessage)
      .filter((message): message is string => Boolean(message));
    return messages.length > 0 ? messages.join(". ") : null;
  }

  if (typeof value !== "string") return null;

  const message = value.trim().replace(/\s+/g, " ");
  return message ? message : null;
}

function getStatusFallback(status: number, fallback: string) {
  if (status === 401) return "Sua sessão expirou. Entre novamente.";
  if (status === 403) return "Você não tem permissão para realizar esta ação.";
  if (status === 429)
    return "Muitas tentativas. Aguarde um momento e tente novamente.";
  return fallback;
}

export async function createApiError(
  response: Response,
  { context, fallback, unauthorizedMessage }: ApiErrorOptions,
) {
  let body: ApiErrorBody | null = null;
  let rawBody: string | null = null;

  try {
    // Uma falha de gateway pode devolver HTML ou um body vazio. Ler como texto
    // e tentar JSON evita que o formato da resposta gere uma segunda exceção.
    rawBody = await response.text();
    body = rawBody ? (JSON.parse(rawBody) as ApiErrorBody) : null;
  } catch {
    body = null;
  }

  const apiMessage =
    asMessage(body?.message) ??
    asMessage(body?.error) ??
    asMessage(body?.details);
  // Respostas de versões antigas da API ainda podem trazer erros padrão em
  // inglês ou detalhes do banco. Esses textos recebem a orientação da operação.
  const technicalMessage =
    apiMessage &&
    /^(Bad Request|Unauthorized|Forbidden|Not Found|Conflict|Unprocessable Entity|Too Many Requests|Internal Server Error|Service Unavailable|Gateway Timeout|Required|Invalid input|Invalid date|Invalid enum|Invalid string|Validation failed|Cannot |ThrottlerException)|Prisma|MongoDB|ECONN|ETIMEDOUT|Number must|String must|Expected .+received|Server Components render|specific message is omitted/i.test(
      apiMessage,
    );
  const publicMessage =
    // Em 5xx, o body pode citar banco, infraestrutura, bibliotecas ou stack.
    // Usamos somente o fallback público definido pela operação. Em outros
    // status, preservamos validações de negócio e usamos fallback se faltarem.
    response.status === 401 && unauthorizedMessage
      ? unauthorizedMessage
      : response.status >= 500
        ? fallback
        : !technicalMessage && apiMessage
          ? apiMessage
          : getStatusFallback(response.status, fallback);

  // O diagnóstico técnico fica no servidor e contém apenas contexto/status.
  // Não registramos o body financeiro, headers, cookies ou tokens da chamada.
  console.error(`[API] ${context} failed`, {
    status: response.status,
    statusText: response.statusText,
  });

  return new PublicApiError(publicMessage);
}

export function createRequestError(
  error: unknown,
  { context, fallback }: ApiErrorOptions,
) {
  // Uma resposta HTTP já tratada mantém sua mensagem pública. Erros brutos
  // (fetch, timeout, JSON, etc.) recebem o fallback da operação, sem error.message.
  if (isPublicApiError(error)) return error;

  console.error(`[API] ${context} could not be completed`);

  return new PublicApiError(fallback);
}
