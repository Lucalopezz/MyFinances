import { BadRequestException } from '@nestjs/common';
import {
  autoDebitDescription,
  classifyAutoDebitFailure,
  isAutoDebitEligible,
} from 'src/modules/fixed-expenses/domain/auto-debit-rules';

describe('Regras de domínio de débito automático', () => {
  const baseExpense = {
    autoDebitEnabled: true,
    autoDebitMethod: 'AUTOMATIC_PIX' as const,
    isPaid: false,
    dueDate: new Date('2026-10-10T12:00:00Z'),
    autoDebitSkippedDueDate: null,
    lastAutoDebitFailedDueDate: null,
  };

  it('considera elegível no dia do vencimento ou atrasado e ignora futuro, pago, skip ou falha do mesmo ciclo', () => {
    expect(isAutoDebitEligible(baseExpense, '2026-10-10')).toBe(true);
    expect(isAutoDebitEligible(baseExpense, '2026-10-15')).toBe(true);
    expect(isAutoDebitEligible(baseExpense, '2026-10-09')).toBe(false);
    expect(
      isAutoDebitEligible({ ...baseExpense, isPaid: true }, '2026-10-10'),
    ).toBe(false);
    expect(
      isAutoDebitEligible(
        { ...baseExpense, autoDebitEnabled: false },
        '2026-10-10',
      ),
    ).toBe(false);
    expect(
      isAutoDebitEligible(
        {
          ...baseExpense,
          autoDebitSkippedDueDate: new Date('2026-10-10T12:00:00Z'),
        },
        '2026-10-10',
      ),
    ).toBe(false);
    expect(
      isAutoDebitEligible(
        {
          ...baseExpense,
          lastAutoDebitFailedDueDate: new Date('2026-10-10T12:00:00Z'),
        },
        '2026-10-10',
      ),
    ).toBe(false);

    // Skip ou falha de um ciclo anterior não bloqueia o ciclo atual renovado.
    expect(
      isAutoDebitEligible(
        {
          ...baseExpense,
          autoDebitSkippedDueDate: new Date('2026-09-10T12:00:00Z'),
          lastAutoDebitFailedDueDate: new Date('2026-09-10T12:00:00Z'),
        },
        '2026-10-10',
      ),
    ).toBe(true);
  });

  it('gera descrições claras por modalidade e classifica falhas sem vazar detalhes técnicos', () => {
    expect(autoDebitDescription('Energia', 'AUTOMATIC_PIX')).toBe(
      'Despesa fixa (Pix automático): Energia',
    );
    expect(autoDebitDescription('Internet', 'DEBIT')).toBe(
      'Despesa fixa (Débito automático): Internet',
    );
    expect(autoDebitDescription('Streaming', 'CREDIT')).toBe(
      'Despesa fixa (Débito automático): Streaming',
    );

    expect(
      classifyAutoDebitFailure(new BadRequestException('Limite insuficiente.')),
    ).toBe('Limite insuficiente.');
    expect(
      classifyAutoDebitFailure(new Error('raw mongodb connection error')),
    ).not.toContain('mongodb');
  });
});
