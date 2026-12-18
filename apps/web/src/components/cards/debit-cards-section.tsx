"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  CreditCard as CreditCardIcon,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  createDebitCard,
  getDebitCardsAction,
  removeDebitCard,
  updateDebitCard,
} from "@/actions/cards/debit-cards";
import {
  resolveClientErrorMessage,
  unwrapActionResult,
} from "@/lib/action-result";
import { queryKeys } from "@/hooks/queries/query-keys";
import type { DebitCard } from "@/models/card.model";
import { debitCardSchema } from "@/schemas/debit-card.schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const field =
  "grid gap-2 text-sm font-medium text-slate-700 dark:text-slate-200";

type DebitCardDraft = {
  name: string;
  institution: string;
  lastFourDigits: string;
};

const EMPTY_DRAFT: DebitCardDraft = {
  name: "",
  institution: "",
  lastFourDigits: "",
};

/**
 * Gerencia o cadastro simples de cartões de débito (nome, instituição e últimos
 * 4 dígitos) sem campos de limite, fechamento, vencimento, anuidade ou fatura.
 */
export function DebitCardsSection({
  initialDebitCards,
  initialError,
}: {
  initialDebitCards: DebitCard[];
  initialError?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [cards, setCards] = useState(initialDebitCards);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(initialError ?? "");
  const [dialog, setDialog] = useState<"create" | "edit" | "remove" | null>(
    null,
  );
  const [editingCard, setEditingCard] = useState<DebitCard | null>(null);
  const [cardToRemove, setCardToRemove] = useState<DebitCard | null>(null);
  const [draft, setDraft] = useState<DebitCardDraft>(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setCards(initialDebitCards);
  }, [initialDebitCards]);

  async function reload() {
    setLoading(true);
    setLoadError("");
    try {
      const updated = unwrapActionResult(await getDebitCardsAction());
      setCards(updated);
      queryClient.setQueryData(queryKeys.debitCards.all(), updated);
      router.refresh();
    } catch (err) {
      setLoadError(
        resolveClientErrorMessage(
          err,
          "Não foi possível carregar os cartões de débito. Tente novamente.",
        ),
      );
    } finally {
      setLoading(false);
    }
  }

  function openCreateDialog() {
    setError("");
    setEditingCard(null);
    setDraft(EMPTY_DRAFT);
    setDialog("create");
  }

  function openEditDialog(card: DebitCard) {
    setError("");
    setEditingCard(card);
    setDraft({
      name: card.name,
      institution: card.institution ?? "",
      lastFourDigits: card.lastFourDigits ?? "",
    });
    setDialog("edit");
  }

  async function submitForm(event: React.FormEvent) {
    event.preventDefault();
    const parsed = debitCardSchema.safeParse(draft);
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Revise os campos do cartão.",
      );
      return;
    }

    setBusy(true);
    setError("");
    try {
      if (dialog === "edit" && editingCard) {
        unwrapActionResult(await updateDebitCard(editingCard.id, parsed.data));
        toast.success("Cartão de débito atualizado.");
      } else {
        unwrapActionResult(await createDebitCard(parsed.data));
        toast.success("Cartão de débito cadastrado.");
      }
      await reload();
      setDialog(null);
      setEditingCard(null);
    } catch (err) {
      setError(
        resolveClientErrorMessage(
          err,
          "Não foi possível salvar o cartão de débito. Tente novamente.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmRemoval() {
    if (!cardToRemove || busy) return;
    setBusy(true);
    setError("");
    try {
      unwrapActionResult(await removeDebitCard(cardToRemove.id));
      await reload();
      setDialog(null);
      setCardToRemove(null);
      toast.success(
        "Cartão de débito arquivado. O histórico anterior foi preservado.",
      );
    } catch (err) {
      setError(
        resolveClientErrorMessage(
          err,
          "Não foi possível arquivar o cartão de débito. Tente novamente.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5" aria-label="Cartões de débito">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Identifique rapidamente despesas pagas no débito. Pagamentos no débito
          impactam o saldo imediatamente e não geram fatura.
        </p>
        <Button onClick={openCreateDialog}>
          <Plus className="mr-2 size-4" />
          Novo cartão de débito
        </Button>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          <span>{loadError}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void reload()}
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {loading && cards.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Carregando cartões de débito...
        </div>
      ) : cards.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <CreditCardIcon className="mx-auto mb-3 size-10 text-emerald-500" />
          <h2 className="font-semibold text-slate-900 dark:text-white">
            Nenhum cartão de débito cadastrado
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Cadastre seus cartões de débito para rastrear pagamentos em
            transações e despesas fixas.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => (
            <article
              key={card.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-semibold text-slate-900 dark:text-white">
                    {card.name}
                  </h2>
                  {card.archived && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      Arquivado
                    </span>
                  )}
                </div>
                {card.institution && (
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {card.institution}
                  </p>
                )}
                {card.lastFourDigits && (
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    •••• {card.lastFourDigits}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy || card.archived}
                  onClick={() => openEditDialog(card)}
                >
                  <Pencil className="mr-1.5 size-3.5" />
                  Editar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy || card.archived}
                  className="text-red-600 dark:text-red-400"
                  onClick={() => {
                    setError("");
                    setCardToRemove(card);
                    setDialog("remove");
                  }}
                >
                  <Trash2 className="mr-1.5 size-3.5" />
                  Arquivar
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog
        open={dialog === "create" || dialog === "edit"}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setDialog(null);
            setEditingCard(null);
          }
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
          <DialogHeader>
            <DialogTitle>
              {dialog === "edit"
                ? "Editar cartão de débito"
                : "Novo cartão de débito"}
            </DialogTitle>
            <DialogDescription>
              Informe apenas dados de identificação. Nunca informe número
              completo do cartão, validade ou CVV.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitForm} className="grid gap-4">
            <label className={field}>
              Nome
              <Input
                required
                maxLength={80}
                placeholder="Ex.: Nubank Débito"
                value={draft.name}
                onChange={(event) =>
                  setDraft({ ...draft, name: event.target.value })
                }
              />
            </label>
            <label className={field}>
              Instituição / Banco (opcional)
              <Input
                maxLength={60}
                placeholder="Ex.: Nubank, Itaú"
                value={draft.institution}
                onChange={(event) =>
                  setDraft({ ...draft, institution: event.target.value })
                }
              />
            </label>
            <label className={field}>
              Últimos 4 dígitos (opcional)
              <Input
                inputMode="numeric"
                maxLength={4}
                pattern="\d{4}"
                placeholder="1234"
                value={draft.lastFourDigits}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    lastFourDigits: event.target.value
                      .replace(/\D/g, "")
                      .slice(0, 4),
                  })
                }
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setDialog(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Salvando..." : "Salvar cartão de débito"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "remove"}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setDialog(null);
            setCardToRemove(null);
          }
        }}
      >
        <DialogContent className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
          <DialogHeader>
            <DialogTitle>Arquivar {cardToRemove?.name}?</DialogTitle>
            <DialogDescription>
              O cartão de débito será arquivado e não poderá ser selecionado em
              novos lançamentos. Transações e despesas fixas anteriores
              continuarão exibindo a identificação deste cartão.
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setDialog(null);
                setCardToRemove(null);
              }}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              className="bg-red-600 text-white hover:bg-red-700"
              disabled={busy}
              onClick={() => void confirmRemoval()}
            >
              {busy ? "Arquivando..." : "Arquivar cartão"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
