import { Inject, Injectable, Logger } from '@nestjs/common';
import { todayKey } from 'src/common/date/civil-date';
import {
  EMAIL_PROVIDER,
  EmailProvider,
} from 'src/infrastructure/email/email-provider.interface';
import { resolveEmailConfig } from 'src/infrastructure/email/email.config';
import {
  buildDiscreteDigestEmail,
  summarizeDigestNotifications,
} from '../domain/daily-email-digest';
import { DailyEmailDigestRepository } from '../repositories/daily-email-digest.repository';
import { NotificationsRepository } from '../repositories/notifications.repository';
import { NotificationSyncService } from './notification-sync.service';

export interface DailyEmailDigestRunSummary {
  dayKey: string;
  provider: string;
  evaluated: number;
  sent: number;
  skippedNoAlerts: number;
  skippedAlreadySent: number;
  failed: number;
}

const DEFAULT_BATCH_SIZE = 25;
const DEFAULT_MAX_USERS = 200;

/**
 * Orquestra o resumo diário discreto por e-mail para todos os usuários com opt-in.
 * Para cada usuário, sincroniza recorrências, débitos automáticos e notificações,
 * consolida apenas contagens de avisos e garante idempotência via DailyEmailDigestDelivery.
 */
@Injectable()
export class DailyEmailDigestService {
  private readonly logger = new Logger(DailyEmailDigestService.name);

  constructor(
    private readonly digestRepository: DailyEmailDigestRepository,
    private readonly notificationsRepository: NotificationsRepository,
    private readonly notificationSync: NotificationSyncService,
    @Inject(EMAIL_PROVIDER) private readonly emailProvider: EmailProvider,
  ) {}

  async runDailyDigest(
    options: { batchSize?: number; maxUsers?: number } = {},
  ): Promise<DailyEmailDigestRunSummary> {
    const today = todayKey();
    const batchSize = Math.max(1, options.batchSize ?? DEFAULT_BATCH_SIZE);
    const maxUsers = Math.max(1, options.maxUsers ?? DEFAULT_MAX_USERS);
    const { appUrl } = resolveEmailConfig();

    const summary: DailyEmailDigestRunSummary = {
      dayKey: today,
      provider: this.emailProvider.name,
      evaluated: 0,
      sent: 0,
      skippedNoAlerts: 0,
      skippedAlreadySent: 0,
      failed: 0,
    };

    let cursorId: string | undefined;

    while (summary.evaluated < maxUsers) {
      const remaining = maxUsers - summary.evaluated;
      const take = Math.min(batchSize, remaining);
      const users = await this.digestRepository.findEligibleUsersBatch(
        take,
        cursorId,
      );
      if (users.length === 0) break;

      for (const user of users) {
        summary.evaluated++;
        await this.processSingleUser(user, today, appUrl, summary);
      }

      cursorId = users[users.length - 1].id;
      if (users.length < take) break;
    }

    return summary;
  }

  private async processSingleUser(
    user: { id: string; email: string },
    today: string,
    appUrl: string,
    summary: DailyEmailDigestRunSummary,
  ) {
    let claimed = false;

    try {
      // Sincroniza recorrências, débitos automáticos vencidos e avisos do dia
      // mesmo quando o usuário não abriu o aplicativo recentemente.
      await this.notificationSync.synchronize(user.id);

      const notifications = await this.notificationsRepository.findByUser(
        user.id,
      );
      const counts = summarizeDigestNotifications(notifications, today);

      if (!counts) {
        summary.skippedNoAlerts++;
        return;
      }

      claimed = await this.digestRepository.claimDelivery(
        user.id,
        today,
        counts.total,
        this.emailProvider.name,
      );
      if (!claimed) {
        summary.skippedAlreadySent++;
        return;
      }

      const email = buildDiscreteDigestEmail({ appUrl, counts });
      await this.emailProvider.send({
        to: user.email,
        subject: email.subject,
        text: email.text,
        html: email.html,
      });

      await this.digestRepository.markSent(user.id, today, new Date());
      summary.sent++;
    } catch (error) {
      if (claimed) {
        // Libera o recibo como FAILED para permitir nova tentativa no mesmo dia.
        await this.digestRepository
          .markFailed(user.id, today)
          .catch(() => undefined);
      }
      // Registra apenas metadados técnicos (ex.: EAUTH/535/ETIMEDOUT), nunca e-mail nem mensagem bruta.
      const diagnostic = extractSafeErrorDiagnostic(error);
      this.logger.warn(
        `Falha ao processar resumo diário por e-mail (dayKey=${today}, provider=${this.emailProvider.name}, ${diagnostic}).`,
      );
      summary.failed++;
    }
  }
}

function extractSafeErrorDiagnostic(error: unknown): string {
  if (!error || typeof error !== 'object') return 'diagnostic=unknown';
  const record = error as {
    name?: unknown;
    code?: unknown;
    responseCode?: unknown;
    command?: unknown;
  };
  const parts: string[] = [];
  if (typeof record.name === 'string' && record.name) {
    parts.push(`name=${record.name}`);
  }
  if (typeof record.code === 'string' && record.code) {
    parts.push(`code=${record.code}`);
  }
  if (
    typeof record.responseCode === 'number' ||
    typeof record.responseCode === 'string'
  ) {
    parts.push(`responseCode=${record.responseCode}`);
  }
  if (typeof record.command === 'string' && record.command) {
    parts.push(`command=${record.command}`);
  }
  return parts.length > 0 ? parts.join(' ') : 'diagnostic=unknown';
}
