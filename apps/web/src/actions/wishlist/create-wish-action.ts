"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import { NewWish } from "@/models/wishlist.model";
import { createWish } from "@/actions/wishlist/wishlist";
import type { ActionResult } from "@/lib/action-result";
import { runServerAction } from "@/lib/server-action";

export async function createWishAction(
  data: NewWish,
): Promise<ActionResult<true>> {
  return runServerAction(
    async () => {
      const success = await createWish(data);

      if (!success) {
        throw new Error("Falha ao criar item de desejo");
      }

      revalidateTag("wishlist");
      revalidatePath("/wishlist");

      return true as const;
    },
    {
      context: "POST /wishlist",
      fallback:
        "Não foi possível adicionar o item à lista de desejos. Tente novamente.",
    },
  );
}
