import { Injectable } from '@nestjs/common';
import { DebitCard } from '@prisma/client';
import { FinancialDataEncryptionService } from 'src/infrastructure/encryption/financial-data-encryption.service';
import { DebitCardItem, DebitCardTerms } from '../types/debit-cards.types';

/**
 * Isola a criptografia dos campos identificadores do cartão de débito.
 * Os dados sensíveis (nome, instituição e últimos 4 dígitos) são gravados em
 * encryptedData com a mesma chave financeira usada pelos demais módulos.
 */
@Injectable()
export class DebitCardEncryptionMapper {
  constructor(private readonly encryption: FinancialDataEncryptionService) {}

  encryptTerms(terms: DebitCardTerms): string {
    return this.encryption.encrypt({
      name: terms.name,
      institution: terms.institution ?? null,
      lastFourDigits: terms.lastFourDigits ?? null,
    } satisfies DebitCardTerms);
  }

  toItem(row: DebitCard): DebitCardItem {
    const terms = this.encryption.decrypt<DebitCardTerms>(row.encryptedData);
    return {
      id: row.id,
      name: terms.name,
      institution: terms.institution ?? null,
      lastFourDigits: terms.lastFourDigits ?? null,
      archived: Boolean(row.archivedAt),
      archivedAt: row.archivedAt ?? null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
