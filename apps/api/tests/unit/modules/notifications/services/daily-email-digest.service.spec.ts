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
});
