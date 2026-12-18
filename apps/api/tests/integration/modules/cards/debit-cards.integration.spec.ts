import { PrismaClient } from '@prisma/client';
import { randomBytes } from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { resolve } from 'path';
import { PrismaService } from 'src/infrastructure/prisma/prisma.service';
import { FinancialDataEncryptionService } from 'src/infrastructure/encryption/financial-data-encryption.service';
import { CategoriesService } from 'src/modules/categories/categories.service';
import { DebitCardsRepository } from 'src/modules/cards/repositories/debit-cards.repository';
import { DebitCardEncryptionMapper } from 'src/modules/cards/mappers/debit-card-encryption.mapper';
import { DebitCardsService } from 'src/modules/cards/services/debit-cards.service';
import { TransactionsRepository } from 'src/modules/transactions/repositories/transactions.repository';
import { TransactionQueriesService } from 'src/modules/transactions/services/transaction-queries.service';
import { TransactionsService } from 'src/modules/transactions/transactions.service';
import { FixedExpensesRepository } from 'src/modules/fixed-expenses/repositories/fixed-expenses.repository';
import { FixedExpensePaymentsRepository } from 'src/modules/fixed-expenses/repositories/fixed-expense-payments.repository';
import { FixedExpenseRawFieldsService } from 'src/modules/fixed-expenses/services/fixed-expense-raw-fields.service';
import { FixedExpensePaymentService } from 'src/modules/fixed-expenses/services/fixed-expense-payment.service';
import { FixedExpenseRecurrenceService } from 'src/modules/fixed-expenses/services/fixed-expense-recurrence.service';
import { FixedExpenseErrorHandler } from 'src/modules/fixed-expenses/errors/fixed-expense-error.handler';
import { FixedExpensesService } from 'src/modules/fixed-expenses/fixed-expenses.service';
import { todayKey } from 'src/common/date/civil-date';

const execFileAsync = promisify(execFile);

