import { DailyEmailDigestService } from 'src/modules/notifications/services/daily-email-digest.service';

describe('DailyEmailDigestService', () => {
  function createHarness() {
    const digestRepository = {
      findEligibleUsersBatch: jest.fn(),
      claimDelivery: jest.fn(),
      markSent: jest.fn(),
      markFailed: jest.fn(),
    };
    const notificationsRepository = {
      findByUser: jest.fn(),
    };
    const notificationSync = {
      synchronize: jest.fn(),
    };
    const emailProvider = {
      name: 'smtp' as const,
      send: jest.fn(),
    };

    const service = new DailyEmailDigestService(
      digestRepository as never,
      notificationsRepository as never,
      notificationSync as never,
      emailProvider,
    );

    return {
      service,
      digestRepository,
      notificationsRepository,
      notificationSync,
      emailProvider,
    };
  }

  it('pagina usuários, isola falhas individuais e respeita deduplicação e usuários sem alertas', async () => {
    const {
      service,
      digestRepository,
      notificationsRepository,
      notificationSync,
      emailProvider,
    } = createHarness();

    // Lote 1 (2 usuários) + Lote 2 (2 usuários) + Lote 3 vazio para testar cursor de paginação.
    digestRepository.findEligibleUsersBatch
      .mockResolvedValueOnce([
        { id: 'u1', email: 'u1@exemplo.com' },
        { id: 'u2', email: 'u2@exemplo.com' },
      ])
      .mockResolvedValueOnce([
        { id: 'u3', email: 'u3@exemplo.com' },
        { id: 'u4', email: 'u4@exemplo.com' },
      ])
      .mockResolvedValueOnce([]);

    notificationSync.synchronize.mockResolvedValue(undefined);

    const openUpcoming = [
      {
        read: false,
        resolvedAt: null,
        event: 'UPCOMING',
        dueDateKey: '2026-12-25',
        createdAt: new Date(),
      },
    ];

    notificationsRepository.findByUser
      .mockResolvedValueOnce(openUpcoming) // u1: envia normalmente
      .mockResolvedValueOnce([]) // u2: sem alertas -> pula sem criar recibo
      .mockResolvedValueOnce(openUpcoming) // u3: já enviado hoje -> pula
      .mockResolvedValueOnce(openUpcoming); // u4: provedor falha -> marca FAILED

    digestRepository.claimDelivery
      .mockResolvedValueOnce(true) // u1
      .mockResolvedValueOnce(false) // u3
      .mockResolvedValueOnce(true); // u4

    emailProvider.send
      .mockResolvedValueOnce({ provider: 'smtp', messageId: 'm1' }) // u1 ok
      .mockRejectedValueOnce(new Error('SMTP timeout')); // u4 falha

    digestRepository.markSent.mockResolvedValue(undefined);
    digestRepository.markFailed.mockResolvedValue(undefined);

    const summary = await service.runDailyDigest({
      batchSize: 2,
      maxUsers: 10,
    });

    expect(summary).toMatchObject({
      provider: 'smtp',
      evaluated: 4,
      sent: 1,
      skippedNoAlerts: 1,
      skippedAlreadySent: 1,
      failed: 1,
    });

    expect(digestRepository.findEligibleUsersBatch).toHaveBeenNthCalledWith(
      1,
      2,
      undefined,
    );
    expect(digestRepository.findEligibleUsersBatch).toHaveBeenNthCalledWith(
      2,
      2,
      'u2',
    );
    expect(notificationSync.synchronize).toHaveBeenCalledTimes(4);
    expect(digestRepository.markSent).toHaveBeenCalledTimes(1);
    expect(digestRepository.markSent).toHaveBeenCalledWith(
      'u1',
      summary.dayKey,
      expect.any(Date),
    );
    expect(digestRepository.markFailed).toHaveBeenCalledTimes(1);
    expect(digestRepository.markFailed).toHaveBeenCalledWith(
      'u4',
      summary.dayKey,
    );
  });

  it('registra apenas códigos técnicos seguros no log de erro sem vazar e-mail ou mensagem bruta', async () => {
    const {
      service,
      digestRepository,
      notificationsRepository,
      notificationSync,
      emailProvider,
    } = createHarness();

    const warnSpy = jest
      .spyOn((service as unknown as { logger: { warn: jest.Mock } }).logger, 'warn')
      .mockImplementation(() => undefined);

    digestRepository.findEligibleUsersBatch
      .mockResolvedValueOnce([{ id: 'u1', email: 'privado@exemplo.com' }])
      .mockResolvedValueOnce([]);
    notificationSync.synchronize.mockResolvedValue(undefined);
    notificationsRepository.findByUser.mockResolvedValueOnce([
      {
        read: false,
        resolvedAt: null,
        event: 'UPCOMING',
        dueDateKey: '2026-12-25',
        createdAt: new Date(),
      },
    ]);
    digestRepository.claimDelivery.mockResolvedValueOnce(true);
    digestRepository.markFailed.mockResolvedValue(undefined);

    const smtpError = Object.assign(
      new Error('Invalid login for privado@exemplo.com'),
      { code: 'EAUTH', responseCode: 535, command: 'AUTH' },
    );
    emailProvider.send.mockRejectedValueOnce(smtpError);

    const summary = await service.runDailyDigest();

    expect(summary.failed).toBe(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const loggedMessage = String(warnSpy.mock.calls[0][0]);
    expect(loggedMessage).toContain('code=EAUTH');
    expect(loggedMessage).toContain('responseCode=535');
    expect(loggedMessage).toContain('command=AUTH');
    expect(loggedMessage).not.toContain('privado@exemplo.com');
    expect(loggedMessage).not.toContain('Invalid login');
  });
});
