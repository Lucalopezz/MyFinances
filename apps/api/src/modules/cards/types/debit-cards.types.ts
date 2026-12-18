/** Dados sensíveis do cartão de débito armazenados de forma cifrada. */
export type DebitCardTerms = {
  name: string;
  institution: string | null;
  lastFourDigits: string | null;
};

/** Representação pública de um cartão de débito após descriptografia. */
export type DebitCardItem = DebitCardTerms & {
  id: string;
  archived: boolean;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type NewDebitCard = {
  name: string;
  institution?: string | null;
  lastFourDigits?: string | null;
};

export type UpdateDebitCard = Partial<NewDebitCard>;
