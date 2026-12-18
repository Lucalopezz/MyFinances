import {
  CreateFixedExpenseDto,
  UpdateFixedExpenseDto,
} from 'src/modules/fixed-expenses/dto/fixed-expense.dto';

const VALID_CARD_ID = '64f000000000000000000041';
const VALID_DEBIT_CARD_ID = '64f000000000000000000042';

describe('fixed expense due dates', () => {
  afterEach(() => jest.useRealTimers());

  it('checks the current day for each request, including after midnight', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-01T15:00:00.000Z'));
    const input = {
      name: 'Internet',
      amount: 100,
      category: 'UTILITIES',
      recurrence: 'MONTHLY',
      dueDate: '2026-10-01',
    };

    expect(CreateFixedExpenseDto.safeParse(input).success).toBe(true);
    jest.setSystemTime(new Date('2026-10-02T15:00:00.000Z'));
    expect(CreateFixedExpenseDto.safeParse(input).success).toBe(false);
  });

  it('allows debitCardId alone and rejects combining credit and debit cards', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-01T15:00:00.000Z'));
    const base = {
      name: 'Academia',
      amount: 120,
      category: 'UTILITIES',
      recurrence: 'MONTHLY',
      dueDate: '2026-10-10',
    };

    const debitOnly = CreateFixedExpenseDto.safeParse({
      ...base,
      debitCardId: VALID_DEBIT_CARD_ID,
    });
    expect(debitOnly.success).toBe(true);
    if (debitOnly.success) {
      expect(debitOnly.data).toMatchObject({
        debitCardId: VALID_DEBIT_CARD_ID,
      });
    }

    // Não permite vincular cartão de crédito e cartão de débito ao mesmo tempo.
    const bothCards = CreateFixedExpenseDto.safeParse({
      ...base,
      cardId: VALID_CARD_ID,
      debitCardId: VALID_DEBIT_CARD_ID,
    });
    expect(bothCards.success).toBe(false);

    const updateBoth = UpdateFixedExpenseDto.safeParse({
      cardId: VALID_CARD_ID,
      debitCardId: VALID_DEBIT_CARD_ID,
    });
    expect(updateBoth.success).toBe(false);
  });
});