(process.env.CARDS_TEST_DATABASE_URL ? describe : describe.skip)(
  'debit cards integration with real MongoDB',
  () => {
    let db: PrismaClient;
    let debitCards: DebitCardsService;
    let transactions: TransactionsService;
    let fixedExpenses: FixedExpensesService;
    const owner = '64f000000000000000000001';
    const other = '64f000000000000000000002';
    const encryption = new FinancialDataEncryptionService();

    beforeAll(async () => {
      const url = new URL(process.env.CARDS_TEST_DATABASE_URL!);
      if (
        url.protocol !== 'mongodb:' ||
        !['localhost', '127.0.0.1'].includes(url.hostname)
      )
        throw new Error('Use somente MongoDB local.');
      url.pathname = `/myfinances_debit_cards_test_${randomBytes(8).toString('hex')}`;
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
      debitCards = new DebitCardsService(
        new DebitCardsRepository(prisma),
        new DebitCardEncryptionMapper(encryption),
      );
      const txRepo = new TransactionsRepository(prisma);
      const txQueries = new TransactionQueriesService(
        categories,
        txRepo,
        encryption,
        debitCards,
      );
      transactions = new TransactionsService(
        categories,
        txRepo,
        encryption,
        txQueries,
        debitCards,
      );
      const feRepo = new FixedExpensesRepository(prisma, encryption);
      const fePayments = new FixedExpensePaymentService(
        categories,
        new FixedExpensePaymentsRepository(
          prisma,
          new FixedExpenseRawFieldsService(prisma),
        ),
        encryption,
      );
      fixedExpenses = new FixedExpensesService(
        categories,
        feRepo,
        fePayments,
        new FixedExpenseRecurrenceService(feRepo),
        { processDueNotifications: async () => undefined } as never,
        new FixedExpenseErrorHandler(),
        { detail: async () => ({ archived: false }) } as never,
        debitCards,
      );
    }, 60000);

    afterAll(async () => {
      if (db) {
        await db.$runCommandRaw({ dropDatabase: 1 });
        await db.$disconnect();
      }
    });

    beforeEach(async () => {
      await db.calendarReceipt.deleteMany();
      await db.fixedExpense.deleteMany();
      await db.transaction.deleteMany();
      await db.debitCard.deleteMany();
    });

    it('encrypts debit card fields, isolates users, archives safely and preserves historical links', async () => {
      const card = await debitCards.createDebitCard(owner, {
        name: 'Nubank Débito',
        institution: 'Nubank',
        lastFourDigits: '4321',
      });

      // Confirma que os dados sensíveis estão cifrados no MongoDB.
      const raw = await db.debitCard.findUniqueOrThrow({
        where: { id: card.id },
      });
      expect(raw.encryptedData).not.toContain('Nubank');
      expect(raw.encryptedData).not.toContain('4321');

      // Isolamento: outro usuário não pode editar, arquivar nem vincular o cartão.
      await expect(
        debitCards.updateDebitCard(other, card.id, { name: 'Hack' }),
      ).rejects.toThrow('não encontrado');
      await expect(
        transactions.createTransaction(
          {
            type: 'EXPENSE',
            value: 40,
            date: new Date('2026-10-10T12:00:00Z'),
            category: 'FOOD',
            description: 'Almoço',
            debitCardId: card.id,
          },
          other,
        ),
      ).rejects.toThrow('não encontrado');

      // Transação de despesa com cartão de débito impacta saldo imediatamente e pode ser filtrada.
      const createdTx = await transactions.createTransaction(
        {
          type: 'EXPENSE',
          value: 85.5,
          date: new Date('2026-10-10T12:00:00Z'),
          category: 'FOOD',
          description: 'Supermercado',
          debitCardId: card.id,
        },
        owner,
      );
      expect(createdTx.debitCardId).toBe(card.id);

      await transactions.createTransaction(
        {
          type: 'EXPENSE',
          value: 20,
          date: new Date('2026-10-10T12:00:00Z'),
          category: 'FOOD',
          description: 'Padaria à vista',
        },
        owner,
      );

      const balance = await transactions.getTotalBalance(owner);
      expect(balance.totalExpense).toBe(105.5);

      const filtered = await transactions.searchTransactions(
        { limit: 20, debitCardId: card.id },
        owner,
      );
      expect(filtered.data).toHaveLength(1);
      expect(filtered.data[0].id).toBe(createdTx.id);

      // Despesa fixa vinculada ao cartão de débito propaga debitCardId para a transação ao pagar.
      const fixed = await fixedExpenses.createFixedExpense(
        {
          name: 'Internet Fibra',
          amount: 110,
          category: 'UTILITIES',
          dueDate: new Date(`${todayKey()}T12:00:00Z`),
          recurrence: 'MONTHLY',
          debitCardId: card.id,
        },
        owner,
      );
      const paid = await fixedExpenses.updateFixedExpensePayment(
        fixed.id,
        { isPaid: true },
        owner,
      );
      const generatedTx = await transactions.getTransaction(
        paid.paidTransactionId!,
        owner,
      );
      expect(generatedTx.debitCardId).toBe(card.id);

      // Arquivar impede novos vínculos, mas preserva leitura e edição sem troca de cartão.
      await debitCards.removeDebitCard(owner, card.id);
      await expect(
        transactions.createTransaction(
          {
            type: 'EXPENSE',
            value: 30,
            date: new Date('2026-10-11T12:00:00Z'),
            category: 'FOOD',
            description: 'Bloqueado',
            debitCardId: card.id,
          },
          owner,
        ),
      ).rejects.toThrow('arquivado');

      // Editar descrição preservando o cartão arquivado continua permitido.
      const edited = await transactions.updateTransaction(
        createdTx.id,
        {
          type: 'EXPENSE',
          description: 'Supermercado mensal',
          debitCardId: card.id,
        },
        owner,
      );
      expect(edited.debitCardId).toBe(card.id);

      // Converter despesa para receita remove automaticamente o cartão de débito.
      const convertedToIncome = await transactions.updateTransaction(
        createdTx.id,
        {
          type: 'INCOME',
          category: 'OTHER',
        },
        owner,
      );
      expect(convertedToIncome.debitCardId).toBeNull();
    });
  },
);
