import { z } from "zod";

/**
 * Schema de cadastro e edição de cartão de débito.
 * Campos opcionais vazios são normalizados para null para manter o contrato da API.
 */
export const debitCardSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Informe o nome do cartão.")
    .max(80, "Use no máximo 80 caracteres."),
  institution: z
    .string()
    .trim()
    .max(60, "Use no máximo 60 caracteres.")
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional(),
  lastFourDigits: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || /^\d{4}$/.test(value),
      "Informe exatamente 4 dígitos numéricos.",
    )
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional(),
});

export type DebitCardFormValues = z.input<typeof debitCardSchema>;
export type DebitCardParsedValues = z.output<typeof debitCardSchema>;
