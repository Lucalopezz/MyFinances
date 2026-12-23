import { Controller, Header, Post, UseGuards } from '@nestjs/common';
import { CronSecretGuard } from 'src/common/guards/cron-secret.guard';
import { DailyEmailDigestService } from './services/daily-email-digest.service';

/**
 * Rota interna acionada pelo proxy de cron do frontend (via BACKEND_INTERNAL_URL).
 * Protegida exclusivamente por CRON_SECRET; nunca aceita JWT de usuário comum.
 */
@Controller('internal/jobs')
@UseGuards(CronSecretGuard)
export class InternalNotificationsController {
  constructor(
    private readonly dailyEmailDigest: DailyEmailDigestService,
  ) {}

  @Post('daily-email-digest')
  @Header('Cache-Control', 'no-store')
  runDailyEmailDigest() {
    return this.dailyEmailDigest.runDailyDigest();
  }
}
