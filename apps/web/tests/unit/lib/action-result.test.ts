import { describe, expect, it } from "vitest";
import {
  ActionFailureError,
  isUnsafeTechnicalMessage,
  resolveClientErrorMessage,
  unwrapActionResult,
} from "@/lib/action-result";

const NEXT_PROD_SERVER_ERROR =
  "An error occurred in the Server Components render. The specific message is omitted in production builds to avoid leaking sensitive details. A digest property is included on this error instance which may provide additional details about the nature of the error.";

describe("Contrato ActionResult e proteção contra mensagens técnicas no client", () => {
  it("retorna data em sucesso e lança ActionFailureError com mensagem pública em falha", () => {
    expect(unwrapActionResult({ ok: true, data: { id: "1" } })).toEqual({
      id: "1",
    });

    expect(() =>
      unwrapActionResult({
        ok: false,
        message: "Selecione um cartão válido.",
      }),
    ).toThrow(ActionFailureError);
  });

  it("preserva orientação em português vinda de ActionFailureError", () => {
    const error = new ActionFailureError("Esta despesa já foi paga neste ciclo.");
    expect(
      resolveClientErrorMessage(error, "Não foi possível salvar agora."),
    ).toBe("Esta despesa já foi paga neste ciclo.");
  });

  it("nunca exibe mensagem padrão do Next.js em produção ou exceções brutas", () => {
    const fallback = "Não foi possível salvar a despesa fixa. Tente novamente.";

    expect(
      resolveClientErrorMessage(new Error(NEXT_PROD_SERVER_ERROR), fallback),
    ).toBe(fallback);
    expect(
      resolveClientErrorMessage(
        new ActionFailureError(NEXT_PROD_SERVER_ERROR),
        fallback,
      ),
    ).toBe(fallback);
    expect(
      resolveClientErrorMessage(new TypeError("Failed to fetch"), fallback),
    ).toBe(fallback);
    expect(
      resolveClientErrorMessage(
        new ActionFailureError("Prisma P2002 unique constraint"),
        fallback,
      ),
    ).toBe(fallback);
  });

  it("detecta textos técnicos em inglês e mantém mensagens amigáveis em português", () => {
    expect(isUnsafeTechnicalMessage(NEXT_PROD_SERVER_ERROR)).toBe(true);
    expect(isUnsafeTechnicalMessage("Internal Server Error")).toBe(true);
    expect(isUnsafeTechnicalMessage("MongoDB connection timed out")).toBe(true);
    expect(
      isUnsafeTechnicalMessage("Data não pode ser no passado"),
    ).toBe(false);
    expect(
      isUnsafeTechnicalMessage("Sua sessão expirou. Entre novamente."),
    ).toBe(false);
  });
});
