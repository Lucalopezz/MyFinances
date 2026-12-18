import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { FixedExpense, NotificationEvent, Prisma } from '@prisma/client';
import { dayKey, todayKey } from 'src/common/date/civil-date';
import { PrismaService } from 'src/infrastructure/prisma/prisma.service';
import {
  AUTO_DEBIT_METHOD_LABELS,
  autoDebitDescription,
  AutoDebitMethodValue,
  classifyAutoDebitFailure,
  isAutoDebitEligible,
} from '../domain/auto-debit-rules';
import { FixedExpensesRepository } from '../repositories/fixed-expenses.repository';
import { FixedExpensePaymentService } from './fixed-expense-payment.service';
import { FixedExpenseRecurrenceService } from './fixed-expense-recurrence.service';

const MAX_CATCHUP_ROUNDS = 24;

export interface AutoDebitRunResult {
  processed: number;
  failed: number;
}

/**
 * Executa lançamentos automáticos vencidos de forma estritamente idempotente.
 * Coordena com a renovação de recorrência para cobrir múltiplos ciclos caso o
 * usuário fique dias ou meses sem abrir o app, e isola falhas por despesa para
 * nunca quebrar consultas financeiras ou gerar loops de retentativa.
 */
@Injectable()
export class FixedExpenseAutoDebitService {
  private readonly logger = new Logger(FixedExpenseAutoDebitService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: FixedExpensesRepository,
    private readonly recurrenceService: FixedExpenseRecurrenceService,
    private readonly paymentService: FixedExpensePaymentService,
  ) {}

  /**
   * Processa todos os débitos automáticos elegíveis do usuário até a data civil atual.
   * Seguro para ser chamado sob demanda em leituras autenticadas ou por um job agendado.
   */
  async processDueAutoDebits(userId: string): Promise<AutoDebitRunResult> {
    let processed = 0;
    let failed = 0;
    const today = todayKey();

    for (let round = 0; round < MAX_CATCHUP_ROUNDS; round++) {
      // Renova ciclos pagos anteriores antes de avaliar pendências do ciclo atual.
      await this.recurrenceService.refreshRecurringExpenses(userId);

      const candidates = await this.repository.findPendingAutoDebitByUser(userId);
      const dueExpenses = candidates.filter((expense) =>
        isAutoDebitEligible(expense, today),
      );
      if (dueExpenses.length === 0) break;

      let progressed = false;

      for (const expense of dueExpenses) {
        const outcome = await this.executeSingleAutoDebit(expense, userId);
        if (outcome === 'PROCESSED') {
          processed++;
          progressed = true;
        } else if (outcome === 'FAILED') {
          failed++;
        }
      }

      if (!progressed) break;
    }

    // Avança ciclos recém-quitados cujo vencimento já ficou no passado.
    await this.recurrenceService.refreshRecurringExpenses(userId);

    return { processed, failed };
  }

  private async executeSingleAutoDebit(
    expense: FixedExpense,
    userId: string,
  ): Promise<'PROCESSED' | 'FAILED' | 'SKIPPED'> {
    const method = expense.autoDebitMethod as AutoDebitMethodValue | null;
    if (!method) return 'SKIPPED';

    const dueDateKey = dayKey(expense.dueDate);
    const description = autoDebitDescription(expense.name, method);

    try {
      if (method === 'CREDIT') {
        await this.paymentService.chargeCardExpense(userId, expense.id, {
          purchaseDateKey: dueDateKey,
          description,
        });
      } else {
        await this.paymentService.markAsPaid(expense, userId, {
          paidAtDateKey: dueDateKey,
          description,
        });
      }

      await this.emitDeduplicatedNotification(userId, expense, dueDateKey, {
        event: NotificationEvent.AUTO_DEBIT_SUCCEEDED,
        type: 'INFO',
        title: 'Débito automático efetuado',
        message: `A despesa "${expense.name}" de R$ ${expense.amount.toFixed(2)} foi lançada automaticamente via ${AUTO_DEBIT_METHOD_LABELS[method]}.`,
        resolveUpcomingWith: 'PAID',
      });
      return 'PROCESSED';
    } catch (error) {
      // Conflitos de transação/unicidade significam que outra chamada concorrente
      // já processou ou está processando o mesmo ciclo: não registramos falha.
      if (this.isConcurrencyConflict(error)) {
        return 'SKIPPED';
      }

      const reason = classifyAutoDebitFailure(error);
      this.logger.warn(
        `Falha ao processar débito automático de despesa fixa (id=${expense.id}, modalidade=${method}).`,
      );

      await this.repository.recordAutoDebitFailure(
        userId,
        expense.id,
        expense.dueDate,
        reason,
      );

      await this.emitDeduplicatedNotification(userId, expense, dueDateKey, {
        event: NotificationEvent.AUTO_DEBIT_FAILED,
        type: 'ALERT',
        title: 'Falha no débito automático',
        message: `Não foi possível debitar automaticamente "${expense.name}" (${reason}). Revise a forma de pagamento ou registre o pagamento manualmente.`,
        resolveUpcomingWith: 'SUPERSEDED',
      });
      return 'FAILED';
    }
  }

  private isConcurrencyConflict(error: unknown): boolean {
    if (error instanceof ConflictException) return true;
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      ['P2002', 'P2034'].includes(error.code)
    );
  }

  /**
   * Emite aviso deduplicado por (userId, expenseId, dueDateKey, event) usando
   * o mesmo recibo NotificationDelivery da sincronização de lembretes.
   */
  private async emitDeduplicatedNotification(
    userId: string,
    expense: FixedExpense,
    dueDateKey: string,
    payload: {
      event: NotificationEvent;
      type: 'INFO' | 'ALERT';
      title: string;
      message: string;
      resolveUpcomingWith: string;
    },
  ) {
    const key = {
      userId,
      expenseId: expense.id,
      dueDateKey,
      event: payload.event,
    };

    try {
      await this.prisma.$transaction(async (tx) => {
        const existing = await tx.notificationDelivery.findUnique({
          where: { userId_expenseId_dueDateKey_event: key },
        });
        if (existing) return;

        await tx.notification.updateMany({
          where: {
            userId,
            sourceExpenseId: expense.id,
            dueDateKey,
            event: { in: [NotificationEvent.UPCOMING, NotificationEvent.OVERDUE] },
            OR: [{ resolvedAt: null }, { resolvedAt: { isSet: false } }],
          },
          data: {
            resolvedAt: new Date(),
            resolution: payload.resolveUpcomingWith,
            read: true,
          },
        });

        const notification = await tx.notification.create({
          data: {
            userId,
            sourceExpenseId: expense.id,
            dueDateKey,
            event: payload.event,
            title: payload.title,
            message: payload.message,
            type: payload.type,
          },
        });

        await tx.notificationDelivery.create({
          data: {
            ...key,
            notificationId: notification.id,
          },
        });
      });
    } catch (error) {
      // Recibo duplicado sob concorrência é esperado e não invalida o débito.
      if (!this.isConcurrencyConflict(error)) {
        this.logger.warn(
          `Não foi possível registrar notificação de débito automático (evento=${payload.event}).`,
        );
      }
    }
  }
}
