import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthTokenGuard } from 'src/common/guards/auth-token.guard';
import { User } from 'src/common/decorators/get-userId-from-token.decorator';
import { ZodValidationPipe } from 'src/common/pipes/zod-validation.pipe';
import {
  createDebitCardSchema,
  updateDebitCardSchema,
} from './dto/debit-cards.dto';
import { DebitCardsService } from './services/debit-cards.service';
import { NewDebitCard, UpdateDebitCard } from './types/debit-cards.types';

/** Endpoints dedicados ao cadastro simples de cartões de débito do usuário. */
@Controller('debit-cards')
@UseGuards(AuthTokenGuard)
export class DebitCardsController {
  constructor(private readonly service: DebitCardsService) {}

  @Get()
  list(@User('sub') userId: string) {
    return this.service.listDebitCards(userId);
  }

  @Post()
  create(
    @User('sub') userId: string,
    @Body(new ZodValidationPipe(createDebitCardSchema))
    input: NewDebitCard,
  ) {
    return this.service.createDebitCard(userId, input);
  }

  @Patch(':id')
  update(
    @User('sub') userId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateDebitCardSchema))
    input: UpdateDebitCard,
  ) {
    return this.service.updateDebitCard(userId, id, input);
  }

  @Delete(':id')
  remove(@User('sub') userId: string, @Param('id') id: string) {
    return this.service.removeDebitCard(userId, id);
  }
}
