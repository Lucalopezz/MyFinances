import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { dayKey } from 'src/common/date/civil-date';
import { CardsService } from '../cards/cards.service';
import { DebitCardsService } from '../cards/services/debit-cards.service';
import { CategoriesService } from '../categories/categories.service';
import {
  CreateFixedExpenseDto,
  UpdateFixedExpenseDto,
  UpdateFixedExpensePaymentDto,
} from './dto/fixed-expense.dto';
import { FixedExpenseErrorHandler } from './errors/fixed-expense-error.handler';
import { FixedExpensesRepository } from './repositories/fixed-expenses.repository';
import { FixedExpenseAutoDebitService } from './services/fixed-expense-auto-debit.service';
import { FixedExpenseNotificationService } from './services/fixed-expense-notification.service';
import { FixedExpensePaymentService } from './services/fixed-expense-payment.service';
import { FixedExpenseRecurrenceService } from './services/fixed-expense-recurrence.service';

@Injectable()
export class FixedExpensesService {
  constructor(
    private readonly categories: CategoriesService,
    private readonly repository: FixedExpensesRepository,
    private readonly paymentService: FixedExpensePaymentService,
    private readonly recurrenceService: FixedExpenseRecurrenceService,
    private readonly notificationService: FixedExpenseNotificationService,
    private readonly errorHandler: FixedExpenseErrorHandler,
    private readonly cards: CardsService,
    @Optional() private readonly debitCards?: DebitCardsService,
    @Optional() private readonly autoDebitService?: FixedExpenseAutoDebitService,
  ) {}

  async createFixedExpense(dto: CreateFixedExpenseDto, userId: string) {
    await this.categories.resolveReference(dto.category, userId, 'EXPENSE');
    this.validateEffectivePaymentConfig({
      autoDebitEnabled: Boolean(dto.autoDebitEnabled),
      autoDebitMethod: dto.autoDebitEnabled
        ? (dto.autoDebitMethod ?? null)
        : null,
      cardId: dto.cardId ?? null,
      debitCardId: dto.debitCardId ?? null,
    });
    await this.validateCard(userId, dto.cardId);
    await this.validateDebitCard(userId, dto.debitCardId);
    if (
      dto.cardId &&
      Math.round(dto.amount * 100) < (dto.cardInstallments ?? 1)
    )
      throw new BadRequestException(
        'O valor deve permitir parcelas de pelo menos um centavo.',
      );
    try {
      const expense = await this.repository.create(dto, userId);

      // Se a despesa recém-criada em débito automático vence hoje, processa imediatamente.
      if (expense.autoDebitEnabled && this.autoDebitService) {
        await this.autoDebitService.processDueAutoDebits(userId);
      }
      await this.notificationService.processDueNotifications(userId);

      return expense.autoDebitEnabled
        ? this.repository.findByIdOrThrow(expense.id, userId)
        : expense;
    } catch (error) {
      this.errorHandler.handleCreateError(error, userId);
    }
  }

  async getFixedExpenses(userId: string) {
    try {
      await this.prepareFixedExpenses(userId);

      return this.repository.findManyByUser(userId);
    } catch (error) {
      this.errorHandler.handleUnexpected(
        error,
        'Erro ao buscar as despesas fixas.',
      );
    }
  }

  async getFixedExpense(id: string, userId: string) {
    try {
      await this.prepareFixedExpenses(userId);

      return this.repository.findByIdOrThrow(id, userId);
    } catch (error) {
      this.errorHandler.handleUnexpected(
        error,
        'Erro ao buscar a despesa fixa.',
      );
    }
  }

