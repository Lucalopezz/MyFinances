import { Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import {
  EmailMessage,
  EmailProvider,
  EmailSendResult,
} from './email-provider.interface';
import { EmailRuntimeConfig } from './email.config';

/**
 * Envia e-mails via SMTP (compatível com Gmail SMTP + Senha de App em produção
 * e com servidores locais como Mailpit/Mailhog para validação sem domínio próprio).
 */
export class SmtpEmailProvider implements EmailProvider {
  readonly name = 'smtp' as const;
  private readonly logger = new Logger(SmtpEmailProvider.name);
  private readonly transporter: nodemailer.Transporter;

  constructor(private readonly config: EmailRuntimeConfig) {
    // Autenticação só é enviada quando SMTP_USER estiver definido, permitindo
    // testar contra servidores locais de captura (ex.: Mailpit) sem credenciais.
    this.transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      ...(config.smtp.user
        ? {
            auth: {
              user: config.smtp.user,
              pass: config.smtp.pass ?? '',
            },
          }
        : {}),
      // Timeouts curtos impedem que uma falha de rede prenda a função serverless.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const info = await this.transporter.sendMail({
      from: this.config.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    // Nunca registramos destinatário ou corpo do e-mail nos logs.
    this.logger.debug('E-mail transacional entregue via SMTP.');
    return {
      provider: this.name,
      messageId: info.messageId,
    };
  }
}
