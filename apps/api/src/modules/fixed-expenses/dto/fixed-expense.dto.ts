import { z } from 'zod';
import { CategoryReferenceSchema } from '../../categories/dto/category.dto';
import { todayKey } from 'src/common/date/civil-date';

export const RecurrenceTypeEnum = z.enum(['MONTHLY', 'YEARLY']);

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
});

/** Impede a combinação simultânea de cartão de crédito e cartão de débito na mesma despesa fixa. */
function validateCardCombination(
  value: { cardId?: string | null; debitCardId?: string | null },
  ctx: z.RefinementCtx,
) {
  if (value.cardId && value.debitCardId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['debitCardId'],
      message:
        'Não é possível vincular cartão de crédito e cartão de débito ao mesmo tempo.',
    });
  }
}

export const CreateFixedExpenseDto = fixedExpenseBaseSchema.superRefine(
  validateCardCombination,
);

export type CreateFixedExpenseDto = z.infer<typeof CreateFixedExpenseDto>;

export const UpdateFixedExpenseDto = fixedExpenseBaseSchema
  .partial()
  .superRefine(validateCardCombination);
export type UpdateFixedExpenseDto = z.infer<typeof UpdateFixedExpenseDto>;

export const UpdateFixedExpensePaymentDto = z.object({
  isPaid: z.boolean(),
});
export type UpdateFixedExpensePaymentDto = z.infer<
  typeof UpdateFixedExpensePaymentDto
>;
