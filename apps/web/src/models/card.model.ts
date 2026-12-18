export type CardPurchaseInput = {
  description: string;
  amount: number;
  date: string;
  category: string;
  installments: number;
};
export type CardInput = {
  name: string;
  limit: number;
  closingDay: number;
  dueDay: number;
  annualFee: number;
};
export type CardInvoice = {
  cycle: string;
  dueDate: string;
  closingDate: string;
  total: number;
  annualFee: number;
  paid: boolean;
  transactionIds: string[];
  paymentDate: string | null;
  status: "PAID" | "PENDING" | "OVERDUE";
  lines: {
    id: string;
    purchaseId: string;
    description: string;
    category: string;
    number: number;
    installments: number;
    amount: number;
  }[];
};
export type CreditCard = CardInput & {
  id: string;
  archived: boolean;
  used: number;
  available: number;
  purchases: (CardPurchaseInput & {
    id: string;
    refundedAt?: string | null;
    fixedExpenseId?: string | null;
  })[];
  invoices: CardInvoice[];
};

export type DebitCardInput = {
  name: string;
  institution?: string | null;
  lastFourDigits?: string | null;
};

export type DebitCard = {
  id: string;
  name: string;
  institution: string | null;
  lastFourDigits: string | null;
  archived: boolean;
  archivedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
};
