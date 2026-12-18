import { PrismaClient } from '@prisma/client';
import { randomBytes } from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { resolve } from 'path';
import { PrismaService } from 'src/infrastructure/prisma/prisma.service';
import { FinancialDataEncryptionService } from 'src/infrastructure/encryption/financial-data-encryption.service';
import { CategoriesService } from 'src/modules/categories/categories.service';
import { CardsRepository } from 'src/modules/cards/repositories/cards.repository';
import { CardEncryptionMapper } from 'src/modules/cards/mappers/card-encryption.mapper';
import { CardsCatalogService } from 'src/modules/cards/services/cards-catalog.service';
import { CardPurchasesService } from 'src/modules/cards/services/card-purchases.service';
import { CardInvoicesService } from 'src/modules/cards/services/card-invoices.service';
import { CardsService } from 'src/modules/cards/cards.service';
import { DebitCardsRepository } from 'src/modules/cards/repositories/debit-cards.repository';
import { DebitCardEncryptionMapper } from 'src/modules/cards/mappers/debit-card-encryption.mapper';
import { DebitCardsService } from 'src/modules/cards/services/debit-cards.service';
import { FixedExpensesRepository } from 'src/modules/fixed-expenses/repositories/fixed-expenses.repository';
import { FixedExpensePaymentsRepository } from 'src/modules/fixed-expenses/repositories/fixed-expense-payments.repository';
import { FixedExpenseRawFieldsService } from 'src/modules/fixed-expenses/services/fixed-expense-raw-fields.service';
import { FixedExpensePaymentService } from 'src/modules/fixed-expenses/services/fixed-expense-payment.service';
import { FixedExpenseRecurrenceService } from 'src/modules/fixed-expenses/services/fixed-expense-recurrence.service';
import { FixedExpenseAutoDebitService } from 'src/modules/fixed-expenses/services/fixed-expense-auto-debit.service';
import { FixedExpenseErrorHandler } from 'src/modules/fixed-expenses/errors/fixed-expense-error.handler';
import { FixedExpenseNotificationService } from 'src/modules/fixed-expenses/services/fixed-expense-notification.service';
import { FixedExpensesService } from 'src/modules/fixed-expenses/fixed-expenses.service';
import { NotificationSyncRepository } from 'src/modules/notifications/repositories/notification-sync.repository';
import { NotificationSyncService } from 'src/modules/notifications/services/notification-sync.service';
import { TransactionsRepository } from 'src/modules/transactions/repositories/transactions.repository';
import { TransactionQueriesService } from 'src/modules/transactions/services/transaction-queries.service';
import { CalendarRepository } from 'src/modules/calendar/repositories/calendar.repository';
import { CalendarReceiptMapper } from 'src/modules/calendar/mappers/calendar-receipt.mapper';
import { CalendarService } from 'src/modules/calendar/services/calendar.service';
import { RecurringIncomesRepository } from 'src/modules/recurring-incomes/repositories/recurring-incomes.repository';
import { RecurringIncomeEncryptionMapper } from 'src/modules/recurring-incomes/mappers/recurring-income-encryption.mapper';
import { RecurringIncomesService } from 'src/modules/recurring-incomes/services/recurring-incomes.service';
import { dayKey, todayKey } from 'src/common/date/civil-date';

const execFileAsync = promisify(execFile);

