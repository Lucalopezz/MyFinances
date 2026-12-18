"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateWishAction } from "@/actions/wishlist/update-wish-action";
import { resolveClientErrorMessage } from "@/lib/action-result";

type EditWishFormProps = {
  id: string;
  name: string;
  desiredValue: number;
  formattedDate: string;
};

export function EditWishForm({
  id,
  name,
  desiredValue,
  formattedDate,
}: EditWishFormProps) {
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      try {
        const result = await updateWishAction(formData);
        if (result && !result.ok) {
          setError(result.message);
        }
      } catch (caught) {
        setError(
          resolveClientErrorMessage(
            caught,
            "Não foi possível atualizar o item da lista de desejos. Tente novamente.",
          ),
        );
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <input type="hidden" name="id" value={id} />

      <div className="space-y-1">
        <Label htmlFor="name">Nome</Label>
        <Input
          id="name"
          name="name"
          type="text"
          defaultValue={name}
          minLength={3}
          maxLength={120}
          required
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <Label htmlFor="desiredValue">Valor Desejado</Label>
          <Input
            id="desiredValue"
            name="desiredValue"
            type="number"
            step="0.01"
            min="0.01"
            defaultValue={desiredValue}
            required
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor="targetDate">Data Alvo</Label>
          <Input
            id="targetDate"
            name="targetDate"
            type="date"
            defaultValue={formattedDate}
          />
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-red-400/50 bg-red-950/60 px-3 py-2 text-sm text-red-200"
        >
          {error}
        </p>
      )}

      <div className="flex justify-end space-x-3 pt-6">
        <Link href="/wishlist">
          <Button variant="outline" type="button" disabled={isPending}>
            Cancelar
          </Button>
        </Link>
        <Button
          type="submit"
          disabled={isPending}
          className="bg-emerald-600 hover:bg-emerald-700"
        >
          {isPending ? "Salvando..." : "Salvar"}
        </Button>
      </div>
    </form>
  );
}
