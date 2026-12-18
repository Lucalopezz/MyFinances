import { NotificationInterface } from "@/models/notification.model";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getNotificationsAction,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "@/actions/notification/notifications";
import { queryKeys } from "@/hooks/queries/query-keys";
import { notificationQueryOptions } from "@/lib/notification-query";
import { useAuthContext } from "@/providers/auth-provider";
import { useBackendConnection } from "@/providers/backend-connection-provider";
import { unwrapActionResult } from "@/lib/action-result";

export function useMarkAllAsRead() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () =>
      unwrapActionResult(await markAllNotificationsAsRead()),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.notifications.all(),
      });
    },
  });

  return {
    markAllAsRead: mutation.mutateAsync,
    isLoading: mutation.isPending,
  };
}

export function useGetNotifications() {
  const { status } = useAuthContext();
  const connection = useBackendConnection();
  // O cabeçalho monta em qualquer página privada. Após recuperar a API,
  // habilitar novamente a query stale solicita uma nova sincronização.
  return useQuery<NotificationInterface[], Error>({
    ...notificationQueryOptions(async () =>
      unwrapActionResult(await getNotificationsAction()),
    ),
    enabled: status === "authenticated" && connection.status === "ready",
  });
}

export function useMarkAsRead() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (id: NotificationInterface["id"]) =>
      unwrapActionResult(await markNotificationAsRead(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.notifications.all(),
      });
    },
  });
  return {
    markAsRead: mutation.mutateAsync,
    isLoading: mutation.isPending,
  };
}
