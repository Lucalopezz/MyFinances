import { CategoryReferenceSchema } from '../../categories/dto/category.dto';
import { z } from 'zod';

export const TransactionsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().default(20),
});

export type TransactionsQueryDto = z.infer<typeof TransactionsQuerySchema>;

const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (value) =>
      !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) &&
      new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value,
    'Data inválida.',
  );

const debitCardObjectId = z
  .string()
  .regex(/^[a-f\d]{24}$/i, 'Selecione um cartão de débito válido.');

const optionalDebitCardId = debitCardObjectId.nullable().optional();

export const TransactionSearchSchema = z
  .object({
    cursor: z.string().min(1).max(512).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    startDate: calendarDate.optional(),
    endDate: calendarDate.optional(),
    type: z.enum(['INCOME', 'EXPENSE']).optional(),
    category: CategoryReferenceSchema.optional(),
    debitCardId: debitCardObjectId.optional(),
    search: z.string().trim().min(1).max(100).optional(),
  })
  .refine(
    ({ startDate, endDate }) => !startDate || !endDate || startDate <= endDate,
    {
      message: 'A data inicial deve ser anterior ou igual à data final.',
      path: ['endDate'],
    },
  );

export type TransactionSearchDto = z.infer<typeof TransactionSearchSchema>;

export const TransactionSummarySchema = TransactionSearchSchema.innerType()
  .omit({ cursor: true, limit: true })
  .extend({ startDate: calendarDate, endDate: calendarDate })
  .refine(({ startDate, endDate }) => startDate <= endDate, {
    message: 'A data inicial deve ser anterior ou igual à data final.',
    path: ['endDate'],
  });
export type TransactionSummaryDto = z.infer<typeof TransactionSummarySchema>;

export const TransactionTypeEnum = z.enum(['INCOME', 'EXPENSE']);

const transactionDate = z
  .string()
  .refine((value) => !Number.isNaN(new Date(value).getTime()), 'Data inválida.')
  .transform((value) => new Date(value));

const transactionFields = {
  value: z.number().finite(),
  date: transactionDate,
  category: CategoryReferenceSchema,
  description: z.string().optional(),
};

// Receitas nunca podem receber cartão de débito; aceitar apenas null/undefined
// permite limpar o vínculo quando o usuário converte uma despesa em receita.
const incomeDebitCardField = z
  .unknown()
  .optional()
  .refine(
    (value) => value === undefined || value === null,
    'Cartão de débito só pode ser vinculado a despesas.',
  )
  .transform(() => null);

const IncomeTransactionSchema = z.object({
  type: z.literal('INCOME'),
  ...transactionFields,
  debitCardId: incomeDebitCardField,
});
const ExpenseTransactionSchema = z.object({
  type: z.literal('EXPENSE'),
  ...transactionFields,
  debitCardId: optionalDebitCardId,
});

export const CreateTransactionSchema = z.discriminatedUnion('type', [
  IncomeTransactionSchema,
  ExpenseTransactionSchema,
]);
export type CreateTransactionDto = z.infer<typeof CreateTransactionSchema>;

const IncomeUpdateSchema = IncomeTransactionSchema.partial().extend({
  type: z.literal('INCOME'),
  debitCardId: incomeDebitCardField,
});

const ExpenseUpdateSchema = ExpenseTransactionSchema.partial().extend({
  type: z.literal('EXPENSE'),
});

export const UpdateTransactionSchema = z.discriminatedUnion('type', [
  IncomeUpdateSchema,
  ExpenseUpdateSchema,
]);
export type UpdateTransactionDto = z.infer<typeof UpdateTransactionSchema>;