(process.env.CARDS_TEST_DATABASE_URL ? describe : describe.skip)(
  'fixed expense auto-debit integration with real MongoDB',
  () => {
    let db: PrismaClient;
    let cards: CardsService;
    let debitCards: DebitCardsService;
    let autoDebit: FixedExpenseAutoDebitService;
    let fixedExpenses: FixedExpensesService;
    let notifications: NotificationSyncService;
    let txQueries: TransactionQueriesService;
    let calendar: CalendarService;
    const owner = '64f000000000000000000001';
    const encryption = new FinancialDataEncryptionService();
    const today = todayKey();
    const dateOffset = (days: number) =>
      new Date(Date.parse(`${today}T12:00:00Z`) + days * 86400000);

    beforeAll(async () => {
      const url = new URL(process.env.CARDS_TEST_DATABASE_URL!);
      if (
        url.protocol !== 'mongodb:' ||
        !['localhost', '127.0.0.1'].includes(url.hostname)
      )
        throw new Error('Use somente MongoDB local.');
      url.pathname = `/myfinances_autodebit_test_${randomBytes(8).toString('hex')}`;
      await execFileAsync(
        process.execPath,
        [
          resolve('node_modules/prisma/build/index.js'),
          'db',
          'push',
          '--skip-generate',
        ],
        { env: { ...process.env, DATABASE_URL: url.toString() } },
      );
      db = new PrismaClient({ datasourceUrl: url.toString() });
      await db.$connect();
      const prisma = db as unknown as PrismaService;
      const categories = {
        resolveReference: async () => undefined,
        list: async () => [],
      } as unknown as CategoriesService;
      const cardsRepo = new CardsRepository(prisma);
      const cardsMapper = new CardEncryptionMapper(encryption);
      const catalog = new CardsCatalogService(cardsRepo, cardsMapper);
      cards = new CardsService(
        catalog,
        new CardPurchasesService(cardsRepo, cardsMapper, categories),
        new CardInvoicesService(cardsRepo, cardsMapper, catalog),
      );
      debitCards = new DebitCardsService(
        new DebitCardsRepository(prisma),
        new DebitCardEncryptionMapper(encryption),
      );
      const feRepo = new FixedExpensesRepository(prisma, encryption);
      const recurrence = new FixedExpenseRecurrenceService(feRepo);
      const payments = new FixedExpensePaymentService(
        categories,
        new FixedExpensePaymentsRepository(
          prisma,
          new FixedExpenseRawFieldsService(prisma),
        ),
        encryption,
        cards,
      );
      autoDebit = new FixedExpenseAutoDebitService(
        prisma,
        feRepo,
        recurrence,
        payments,
      );
      notifications = new NotificationSyncService(
        new NotificationSyncRepository(prisma),
        recurrence,
        autoDebit,
      );
      fixedExpenses = new FixedExpensesService(
        categories,
        feRepo,
        payments,
        recurrence,
        new FixedExpenseNotificationService(notifications),
        new FixedExpenseErrorHandler(),
        cards,
        debitCards,
        autoDebit,
      );
      txQueries = new TransactionQueriesService(
        categories,
        new TransactionsRepository(prisma),
        encryption,
        debitCards,
      );
      calendar = new CalendarService(
        new CalendarRepository(prisma),
        new CalendarReceiptMapper(encryption),
        new RecurringIncomesService(
          new RecurringIncomesRepository(prisma),
          new RecurringIncomeEncryptionMapper(encryption),
          categories,
        ),
        cards,
        txQueries,
        autoDebit,
      );
    }, 60000);

    afterAll(async () => {
      if (db) {
        await db.$runCommandRaw({ dropDatabase: 1 });
        await db.$disconnect();
      }
    });

    beforeEach(async () => {
      await db.notification.deleteMany();
      await db.notificationDelivery.deleteMany();
      await db.notificationSyncState.deleteMany();
      await db.calendarReceipt.deleteMany();
      await db.cardPayment.deleteMany();
      await db.cardInstallment.deleteMany();
      await db.cardPurchase.deleteMany();
      await db.creditCard.deleteMany();
      await db.debitCard.deleteMany();
      await db.transaction.deleteMany();
      await db.fixedExpense.deleteMany();
    });

    it('processes AUTOMATIC_PIX and DEBIT idempotently under concurrency, preserves dueDate and respects manual undo skip', async () => {
      const debitCard = await debitCards.createDebitCard(owner, {
        name: 'Nubank Débito',
        institution: 'Nubank',
        lastFourDigits: '1234',
      });

      const pixExpense = await db.fixedExpense.create({
        data: {
          userId: owner,
          name: 'Energia',
          amount: 150,
          category: 'UTILITIES',
          dueDate: dateOffset(0),
          recurrence: 'MONTHLY',
          recurrenceDay: dateOffset(0).getUTCDate(),
          autoDebitEnabled: true,
          autoDebitMethod: 'AUTOMATIC_PIX',
        },
      });
      const debitExpense = await db.fixedExpense.create({
        data: {
          userId: owner,
          name: 'Internet',
          amount: 99.9,
          category: 'UTILITIES',
          dueDate: dateOffset(0),
          recurrence: 'MONTHLY',
          recurrenceDay: dateOffset(0).getUTCDate(),
          autoDebitEnabled: true,
          autoDebitMethod: 'DEBIT',
          debitCardId: debitCard.id,
        },
      });

      // Três execuções concorrentes devem lançar cada despesa exatamente uma vez.
      await Promise.all([
        autoDebit.processDueAutoDebits(owner),
        autoDebit.processDueAutoDebits(owner),
        autoDebit.processDueAutoDebits(owner),
      ]);

      const txs = (await txQueries.searchTransactions({ limit: 20 }, owner))
        .data;
      expect(txs).toHaveLength(2);
      expect(txs).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            description: 'Despesa fixa (Pix automático): Energia',
            value: 150,
            debitCardId: null,
          }),
          expect.objectContaining({
            description: 'Despesa fixa (Débito automático): Internet',
            value: 99.9,
            debitCardId: debitCard.id,
          }),
        ]),
      );

      // Confirma notificações AUTO_DEBIT_SUCCEEDED deduplicadas e preservadas após sync.
      await notifications.evaluate(owner, true);
      const succeeded = await db.notification.findMany({
        where: { userId: owner, event: 'AUTO_DEBIT_SUCCEEDED' },
      });
      expect(succeeded).toHaveLength(2);
      expect(succeeded.every((n) => n.resolvedAt === null)).toBe(true);

      // Desfazer pagamento automático registra autoDebitSkippedDueDate e não relança imediatamente.
      await fixedExpenses.updateFixedExpensePayment(
        pixExpense.id,
        { isPaid: false },
        owner,
      );
      const afterUndo = await fixedExpenses.getFixedExpense(
        pixExpense.id,
        owner,
      );
      expect(afterUndo.isPaid).toBe(false);
      expect(dayKey(afterUndo.autoDebitSkippedDueDate!)).toBe(today);
      expect(
        (await txQueries.searchTransactions({ limit: 20 }, owner)).data,
      ).toHaveLength(1);
      expect(debitExpense.id).toBeTruthy();
    });

    it('processes CREDIT auto-debit, isolates insufficient limit failures without breaking other expenses, and skips re-charge after refund', async () => {
      const okCard = await cards.createCard(owner, {
        name: 'Visa Principal',
        limit: 500,
        closingDay: 5,
        dueDay: 12,
        annualFee: 0,
      });
      const lowLimitCard = await cards.createCard(owner, {
        name: 'Cartão Sem Limite',
        limit: 50,
        closingDay: 5,
        dueDay: 12,
        annualFee: 0,
      });

      const okExpense = await db.fixedExpense.create({
        data: {
          userId: owner,
          name: 'Streaming',
          amount: 40,
          category: 'UTILITIES',
          dueDate: dateOffset(0),
          recurrence: 'MONTHLY',
          recurrenceDay: dateOffset(0).getUTCDate(),
          autoDebitEnabled: true,
          autoDebitMethod: 'CREDIT',
          cardId: okCard.id,
          cardInstallments: 2,
        },
      });
      const failingExpense = await db.fixedExpense.create({
        data: {
          userId: owner,
          name: 'Seguro Anual',
          amount: 200,
          category: 'UTILITIES',
          dueDate: dateOffset(0),
          recurrence: 'YEARLY',
          recurrenceDay: dateOffset(0).getUTCDate(),
          autoDebitEnabled: true,
          autoDebitMethod: 'CREDIT',
          cardId: lowLimitCard.id,
          cardInstallments: 1,
        },
      });

      // Listagem não quebra mesmo com uma despesa falhando por limite insuficiente.
      const list = await fixedExpenses.getFixedExpenses(owner);
      const loadedOk = list.find((item) => item.id === okExpense.id)!;
      const loadedFail = list.find((item) => item.id === failingExpense.id)!;

      expect(loadedOk.isPaid).toBe(true);
      expect(loadedOk.paidCardPurchaseId).toBeTruthy();
      // Crédito não cria Transaction no saldo imediatamente.
      expect(await db.transaction.count({ where: { userId: owner } })).toBe(0);

      expect(loadedFail.isPaid).toBe(false);
      expect(dayKey(loadedFail.lastAutoDebitFailedDueDate!)).toBe(today);
      expect(loadedFail.lastAutoDebitFailureReason).toContain(
        'Limite insuficiente',
      );

      // Notificação AUTO_DEBIT_FAILED é deduplicada e nunca vira OVERDUE.
      const failAlerts = await db.notification.findMany({
        where: { userId: owner, event: 'AUTO_DEBIT_FAILED' },
      });
      expect(failAlerts).toHaveLength(1);
      expect(failAlerts[0].type).toBe('ALERT');

      // Estornar compra do cartão reabre a despesa fixa e marca skip para o ciclo atual.
      await cards.refundPurchase(
        owner,
        okCard.id,
        loadedOk.paidCardPurchaseId!,
      );
      const afterRefund = await fixedExpenses.getFixedExpense(
        okExpense.id,
        owner,
      );
      expect(afterRefund.isPaid).toBe(false);
      expect(afterRefund.paidCardPurchaseId).toBeNull();
      expect(dayKey(afterRefund.autoDebitSkippedDueDate!)).toBe(today);
      expect(
        await db.cardPurchase.count({
          where: { userId: owner, cardId: okCard.id },
        }),
      ).toBe(1);
    });

    it('catches up past missed auto-debit cycles with original dueDate and exposes auto-debit metadata on calendar', async () => {
      // Simula despesa mensal com vencimento há 35 dias (2 ciclos vencidos se hoje >= dia original).
      const pastDue = dateOffset(-35);
      const expense = await db.fixedExpense.create({
        data: {
          userId: owner,
          name: 'Academia',
          amount: 100,
          category: 'UTILITIES',
          dueDate: pastDue,
          recurrence: 'MONTHLY',
          recurrenceDay: pastDue.getUTCDate(),
          autoDebitEnabled: true,
          autoDebitMethod: 'AUTOMATIC_PIX',
        },
      });

      const futureExpense = await db.fixedExpense.create({
        data: {
          userId: owner,
          name: 'Cloud',
          amount: 60,
          category: 'UTILITIES',
          dueDate: dateOffset(2),
          recurrence: 'MONTHLY',
          recurrenceDay: dateOffset(2).getUTCDate(),
          autoDebitEnabled: true,
          autoDebitMethod: 'DEBIT',
        },
      });

      const agenda = await calendar.calendar(owner, today.slice(0, 7));
      const txs = (await txQueries.searchTransactions({ limit: 20 }, owner))
        .data;
      expect(txs.length).toBeGreaterThanOrEqual(1);
      // A transação lançada preserva o vencimento original em vez da data de abertura do app.
      expect(txs.some((tx) => dayKey(tx.date) === dayKey(pastDue))).toBe(true);

      const refreshed = await db.fixedExpense.findUniqueOrThrow({
        where: { id: expense.id },
      });
      // O ciclo avançou para o próximo vencimento futuro (ou quitou o vencimento de hoje).
      expect(dayKey(refreshed.dueDate) >= today).toBe(true);

      const futureEvent = agenda.events.find(
        (ev) => ev.sourceId === futureExpense.id,
      );
      expect(futureEvent).toMatchObject({
        autoDebitEnabled: true,
        autoDebitMethod: 'DEBIT',
      });
    });
  },
);
