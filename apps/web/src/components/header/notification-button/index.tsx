"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import toast from "react-hot-toast";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  useGetNotifications,
  useMarkAllAsRead,
  useMarkAsRead,
} from "@/hooks/queries/useNotification";
import {
  NotificationInterface,
  NotificationsType,
  isUnreadNotification,
  notificationResolutionLabel,
  resolveNotificationHref,
} from "@/models/notification.model";
import { formatTimeAgo } from "@/utils/formatters";
import { resolveClientErrorMessage } from "@/lib/action-result";

const NotificationIcon = ({ type }: { type: NotificationsType }) => {
  switch (type) {
    case NotificationsType.ALERT:
      return <div className="w-2 h-2 bg-red-500 rounded-full"></div>;
    case NotificationsType.REMINDER:
      return <div className="w-2 h-2 bg-yellow-500 rounded-full"></div>;
    case NotificationsType.INFO:
      return <div className="w-2 h-2 bg-blue-500 rounded-full"></div>;
    default:
      return <div className="w-2 h-2 bg-gray-500 rounded-full"></div>;
  }
};

export const NotificationButton = () => {
  const router = useRouter();
  const {
    data: notifications = [],
    isPending: isLoading,
    isError,
    refetch,
  } = useGetNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const { markAsRead } = useMarkAsRead();
  const { markAllAsRead, isLoading: isMarkingAll } = useMarkAllAsRead();

  /**
   * Ao clicar diretamente sobre a notificação:
   * 1. Marca como lida em segundo plano caso ainda esteja aberta (não bloqueia o clique).
   * 2. Se houver página de destino, fecha o popover e redireciona para o item destacado.
   */
  function handleNotificationClick(notification: NotificationInterface) {
    if (isUnreadNotification(notification)) {
      void markAsRead(notification.id).catch((error) => {
        toast.error(
          resolveClientErrorMessage(
            error,
            "Não foi possível atualizar a notificação.",
          ),
        );
      });
    }

    const href = resolveNotificationHref(notification);
    if (href) {
      setIsOpen(false);
      router.push(href);
    }
  }

  const unreadCount = notifications.filter(isUnreadNotification).length;

  async function handleMarkAllAsRead() {
    try {
      await markAllAsRead();
      toast.success("Notificações marcadas como lidas.");
    } catch (error) {
      toast.error(
        resolveClientErrorMessage(
          error,
          "Não foi possível marcar todas as notificações como lidas.",
        ),
      );
    }
  }

  return (
    <Popover
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        // Abrir o sininho consulta novamente; o backend pula avaliações recentes.
        if (open) void refetch();
      }}
    >
      <PopoverTrigger asChild>
        <button
          className="relative p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          aria-label="Notificações"
        >
          <Bell className="w-6 h-6 text-gray-700 dark:text-white" />
          {unreadCount > 0 && (
            <span className="absolute top-0 right-0 inline-flex justify-center items-center w-5 h-5 text-xs font-bold text-white bg-red-500 rounded-full">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="bg-white dark:bg-gray-800 rounded-md shadow-lg overflow-hidden">
          <div className="p-4 border-b dark:border-gray-700">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-medium">Notificações</h3>
              {unreadCount > 0 && (
                <button
                  type="button"
                  className="text-xs font-medium text-blue-600 hover:underline disabled:opacity-50 dark:text-blue-400"
                  onClick={() => void handleMarkAllAsRead()}
                  disabled={isMarkingAll}
                >
                  {isMarkingAll ? "Marcando..." : "Marcar todas como lidas"}
                </button>
              )}
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {isLoading ? (
              <div className="p-8 text-center text-gray-500">
                Carregando notificações...
              </div>
            ) : isError && notifications.length === 0 ? (
              <div className="p-8 text-center text-gray-500">
                Erro ao carregar notificações.
              </div>
            ) : notifications.length > 0 ? (
              <ul className="divide-y divide-gray-200 dark:divide-gray-700">
                {notifications.map((notification) => {
                  const isInteractive =
                    isUnreadNotification(notification) ||
                    Boolean(resolveNotificationHref(notification));

                  return (
                    <li
                      key={notification.id}
                      className={notification.read ? "opacity-60" : ""}
                    >
                      <button
                        type="button"
                        onClick={() => handleNotificationClick(notification)}
                        className={`w-full p-4 text-left transition-colors ${
                          isInteractive
                            ? "cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700"
                            : "cursor-default"
                        }`}
                      >
                        <div className="flex justify-between">
                          <div className="flex-1">
                            <p
                              className={`${
                                notification.read
                                  ? "text-gray-600 dark:text-gray-400"
                                  : "font-medium text-gray-900 dark:text-white"
                              }`}
                            >
                              {notification.title}
                            </p>
                            <p
                              className={`${
                                notification.read
                                  ? "text-gray-500 dark:text-gray-500"
                                  : "text-gray-600 dark:text-gray-300"
                              }`}
                            >
                              {notification.message}
                            </p>
                            {notificationResolutionLabel(notification) && (
                              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                                {notificationResolutionLabel(notification)}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-col items-end gap-2 ml-4">
                            <NotificationIcon type={notification.type} />
                            {isUnreadNotification(notification) && (
                              <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
                            )}
                          </div>
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                          {formatTimeAgo(notification.createdAt)}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="p-8 text-center text-gray-500">
                Não há notificações
              </div>
            )}
          </div>

          {notifications.length > 0 && (
            <div className="p-3 border-t dark:border-gray-700">
              <button
                onClick={() => setIsOpen(false)}
                className="w-full py-2 px-4 text-sm text-center text-blue-600 hover:bg-blue-50 dark:hover:bg-gray-700 rounded-md transition-colors"
              >
                Fechar
              </button>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};
