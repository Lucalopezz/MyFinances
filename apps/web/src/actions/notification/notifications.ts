"use server";

// Transporte compartilhado de notificações: GET/HEAD têm prazo e repetição
// limitada em falhas transitórias; gravações continuam com envio único. URL,
// cookie e Authorization são tratados no servidor pelos consumidores abaixo.
// A política completa fica em backend-fetch.ts, sem duplicar timers neste domínio.
import { backendFetch } from "@/lib/backend-fetch";

import { revalidateTag } from "next/cache";

import { createJsonHeaders, getServerBackendUrl } from "@/lib/backend";
import { getServerToken } from "@/lib/serverAuth";
import type { NotificationInterface } from "@/models/notification.model";
import {
  createApiError,
  createRequestError,
  createSessionExpiredError,
} from "@/lib/api-error";
import type { ActionResult } from "@/lib/action-result";
import { runServerAction } from "@/lib/server-action";

/** A API gera e lista avisos na mesma requisição autenticada, sem worker nem POST prévio. */
export async function getNotifications(): Promise<NotificationInterface[]> {
  const token = await getServerToken();
  const backendUrl = getServerBackendUrl();

  if (!token) {
    throw createSessionExpiredError();
  }

  try {
    const response = await backendFetch(`${backendUrl}/notifications`, {
      headers: createJsonHeaders(token),
      cache: "no-store",
      next: { tags: ["notifications"] },
    });

    if (!response.ok) {
      throw await createApiError(response, {
        context: "GET /notifications",
        fallback: "Não foi possível carregar as notificações.",
      });
    }

    return await response.json();
  } catch (error) {
    throw createRequestError(error, {
      context: "GET /notifications",
      fallback: "Não foi possível carregar as notificações.",
    });
  }
}

export async function getNotificationsAction(): Promise<
  ActionResult<NotificationInterface[]>
> {
  return runServerAction(() => getNotifications(), {
    context: "GET /notifications",
    fallback: "Não foi possível carregar as notificações.",
  });
}

export async function markNotificationAsRead(
  id: NotificationInterface["id"],
): Promise<ActionResult<unknown>> {
  return runServerAction(
    async () => {
      const token = await getServerToken();
      const backendUrl = getServerBackendUrl();

      if (!token) {
        throw createSessionExpiredError();
      }

      const response = await backendFetch(
        `${backendUrl}/notifications/${id}/mark-as-read`,
        {
          method: "PATCH",
          headers: createJsonHeaders(token),
          body: JSON.stringify({ read: true }),
        },
      );

      if (!response.ok) {
        throw await createApiError(response, {
          context: `PATCH /notifications/${id}/mark-as-read`,
          fallback: "Não foi possível atualizar a notificação.",
        });
      }

      revalidateTag("notifications");

      return await response.json();
    },
    {
      context: `PATCH /notifications/${id}/mark-as-read`,
      fallback: "Não foi possível atualizar a notificação.",
    },
  );
}

export async function markAllNotificationsAsRead(): Promise<
  ActionResult<{ count: number }>
> {
  return runServerAction(
    async () => {
      const token = await getServerToken();
      if (!token) throw createSessionExpiredError();

      const response = await backendFetch(
        `${getServerBackendUrl()}/notifications/mark-all-as-read`,
        {
          method: "PATCH",
          headers: createJsonHeaders(token),
          cache: "no-store",
        },
      );

      if (!response.ok) {
        throw await createApiError(response, {
          context: "PATCH /notifications/mark-all-as-read",
          fallback: "Não foi possível marcar todas as notificações como lidas.",
        });
      }

      revalidateTag("notifications");
      return (await response.json()) as { count: number };
    },
    {
      context: "PATCH /notifications/mark-all-as-read",
      fallback: "Não foi possível marcar todas as notificações como lidas.",
    },
  );
}
