// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CardsContent } from "@/components/cards/cards-content";
import { TransactionDialog } from "@/components/dashboard/transaction-dialog";
import { DesktopTransactionRow } from "@/components/transaction/transaction-list";
import { Table, TableBody } from "@/components/ui/table";
import type { DebitCard } from "@/models/card.model";

const refreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock, push: vi.fn() }),
}));

const getCardsMock = vi.fn();
const getDebitCardsMock = vi.fn();
const createDebitCardMock = vi.fn();
const updateDebitCardMock = vi.fn();
const removeDebitCardMock = vi.fn();

vi.mock("@/actions/cards/cards", () => ({
  getCards: (...args: unknown[]) => getCardsMock(...args),
  createCard: vi.fn(),
  createCardPurchase: vi.fn(),
  payCardInvoice: vi.fn(),
  removeCard: vi.fn(),
  refundCardPurchase: vi.fn(),
}));

vi.mock("@/actions/cards/debit-cards", () => ({
  getDebitCards: (...args: unknown[]) => getDebitCardsMock(...args),
  getDebitCardsAction: async (...args: unknown[]) => ({
    ok: true as const,
    data: await getDebitCardsMock(...args),
  }),
  createDebitCard: (...args: unknown[]) => createDebitCardMock(...args),
  updateDebitCard: (...args: unknown[]) => updateDebitCardMock(...args),
  removeDebitCard: (...args: unknown[]) => removeDebitCardMock(...args),
}));

vi.mock("@/actions/category/categories", () => ({
  suggestCategory: vi.fn(async () => ({ category: null })),
}));

vi.mock("@/providers/category-provider", () => {
  const categories = [
    {
      id: "FOOD",
      name: "Alimentação",
      type: "EXPENSE",
      color: "#22c55e",
      icon: "Utensils",
      archived: false,
    },
    {
      id: "SALARY",
      name: "Salário",
      type: "INCOME",
      color: "#3b82f6",
      icon: "Wallet",
      archived: false,
    },
  ];
  return {
    useCategories: () => ({
      categories,
      isLoading: false,
      isError: false,
      categoryLabel: (id: string) => (id === "FOOD" ? "Alimentação" : id),
      categoryOptions: (type: string) =>
        categories.filter((item) => item.type === type),
    }),
  };
});

vi.mock("@/components/transaction/transaction-row-actions", () => ({
  TransactionRowActions: () => <div data-testid="row-actions" />,
}));

const activeDebitCard: DebitCard = {
  id: "64f000000000000000000051",
  name: "Nubank Débito",
  institution: "Nubank",
  lastFourDigits: "1234",
  archived: false,
};

const archivedDebitCard: DebitCard = {
  id: "64f000000000000000000052",
  name: "Itaú Antigo",
  institution: "Itaú",
  lastFourDigits: "9876",
  archived: true,
};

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
  getDebitCardsMock.mockResolvedValue([activeDebitCard, archivedDebitCard]);
});

describe("Cartões de débito na tela /cards", () => {
  it("separa abas Crédito e Débito e cadastra cartão de débito sem campos de crédito", async () => {
    createDebitCardMock.mockResolvedValue({
      ok: true,
      data: activeDebitCard,
    });
    renderWithQuery(
      <CardsContent initialCards={[]} initialDebitCards={[]} />,
    );

    expect(
      screen.getByRole("heading", { name: "Cartões" }),
    ).toBeInTheDocument();

    const tabs = within(
      screen.getByRole("navigation", { name: "Tipo de cartão" }),
    );
    await userEvent.click(tabs.getByRole("button", { name: "Débito" }));

    expect(
      screen.getByText("Nenhum cartão de débito cadastrado"),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: /Novo cartão de débito/i }),
    );
    const dialog = within(
      screen.getByRole("dialog", { name: "Novo cartão de débito" }),
    );

    // Garante ausência de campos exclusivos de cartão de crédito.
    expect(dialog.queryByLabelText(/Limite/i)).not.toBeInTheDocument();
    expect(dialog.queryByLabelText(/fechamento/i)).not.toBeInTheDocument();
    expect(dialog.queryByLabelText(/anuidade/i)).not.toBeInTheDocument();

    await userEvent.type(dialog.getByLabelText("Nome"), "Nubank Débito");
    await userEvent.type(
      dialog.getByLabelText(/Instituição/i),
      "Nubank",
    );
    await userEvent.type(dialog.getByLabelText(/Últimos 4 dígitos/i), "1234");
    await userEvent.click(
      dialog.getByRole("button", { name: "Salvar cartão de débito" }),
    );

    expect(createDebitCardMock).toHaveBeenCalledWith({
      name: "Nubank Débito",
      institution: "Nubank",
      lastFourDigits: "1234",
    });
  });

  it("permite selecionar Cartão de débito em TransactionDialog e exibe selo na listagem", async () => {
    const onSubmit = vi.fn(async () => undefined);
    renderWithQuery(
      <TransactionDialog
        open
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
        loading={false}
        showTrigger={false}
      />,
    );

    const paymentSelect = await screen.findByLabelText("Forma de pagamento");
    await userEvent.selectOptions(paymentSelect, "DEBIT");

    const debitSelect = await screen.findByLabelText(/Cartão de débito/i);
    await userEvent.selectOptions(debitSelect, activeDebitCard.id);

    const valueInput = screen.getByLabelText("Valor");
    await userEvent.clear(valueInput);
    await userEvent.type(valueInput, "45.5");
    await userEvent.type(screen.getByLabelText("Descrição"), "Farmácia");

    await userEvent.click(
      screen.getByRole("button", { name: "Salvar transação" }),
    );

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "EXPENSE",
        paymentMethod: "DEBIT",
        debitCardId: activeDebitCard.id,
        value: 45.5,
      }),
    );
  });

  it("exibe selo do cartão de débito inclusive quando arquivado na linha da transação", () => {
    renderWithQuery(
      <Table>
        <TableBody>
          <DesktopTransactionRow
            transaction={{
              id: "tx-1",
              type: "EXPENSE",
              value: 80,
              date: "2026-10-15",
              category: "FOOD",
              description: "Mercado",
              debitCardId: archivedDebitCard.id,
            }}
            handleDelete={vi.fn(async () => undefined)}
            debitCards={[activeDebitCard, archivedDebitCard]}
          />
        </TableBody>
      </Table>,
    );

    expect(
      screen.getByText("Débito · Itaú Antigo •••• 9876 (arquivado)"),
    ).toBeInTheDocument();
  });
});