  async updateFixedExpense(
    id: string,
    dto: UpdateFixedExpenseDto,
    userId: string,
  ) {
    try {
      await this.recurrenceService.refreshRecurringExpenses(userId);

      const expense = await this.repository.findByIdOrThrow(id, userId);
      await this.categories.resolveReference(
        dto.category ?? expense.category,
        userId,
        'EXPENSE',
        !dto.category || dto.category === expense.category,
      );

      const effectiveAutoDebitEnabled =
        dto.autoDebitEnabled !== undefined
          ? dto.autoDebitEnabled
          : Boolean(expense.autoDebitEnabled);
      const effectiveAutoDebitMethod =
        effectiveAutoDebitEnabled === false
          ? null
          : dto.autoDebitMethod !== undefined
            ? dto.autoDebitMethod
            : (expense.autoDebitMethod ?? null);
      const paymentCardId =
        dto.cardId === undefined ? expense.cardId : dto.cardId;
      const paymentDebitCardId =
        dto.debitCardId === undefined ? expense.debitCardId : dto.debitCardId;

      this.validateEffectivePaymentConfig({
        autoDebitEnabled: effectiveAutoDebitEnabled,
        autoDebitMethod: effectiveAutoDebitMethod,
        cardId: paymentCardId,
        debitCardId: paymentDebitCardId,
      });

      if (dto.cardId && dto.cardId !== expense.cardId)
        await this.validateCard(userId, dto.cardId);
      if (dto.debitCardId && dto.debitCardId !== expense.debitCardId)
        await this.validateDebitCard(userId, dto.debitCardId);
      if (
        paymentCardId &&
        Math.round((dto.amount ?? expense.amount) * 100) <
          (dto.cardInstallments ?? expense.cardInstallments ?? 1)
      )
        throw new BadRequestException(
          'O valor deve permitir parcelas de pelo menos um centavo.',
        );

      const paymentChanged =
        (dto.cardId !== undefined && dto.cardId !== expense.cardId) ||
        (dto.debitCardId !== undefined &&
          dto.debitCardId !== expense.debitCardId) ||
        (dto.cardInstallments !== undefined &&
          dto.cardInstallments !== (expense.cardInstallments ?? 1)) ||
        (dto.autoDebitEnabled !== undefined &&
          dto.autoDebitEnabled !== Boolean(expense.autoDebitEnabled)) ||
        (dto.autoDebitMethod !== undefined &&
          dto.autoDebitMethod !== (expense.autoDebitMethod ?? null));

      if (expense.isPaid && paymentChanged)
        throw new BadRequestException(
          'A contratação já foi registrada. Aguarde a próxima renovação ou desfaça/estorne o pagamento para alterar a forma de pagamento.',
        );

      const dueDateChanged =
        dto.dueDate !== undefined &&
        dayKey(new Date(dto.dueDate)) !== dayKey(expense.dueDate);
      const amountChanged =
        dto.amount !== undefined && dto.amount !== expense.amount;

      // Ao corrigir vencimento, valor ou configuração de pagamento de uma despesa
      // pendente, limpamos o estado de falha (e skip se o vencimento mudou) para
      // permitir que o débito automático volte a operar no ciclo corrigido.
      const updatedExpense = await this.repository.update(expense.id, dto, {
        clearAutoDebitFailure:
          !expense.isPaid &&
          (dueDateChanged || paymentChanged || amountChanged),
        clearAutoDebitSkip: !expense.isPaid && dueDateChanged,
      });

      if (updatedExpense.autoDebitEnabled && this.autoDebitService) {
        await this.autoDebitService.processDueAutoDebits(userId);
      }
      await this.notificationService.processDueNotifications(userId);

      return updatedExpense.autoDebitEnabled
        ? this.repository.findByIdOrThrow(updatedExpense.id, userId)
        : updatedExpense;
    } catch (error) {
      this.errorHandler.handleFixedExpenseError(
        error,
        id,
        'Erro ao atualizar a despesa fixa.',
      );
    }
  }

