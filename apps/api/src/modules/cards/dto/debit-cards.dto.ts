import { z } from 'zod';

/**
 * Normaliza textos opcionais convertendo string vazia em null para permitir
 * limpar o campo em edições sem misturar undefined (não enviado) com limpeza.
 */
const optionalTrimmedText = (max: number, maxMessage: string) =>
  z.preprocess(
    (value) => {
      if (value === undefined) return undefined;
      if (value === null) return null;
      if (typeof value === 'string') {
        const trimmed = value.trim();
        return trimmed === '' ? null : trimmed;
      }
      return value;
    },
    z.string().max(max, maxMessage).nullable().optional(),
  );

/** Aceita exatamente 4 dígitos numéricos para identificação visual segura do cartão. */
const optionalLastFourDigits = z.preprocess(
  (value) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      return trimmed === '' ? null : trimmed;
    }
    return value;
  },
  z
    .string()
    .regex(/^\d{4}$/, 'Informe exatamente 4 dígitos numéricos.')
    .nullable()
    .optional(),
);

/**
 * Contrato de criação de cartão de débito.
 * Cartões de débito não possuem limite, fechamento, vencimento, anuidade ou fatura;
 * nunca armazenam número completo, CVV ou validade.
 */
export const createDebitCardSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Informe o nome do cartão.')
    .max(80, 'O nome deve ter no máximo 80 caracteres.'),
  institution: optionalTrimmedText(
    60,
    'A instituição deve ter no máximo 60 caracteres.',
  ),
  lastFourDigits: optionalLastFourDigits,
});

export const updateDebitCardSchema = createDebitCardSchema.partial();

export type CreateDebitCardInput = z.infer<typeof createDebitCardSchema>;
export type UpdateDebitCardInput = z.infer<typeof updateDebitCardSchema>;
