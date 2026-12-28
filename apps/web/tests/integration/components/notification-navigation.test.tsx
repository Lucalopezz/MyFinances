// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  NotificationsType,
  resolveNotificationHref,
  type NotificationInterface,
} from "@/models/notification.model";
import { NotificationButton } from "@/components/header/notification-button";
import { NotificationsCard } from "@/components/config/update-user-form/notifications-card";
import { FixedExpenseList } from "@/components/fixed-expense/fixed-expense-list";
import type { FixedExpense } from "@/models/fixed-expense.model";

const pushMock = vi.fn();
const replaceMock = vi.fn();
let currentSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, refresh: vi.fn() }),
  useSearchParams: () => currentSearchParams,
  usePathname: () => "/dashboard",
}));

const markAsReadMock = vi.fn();
const markAllAsReadMock = vi.fn();
const refetchMock = vi.fn();
let mockNotifications: NotificationInterface[] = [];

vi.mock("@/hooks/queries/useNotification", () => ({
  useGetNotifications: () => ({
    data: mockNotifications,
    isPending: false,
    isError: false,
    refetch: refetchMock,
  }),
  useMarkAsRead: () => ({
    markAsRead: markAsReadMock,
    isLoading: false,
  }),
  useMarkAllAsRead: () => ({
    markAllAsRead: markAllAsReadMock,
    isLoading: false,
  }),
}));

vi.mock("@/hooks/queries/useFixedExpenses", () => ({
  useDeleteFixedExpense: () => ({ deleteFixedExpense: vi.fn() }),
  useMarkFixedExpenseAsPaid: () => ({ markAsPaid: vi.fn() }),
}));

vi.mock("@/hooks/queries/useDebitCards", () => ({
  useDebitCards: () => ({ data: [] }),
}));

vi.mock("@/providers/category-provider", () => ({
  useCategories: () => ({
    categories: [],
    isLoading: false,
    isError: false,
    categoryLabel: (id: string) =>
      id === "HOUSING" ? "Moradia" : id === "UTILITIES" ? "Contas" : id,
    categoryOptions: () => [],
  }),
}));

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

