import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/infrastructure/prisma/prisma.service';

/** Persistência de cartões de débito sempre isolada por userId autenticado. */
@Injectable()
export class DebitCardsRepository {
  constructor(private readonly prisma: PrismaService) {}

  listByUser(userId: string) {
    return this.prisma.debitCard.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  findOwned(userId: string, id: string) {
    return this.prisma.debitCard.findFirst({
      where: { id, userId },
    });
  }

  create(userId: string, encryptedData: string) {
    return this.prisma.debitCard.create({
      data: { userId, encryptedData },
    });
  }

  updateEncryptedData(userId: string, id: string, encryptedData: string) {
    return this.prisma.debitCard.update({
      where: { id, userId },
      data: { encryptedData },
    });
  }

  archive(userId: string, id: string, archivedAt: Date) {
    return this.prisma.debitCard.update({
      where: { id, userId },
      data: { archivedAt },
    });
  }
}
