import { PrismaModule } from 'src/infrastructure/prisma/prisma.module';
import { EncryptionModule } from 'src/infrastructure/encryption/encryption.module';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CategoriesModule } from '../categories/categories.module';
import { CardsController } from './cards.controller';
import { DebitCardsController } from './debit-cards.controller';
import { CardsService } from './cards.service';
import { CardEncryptionMapper } from './mappers/card-encryption.mapper';
import { DebitCardEncryptionMapper } from './mappers/debit-card-encryption.mapper';
import { CardsRepository } from './repositories/cards.repository';
import { DebitCardsRepository } from './repositories/debit-cards.repository';
import { CardsCatalogService } from './services/cards-catalog.service';
import { CardPurchasesService } from './services/card-purchases.service';
import { CardInvoicesService } from './services/card-invoices.service';
import { DebitCardsService } from './services/debit-cards.service';

@Module({
  imports: [PrismaModule, EncryptionModule, AuthModule, CategoriesModule],
  controllers: [CardsController, DebitCardsController],
  providers: [
    CardsService,
    CardsRepository,
    CardEncryptionMapper,
    CardsCatalogService,
    CardPurchasesService,
    CardInvoicesService,
    DebitCardsService,
    DebitCardsRepository,
    DebitCardEncryptionMapper,
  ],
  exports: [CardsService, DebitCardsService],
})
export class CardsModule {}
