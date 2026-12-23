import { Injectable, Logger } from '@nestjs/common';
import {
  EmailMessage,
  EmailProvider,
  EmailSendResult,
} from './email-provider.interface';

/**
 * Provedor padrão para desenvolvimento local e testes automatizados.
 * Não abre conexões externas nem registra endereço de e-mail ou conteúdo nos logs.
 */
@Injectable()
export class NoopEmailProvider implements EmailProvider {
  readonly name = 'noop' as const;
  private readonly logger = new Logger(NoopEmailProvider.name);

  async send(_message: EmailMessage): Promise<EmailSendResult> {
    this.logger.debug(
      'Envio de e-mail ignorado porque EMAIL_PROVIDER está configurado como noop.',
    );
    return { provider: this.name, skipped: true };
  }
}
