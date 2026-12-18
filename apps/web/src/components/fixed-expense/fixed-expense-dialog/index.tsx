"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  useCreateFixedExpense,
  useUpdateFixedExpense,
} from "@/hooks/queries/useFixedExpenses";
import { DialogFormActions } from "@/components/common/dialog-form-actions";
import { CategorySelect } from "@/components/category/category-select";
import { categoryReferenceSchema } from "@/schemas/category.schema";
import type {
  AutoDebitMethod,
  FixedExpense,
} from "@/models/fixed-expense.model";
import { toDateInputValue } from "@/utils/date";

import Link from "next/link";
import { getCards } from "@/actions/cards/cards";
import { getDebitCards } from "@/actions/cards/debit-cards";
import type { CreditCard, DebitCard } from "@/models/card.model";
import { formatDebitCardLabel } from "@/utils/debit-card";
import { formatCurrency } from "@/utils/formatters";
import { resolveClientErrorMessage } from "@/lib/action-result";

interface FixedExpenseDialogProps {
  setOpen: (open: boolean) => void;
  fixedExpense?: FixedExpense;
}

const formSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, { message: "Nome deve ter pelo menos 3 caracteres" }),
    amount: z
      .number({ invalid_type_error: "Informe um valor válido" })
      .finite("Informe um valor válido")
      .min(0.01, { message: "Valor deve ser maior que zero" })
      .max(999999999, {
        message: "Informe um valor de até R$ 999.999.999,00",
      })
      .refine(
        (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
        { message: "Use no máximo duas casas decimais" },
      ),
    category: categoryReferenceSchema,
    dueDate: z.string().min(1, { message: "Selecione uma data de vencimento" }),
    cardId: z
      .string()
      .nullable()
      .optional()
      .transform((value) => (value && value.trim() ? value.trim() : null)),
    debitCardId: z
      .string()
      .nullable()
      .optional()
      .transform((value) => (value && value.trim() ? value.trim() : null)),
    cardInstallments: z
      .number()
      .int()
      .min(1, "Informe pelo menos uma parcela")
      .max(60, "Use até 60 parcelas"),
    recurrence: z.string().min(1, { message: "Selecione a recorrência" }),
    autoDebitEnabled: z.boolean(),
    autoDebitMethod: z
      .enum(["AUTOMATIC_PIX", "DEBIT", "CREDIT"])
      .nullable()
      .optional(),
  })
  .superRefine((value, ctx) => {
    if (value.cardId && value.debitCardId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["debitCardId"],
        message:
          "Não é possível vincular cartão de crédito e cartão de débito ao mesmo tempo.",
      });
    }
    if (value.autoDebitEnabled) {
      if (!value.autoDebitMethod) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["autoDebitMethod"],
          message: "Selecione a modalidade do débito automático.",
        });
        return;
      }
      if (value.autoDebitMethod === "CREDIT" && !value.cardId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["cardId"],
          message:
            "Selecione um cartão de crédito ativo para o débito automático no crédito.",
        });
      }
    }
  });

function getInitialValues(fixedExpense?: FixedExpense): FormData {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return {
    cardId: fixedExpense?.cardId ?? null,
    debitCardId: fixedExpense?.debitCardId ?? null,
    cardInstallments: fixedExpense?.cardInstallments ?? 1,
    name: fixedExpense?.name ?? "",
    amount: fixedExpense?.amount ?? 0,
    category: fixedExpense?.category ?? "UTILITIES",
    dueDate: fixedExpense?.dueDate
      ? toDateInputValue(fixedExpense.dueDate)
      : toDateInputValue(tomorrow),
    recurrence: fixedExpense?.recurrence ?? "MONTHLY",
    autoDebitEnabled: Boolean(fixedExpense?.autoDebitEnabled),
    autoDebitMethod: fixedExpense?.autoDebitEnabled
      ? (fixedExpense?.autoDebitMethod ?? "AUTOMATIC_PIX")
      : null,
  };
}

type FormData = z.infer<typeof formSchema>;

