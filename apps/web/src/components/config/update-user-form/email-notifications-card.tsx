"use client";

import { useState } from "react";
import { Mail, Shield } from "lucide-react";
import toast from "react-hot-toast";

import { updateEmailNotificationsAction } from "@/actions/user/update-user-action";
import { Switch } from "@/components/ui/switch";
import {
  resolveClientErrorMessage,
  unwrapActionResult,
} from "@/lib/action-result";

import { ConfigCard } from "./config-card";

interface EmailNotificationsCardProps {
  initialEnabled: boolean;
  userEmail: string;
}

/**
 * Card de opt-in para o resumo diário discreto por e-mail.
 * Diferente do card de Personalização (salvo em localStorage), esta preferência
 * é persistida na conta do usuário na API e lida pelo job diário.
 */
export function EmailNotificationsCard({
  initialEnabled,
  userEmail,
}: EmailNotificationsCardProps) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleToggle = async (nextValue: boolean) => {
    const previousValue = enabled;
    setErrorMessage("");
    setEnabled(nextValue);
    setSaving(true);

    try {
      unwrapActionResult(await updateEmailNotificationsAction(nextValue));
      toast.success(
        nextValue
          ? "Resumo diário por e-mail ativado."
          : "Resumo diário por e-mail desativado.",
      );
    } catch (error) {
      // Reverte o switch se o servidor recusar ou falhar para nunca mentir o estado salvo.
      setEnabled(previousValue);
      const message = resolveClientErrorMessage(
        error,
        "Não foi possível atualizar a preferência de resumo por e-mail. Tente novamente.",
      );
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ConfigCard
      description="Receba um aviso único por dia quando houver alertas financeiros abertos na sua conta."
      icon={Mail}
      title="Resumo diário por e-mail"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4 rounded-md border border-gray-200 p-4 dark:border-gray-700">
          <div className="space-y-1">
            <label
              htmlFor="email-notifications-toggle"
              className="text-sm font-medium text-gray-900 dark:text-gray-100"
            >
              Receber resumo diário por e-mail
            </label>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Enviado para{" "}
              <span className="font-medium text-gray-700 dark:text-gray-200">
                {userEmail}
              </span>{" "}
              somente nos dias em que existirem avisos pendentes.
            </p>
          </div>
          <Switch
            id="email-notifications-toggle"
            aria-label="Receber resumo diário por e-mail"
            checked={enabled}
            disabled={saving}
            onCheckedChange={handleToggle}
            className="data-[state=checked]:bg-blue-600 dark:data-[state=checked]:bg-blue-500"
          />
        </div>

        <div className="flex items-start gap-2.5 rounded-md border border-blue-100 bg-blue-50/70 p-3 text-xs leading-relaxed text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
          <Shield className="mt-0.5 size-4 shrink-0 text-blue-600 dark:text-blue-300" />
          <p>
            Privacidade garantida: o resumo envia no máximo 1 e-mail por dia e
            não exibe nomes de despesas, cartões nem valores — apenas a
            quantidade de avisos e o link para conferência no MyFinances.
          </p>
        </div>

        {errorMessage ? (
          <p
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {errorMessage}
          </p>
        ) : null}
      </div>
    </ConfigCard>
  );
}
