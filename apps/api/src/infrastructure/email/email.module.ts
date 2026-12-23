import { Module } from '@nestjs/common';
import { EMAIL_PROVIDER, EmailProvider } from './email-provider.interface';
import { resolveEmailConfig } from './email.config';
import { NoopEmailProvider } from './noop-email.provider';
import { ResendEmailProvider } from './resend-email.provider';
import { SmtpEmailProvider } from './smtp-email.provider';

/**
 * Seleciona a implementação concreta de EmailProvider em tempo de inicialização
 * conforme EMAIL_PROVIDER (noop | smtp | resend), isolando a infraestrutura do domínio.
 */
@Module({
  providers: [
    {
      provide: EMAIL_PROVIDER,
      useFactory: (): EmailProvider => {
        const config = resolveEmailConfig();
        if (config.provider === 'smtp') {
          return new SmtpEmailProvider(config);
        }
        if (config.provider === 'resend') {
          return new ResendEmailProvider(config);
        }
        return new NoopEmailProvider();
      },
    },
  ],
  exports: [EMAIL_PROVIDER],
})
export class EmailModule {}
