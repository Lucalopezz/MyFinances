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

  it('validates auto-debit modalities and rejects invalid card combinations', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-01T15:00:00.000Z'));
    const base = {
      name: 'Streaming',
      amount: 55.9,
      category: 'UTILITIES',
      recurrence: 'MONTHLY',
      dueDate: '2026-10-10',
    };

    // Débito automático desativado não pode definir modalidade.
    expect(
      CreateFixedExpenseDto.safeParse({
        ...base,
        autoDebitEnabled: false,
        autoDebitMethod: 'AUTOMATIC_PIX',
      }).success,
    ).toBe(false);

    // Débito automático ativado exige modalidade.
    expect(
      CreateFixedExpenseDto.safeParse({
        ...base,
        autoDebitEnabled: true,
      }).success,
    ).toBe(false);

    // AUTOMATIC_PIX válido sem cartões, inválido com qualquer cartão.
    const validPix = CreateFixedExpenseDto.safeParse({
      ...base,
      autoDebitEnabled: true,
      autoDebitMethod: 'AUTOMATIC_PIX',
    });
    expect(validPix.success).toBe(true);
    if (validPix.success) {
      expect(validPix.data).toMatchObject({
        autoDebitEnabled: true,
        autoDebitMethod: 'AUTOMATIC_PIX',
      });
    }
    expect(
      CreateFixedExpenseDto.safeParse({
        ...base,
        autoDebitEnabled: true,
        autoDebitMethod: 'AUTOMATIC_PIX',
        debitCardId: VALID_DEBIT_CARD_ID,
      }).success,
    ).toBe(false);

    // DEBIT aceita com ou sem debitCardId, mas rejeita cardId (crédito).
    expect(
      CreateFixedExpenseDto.safeParse({
        ...base,
        autoDebitEnabled: true,
        autoDebitMethod: 'DEBIT',
      }).success,
    ).toBe(true);
    expect(
      CreateFixedExpenseDto.safeParse({
        ...base,
        autoDebitEnabled: true,
        autoDebitMethod: 'DEBIT',
        debitCardId: VALID_DEBIT_CARD_ID,
      }).success,
    ).toBe(true);
    expect(
      CreateFixedExpenseDto.safeParse({
        ...base,
        autoDebitEnabled: true,
        autoDebitMethod: 'DEBIT',
        cardId: VALID_CARD_ID,
      }).success,
    ).toBe(false);

    // CREDIT exige cardId e rejeita debitCardId.
    expect(
      CreateFixedExpenseDto.safeParse({
        ...base,
        autoDebitEnabled: true,
        autoDebitMethod: 'CREDIT',
      }).success,
    ).toBe(false);
    expect(
      CreateFixedExpenseDto.safeParse({
        ...base,
        autoDebitEnabled: true,
        autoDebitMethod: 'CREDIT',
        cardId: VALID_CARD_ID,
      }).success,
    ).toBe(true);
  });
});
