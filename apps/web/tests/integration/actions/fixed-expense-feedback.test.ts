import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath, revalidateTag } from "next/cache";
import { createFixedExpenseAction } from "@/actions/fixed-expense/create-fixed-expense-action";
import { updateFixedExpenseAction } from "@/actions/fixed-expense/update-fixed-expense-action";
import { deleteFixedExpenseAction } from "@/actions/fixed-expense/delete-fixed-expense-action";
import { markFixedExpenseAsPaidAction } from "@/actions/fixed-expense/mark-fixed-expense-as-paid-action";

const cookie = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => cookie }));
vi.mock("next/cache", () => ({
  unstable_noStore: vi.fn(),
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
}));

const fetchMock = vi.fn<typeof fetch>();

const baseExpense = {
  name: "Internet",
  amount: 129.9,
  category: "UTILITIES",
  dueDate: "2027-01-15",
  recurrence: "MONTHLY",
  cardId: null,
  debitCardId: null,
  cardInstallments: 1,
  autoDebitEnabled: false,
  autoDebitMethod: null,
};

beforeEach(() => {
  vi.stubEnv("BACKEND_URL", "http://backend.test");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  vi.mocked(revalidateTag).mockClear();
  vi.mocked(revalidatePath).mockClear();
  cookie.get.mockReturnValue({ value: "server-only-token" });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("Feedback serializável nas Server Actions de Despesas Fixas", () => {
  it("retorna erro público da API em 400 como dado serializável sem lançar exceção", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { message: ["Selecione um cartão válido."] },
        { status: 400 },
      ),
    );

    await expect(createFixedExpenseAction(baseExpense)).resolves.toEqual({
      ok: false,
      message: "Selecione um cartão válido.",
    });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("retorna sessão expirada quando o cookie não está presente ou a API responde 401", async () => {
    cookie.get.mockReturnValueOnce(undefined);
    await expect(
      updateFixedExpenseAction({ id: "fe-1", fixedExpense: baseExpense }),
    ).resolves.toEqual({
      ok: false,
      message: "Sua sessão expirou. Entre novamente.",
    });
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(
      Response.json({ message: "Unauthorized" }, { status: 401 }),
    );
    await expect(deleteFixedExpenseAction("fe-1")).resolves.toEqual({
      ok: false,
      message: "Sua sessão expirou. Entre novamente.",
    });
  });

  it("oculta detalhes internos em 500 e erro de rede, preservando conflito 409 amigável", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { message: "PrismaClientKnownRequestError: MongoDB timeout" },
        { status: 500 },
      ),
    );
    await expect(createFixedExpenseAction(baseExpense)).resolves.toEqual({
      ok: false,
      message: "Não foi possível criar a despesa fixa.",
    });

    fetchMock.mockRejectedValueOnce(new Error("ECONNREFUSED 127.0.0.1:3001"));
    await expect(
      markFixedExpenseAsPaidAction({ id: "fe-1", isPaid: true }),
    ).resolves.toEqual({
      ok: false,
      message: "Não foi possível atualizar o pagamento da despesa fixa.",
    });

    fetchMock.mockResolvedValueOnce(Response.json({}, { status: 409 }));
    await expect(
      markFixedExpenseAsPaidAction({ id: "fe-1", isPaid: true }),
    ).resolves.toEqual({
      ok: false,
      message: "Esta despesa já foi paga neste ciclo.",
    });
  });
});
