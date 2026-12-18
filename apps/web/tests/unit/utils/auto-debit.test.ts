import { describe, expect, it } from "vitest";
import {
  formatAutoDebitBadge,
  hasActiveAutoDebitFailure,
} from "@/utils/auto-debit";

describe("Utilitários de débito automático", () => {
  it("formata o rótulo da modalidade apenas quando o débito automático está ativo", () => {
    expect(formatAutoDebitBadge(false, "AUTOMATIC_PIX")).toBeNull();
    expect(formatAutoDebitBadge(true, null)).toBeNull();
    expect(formatAutoDebitBadge(true, "AUTOMATIC_PIX")).toBe(
      "Débito automático · Pix automático",
    );
    expect(formatAutoDebitBadge(true, "DEBIT")).toBe(
      "Débito automático · Débito",
    );
    expect(formatAutoDebitBadge(true, "CREDIT")).toBe(
      "Débito automático · Cartão de crédito",
    );
  });

  it("identifica falha ativa somente para despesas pendentes no mesmo vencimento", () => {
    expect(
      hasActiveAutoDebitFailure({
        isPaid: false,
        dueDate: "2026-10-10T12:00:00.000Z",
        lastAutoDebitFailedDueDate: "2026-10-10T12:00:00.000Z",
      }),
    ).toBe(true);

    expect(
      hasActiveAutoDebitFailure({
        isPaid: true,
        dueDate: "2026-10-10T12:00:00.000Z",
        lastAutoDebitFailedDueDate: "2026-10-10T12:00:00.000Z",
      }),
    ).toBe(false);

    expect(
      hasActiveAutoDebitFailure({
        isPaid: false,
        dueDate: "2026-11-10T12:00:00.000Z",
        lastAutoDebitFailedDueDate: "2026-10-10T12:00:00.000Z",
      }),
    ).toBe(false);

    expect(
      hasActiveAutoDebitFailure({
        isPaid: false,
        dueDate: "2026-10-10T12:00:00.000Z",
        lastAutoDebitFailedDueDate: null,
      }),
    ).toBe(false);
  });
});
