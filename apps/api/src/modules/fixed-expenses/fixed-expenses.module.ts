import { PrismaModule } from 'src/infrastructure/prisma/prisma.module';
import { EncryptionModule } from 'src/infrastructure/encryption/encryption.module';
import { CardsModule } from '../cards/cards.module';
import { CategoriesModule } from '../categories/categories.module';
import { Module } from '@nestjs/common';
import { FixedExpensesService } from './fixed-expenses.service';
import { FixedExpensesController } from './fixed-expenses.controller';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { FixedExpenseErrorHandler } from './errors/fixed-expense-error.handler';
import { FixedExpenseRecurrenceModule } from './fixed-expense-recurrence.module';
import { FixedExpenseAutoDebitModule } from './fixed-expense-auto-debit.module';
import { FixedExpenseNotificationService } from './services/fixed-expense-notification.service';

@Module({
  controllers: [FixedExpensesController],
  providers: [
    FixedExpensesService,
    FixedExpenseNotificationService,
    FixedExpenseErrorHandler,
  ],
  exports: [
    FixedExpensesService,
    FixedExpenseRecurrenceModule,
    FixedExpenseAutoDebitModule,
    FixedExpenseNotificationService,
    FixedExpenseErrorHandler,
  ],
  imports: [
    PrismaModule,
    FixedExpenseRecurrenceModule,
    FixedExpenseAutoDebitModule,
    EncryptionModule,
    CategoriesModule,
    CardsModule,
    NotificationsModule,
    AuthModule,
  ],
})
export class FixedExpensesModule {}
