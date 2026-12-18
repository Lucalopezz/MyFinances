import { HttpException } from '@nestjs/common';
import { dayKey } from 'src/common/date/civil-date';

export type AutoDebitMethodValue = 'AUTOMATIC_PIX' | 'DEBIT' | 'CREDIT';

export const AUTO_DEBIT_METHOD_LABELS: Record<AutoDebitMethodValue, string> = {
  AUTOMATIC_PIX: 'Pix automático',
  DEBIT: 'Débito',
  CREDIT: 'Cartão de crédito',
};

export interface AutoDebitCandidate {
  autoDebitEnabled?: boolean | null;
  autoDebitMethod?: AutoDebitMethodValue | null;
  isPaid: boolean;
  dueDate: Date;
  autoDebitSkippedDueDate?: Date | null;
  lastAutoDebitFailedDueDate?: Date | null;
}

/** Compara se duas datas representam o mesmo dia civil de competência. */
export function isSameCycleDay(a?: Date | null, b?: Date | null): boolean {
  if (!a || !b) return false;
  return dayKey(a) === dayKey(b);
}

/**
 * Decide se a despesa fixa deve ser lançada automaticamente no dia civil atual.
 * Ignora ciclos já pagos, futuros, desfeitos manualmente pelo usuário (skip)
 * ou que já falharam neste mesmo vencimento (evitando loop infinito de falhas).
 */
export function isAutoDebitEligible(
  expense: AutoDebitCandidate,
  today: string,
): boolean {
  if (!expense.autoDebitEnabled || !expense.autoDebitMethod) return false;
  if (expense.isPaid) return false;
  const dueDateKey = dayKey(expense.dueDate);
  if (dueDateKey > today) return false;
  if (isSameCycleDay(expense.autoDebitSkippedDueDate, expense.dueDate)) {
    return false;
  }
  if (isSameCycleDay(expense.lastAutoDebitFailedDueDate, expense.dueDate)) {
    return false;
  }
  return true;
}

/** Monta descrição explícita indicando a origem automática do lançamento. */
export function autoDebitDescription(
  name: string,
  method: AutoDebitMethodValue,
): string {
  if (method === 'AUTOMATIC_PIX') {
    return `Despesa fixa (Pix automático): ${name}`;
  }
  if (method === 'DEBIT') {
    return `Despesa fixa (Débito automático): ${name}`;
  }
  return `Despesa fixa (Débito automático): ${name}`;
}

/**
 * Converte erros esperados de domínio (ex.: limite insuficiente, cartão
 * arquivado) em motivo amigável para exibição, sem vazar detalhes técnicos.
 */
export function classifyAutoDebitFailure(error: unknown): string {
  if (error instanceof HttpException) {
    const response = error.getResponse();
    if (typeof response === 'string' && response.trim()) {
      return response.trim();
    }
    if (
      response &&
      typeof response === 'object' &&
      'message' in response &&
      typeof (response as { message?: unknown }).message === 'string'
    ) {
      const message = (response as { message: string }).message.trim();
      if (message) return message;
    }
  }
  return 'Não foi possível concluir o débito automático. Revise a configuração ou registre o pagamento manualmente.';
}
