import type { Transaction } from "@/models/transaction.model";

export interface FixedExpense {
  id?: string;
  name: string;
  amount: number;
  category: string;
  dueDate: string;
  recurrence: string;
  isPaid?: boolean;
  cardId?: string | null;
  cardInstallments?: number | null;
  debitCardId?: string | null;
  paidCardPurchaseId?: string | null;
  paidAt?: string | null;
  paidTransactionId?: string | null;
  paidTransaction?: Transaction | null;
  lastNotificationDueDate?: string | null;
  createdAt?: string;
  updatedAt?: string;
  userId?: string;
}

export type FixedExpensePaymentResult = {
  fixedExpense: FixedExpense;
  transaction?: Transaction | null;
};
