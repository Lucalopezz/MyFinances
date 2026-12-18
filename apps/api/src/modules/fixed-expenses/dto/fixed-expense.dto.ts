import { z } from 'zod';
import { CategoryReferenceSchema } from '../../categories/dto/category.dto';
import { todayKey } from 'src/common/date/civil-date';

export const RecurrenceTypeEnum = z.enum(['MONTHLY', 'YEARLY']);
export const AutoDebitMethodEnum = z.enum(['AUTOMATIC_PIX', 'DEBIT', 'CREDIT']);

const cardObjectId = z
  .string()
  .regex(/^[a-f\d]{24}$/i, 'Selecione um cartão válido.')
  .nullable()
  .optional();

const fixedExpenseBaseSchema = z.object({
  name: z.string().min(3, 'Nome deve ter pelo menos 3 caracteres'),
  amount: z
    .number()
    .finite()
    .positive('Valor deve ser positivo')
    .max(999999999)
    .multipleOf(0.01),
  category: CategoryReferenceSchema,
  dueDate: z.coerce
    .date()
    .refine(
      (value) => value.toISOString().slice(0, 10) >= todayKey(),
      'Data não pode ser no passado',
    ),
  recurrence: RecurrenceTypeEnum,
  cardId: cardObjectId,
  debitCardId: cardObjectId,
  cardInstallments: z.number().int().min(1).max(60).optional(),
  autoDebitEnabled: z.boolean().optional(),
  autoDebitMethod: AutoDebitMethodEnum.nullable().optional(),
});

/**
 * Valida combinações coerentes entre débito automático, modalidade e cartões.
 * No cadastro, autoDebitEnabled assume false quando omitido; na edição parcial,
 * validamos também combinações completas no FixedExpensesService junto ao estado atual.
 */
function validatePaymentConfiguration(
  value: {
    cardId?: string | null;
    debitCardId?: string | null;
    autoDebitEnabled?: boolean;
    autoDebitMethod?: 'AUTOMATIC_PIX' | 'DEBIT' | 'CREDIT' | null;
  },
  ctx: z.RefinementCtx,
  isCreate: boolean,
) {
  if (value.cardId && value.debitCardId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['debitCardId'],
      message:
        'Não é possível vincular cartão de crédito e cartão de débito ao mesmo tempo.',
    });
  }

  const effectiveEnabled = isCreate
    ? Boolean(value.autoDebitEnabled)
    : value.autoDebitEnabled;

  if (effectiveEnabled === false && value.autoDebitMethod) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['autoDebitMethod'],
      message:
        'A modalidade de débito automático deve ser nula quando o débito automático estiver desativado.',
    });
  }

  if (effectiveEnabled === true) {
    if (!value.autoDebitMethod) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['autoDebitMethod'],
        message: 'Selecione a modalidade do débito automático.',
      });
      return;
    }

    if (value.autoDebitMethod === 'AUTOMATIC_PIX') {
      if (value.cardId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['cardId'],
          message:
            'Pix automático não permite vínculo com cartão de crédito.',
        });
      }
      if (value.debitCardId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['debitCardId'],
          message: 'Pix automático não permite vínculo com cartão de débito.',
        });
      }
    }

    if (value.autoDebitMethod === 'DEBIT' && value.cardId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cardId'],
        message:
          'Débito automático na modalidade Débito não permite cartão de crédito.',
      });
    }

    if (value.autoDebitMethod === 'CREDIT') {
      if (isCreate && !value.cardId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['cardId'],
          message:
            'Selecione um cartão de crédito ativo para o débito automático no crédito.',
        });
      }
      if (value.debitCardId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['debitCardId'],
          message:
            'Débito automático no cartão de crédito não permite cartão de débito.',
        });
      }
    }
  }
}

export const CreateFixedExpenseDto = fixedExpenseBaseSchema.superRefine(
  (value, ctx) => validatePaymentConfiguration(value, ctx, true),
);

export type CreateFixedExpenseDto = z.infer<typeof CreateFixedExpenseDto>;

export const UpdateFixedExpenseDto = fixedExpenseBaseSchema
  .partial()
  .superRefine((value, ctx) => validatePaymentConfiguration(value, ctx, false));
export type UpdateFixedExpenseDto = z.infer<typeof UpdateFixedExpenseDto>;

export const UpdateFixedExpensePaymentDto = z.object({
  isPaid: z.boolean(),
});
export type UpdateFixedExpensePaymentDto = z.infer<
  typeof UpdateFixedExpensePaymentDto
>;
