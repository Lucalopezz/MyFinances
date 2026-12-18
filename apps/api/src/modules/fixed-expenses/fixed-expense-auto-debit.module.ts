import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/infrastructure/prisma/prisma.module';
import { EncryptionModule } from 'src/infrastructure/encryption/encryption.module';
import { CategoriesModule } from '../categories/categories.module';
import { CardsModule } from '../cards/cards.module';
import { FixedExpenseRecurrenceModule } from './fixed-expense-recurrence.module';
import { FixedExpensePaymentsRepository } from './repositories/fixed-expense-payments.repository';
import { FixedExpensePaymentService } from './services/fixed-expense-payment.service';
import { FixedExpenseRawFieldsService } from './services/fixed-expense-raw-fields.service';
import { FixedExpenseAutoDebitService } from './services/fixed-expense-auto-debit.service';

/**
 * Isola o pagamento e o processamento de débitos automáticos sem depender de
 * NotificationsModule ou CalendarModule, permitindo que ambos acionem o débito
 * automático sob demanda sem dependência circular.
 */
@Module({
  imports: [
    PrismaModule,
    EncryptionModule,
    CategoriesModule,
    CardsModule,
    FixedExpenseRecurrenceModule,
  ],
  providers: [
    FixedExpensePaymentsRepository,
    FixedExpenseRawFieldsService,
    FixedExpensePaymentService,
    FixedExpenseAutoDebitService,
  ],
  exports: [
    FixedExpensePaymentsRepository,
    FixedExpenseRawFieldsService,
    FixedExpensePaymentService,
    FixedExpenseAutoDebitService,
  ],
})
export class FixedExpenseAutoDebitModule {}
