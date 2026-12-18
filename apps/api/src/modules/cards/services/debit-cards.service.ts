import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DebitCardEncryptionMapper } from '../mappers/debit-card-encryption.mapper';
import { DebitCardsRepository } from '../repositories/debit-cards.repository';
import {
  DebitCardItem,
  NewDebitCard,
  UpdateDebitCard,
} from '../types/debit-cards.types';
import { checkCardId } from './card-validation';

/**
 * Gerencia o ciclo de vida dos cartões de débito (cadastro, edição, listagem e
 * arquivamento) e valida referências usadas por transações e despesas fixas.
 */
@Injectable()
export class DebitCardsService {
  constructor(
    private readonly repository: DebitCardsRepository,
    private readonly mapper: DebitCardEncryptionMapper,
  ) {}

  async listDebitCards(userId: string): Promise<DebitCardItem[]> {
    const rows = await this.repository.listByUser(userId);
    return rows.map((row) => this.mapper.toItem(row));
  }

  async createDebitCard(
    userId: string,
    input: NewDebitCard,
  ): Promise<DebitCardItem> {
    const encryptedData = this.mapper.encryptTerms({
      name: input.name,
      institution: input.institution ?? null,
      lastFourDigits: input.lastFourDigits ?? null,
    });
    const created = await this.repository.create(userId, encryptedData);
    return this.mapper.toItem(created);
  }

  async updateDebitCard(
    userId: string,
    id: string,
    input: UpdateDebitCard,
  ): Promise<DebitCardItem> {
    checkCardId(id);
    const existing = await this.repository.findOwned(userId, id);
    if (!existing) {
      throw new NotFoundException('Cartão de débito não encontrado.');
    }
    if (existing.archivedAt) {
      throw new BadRequestException(
        'Este cartão de débito está arquivado e não pode ser editado.',
      );
    }

    const current = this.mapper.toItem(existing);
    const encryptedData = this.mapper.encryptTerms({
      name: input.name ?? current.name,
      institution:
        input.institution !== undefined
          ? input.institution
          : current.institution,
      lastFourDigits:
        input.lastFourDigits !== undefined
          ? input.lastFourDigits
          : current.lastFourDigits,
    });

    const updated = await this.repository.updateEncryptedData(
      userId,
      id,
      encryptedData,
    );
    return this.mapper.toItem(updated);
  }

  /**
   * Arquiva o cartão de débito em vez de removê-lo fisicamente.
   * Isso impede novos vínculos sem perder a identificação nas transações e
   * despesas fixas históricas.
   */
  async removeDebitCard(userId: string, id: string) {
    checkCardId(id);
    const existing = await this.repository.findOwned(userId, id);
    if (!existing) {
      throw new NotFoundException('Cartão de débito não encontrado.');
    }
    if (existing.archivedAt) {
      return { message: 'Cartão de débito já arquivado.' };
    }
    await this.repository.archive(userId, id, new Date());
    return { message: 'Cartão de débito removido com sucesso.' };
  }

  /**
   * Valida se o cartão de débito pertence ao usuário autenticado.
   * allowArchived permite preservar vínculos antigos em edições ou filtros de histórico.
   */
  async resolveReference(
    userId: string,
    debitCardId?: string | null,
    allowArchived = false,
  ): Promise<DebitCardItem | null> {
    if (!debitCardId) return null;
    checkCardId(debitCardId);
    const row = await this.repository.findOwned(userId, debitCardId);
    if (!row) {
      throw new NotFoundException('Cartão de débito não encontrado.');
    }
    if (row.archivedAt && !allowArchived) {
      throw new BadRequestException(
        'Este cartão de débito está arquivado. Escolha outro cartão.',
      );
    }
    return this.mapper.toItem(row);
  }
}
