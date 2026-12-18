"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import { deleteWish } from "@/actions/wishlist/wishlist";
import type { ActionResult } from "@/lib/action-result";
import { actionFail, runServerAction } from "@/lib/server-action";

export async function deleteWishAction(
  id: string | undefined,
): Promise<ActionResult<true>> {
  if (!id) {
    return actionFail("Não foi possível identificar o item para excluir.");
  }

  return runServerAction(
    async () => {
      const success = await deleteWish(id);

      if (!success) {
        throw new Error("Falha ao excluir item de desejo");
      }

      revalidateTag("wishlist");
      revalidatePath("/wishlist");

      return true as const;
    },
    {
      context: `DELETE /wishlist/${id}`,
      fallback:
        "Não foi possível excluir o item da lista de desejos. Tente novamente.",
    },
  );
}
