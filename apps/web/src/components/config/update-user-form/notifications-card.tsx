"use client";

import { type ReactNode, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCircle2, CircleAlert, Clock3 } from "lucide-react";
import toast from "react-hot-toast";

import { Badge } from "@/components/ui/badge";
import {
  NotificationInterface,
  NotificationsType,
  isUnreadNotification,
  notificationResolutionLabel,
  resolveNotificationHref,
} from "@/models/notification.model";
import {
  useGetNotifications,
  useMarkAsRead,
} from "@/hooks/queries/useNotification";
import { formatTimeAgo } from "@/utils/formatters";
import { resolveClientErrorMessage } from "@/lib/action-result";

import { ConfigCard } from "./config-card";

const notificationTypeLabel: Record<NotificationsType, string> = {
  [NotificationsType.ALERT]: "Alerta",
  [NotificationsType.REMINDER]: "Lembrete",
  [NotificationsType.INFO]: "Informação",
};

const notificationTypeClassName: Record<NotificationsType, string> = {
  [NotificationsType.ALERT]:
    "border-red-200 bg-red-50 text-red-700 dark:border-red-800/60 dark:bg-red-800/30 dark:text-red-300",
  [NotificationsType.REMINDER]:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-800/30 dark:text-amber-300",
  [NotificationsType.INFO]:
    "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/60 dark:bg-blue-800/30 dark:text-blue-300",
};

interface NotificationsCardProps {
  compactMode: boolean;
  showReadNotifications: boolean;
}

export function NotificationsCard({
  compactMode,
  showReadNotifications,
}: NotificationsCardProps) {
  const router = useRouter();
  const {
    data: notifications = [],
    isPending: isLoading,
    isError,
  } = useGetNotifications();
  const { markAsRead, isLoading: isMarkingAsRead } = useMarkAsRead();

  const openNotifications = useMemo(
    () =>
      notifications.filter(
        (notification) =>
          showReadNotifications || isUnreadNotification(notification),
      ),
    [notifications, showReadNotifications],
  );
  const unreadCount = notifications.filter(isUnreadNotification).length;

  /**
   * Reproduz o comportamento do sino no cabeçalho: clicar diretamente no card
   * da notificação marca como lida (quando aberta) e redireciona para o item.
   */
  function handleNotificationClick(notification: NotificationInterface) {
    const href = resolveNotificationHref(notification);

    if (isUnreadNotification(notification)) {
      void markAsRead(notification.id)
        .then(() => {
          if (!href) {
            toast.success("Notificação marcada como lida");
          }
        })
        .catch((error) => {
          toast.error(
            resolveClientErrorMessage(
              error,
              "Não foi possível atualizar a notificação.",
            ),
          );
        });
    }

    if (href) {
      router.push(href);
    }
  }

  return (
    <ConfigCard
      actions={<UnreadBadge unreadCount={unreadCount} />}
      className="h-fit"
      description="Acompanhe avisos pendentes sem abrir o menu do cabeçalho."
      icon={Bell}
      title="Notificações abertas"
    >
      {isLoading ? (
        <NotificationState
          icon={<Clock3 className="size-5" />}
          text="Carregando notificações..."
        />
      ) : isError && notifications.length === 0 ? (
        <NotificationState
          icon={<CircleAlert className="size-5" />}
          text="Erro ao carregar notificações."
        />
      ) : openNotifications.length === 0 ? (
        <NotificationState
          icon={<CheckCircle2 className="size-5" />}
          text="Não há notificações abertas."
        />
      ) : (
        <ul className="space-y-3">
          {openNotifications.map((notification) => (
            <NotificationItem
              compactMode={compactMode}
              disabled={isMarkingAsRead}
              key={notification.id}
              notification={notification}
              onSelect={handleNotificationClick}
            />
          ))}
        </ul>
      )}
    </ConfigCard>
  );
}

function UnreadBadge({ unreadCount }: { unreadCount: number }) {
  return (
    <Badge
      variant="outline"
      className={
        unreadCount > 0
          ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/60 dark:bg-blue-800/50 dark:text-blue-300"
          : "border-gray-200 bg-gray-50 text-gray-600 dark:border-gray-700 dark:bg-gray-700/50 dark:text-gray-300"
      }
    >
      {unreadCount} abertas
    </Badge>
  );
}

function NotificationItem({
  compactMode,
  disabled,
  notification,
  onSelect,
}: {
  compactMode: boolean;
  disabled: boolean;
  notification: NotificationInterface;
  onSelect: (notification: NotificationInterface) => void;
}) {
  const isInteractive =
    isUnreadNotification(notification) ||
    Boolean(resolveNotificationHref(notification));

  return (
    <li className={notification.read ? "opacity-75" : ""}>
      <button
        type="button"
        disabled={disabled && isUnreadNotification(notification)}
        onClick={() => onSelect(notification)}
        className={`w-full rounded-md border border-gray-200 bg-gray-50 text-left transition-colors dark:border-gray-700 dark:bg-gray-700/50 ${
          compactMode ? "p-3" : "p-4"
        } ${
          isInteractive
            ? "cursor-pointer hover:border-blue-300 hover:bg-blue-50/40 dark:hover:border-blue-700 dark:hover:bg-blue-950/30"
            : "cursor-default"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={notificationTypeClassName[notification.type]}
              >
                {notificationTypeLabel[notification.type]}
              </Badge>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                {formatTimeAgo(notification.createdAt)}
              </span>
            </div>
            <p className="font-medium text-gray-900 dark:text-gray-100">
              {notification.title}
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {notification.message}
            </p>
            {notificationResolutionLabel(notification) && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {notificationResolutionLabel(notification)}
              </p>
            )}
          </div>
          {isUnreadNotification(notification) && (
            <span
              className="mt-1.5 size-2 shrink-0 rounded-full bg-blue-500"
              aria-hidden="true"
            />
          )}
        </div>
      </button>
    </li>
  );
}

function NotificationState({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="flex min-h-44 flex-col items-center justify-center gap-3 rounded-md border border-dashed border-gray-200 p-6 text-center text-gray-500 dark:border-gray-700 dark:text-gray-400">
      {icon}
      <p className="text-sm">{text}</p>
    </div>
  );
}
