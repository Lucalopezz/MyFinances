import {
  CreateTransactionSchema,
  UpdateTransactionSchema,
  TransactionSearchSchema,
  TransactionSummarySchema,
} from 'src/modules/transactions/dto/transaction.dto';

const VALID_DEBIT_CARD_ID = '64f000000000000000000055';

describe('transaction dates', () => {
  it('rejects invalid dates before they reach encryption and the database', () => {
    const input = {
      type: 'EXPENSE',
      value: 25,
      date: 'not-a-date',
      category: 'FOOD',
    };

    expect(CreateTransactionSchema.safeParse(input).success).toBe(false);
    expect(UpdateTransactionSchema.safeParse(input).success).toBe(false);
  });

  it('keeps valid ISO dates as Date objects', () => {
    const result = CreateTransactionSchema.parse({
      type: 'INCOME',
      value: 100,
      date: '2026-10-01T00:00:00.000Z',
      category: 'SALARY',
    });

    expect(result.date).toEqual(new Date('2026-10-01T00:00:00.000Z'));
  });
});

describe('transaction summary period', () => {
  it('requires real calendar dates and an ordered period', () => {
    expect(TransactionSummarySchema.safeParse({}).success).toBe(false);
    expect(
      TransactionSummarySchema.safeParse({
        startDate: '2026-02-30',
        endDate: '2026-03-01',
      }).success,
    ).toBe(false);
    expect(
      TransactionSummarySchema.safeParse({
        startDate: '2026-03-01',
        endDate: '2026-02-28',
      }).success,
    ).toBe(false);
    expect(
      TransactionSummarySchema.parse({
        startDate: '2024-02-01',
        endDate: '2024-02-29',
      }),
    ).toEqual({ startDate: '2024-02-01', endDate: '2024-02-29' });
  });
});

describe('transaction debit card validation', () => {
  it('accepts optional debitCardId for EXPENSE and rejects it for INCOME', () => {
    const expense = CreateTransactionSchema.parse({
      type: 'EXPENSE',
      value: 50,
      date: '2026-10-01T00:00:00.000Z',
      category: 'FOOD',
      debitCardId: VALID_DEBIT_CARD_ID,
    });
    expect(expense).toMatchObject({
      type: 'EXPENSE',
      debitCardId: VALID_DEBIT_CARD_ID,
    });

    // Cartão de débito só pode ser vinculado a despesas.
    const incomeWithDebit = CreateTransactionSchema.safeParse({
      type: 'INCOME',
      value: 100,
      date: '2026-10-01T00:00:00.000Z',
      category: 'SALARY',
      debitCardId: VALID_DEBIT_CARD_ID,
    });
    expect(incomeWithDebit.success).toBe(false);

    // ID fora do padrão ObjectId deve ser rejeitado antes de chegar ao banco.
    const invalidDebitId = CreateTransactionSchema.safeParse({
      type: 'EXPENSE',
      value: 50,
      date: '2026-10-01T00:00:00.000Z',
      category: 'FOOD',
      debitCardId: 'not-an-object-id',
    });
    expect(invalidDebitId.success).toBe(false);
  });

  it('supports debitCardId filter in search and summary queries', () => {
    const parsedSearch = TransactionSearchSchema.parse({
      debitCardId: VALID_DEBIT_CARD_ID,
    });
    expect(parsedSearch).toMatchObject({ debitCardId: VALID_DEBIT_CARD_ID });

    const parsedSummary = TransactionSummarySchema.parse({
      startDate: '2026-10-01',
      endDate: '2026-10-31',
      debitCardId: VALID_DEBIT_CARD_ID,
    });
    expect(parsedSummary).toMatchObject({ debitCardId: VALID_DEBIT_CARD_ID });
  });
});
