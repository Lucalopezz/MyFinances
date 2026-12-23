import { Injectable } from '@nestjs/common';
import { DailyEmailDigestStatus, Prisma } from '@prisma/client';
import { PrismaService } from 'src/infrastructure/prisma/prisma.service';

export interface EligibleDigestUser {
  id: string;
  email: string;
}

/**
 * Gerencia a paginação de usuários com opt-in e os recibos idempotentes de envio diário.
 * O índice único (userId, dayKey) garante no máximo um envio por pessoa por dia,
 * inclusive sob chamadas concorrentes.
 */
@Injectable()
export class DailyEmailDigestRepository {
  constructor(private readonly prisma: PrismaService) {}

  findEligibleUsersBatch(
    take: number,
    cursorId?: string,
  ): Promise<EligibleDigestUser[]> {
    return this.prisma.user.findMany({
      where: { emailNotificationsEnabled: true },
      select: { id: true, email: true },
      orderBy: { id: 'asc' },
      take,
      ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
    });
  }

  /**
   * Reserva atomicamente o envio do dia para o usuário antes de chamar o provedor externo.
   * - Novo (userId, dayKey): cria recibo em PROCESSING e retorna true.
   * - Já em SENT ou PROCESSING: retorna false (nunca envia duplicado).
   * - Em FAILED (falha transitória anterior): tenta recuperar atomicamente para PROCESSING.
   */
  async claimDelivery(
    userId: string,
    dayKey: string,
    notificationCount: number,
    provider: string,
  ): Promise<boolean> {
    try {
      await this.prisma.dailyEmailDigestDelivery.create({
        data: {
          userId,
          dayKey,
          status: DailyEmailDigestStatus.PROCESSING,
          notificationCount,
          provider,
        },
      });
      return true;
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== 'P2002'
      ) {
        throw error;
      }

      const reclaimed = await this.prisma.dailyEmailDigestDelivery.updateMany({
        where: {
          userId,
          dayKey,
          status: DailyEmailDigestStatus.FAILED,
        },
        data: {
          status: DailyEmailDigestStatus.PROCESSING,
          notificationCount,
          provider,
        },
      });
      return reclaimed.count > 0;
    }
  }

  markSent(userId: string, dayKey: string, sentAt: Date) {
    return this.prisma.dailyEmailDigestDelivery.update({
      where: { userId_dayKey: { userId, dayKey } },
      data: {
        status: DailyEmailDigestStatus.SENT,
        sentAt,
      },
    });
  }

  markFailed(userId: string, dayKey: string) {
    return this.prisma.dailyEmailDigestDelivery.update({
      where: { userId_dayKey: { userId, dayKey } },
      data: {
        status: DailyEmailDigestStatus.FAILED,
      },
    });
  }
}
