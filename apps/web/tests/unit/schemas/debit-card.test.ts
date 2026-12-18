import { describe, expect, it } from "vitest";
import { debitCardSchema } from "@/schemas/debit-card.schema";
import {
  formatDebitCardBadge,
  formatDebitCardLabel,
} from "@/utils/debit-card";
import type { DebitCard } from "@/models/card.model";

describe("debitCardSchema", () => {
  it("normaliza campos opcionais vazios para null e valida 4 dígitos", () => {
    expect(
      debitCardSchema.parse({
        name: "  Nubank Débito  ",
        institution: "  Nubank  ",
        lastFourDigits: "1234",
      }),
    ).toEqual({
      name: "Nubank Débito",
      institution: "Nubank",
      lastFourDigits: "1234",
    });

    expect(
      debitCardSchema.parse({
        name: "Conta Corrente",
        institution: "   ",
        lastFourDigits: "",
      }),
    ).toEqual({
      name: "Conta Corrente",
      institution: null,
      lastFourDigits: null,
    });

    expect(
      debitCardSchema.parse({
        name: "Inter",
        institution: null,
        lastFourDigits: null,
      }),
    ).toEqual({
      name: "Inter",
      institution: null,
      lastFourDigits: null,
    });
  });

  it("rejeita nome vazio, instituição longa e últimos dígitos inválidos", () => {
    expect(debitCardSchema.safeParse({ name: "  " }).success).toBe(false);
    expect(
      debitCardSchema.safeParse({
        name: "a".repeat(81),
      }).success,
    ).toBe(false);
    expect(
      debitCardSchema.safeParse({
        name: "Cartão",
        institution: "b".repeat(61),
      }).success,
    ).toBe(false);
    expect(
      debitCardSchema.safeParse({
        name: "Cartão",
        lastFourDigits: "123",
      }).success,
    ).toBe(false);
    expect(
      debitCardSchema.safeParse({
        name: "Cartão",
        lastFourDigits: "12ab",
      }).success,
    ).toBe(false);
  });
});

describe("formatadores de cartão de débito", () => {
  const cards: DebitCard[] = [
    {
      id: "64f000000000000000000051",
      name: "Nubank Débito",
      institution: "Nubank",
      lastFourDigits: "1234",
      archived: false,
    },
    {
      id: "64f000000000000000000052",
      name: "Itaú Antigo",
      institution: null,
      lastFourDigits: null,
      archived: true,
    },
  ];

  it("formata rótulos e selos para cartões ativos, arquivados e ausentes", () => {
    expect(formatDebitCardLabel(cards[0])).toBe("Nubank Débito •••• 1234");
    expect(formatDebitCardLabel(cards[1])).toBe("Itaú Antigo (arquivado)");

    expect(formatDebitCardBadge(null, cards)).toBeNull();
    expect(formatDebitCardBadge(undefined, cards)).toBeNull();
    expect(formatDebitCardBadge(cards[0].id, cards)).toBe(
      "Débito · Nubank Débito •••• 1234",
    );
    expect(formatDebitCardBadge(cards[1].id, cards)).toBe(
      "Débito · Itaú Antigo (arquivado)",
    );
    expect(formatDebitCardBadge("64f000000000000000000099", cards)).toBe(
      "Cartão de débito",
    );
  });
});
