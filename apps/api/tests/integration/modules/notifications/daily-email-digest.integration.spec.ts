import { Test } from '@nestjs/testing';
import { DailyEmailDigestStatus } from '@prisma/client';
import { nextDay, todayKey } from 'src/common/date/civil-date';
import {
  EMAIL_PROVIDER,
  EmailMessage,
  EmailProvider,
} from 'src/infrastructure/email/email-provider.interface';
import { PrismaService } from 'src/infrastructure/prisma/prisma.service';
import { NotificationsModule } from 'src/modules/notifications/notifications.module';
import { DailyEmailDigestService } from 'src/modules/notifications/services/daily-email-digest.service';
import { createTestDatabase } from '../../../support/test-database';

/**
 * Integração real com MongoDB verificando todo o fluxo do resumo diário:
 * opt-in, sincronização de despesas fixas, privacidade do conteúdo,
 * deduplicação concorrente via índice único e recuperação após falha transitória.
 */
describe('DailyEmailDigestService (integração)', () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  let service: DailyEmailDigestService;
  let sentMessages: EmailMessage[];
  let shouldFailSend: boolean;

  beforeAll(async () => {
    database = await createTestDatabase();
    sentMessages = [];
    shouldFailSend = false;

    const fakeProvider: EmailProvider = {
      name: 'smtp',
      async send(message: EmailMessage) {
        if (shouldFailSend) {
          throw new Error('Falha transitória simulada');
        }
        sentMessages.push(message);
        return { provider: 'smtp', messageId: `msg-${sentMessages.length}` };
      },
    };

    const moduleRef = await Test.createTestingModule({
      imports: [NotificationsModule],
    })
      .overrideProvider(PrismaService)
      .useValue(database.db)
      .overrideProvider(EMAIL_PROVIDER)
      .useValue(fakeProvider)
      .compile();

    service = moduleRef.get(DailyEmailDigestService);
  });

  beforeEach(async () => {
    sentMessages = [];
    shouldFailSend = false;
    await database.db.dailyEmailDigestDelivery.deleteMany();
    await database.db.notificationDelivery.deleteMany();
    await database.db.notificationSyncState.deleteMany();
    await database.db.notification.deleteMany();
    await database.db.fixedExpense.deleteMany();
    await database.db.user.deleteMany();
  });

  afterAll(async () => {
    await database?.close();
  });

  async function seedUserWithUpcomingExpense(params: {
    email: string;
    enabled: boolean;
    name: string;
    amount: number;
  }) {
    const user = await database.db.user.create({
      data: {
        name: 'Usuário Teste',
        email: params.email,
        password: 'hash',
        emailNotificationsEnabled: params.enabled,
      },
    });

    // Despesa fixa vencendo amanhã: NotificationSyncService cria aviso UPCOMING.
    const tomorrow = nextDay(todayKey());
    await database.db.fixedExpense.create({
      data: {
        userId: user.id,
        name: params.name,
        amount: params.amount,
        category: 'HOUSING',
        dueDate: new Date(`${tomorrow}T12:00:00.000Z`),
        recurrence: 'MONTHLY',
      },
    });

    return user;
  }

  it('envia apenas para usuários com opt-in, respeita privacidade e deduplica execuções concorrentes', async () => {
    const optedIn = await seedUserWithUpcomingExpense({
      email: 'optin@exemplo.test',
      enabled: true,
      name: 'Aluguel Confidencial Apartamento 402',
      amount: 3450.99,
    });
    await seedUserWithUpcomingExpense({
      email: 'optout@exemplo.test',
      enabled: false,
      name: 'Despesa de quem desativou',
      amount: 99,
    });

    // Execução simultânea valida que o índice único (userId, dayKey) bloqueia duplicidade.
    const [runA, runB] = await Promise.all([
      service.runDailyDigest(),
      service.runDailyDigest(),
    ]);

    expect(runA.sent + runB.sent).toBe(1);
    expect(runA.skippedAlreadySent + runB.skippedAlreadySent).toBe(1);
    expect(sentMessages).toHaveLength(1);

    const [mail] = sentMessages;
    expect(mail.to).toBe('optin@exemplo.test');
    expect(mail.text).toContain('1 despesa fixa próxima do vencimento');
    // Privacidade estrita: nenhum dado financeiro sensível pode vazar no e-mail.
    expect(mail.text).not.toContain('Aluguel');
    expect(mail.text).not.toContain('3450');
    expect(mail.text).not.toContain('3.450');
    expect(mail.html).not.toContain('Aluguel');
    expect(mail.html).not.toContain('3450');

    const receipt = await database.db.dailyEmailDigestDelivery.findUnique({
      where: {
        userId_dayKey: { userId: optedIn.id, dayKey: todayKey() },
      },
    });
    expect(receipt?.status).toBe(DailyEmailDigestStatus.SENT);
    expect(receipt?.sentAt).toBeInstanceOf(Date);
  });

  it('marca FAILED em erro transitório e permite reenvio bem-sucedido no mesmo dia', async () => {
    const user = await seedUserWithUpcomingExpense({
      email: 'retry@exemplo.test',
      enabled: true,
      name: 'Internet Fibra',
      amount: 129.9,
    });

    shouldFailSend = true;
    const failedRun = await service.runDailyDigest();
    expect(failedRun.failed).toBe(1);
    expect(failedRun.sent).toBe(0);

    const failedReceipt = await database.db.dailyEmailDigestDelivery.findUnique(
      {
        where: { userId_dayKey: { userId: user.id, dayKey: todayKey() } },
      },
    );
    expect(failedReceipt?.status).toBe(DailyEmailDigestStatus.FAILED);

    shouldFailSend = false;
    const recoveredRun = await service.runDailyDigest();
    expect(recoveredRun.sent).toBe(1);
    expect(recoveredRun.failed).toBe(0);
    expect(sentMessages).toHaveLength(1);

    const sentReceipt = await database.db.dailyEmailDigestDelivery.findUnique({
      where: { userId_dayKey: { userId: user.id, dayKey: todayKey() } },
    });
    expect(sentReceipt?.status).toBe(DailyEmailDigestStatus.SENT);
  });
});
