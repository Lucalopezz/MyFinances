import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  createDebitCardSchema,
  updateDebitCardSchema,
} from 'src/modules/cards/dto/debit-cards.dto';
import { DebitCardEncryptionMapper } from 'src/modules/cards/mappers/debit-card-encryption.mapper';
import { DebitCardsService } from 'src/modules/cards/services/debit-cards.service';

const owner = '64f000000000000000000001';
const cardId = '64f000000000000000000051';

describe('createDebitCardSchema e updateDebitCardSchema', () => {
  it('valida nome obrigatório, instituição e últimos 4 dígitos opcionais sem campos de crédito', () => {
    const parsed = createDebitCardSchema.parse({
      name: '  Nubank Débito  ',
      institution: '  Nubank  ',
      lastFourDigits: '1234',
      // Campos de crédito eventualmente enviados por erro não entram no contrato.
      limit: 5000,
      closingDay: 10,
    });

    expect(parsed).toEqual({
      name: 'Nubank Débito',
      institution: 'Nubank',
      lastFourDigits: '1234',
    });

    const minimal = createDebitCardSchema.parse({
      name: 'Conta Corrente',
      institution: '   ',
      lastFourDigits: '',
    });
    expect(minimal).toEqual({
      name: 'Conta Corrente',
      institution: null,
      lastFourDigits: null,
    });
  });

  it('rejeita nome vazio, instituição acima de 60 chars e lastFourDigits inválido', () => {
    expect(createDebitCardSchema.safeParse({ name: '   ' }).success).toBe(
      false,
    );
    expect(
      createDebitCardSchema.safeParse({
        name: 'Cartão',
        institution: 'a'.repeat(61),
      }).success,
    ).toBe(false);
    expect(
      createDebitCardSchema.safeParse({
        name: 'Cartão',
        lastFourDigits: '123',
      }).success,
    ).toBe(false);
    expect(
      createDebitCardSchema.safeParse({
        name: 'Cartão',
        lastFourDigits: '12ab',
      }).success,
    ).toBe(false);
    expect(
      updateDebitCardSchema.safeParse({ lastFourDigits: '12345' }).success,
    ).toBe(false);
  });
});

describe('DebitCardsService', () => {
  const encryption = {
    encrypt: (value: unknown) => JSON.stringify(value),
    decrypt: <T>(value: string): T => JSON.parse(value) as T,
  };
  const mapper = new DebitCardEncryptionMapper(encryption as never);

  it('criptografa dados sensíveis ao criar e preserva campos não alterados ao editar', async () => {
    const now = new Date('2026-10-01T12:00:00Z');
    const storedRow = {
      id: cardId,
      userId: owner,
      encryptedData: mapper.encryptTerms({
        name: 'Nubank Débito',
        institution: 'Nubank',
        lastFourDigits: '1234',
      }),
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    const repository = {
      create: jest.fn(async (_userId: string, encryptedData: string) => ({
        ...storedRow,
        encryptedData,
      })),
      findOwned: jest.fn(async () => storedRow),
      updateEncryptedData: jest.fn(
        async (_userId: string, _id: string, encryptedData: string) => ({
          ...storedRow,
          encryptedData,
        }),
      ),
      listByUser: jest.fn(async () => [storedRow]),
      archive: jest.fn(async () => ({ ...storedRow, archivedAt: now })),
    };

    const service = new DebitCardsService(repository as never, mapper);

    const created = await service.createDebitCard(owner, {
      name: 'Nubank Débito',
      institution: 'Nubank',
      lastFourDigits: '1234',
    });
    expect(created).toMatchObject({
      id: cardId,
      name: 'Nubank Débito',
      institution: 'Nubank',
      lastFourDigits: '1234',
      archived: false,
    });
    expect(repository.create).toHaveBeenCalledWith(
      owner,
      expect.stringContaining('Nubank Débito'),
    );

    // Atualização parcial altera só o nome sem apagar instituição nem últimos 4 dígitos.
    const updated = await service.updateDebitCard(owner, cardId, {
      name: 'Nu Conta',
    });
    expect(updated).toMatchObject({
      name: 'Nu Conta',
      institution: 'Nubank',
      lastFourDigits: '1234',
    });

    // Enviar null limpa explicitamente o campo opcional.
    const cleared = await service.updateDebitCard(owner, cardId, {
      lastFourDigits: null,
    });
    expect(cleared.lastFourDigits).toBeNull();
  });

  it('impede edição de cartão arquivado, arquiva de forma idempotente e valida resolveReference', async () => {
    const now = new Date('2026-10-01T12:00:00Z');
    const archivedRow = {
      id: cardId,
      userId: owner,
      encryptedData: mapper.encryptTerms({
        name: 'Itaú Débito',
        institution: 'Itaú',
        lastFourDigits: '9876',
      }),
      archivedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    const repository = {
      findOwned: jest.fn(async (userId: string) =>
        userId === owner ? archivedRow : null,
      ),
      archive: jest.fn(),
    };
    const service = new DebitCardsService(repository as never, mapper);

    await expect(
      service.updateDebitCard(owner, cardId, { name: 'Novo' }),
    ).rejects.toThrow(BadRequestException);

    await expect(service.removeDebitCard(owner, cardId)).resolves.toEqual({
      message: 'Cartão de débito já arquivado.',
    });
    expect(repository.archive).not.toHaveBeenCalled();

    // Cartão arquivado não pode receber novos vínculos, mas pode ser preservado em histórico.
    await expect(
      service.resolveReference(owner, cardId, false),
    ).rejects.toThrow(BadRequestException);
    await expect(service.resolveReference(owner, cardId, true)).resolves.toMatchObject({
      id: cardId,
      name: 'Itaú Débito',
      archived: true,
    });
    await expect(
      service.resolveReference('64f000000000000000000002', cardId, true),
    ).rejects.toThrow(NotFoundException);
  });
});
