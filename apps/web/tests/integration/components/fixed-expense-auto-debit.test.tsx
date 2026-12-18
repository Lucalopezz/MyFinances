// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Dialog } from "@/components/ui/dialog";
import { FixedExpenseDialog } from "@/components/fixed-expense/fixed-expense-dialog";
import { FixedExpenseList } from "@/components/fixed-expense/fixed-expense-list";
import { EventList } from "@/components/calendar/event-list";
import { ActionFailureError } from "@/lib/action-result";

const createFixedExpenseMock = vi.fn();
const updateFixedExpenseMock = vi.fn();
const deleteFixedExpenseMock = vi.fn();
const markAsPaidMock = vi.fn();
const getCardsMock = vi.fn();
const getDebitCardsMock = vi.fn();

vi.mock("@/actions/cards/cards", () => ({
  getCards: (...args: unknown[]) => getCardsMock(...args),
}));

vi.mock("@/actions/cards/debit-cards", () => ({
  getDebitCards: (...args: unknown[]) => getDebitCardsMock(...args),
}));

vi.mock("@/hooks/queries/useFixedExpenses", () => ({
  useCreateFixedExpense: () => ({
    createFixedExpense: createFixedExpenseMock,
    isLoading: false,
  }),
  useUpdateFixedExpense: () => ({
    updateFixedExpense: updateFixedExpenseMock,
    isLoading: false,
  }),
  useDeleteFixedExpense: () => ({
    deleteFixedExpense: deleteFixedExpenseMock,
  }),
  useMarkFixedExpenseAsPaid: () => ({
    markAsPaid: markAsPaidMock,
  }),
}));

vi.mock("@/providers/category-provider", () => {
  const categories = [
    {
      id: "UTILITIES",
      name: "Contas",
      type: "EXPENSE",
      color: "#3b82f6",
      icon: "Zap",
      archived: false,
    },
  ];
  return {
    useCategories: () => ({
      categories,
      isLoading: false,
      isError: false,
      categoryLabel: (id: string) => (id === "UTILITIES" ? "Contas" : id),
      categoryOptions: () => categories,
    }),
  };
});

function renderWithQuery(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  getCardsMock.mockResolvedValue([]);
  getDebitCardsMock.mockResolvedValue([]);
  createFixedExpenseMock.mockResolvedValue(true);
});

