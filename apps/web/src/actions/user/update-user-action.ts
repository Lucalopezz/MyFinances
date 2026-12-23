"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import { updateUser } from "@/actions/user/user";
import { UpdateUserInput } from "@/models/user.model";
import type { ActionResult } from "@/lib/action-result";
import { runServerAction } from "@/lib/server-action";

export async function updateUserAction(
  formData: UpdateUserInput,
): Promise<ActionResult<true>> {
  return runServerAction(
    async () => {
      const payload: Partial<{
        name: string;
        password: string;
        emailNotificationsEnabled: boolean;
      }> = {};

      if (formData.name?.trim()) {
        payload.name = formData.name.trim();
      }

      if (formData.password?.trim()) {
        payload.password = formData.password;
      }

      if (typeof formData.emailNotificationsEnabled === "boolean") {
        payload.emailNotificationsEnabled = formData.emailNotificationsEnabled;
      }

      const updated = await updateUser(payload);

      if (!updated) {
        throw new Error("Falha ao atualizar usuário");
      }

      revalidateTag("get-user");
      revalidatePath("/config");

      return true as const;
    },
    {
      context: "PATCH /user/update",
      fallback: "Não foi possível atualizar seus dados. Tente novamente.",
    },
  );
}

/**
 * Alterna a preferência de opt-in do resumo diário por e-mail no perfil do usuário.
 * Usa ActionResult para preservar a mensagem segura vinda da API em builds de produção.
 */
export async function updateEmailNotificationsAction(
  enabled: boolean,
): Promise<ActionResult<boolean>> {
  return runServerAction(
    async () => {
      const updated = await updateUser({ emailNotificationsEnabled: enabled });

      if (!updated) {
        throw new Error("Falha ao atualizar preferência de e-mail");
      }

      revalidateTag("get-user");
      revalidatePath("/config");

      return enabled;
    },
    {
      context: "PATCH /user/update",
      fallback:
        "Não foi possível atualizar a preferência de resumo por e-mail. Tente novamente.",
    },
  );
}
