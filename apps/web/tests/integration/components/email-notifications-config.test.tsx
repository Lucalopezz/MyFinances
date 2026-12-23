// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EmailNotificationsCard } from "@/components/config/update-user-form/email-notifications-card";

const updateEmailNotificationsActionMock = vi.fn();

vi.mock("@/actions/user/update-user-action", () => ({
  updateEmailNotificationsAction: (...args: unknown[]) =>
    updateEmailNotificationsActionMock(...args),
}));

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Configuração do resumo diário por e-mail", () => {
  it("exibe aviso de privacidade e ativa o opt-in via Server Action", async () => {
    updateEmailNotificationsActionMock.mockResolvedValue({
      ok: true,
      data: true,
    });

    render(
      <EmailNotificationsCard
        initialEnabled={false}
        userEmail="pessoa@exemplo.com"
      />,
    );

    expect(
      screen.getByText(/não exibe nomes de despesas, cartões nem valores/i),
    ).toBeInTheDocument();
    expect(screen.getByText("pessoa@exemplo.com")).toBeInTheDocument();

    const toggle = screen.getByRole("switch", {
      name: /receber resumo diário por e-mail/i,
    });
    expect(toggle).toHaveAttribute("data-state", "unchecked");

    await userEvent.click(toggle);

    await waitFor(() =>
      expect(updateEmailNotificationsActionMock).toHaveBeenCalledWith(true),
    );
    expect(toggle).toHaveAttribute("data-state", "checked");
  });

  it("reverte o switch e exibe erro inline quando a atualização falha", async () => {
    updateEmailNotificationsActionMock.mockResolvedValue({
      ok: false,
      message: "Não foi possível salvar a preferência no servidor.",
    });

    render(
      <EmailNotificationsCard
        initialEnabled={false}
        userEmail="pessoa@exemplo.com"
      />,
    );

    const toggle = screen.getByRole("switch", {
      name: /receber resumo diário por e-mail/i,
    });
    await userEvent.click(toggle);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Não foi possível salvar a preferência no servidor.",
      ),
    );
    expect(toggle).toHaveAttribute("data-state", "unchecked");
  });
});
