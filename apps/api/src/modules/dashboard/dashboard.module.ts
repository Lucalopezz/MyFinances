import { DashboardMetrics } from './domain/dashboard-metrics';
import { CalendarModule } from '../calendar/calendar.module';
import { Module } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { DashboardController } from './dashboard.controller';
import { AuthModule } from '../auth/auth.module';
import { TransactionsModule } from '../transactions/transactions.module';
import { FixedExpenseAutoDebitModule } from '../fixed-expenses/fixed-expense-auto-debit.module';

@Module({
  controllers: [DashboardController],
  providers: [DashboardService, DashboardMetrics],
  imports: [
    AuthModule,
    TransactionsModule,
    CalendarModule,
    FixedExpenseAutoDebitModule,
  ],
})
export class DashboardModule {}
