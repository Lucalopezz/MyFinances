"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";

import { updateWish } from "@/actions/wishlist/wishlist";
import type { ActionResult } from "@/lib/action-result";
import { actionFail, runServerAction } from "@/lib/server-action";

export async function updateWishAction(
  formData: FormData,
): Promise<ActionResult<true>> {
  const id = String(formData.get("id") ?? "").trim();

  if (!id) {
    return actionFail("Não foi possível identificar o item para atualizar.");
  }

  const name = String(formData.get("name") ?? "").trim();
  const desiredValue = Number.parseFloat(
    String(formData.get("desiredValue") ?? ""),
  );
  const targetDate = String(formData.get("targetDate") ?? "").trim() || null;

  if (name.length < 3 || name.length > 120) {
    return actionFail("O nome deve ter entre 3 e 120 caracteres.");
  }
  if (!Number.isFinite(desiredValue) || desiredValue <= 0) {
    return actionFail("Informe um valor desejado positivo.");
  }

  return runServerAction(
    async () => {
      const updated = await updateWish(id, {
        name,
        desiredValue,
        targetDate,
      });

      if (!updated) {
        throw new Error("Falha ao atualizar item de desejo");
      }

      revalidateTag("wishlist");
      revalidatePath("/wishlist");
      redirect("/wishlist");

      return true as const;
    },
    {
      context: `PATCH /wishlist/${id}`,
      fallback:
        "Não foi possível atualizar o item da lista de desejos. Tente novamente.",
    },
  );
}
