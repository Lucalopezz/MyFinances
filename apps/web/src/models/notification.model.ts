export interface NotificationInterface {
  title: string;
  message: string;
  type: NotificationsType;
  userId: string;
  id: string;
  read: boolean;
  createdAt?: Date;
  sourceExpenseId?: string | null;
  dueDateKey?: string | null;
  event?:
    | "UPCOMING"
    | "OVERDUE"
    | "AUTO_DEBIT_SUCCEEDED"
    | "AUTO_DEBIT_FAILED"
    | null;
  resolvedAt?: string | null;
  resolution?: string | null;
}

/** Leitura e resolução são estados distintos; avisos resolvidos não são pendências. */
export function isUnreadNotification(notification: NotificationInterface) {
  return !notification.read && !notification.resolvedAt;
}

/** Explica o encerramento no histórico sem substituir a mensagem original. */
export function notificationResolutionLabel(
  notification: NotificationInterface,
) {
  if (!notification.resolvedAt) return null;
  const labels: Record<string, string> = {
    PAID: "Resolvida: despesa paga",
    EXPENSE_DELETED: "Resolvida: despesa excluída",
    DUE_DATE_CHANGED: "Resolvida: vencimento alterado",
    SUPERSEDED: "Substituída pelo alerta de atraso",
  };
  return labels[notification.resolution ?? ""] ?? "Resolvida";
}

/**
 * Resolve a rota de destino associada à notificação para navegação ao clicar.
 * - Despesas fixas existentes abrem `/fixed-expenses?highlight=<id>` para
 *   destacar exatamente o item correspondente.
 * - Quando a despesa foi excluída (ou em avisos legados sem `sourceExpenseId`),
 *   abre `/fixed-expenses` sem tentar destacar um registro inexistente.
 * - Notificações sem origem mapeada retornam `null` (apenas marcam como lidas).
 */
export function resolveNotificationHref(
  notification: NotificationInterface,
): string | null {
  if (notification.sourceExpenseId) {
    if (notification.resolution === "EXPENSE_DELETED") {
      return "/fixed-expenses";
    }
    return `/fixed-expenses?highlight=${encodeURIComponent(notification.sourceExpenseId)}`;
  }

  if (notification.event) {
    return "/fixed-expenses";
  }

  return null;
}

export enum NotificationsType {
  ALERT = "ALERT",
  REMINDER = "REMINDER",
  INFO = "INFO",
}
