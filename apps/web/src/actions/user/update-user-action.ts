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
      const payload: Partial<{ name: string; password: string }> = {};

      if (formData.name?.trim()) {
        payload.name = formData.name.trim();
      }

      if (formData.password?.trim()) {
        payload.password = formData.password;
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
