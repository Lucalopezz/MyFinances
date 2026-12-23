import {
  buildDiscreteDigestEmail,
  summarizeDigestNotifications,
} from 'src/modules/notifications/domain/daily-email-digest';

describe('Domínio do resumo diário discreto por e-mail', () => {
  const today = '2026-12-23';

  it('retorna null quando não existem avisos relevantes para o dia', () => {
    const counts = summarizeDigestNotifications(
      [
        // Já lido: deve ser ignorado.
        {
          read: true,
          resolvedAt: null,
          event: 'UPCOMING',
          dueDateKey: '2026-12-25',
          createdAt: new Date('2026-12-23T10:00:00.000Z'),
        },
        // Já resolvido: deve ser ignorado.
        {
          read: false,
          resolvedAt: new Date('2026-12-23T09:00:00.000Z'),
          event: 'OVERDUE',
          dueDateKey: '2026-12-20',
          createdAt: new Date('2026-12-20T10:00:00.000Z'),
        },
        // Confirmação de débito automático de dia anterior não deve se repetir.
        {
          read: false,
          resolvedAt: null,
          event: 'AUTO_DEBIT_SUCCEEDED',
          dueDateKey: '2026-12-22',
          createdAt: new Date('2026-12-22T10:00:00.000Z'),
        },
      ],
      today,
    );

    expect(counts).toBeNull();
  });

  it('agrupa somente as contagens por tipo de aviso aberto', () => {
    const counts = summarizeDigestNotifications(
      [
        {
          read: false,
          resolvedAt: null,
          event: 'UPCOMING',
          dueDateKey: '2026-12-25',
          createdAt: new Date('2026-12-22T10:00:00.000Z'),
        },
        {
          read: false,
          resolvedAt: null,
          event: 'UPCOMING',
          dueDateKey: '2026-12-24',
          createdAt: new Date('2026-12-23T10:00:00.000Z'),
        },
        {
          read: false,
          resolvedAt: null,
          event: 'OVERDUE',
          dueDateKey: '2026-12-20',
          createdAt: new Date('2026-12-21T10:00:00.000Z'),
        },
        {
          read: false,
          resolvedAt: null,
          event: 'AUTO_DEBIT_SUCCEEDED',
          dueDateKey: '2026-12-23',
          createdAt: new Date('2026-12-23T11:00:00.000Z'),
        },
        {
          read: false,
          resolvedAt: null,
          event: 'AUTO_DEBIT_FAILED',
          dueDateKey: '2026-12-21',
          createdAt: new Date('2026-12-21T11:00:00.000Z'),
        },
        {
          read: false,
          resolvedAt: null,
          event: null,
          dueDateKey: null,
          createdAt: new Date('2026-12-23T12:00:00.000Z'),
        },
      ],
      today,
    );

    expect(counts).toEqual({
      upcoming: 2,
      overdue: 1,
      autoDebitSucceeded: 1,
      autoDebitFailed: 1,
      other: 1,
      total: 6,
    });
  });

  it('monta e-mail discreto apenas com contagens e links, sem valores nem nomes de despesas', () => {
    const email = buildDiscreteDigestEmail({
      appUrl: 'https://myfinances.exemplo.com/',
      counts: {
        upcoming: 2,
        overdue: 1,
        autoDebitSucceeded: 1,
        autoDebitFailed: 0,
        other: 0,
        total: 4,
      },
    });

    expect(email.subject).toBe(
      'MyFinances: você tem 4 avisos financeiros hoje',
    );
    expect(email.text).toContain('2 despesas fixas próximas do vencimento');
    expect(email.text).toContain('1 despesa fixa vencida');
    expect(email.text).toContain('1 débito automático efetuado hoje');
    expect(email.text).toContain('https://myfinances.exemplo.com/fixed-expenses');
    expect(email.text).toContain('https://myfinances.exemplo.com/config');
    expect(email.html).toContain('https://myfinances.exemplo.com/fixed-expenses');
    expect(email.html).toContain('https://myfinances.exemplo.com/config');
    // Invariante de privacidade: nenhum símbolo monetário aparece no e-mail.
    expect(email.subject).not.toMatch(/R\$|\$|€/);
    expect(email.text).not.toMatch(/R\$|\$|€/);
    expect(email.html).not.toMatch(/R\$|\$|€/);
  });
});