describe("Débito automático em despesas fixas e calendário", () => {
  it("permite ativar débito automático no formulário e envia modalidade Pix automático limpa", async () => {
    const setOpen = vi.fn();
    renderWithQuery(
      <Dialog open onOpenChange={setOpen}>
        <FixedExpenseDialog setOpen={setOpen} />
      </Dialog>,
    );

    await userEvent.type(screen.getByLabelText("Nome"), "Energia Elétrica");
    const amountInput = screen.getByLabelText("Valor");
    fireEvent.change(amountInput, { target: { value: "180.5" } });

    const toggle = screen.getByRole("switch", { name: "Débito automático" });
    await userEvent.click(toggle);

    expect(
      screen.getByText(/lançamento ocorrerá automaticamente/i),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Criar" }));

    await waitFor(() =>
      expect(createFixedExpenseMock).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Energia Elétrica",
          amount: 180.5,
          autoDebitEnabled: true,
          autoDebitMethod: "AUTOMATIC_PIX",
          cardId: null,
          debitCardId: null,
          cardInstallments: 1,
        }),
      ),
    );
  });

  it("ao ativar e desativar débito automático, restaura Pagamento direto selecionado e salva sem cardId vazio", async () => {
    const setOpen = vi.fn();
    renderWithQuery(
      <Dialog open onOpenChange={setOpen}>
        <FixedExpenseDialog setOpen={setOpen} />
      </Dialog>,
    );

    await userEvent.type(screen.getByLabelText("Nome"), "Água");
    const amountInput = screen.getByLabelText("Valor");
    fireEvent.change(amountInput, { target: { value: "95.4" } });

    const toggle = screen.getByRole("switch", { name: "Débito automático" });
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "true");

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "false");

    const paymentSelect = screen.getByRole("combobox", {
      name: "Forma de pagamento",
    });
    expect(paymentSelect).toHaveTextContent("Pagamento direto");

    await userEvent.click(screen.getByRole("button", { name: "Criar" }));

    await waitFor(() =>
      expect(createFixedExpenseMock).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Água",
          amount: 95.4,
          autoDebitEnabled: false,
          autoDebitMethod: null,
          cardId: null,
          debitCardId: null,
          cardInstallments: 1,
        }),
      ),
    );
    expect(setOpen).toHaveBeenCalledWith(false);
  });

  it("exibe alerta amigável em português no modal e nunca renderiza erro técnico do Next.js", async () => {
    const setOpen = vi.fn();
    createFixedExpenseMock.mockRejectedValueOnce(
      new Error(
        "An error occurred in the Server Components render. The specific message is omitted in production builds to avoid leaking sensitive details.",
      ),
    );

    renderWithQuery(
      <Dialog open onOpenChange={setOpen}>
        <FixedExpenseDialog setOpen={setOpen} />
      </Dialog>,
    );

    await userEvent.type(screen.getByLabelText("Nome"), "Condomínio");
    fireEvent.change(screen.getByLabelText("Valor"), {
      target: { value: "450" },
    });

    await userEvent.click(screen.getByRole("button", { name: "Criar" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Não foi possível criar a despesa fixa. Tente novamente.",
    );
    expect(alert.textContent).not.toMatch(/Server Components render/i);
    expect(setOpen).not.toHaveBeenCalledWith(false);
    expect(screen.getByLabelText("Nome")).toHaveValue("Condomínio");

    createFixedExpenseMock.mockRejectedValueOnce(
      new ActionFailureError("Data não pode ser no passado"),
    );
    await userEvent.click(screen.getByRole("button", { name: "Criar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Data não pode ser no passado",
    );
  });

  it("exibe modalidade de débito automático e destaque de falha na listagem de despesas fixas", () => {
    renderWithQuery(
      <FixedExpenseList
        fixedExpenses={[
          {
            id: "fe-1",
            name: "Internet",
            amount: 120,
            category: "UTILITIES",
            dueDate: "2026-10-15T12:00:00.000Z",
            recurrence: "MONTHLY",
            isPaid: false,
            autoDebitEnabled: true,
            autoDebitMethod: "AUTOMATIC_PIX",
          },
          {
            id: "fe-2",
            name: "Seguro",
            amount: 250,
            category: "UTILITIES",
            dueDate: "2026-10-10T12:00:00.000Z",
            recurrence: "YEARLY",
            isPaid: false,
            autoDebitEnabled: true,
            autoDebitMethod: "CREDIT",
            cardId: "64f000000000000000000041",
            lastAutoDebitFailedDueDate: "2026-10-10T12:00:00.000Z",
            lastAutoDebitFailureReason: "Limite insuficiente na fatura.",
          },
        ]}
      />,
    );

    expect(
      screen.getAllByText("Débito automático · Pix automático").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Débito automático · Cartão de crédito").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Falha no débito automático").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/Limite insuficiente na fatura\./i).length,
    ).toBeGreaterThan(0);
  });

  it("sinaliza débito automático nos eventos previstos do calendário", () => {
    renderWithQuery(
      <EventList
        events={[
          {
            id: "fe-1:2026-10-15",
            sourceId: "fe-1",
            dueDate: "2026-10-15",
            description: "Academia",
            amount: 110,
            category: "UTILITIES",
            type: "EXPENSE",
            status: "PENDING",
            autoDebitEnabled: true,
            autoDebitMethod: "DEBIT",
          },
        ]}
        onReceive={vi.fn()}
      />,
    );

    expect(
      screen.getByText("Débito automático · Débito"),
    ).toBeInTheDocument();
  });
});
