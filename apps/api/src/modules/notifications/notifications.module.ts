import { PrismaModule } from 'src/infrastructure/prisma/prisma.module';
import { EmailModule } from 'src/infrastructure/email/email.module';
import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { InternalNotificationsController } from './internal-notifications.controller';
import { AuthModule } from '../auth/auth.module';
import { FixedExpenseRecurrenceModule } from '../fixed-expenses/fixed-expense-recurrence.module';
import { FixedExpenseAutoDebitModule } from '../fixed-expenses/fixed-expense-auto-debit.module';
import { NotificationsRepository } from './repositories/notifications.repository';
import { NotificationSyncRepository } from './repositories/notification-sync.repository';
import { NotificationSyncService } from './services/notification-sync.service';
import { DailyEmailDigestRepository } from './repositories/daily-email-digest.repository';
import { DailyEmailDigestService } from './services/daily-email-digest.service';
import { CronSecretGuard } from 'src/common/guards/cron-secret.guard';

@Module({
  controllers: [NotificationsController, InternalNotificationsController],
  providers: [
    NotificationsService,
    NotificationsRepository,
    NotificationSyncRepository,
    NotificationSyncService,
    DailyEmailDigestRepository,
    DailyEmailDigestService,
    CronSecretGuard,
  ],
  exports: [
    NotificationsService,
    NotificationSyncService,
    DailyEmailDigestService,
  ],
  imports: [
    PrismaModule,
    EmailModule,
    AuthModule,
    FixedExpenseRecurrenceModule,
    FixedExpenseAutoDebitModule,
  ],
})
export class NotificationsModule {}
