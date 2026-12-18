import { dayKey } from 'src/common/date/civil-date';
import {
  AUTO_DEBIT_METHOD_LABELS,
  AutoDebitMethodValue,
} from '../../fixed-expenses/domain/auto-debit-rules';

interface NotificationExpense {
  name: string;
  amount: number;
  isPaid: boolean;
  dueDate: Date;
  autoDebitEnabled?: boolean | null;
  autoDebitMethod?: AutoDebitMethodValue | null;
}

type NotificationEvent = 'UPCOMING' | 'OVERDUE';

export const NOTIFICATION_SYNC_INTERVAL_MS = 5 * 60 * 1000;
const DAY_MS = 86400000;

/** Usa dias civis: vencimentos são datas UTC e hoje é o dia financeiro de São Paulo. */
export function expenseNotification(
  expense: NotificationExpense,
  today: string,
) {
  if (expense.isPaid) return null;
  const dueDateKey = dayKey(expense.dueDate);
  const days = Math.round(
    (Date.parse(`${dueDateKey}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      DAY_MS,
  );
  // Inclui o terceiro dia inteiro, independente da hora armazenada no vencimento.
  if (days > 3) return null;

  if (expense.autoDebitEnabled && expense.autoDebitMethod) {
    // Despesas em débito automático não geram alerta de atraso (OVERDUE):
    // o vencimento aciona o lançamento automático ou o aviso de falha.
    if (days < 0) return null;
    const methodLabel = AUTO_DEBIT_METHOD_LABELS[expense.autoDebitMethod];
    const autoTiming =
      days === 0 ? 'hoje' : `em ${days} ${days === 1 ? 'dia' : 'dias'}`;
    return {
      event: 'UPCOMING' as const,
      dueDateKey,
      title: 'Débito automático agendado',
      message: `A despesa "${expense.name}" de R$ ${expense.amount.toFixed(2)} será debitada automaticamente via ${methodLabel} ${autoTiming}.`,
      type: 'INFO' as const,
    };
  }

  const event: NotificationEvent = days < 0 ? 'OVERDUE' : 'UPCOMING';
  const timing =
    days < 0
      ? `venceu há ${-days} ${days === -1 ? 'dia' : 'dias'}`
      : days === 0
        ? 'vence hoje'
        : `vence em ${days} ${days === 1 ? 'dia' : 'dias'}`;
  return {
    event,
    dueDateKey,
    title: days < 0 ? 'Despesa Vencida' : 'Despesa Próxima do Vencimento',
    message: `A despesa "${expense.name}" de R$ ${expense.amount.toFixed(2)} ${timing}.`,
    type: days < 0 ? ('ALERT' as const) : ('REMINDER' as const),
  };
}

/** Um novo dia sempre exige avaliação, mesmo antes de completar cinco minutos. */
export function needsNotificationSync(
  state: { lastCheckedAt: Date; dayKey: string } | null,
  now: Date,
  today: string,
  force: boolean,
) {
  return (
    force ||
    !state ||
    state.dayKey !== today ||
    now.getTime() - state.lastCheckedAt.getTime() >=
      NOTIFICATION_SYNC_INTERVAL_MS
  );
}

/** Resolve o evento anterior sem apagar o histórico nem inferir identidade pelo texto. */
export function notificationResolution(
  expense:
    | { isPaid: boolean; dueDate: Date; autoDebitEnabled?: boolean | null }
    | undefined,
  notification: { dueDateKey: string | null; event: string | null },
  today: string,
) {
  // Confirmação de débito automático efetuado é um aviso informativo final;
  // nunca deve ser encerrado automaticamente só porque a despesa já está paga.
  if (notification.event === 'AUTO_DEBIT_SUCCEEDED') return null;
  if (!expense) return 'EXPENSE_DELETED';
  if (expense.isPaid) return 'PAID';
  const due = dayKey(expense.dueDate);
  if (due !== notification.dueDateKey) return 'DUE_DATE_CHANGED';
  if (notification.event === 'OVERDUE' && expense.autoDebitEnabled) {
    return 'SUPERSEDED';
  }
  if (notification.event === 'UPCOMING' && due < today) return 'SUPERSEDED';
  return null;
}

/** Um lembrete antigo gera recibo sem novo aviso, preservando a deduplicação legada. */
export function legacyNotificationDelivered(
  event: NotificationEvent,
  due: string,
  lastDue: Date | null,
) {
  return event === 'UPCOMING' && !!lastDue && dayKey(lastDue) === due;
}