  async updateFixedExpensePayment(
    id: string,
    dto: UpdateFixedExpensePaymentDto,
    userId: string,
  ) {
    try {
      await this.recurrenceService.refreshRecurringExpenses(userId);

      const expense = await this.repository.findByIdOrThrow(id, userId);

      const updatedExpense = dto.isPaid
        ? await this.paymentService.markAsPaid(expense, userId)
        : await this.paymentService.unmarkAsPaid(expense, userId);

      await this.notificationService.processDueNotifications(userId);

      return updatedExpense;
    } catch (error) {
      this.errorHandler.handleFixedExpenseError(
        error,
        id,
        'Erro ao atualizar o pagamento da despesa fixa.',
      );
    }
  }

  async deleteFixedExpense(id: string, userId: string) {
    try {
      await this.recurrenceService.refreshRecurringExpenses(userId);

      const expense = await this.repository.findByIdOrThrow(id, userId);

      const deleted = await this.repository.delete(expense.id);
      // A despesa removida encerra seus avisos, mantendo o histórico no sininho.
      await this.notificationService.processDueNotifications(userId);
      return deleted;
    } catch (error) {
      this.errorHandler.handleFixedExpenseError(
        error,
        id,
        'Erro ao excluir a despesa fixa.',
      );
    }
  }

  /** Valida as invariantes completas entre modalidade de débito automático e cartões. */
  private validateEffectivePaymentConfig(config: {
    autoDebitEnabled: boolean;
    autoDebitMethod: 'AUTOMATIC_PIX' | 'DEBIT' | 'CREDIT' | null;
    cardId: string | null;
    debitCardId: string | null;
  }) {
    if (config.cardId && config.debitCardId) {
      throw new BadRequestException(
        'Não é possível vincular cartão de crédito e cartão de débito ao mesmo tempo.',
      );
    }
    if (!config.autoDebitEnabled) {
      if (config.autoDebitMethod) {
        throw new BadRequestException(
          'A modalidade de débito automático deve ser nula quando o débito automático estiver desativado.',
        );
      }
      return;
    }
    if (!config.autoDebitMethod) {
      throw new BadRequestException(
        'Selecione a modalidade do débito automático.',
      );
    }
    if (config.autoDebitMethod === 'AUTOMATIC_PIX') {
      if (config.cardId || config.debitCardId) {
        throw new BadRequestException(
          'Pix automático não permite vínculo com cartão de crédito ou débito.',
        );
      }
    } else if (config.autoDebitMethod === 'DEBIT') {
      if (config.cardId) {
        throw new BadRequestException(
          'Débito automático na modalidade Débito não permite cartão de crédito.',
        );
      }
    } else if (config.autoDebitMethod === 'CREDIT') {
      if (!config.cardId) {
        throw new BadRequestException(
          'Selecione um cartão de crédito ativo para o débito automático no crédito.',
        );
      }
      if (config.debitCardId) {
        throw new BadRequestException(
          'Débito automático no cartão de crédito não permite cartão de débito.',
        );
      }
    }
  }

  /** Impede vínculos com cartões de crédito de outro usuário ou já arquivados. */
  private async validateCard(userId: string, cardId?: string | null) {
    if (!cardId) return;
    const card = await this.cards.detail(userId, cardId);
    if (card.archived)
      throw new BadRequestException(
        'Este cartão está arquivado. Escolha outro cartão.',
      );
  }

  /** Impede vínculos com cartões de débito de outro usuário ou já arquivados. */
  private async validateDebitCard(userId: string, debitCardId?: string | null) {
    if (!debitCardId || !this.debitCards) return;
    await this.debitCards.resolveReference(userId, debitCardId, false);
  }

  private async prepareFixedExpenses(userId: string) {
    if (this.autoDebitService) {
      // Processa renovações e débitos automáticos vencidos antes da leitura.
      await this.autoDebitService.processDueAutoDebits(userId);
    } else {
      await this.recurrenceService.refreshRecurringExpenses(userId);
    }
    // Leituras respeitam o intervalo compartilhado; mutações usam force=true.
    await this.notificationService.processDueNotifications(userId, false);
  }
}
