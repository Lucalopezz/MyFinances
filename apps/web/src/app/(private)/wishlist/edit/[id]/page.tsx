import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getWish } from "@/actions/wishlist/wishlist";
import { EditWishForm } from "@/components/wishlist/edit-wish-form";
import { toDateInputValue } from "@/utils/date";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function EditWishPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // getWish distingue 404 (null) de erro de conexão (exceção). Não capturamos
  // a exceção aqui: error.tsx pode reconectar e tentar a leitura outra vez.
  const wish = await getWish(id);

  if (!wish) {
    return (
      <div className="p-4">
        <p>Item de desejo não encontrado</p>
        <Link href="/wishlist">
          <Button className="mt-4">Voltar</Button>
        </Link>
      </div>
    );
  }

  const formattedDate = wish.targetDate
    ? toDateInputValue(wish.targetDate)
    : "";

  return (
    <div className="min-h-screen p-4">
      <div className="max-w-md mx-auto rounded-lg shadow-md p-6 bg-gray-800/60">
        <div className="flex items-center mb-6">
          <Link href="/wishlist">
            <Button variant="ghost" size="icon" className="hover:bg-gray-100">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <h1 className="text-xl font-semibold ml-2">Editar Item de Desejo</h1>
        </div>

        <EditWishForm
          id={wish.id}
          name={wish.name}
          desiredValue={wish.desiredValue}
          formattedDate={formattedDate}
        />
      </div>
    </div>
  );
}