function renderWithQuery(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

const unreadExpenseNotification: NotificationInterface = {
  id: "notif-1",
  userId: "user-1",
  title: "Despesa próxima do vencimento",
  message: "Aluguel vence amanhã.",
  type: NotificationsType.REMINDER,
  read: false,
  sourceExpenseId: "exp-aluguel",
  event: "UPCOMING",
  createdAt: new Date("2026-12-28T10:00:00.000Z"),
};

const readExpenseNotification: NotificationInterface = {
  id: "notif-2",
  userId: "user-1",
  title: "Despesa vencida",
  message: "Internet Fibra venceu ontem.",
  type: NotificationsType.ALERT,
  read: true,
  sourceExpenseId: "exp-internet",
  event: "OVERDUE",
  createdAt: new Date("2026-12-27T10:00:00.000Z"),
};

const genericNotification: NotificationInterface = {
  id: "notif-3",
  userId: "user-1",
  title: "Aviso informativo",
  message: "Atualização geral da conta.",
  type: NotificationsType.INFO,
  read: false,
  sourceExpenseId: null,
  event: null,
  createdAt: new Date("2026-12-28T09:00:00.000Z"),
};

const sampleExpenses: FixedExpense[] = [
  {
    id: "exp-aluguel",
    name: "Aluguel",
    amount: 1800,
    category: "HOUSING",
    dueDate: "2026-12-29T12:00:00.000Z",
    isPaid: false,
    recurrence: "MONTHLY",
  },
  {
    id: "exp-internet",
    name: "Internet Fibra",
    amount: 129.9,
    category: "UTILITIES",
    dueDate: "2026-12-27T12:00:00.000Z",
    isPaid: false,
    recurrence: "MONTHLY",
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  currentSearchParams = new URLSearchParams();
  mockNotifications = [
    unreadExpenseNotification,
    readExpenseNotification,
    genericNotification,
  ];
  markAsReadMock.mockResolvedValue({ ok: true });
  Element.prototype.scrollIntoView = vi.fn();
});

describe("Navegação e destaque a partir de notificações", () => {
  it("resolve destino com highlight para despesa fixa ativa, sem highlight se excluída e null para aviso genérico", () => {
    expect(resolveNotificationHref(unreadExpenseNotification)).toBe(
      "/fixed-expenses?highlight=exp-aluguel",
    );
    expect(
      resolveNotificationHref({
        ...unreadExpenseNotification,
        resolvedAt: "2026-12-28T11:00:00.000Z",
        resolution: "EXPENSE_DELETED",
      }),
    ).toBe("/fixed-expenses");
    expect(
      resolveNotificationHref({
        ...unreadExpenseNotification,
        sourceExpenseId: null,
        event: "OVERDUE",
      }),
    ).toBe("/fixed-expenses");
    expect(resolveNotificationHref(genericNotification)).toBeNull();
  });

  it("no sininho do cabeçalho, clicar na notificação não lida marca como lida, fecha o popover e redireciona com highlight", async () => {
    renderWithQuery(<NotificationButton />);

    await userEvent.click(screen.getByRole("button", { name: "Notificações" }));

    const item = screen.getByText("Aluguel vence amanhã.");
    await userEvent.click(item);

    await waitFor(() =>
      expect(markAsReadMock).toHaveBeenCalledWith("notif-1"),
    );
    expect(pushMock).toHaveBeenCalledWith(
      "/fixed-expenses?highlight=exp-aluguel",
    );
    // O popover deve fechar após o clique que redireciona o usuário.
    await waitFor(() =>
      expect(screen.queryByText("Aluguel vence amanhã.")).not.toBeInTheDocument(),
    );
  });

  it("no sininho, clicar em notificação já lida redireciona sem chamar markAsRead novamente", async () => {
    renderWithQuery(<NotificationButton />);

    await userEvent.click(screen.getByRole("button", { name: "Notificações" }));
    await userEvent.click(screen.getByText("Internet Fibra venceu ontem."));

    expect(markAsReadMock).not.toHaveBeenCalled();
    expect(pushMock).toHaveBeenCalledWith(
      "/fixed-expenses?highlight=exp-internet",
    );
  });

  it("no sininho, clicar em notificação sem destino apenas marca como lida sem redirecionar", async () => {
    renderWithQuery(<NotificationButton />);

    await userEvent.click(screen.getByRole("button", { name: "Notificações" }));
    await userEvent.click(screen.getByText("Atualização geral da conta."));

    await waitFor(() =>
      expect(markAsReadMock).toHaveBeenCalledWith("notif-3"),
    );
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("em /config (NotificationsCard), clicar diretamente sobre a notificação marca como lida e redireciona sem botão extra", async () => {
    renderWithQuery(
      <NotificationsCard compactMode={false} showReadNotifications={false} />,
    );

    expect(
      screen.queryByRole("button", { name: "Marcar notificação como lida" }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByText("Aluguel vence amanhã."));

    await waitFor(() =>
      expect(markAsReadMock).toHaveBeenCalledWith("notif-1"),
    );
    expect(pushMock).toHaveBeenCalledWith(
      "/fixed-expenses?highlight=exp-aluguel",
    );
  });

  it("em /fixed-expenses, destaca a despesa fixa indicada por highlight e rola suavemente até ela", async () => {
    currentSearchParams = new URLSearchParams("highlight=exp-aluguel");

    const { container } = renderWithQuery(
      <FixedExpenseList
        fixedExpenses={sampleExpenses}
        highlightedExpenseId="exp-aluguel"
      />,
    );

    const highlightedElements = container.querySelectorAll(
      '[data-highlighted="true"]',
    );
    // Tanto a linha desktop quanto o card mobile recebem destaque visual sem texto extra.
    expect(highlightedElements.length).toBe(2);
    expect(screen.queryByText("Em destaque")).not.toBeInTheDocument();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });
});