export function FixedExpenseDialog({
  setOpen,
  fixedExpense,
}: FixedExpenseDialogProps) {
  const { createFixedExpense, isLoading } = useCreateFixedExpense();
  const { updateFixedExpense, isLoading: isUpdating } = useUpdateFixedExpense();
  const [cards, setCards] = useState<CreditCard[]>([]);
  const [debitCards, setDebitCards] = useState<DebitCard[]>([]);
  const [cardError, setCardError] = useState("");
  const [formError, setFormError] = useState("");
  const [loadingCards, setLoadingCards] = useState(true);
  const isEditing = Boolean(fixedExpense?.id);
  const paymentLocked = Boolean(fixedExpense?.isPaid);

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: getInitialValues(fixedExpense),
  });

  useEffect(() => {
    setFormError("");
    form.reset(getInitialValues(fixedExpense));
  }, [fixedExpense, form]);

  useEffect(() => {
    // Este formulário só é montado ao abrir. Cada abertura faz uma leitura
    // atual dos cartões e permite tentar novamente após uma falha anterior.
    // O token permanece no servidor; fechar descarta a resposta em andamento.
    let active = true;
    Promise.allSettled([getCards(), getDebitCards()])
      .then(([creditResult, debitResult]) => {
        if (!active) return;
        if (creditResult.status === "fulfilled") {
          setCards(creditResult.value);
        } else {
          setCardError(
            "Não foi possível carregar os cartões. Tente abrir o formulário novamente.",
          );
        }
        if (debitResult.status === "fulfilled") {
          setDebitCards(debitResult.value);
        }
      })
      .finally(() => {
        if (active) setLoadingCards(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const cardId = form.watch("cardId");
  const total = form.watch("amount");
  const installments = form.watch("cardInstallments");
  const autoDebitEnabled = form.watch("autoDebitEnabled");
  const autoDebitMethod = form.watch("autoDebitMethod");
  const activeCreditCards = cards.filter((card) => !card.archived);
  const activeDebitCards = debitCards.filter((card) => !card.archived);

  function handleAutoDebitToggle(enabled: boolean) {
    setFormError("");
    form.setValue("autoDebitEnabled", enabled, { shouldValidate: true });
    if (!enabled) {
      form.setValue("autoDebitMethod", null, { shouldValidate: true });
      // Garante que os selects manuais voltem com opção válida selecionada
      // (nunca string vazia): Pagamento direto / cartão de crédito válido e Sem cartão de débito.
      const currentCardId = form.getValues("cardId");
      const currentDebitCardId = form.getValues("debitCardId");
      form.setValue("cardId", currentCardId?.trim() || null, {
        shouldValidate: true,
      });
      form.setValue(
        "debitCardId",
        currentCardId?.trim() ? null : currentDebitCardId?.trim() || null,
        { shouldValidate: true },
      );
      if (!currentCardId?.trim()) {
        form.setValue("cardInstallments", 1);
      }
      return;
    }
    // Preserva modalidade coerente com eventual cartão já selecionado antes de ligar o toggle.
    const defaultMethod: AutoDebitMethod = cardId?.trim()
      ? "CREDIT"
      : form.getValues("debitCardId")?.trim()
        ? "DEBIT"
        : "AUTOMATIC_PIX";
    handleAutoDebitMethodChange(defaultMethod);
  }

  function handleAutoDebitMethodChange(method: AutoDebitMethod) {
    form.setValue("autoDebitMethod", method, { shouldValidate: true });
    if (method === "AUTOMATIC_PIX") {
      form.setValue("cardId", null);
      form.setValue("debitCardId", null);
      form.setValue("cardInstallments", 1);
    } else if (method === "DEBIT") {
      form.setValue("cardId", null);
      form.setValue("cardInstallments", 1);
    } else if (method === "CREDIT") {
      form.setValue("debitCardId", null);
    }
  }

  async function onSubmit(data: FormData) {
    setFormError("");
    const normalizedCardId = data.cardId?.trim() || null;
    const normalizedDebitCardId = data.debitCardId?.trim() || null;
    const normalized: Omit<FixedExpense, "id"> = {
      name: data.name.trim(),
      amount: data.amount,
      category: data.category,
      dueDate: data.dueDate,
      recurrence: data.recurrence,
      autoDebitEnabled: data.autoDebitEnabled,
      autoDebitMethod: data.autoDebitEnabled
        ? (data.autoDebitMethod ?? null)
        : null,
      cardId:
        data.autoDebitEnabled && data.autoDebitMethod !== "CREDIT"
          ? null
          : normalizedCardId,
      debitCardId:
        data.autoDebitEnabled && data.autoDebitMethod !== "DEBIT"
          ? null
          : normalizedCardId
            ? null
            : normalizedDebitCardId,
      cardInstallments:
        (!data.autoDebitEnabled && normalizedCardId) ||
        (data.autoDebitEnabled && data.autoDebitMethod === "CREDIT")
          ? data.cardInstallments
          : 1,
    };

    try {
      if (fixedExpense?.id) {
        await updateFixedExpense({
          id: fixedExpense.id,
          fixedExpense: normalized,
        });
      } else {
        await createFixedExpense(normalized);
      }

      setOpen(false);
    } catch (error) {
      setFormError(
        resolveClientErrorMessage(
          error,
          fixedExpense?.id
            ? "Não foi possível atualizar a despesa fixa. Tente novamente."
            : "Não foi possível criar a despesa fixa. Tente novamente.",
        ),
      );
    }
  }

  const showCreditInstallments =
    (!autoDebitEnabled && Boolean(cardId)) ||
    (autoDebitEnabled && autoDebitMethod === "CREDIT");

  return (
    <DialogContent
      className={cn(
        "sm:max-w-[460px]",
        "max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain sm:max-h-[calc(100dvh-4rem)]",
        "bg-[#2C3344] border-none",
        "text-white",
        "rounded-lg",
      )}
    >
      <DialogHeader>
        <DialogTitle>
          {isEditing ? "Editar despesa fixa" : "Nova despesa fixa"}
        </DialogTitle>
      </DialogHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Nome</FormLabel>
                <FormControl>
                  <Input placeholder="Ex: Aluguel" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="amount"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {showCreditInstallments
                    ? "Valor total da contratação"
                    : "Valor"}
                </FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="1500.00"
                    onChange={(e) => field.onChange(parseFloat(e.target.value))}
                    value={field.value || ""}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="dueDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {showCreditInstallments
                    ? "Data da renovação"
                    : "Data de vencimento"}
                </FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="category"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Categoria da transação</FormLabel>
                <CategorySelect
                  type="EXPENSE"
                  value={field.value}
                  onChange={field.onChange}
                  preservedId={fixedExpense?.category}
                />
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="recurrence"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Recorrência</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione a recorrência" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="MONTHLY">Mensal</SelectItem>
                    <SelectItem value="YEARLY">Anual</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="space-y-3 rounded-lg border border-slate-600/60 bg-slate-800/40 p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label htmlFor="auto-debit-switch" className="text-sm font-medium">
                  Débito automático
                </Label>
                <p className="text-xs text-slate-300">
                  Lança a despesa automaticamente na data de vencimento.
                </p>
              </div>
              <Switch
                id="auto-debit-switch"
                aria-label="Débito automático"
                checked={autoDebitEnabled}
                disabled={paymentLocked}
                onCheckedChange={handleAutoDebitToggle}
              />
            </div>
            {paymentLocked && (
              <p className="text-xs text-amber-200">
                O ciclo atual já foi pago. Desfaça ou estorne o pagamento (ou
                aguarde a próxima renovação) para alterar a modalidade.
              </p>
            )}
          </div>

          {autoDebitEnabled ? (
            <div key="auto-debit-payment-fields" className="space-y-4">
              <FormField
                control={form.control}
                name="autoDebitMethod"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Modalidade do débito automático</FormLabel>
                    <Select
                      key="auto-debit-method-select"
                      value={field.value || "AUTOMATIC_PIX"}
                      onValueChange={(value) => {
                        if (!value) return;
                        handleAutoDebitMethodChange(value as AutoDebitMethod);
                      }}
                      disabled={paymentLocked}
                    >
                      <FormControl>
                        <SelectTrigger aria-label="Modalidade do débito automático">
                          <SelectValue placeholder="Selecione a modalidade" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="AUTOMATIC_PIX">
                          Pix automático
                        </SelectItem>
                        <SelectItem value="DEBIT">Débito</SelectItem>
                        <SelectItem value="CREDIT">
                          Cartão de crédito
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {autoDebitMethod === "CREDIT" && (
                <FormField
                  control={form.control}
                  name="cardId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Cartão de crédito</FormLabel>
                      <Select
                        key="auto-debit-credit-card-select"
                        value={field.value || ""}
                        onValueChange={(value) => {
                          if (!value) return;
                          field.onChange(value);
                        }}
                        disabled={loadingCards || paymentLocked}
                      >
                        <FormControl>
                          <SelectTrigger aria-label="Cartão de crédito">
                            <SelectValue placeholder="Selecione um cartão de crédito" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {cards.map((card) => (
                            <SelectItem
                              key={card.id}
                              value={card.id}
                              disabled={card.archived}
                            >
                              {card.name}
                              {card.archived ? " (arquivado)" : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {activeCreditCards.length === 0 && !cardError && (
                        <p className="text-xs text-slate-300">
                          <Link
                            href="/cards"
                            className="text-blue-300 hover:underline"
                          >
                            Cadastrar cartão de crédito em Cartões →
                          </Link>
                        </p>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {autoDebitMethod === "DEBIT" && (
                <FormField
                  control={form.control}
                  name="debitCardId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Cartão de débito (opcional)</FormLabel>
                      <Select
                        key="auto-debit-debit-card-select"
                        value={field.value || "none"}
                        onValueChange={(value) => {
                          if (!value) return;
                          field.onChange(value === "none" ? null : value);
                        }}
                        disabled={loadingCards || paymentLocked}
                      >
                        <FormControl>
                          <SelectTrigger aria-label="Cartão de débito (opcional)">
                            <SelectValue placeholder="Sem cartão de débito" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none">
                            Sem cartão de débito
                          </SelectItem>
                          {debitCards
                            .filter(
                              (card) =>
                                !card.archived ||
                                card.id === fixedExpense?.debitCardId,
                            )
                            .map((card) => (
                              <SelectItem
                                key={card.id}
                                value={card.id}
                                disabled={
                                  card.archived &&
                                  card.id !== fixedExpense?.debitCardId
                                }
                              >
                                {formatDebitCardLabel(card)}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                      {activeDebitCards.length === 0 && (
                        <p className="text-xs text-slate-300">
                          <Link
                            href="/cards?tab=debit"
                            className="text-blue-300 hover:underline"
                          >
                            Cadastrar cartão de débito em Cartões →
                          </Link>
                        </p>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              <p className="text-xs text-slate-300">
                O lançamento ocorrerá automaticamente na data de vencimento e
                você receberá avisos no sininho antes e após a execução.
              </p>
            </div>
          ) : (
            <div key="manual-payment-fields" className="space-y-4">
              <FormField
                control={form.control}
                name="cardId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Forma de pagamento</FormLabel>
                    <Select
                      key="manual-payment-method-select"
                      value={field.value || "direct"}
                      onValueChange={(value) => {
                        if (!value) return;
                        const nextCardId = value === "direct" ? null : value;
                        field.onChange(nextCardId);
                        // Cartão de crédito e débito são mutuamente exclusivos.
                        if (nextCardId) form.setValue("debitCardId", null);
                      }}
                      disabled={loadingCards || paymentLocked}
                    >
                      <FormControl>
                        <SelectTrigger aria-label="Forma de pagamento">
                          <SelectValue placeholder="Selecione o pagamento" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="direct">
                          Pagamento direto
                        </SelectItem>
                        {cards.map((card) => (
                          <SelectItem
                            key={card.id}
                            value={card.id}
                            disabled={card.archived}
                          >
                            {card.name}
                            {card.archived ? " (arquivado)" : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {!cardId && (
                <FormField
                  control={form.control}
                  name="debitCardId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Cartão de débito (opcional)</FormLabel>
                      <Select
                        key="manual-debit-card-select"
                        value={field.value || "none"}
                        onValueChange={(value) => {
                          if (!value) return;
                          field.onChange(value === "none" ? null : value);
                        }}
                        disabled={loadingCards || paymentLocked}
                      >
                        <FormControl>
                          <SelectTrigger aria-label="Cartão de débito (opcional)">
                            <SelectValue placeholder="Sem cartão de débito" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none">
                            Sem cartão de débito
                          </SelectItem>
                          {debitCards
                            .filter(
                              (card) =>
                                !card.archived ||
                                card.id === fixedExpense?.debitCardId,
                            )
                            .map((card) => (
                              <SelectItem
                                key={card.id}
                                value={card.id}
                                disabled={
                                  card.archived &&
                                  card.id !== fixedExpense?.debitCardId
                                }
                              >
                                {formatDebitCardLabel(card)}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                      {activeDebitCards.length === 0 && (
                        <p className="text-xs text-slate-300">
                          <Link
                            href="/cards?tab=debit"
                            className="text-blue-300 hover:underline"
                          >
                            Cadastrar cartão de débito em Cartões →
                          </Link>
                        </p>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </div>
          )}

          {formError && (
            <p
              role="alert"
              className="rounded-md border border-red-400/50 bg-red-950/60 px-3 py-2 text-sm text-red-200"
            >
              {formError}
            </p>
          )}

          {cardError && (
            <p role="alert" className="text-sm text-red-300">
              {cardError}
            </p>
          )}
          {showCreditInstallments && (
            <>
              <FormField
                control={form.control}
                name="cardInstallments"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Parcelas no cartão</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min="1"
                        max="60"
                        disabled={paymentLocked}
                        value={field.value}
                        onChange={(event) =>
                          field.onChange(Number(event.target.value))
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <p className="text-sm text-slate-300">
                Até{" "}
                {formatCurrency(
                  Math.ceil((total * 100) / Math.max(1, installments)) / 100,
                )}{" "}
                por parcela.{" "}
                {autoDebitEnabled
                  ? "A compra será lançada automaticamente no cartão na data de vencimento; o saldo muda quando a fatura é paga."
                  : "Confirme a compra a cada renovação; o saldo muda quando a fatura é paga."}
              </p>
            </>
          )}
          <DialogFormActions
            onCancel={() => setOpen(false)}
            isLoading={isLoading || isUpdating}
            submitLabel={isEditing ? "Salvar" : "Criar"}
            loadingLabel={isEditing ? "Salvando..." : "Criando..."}
            className="gap-2"
          />
        </form>
      </Form>
    </DialogContent>
  );
}
