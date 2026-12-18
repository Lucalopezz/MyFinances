"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import { updateUser } from "@/actions/user/user";
import type { ActionResult } from "@/lib/action-result";
import { runServerAction } from "@/lib/server-action";

export async function updateUserPasswordAction(data: {
  password: string;
}): Promise<ActionResult<true>> {
  return runServerAction(
    async () => {
      const updated = await updateUser({ password: data.password } as never);

      if (!updated) {
        throw new Error("Falha ao atualizar senha do usuário");
      }

      revalidateTag("get-user");
      revalidatePath("/config");

      return true as const;
    },
    {
      context: "PATCH /user/update password",
      fallback: "Não foi possível atualizar sua senha. Tente novamente.",
    },
  );
}
