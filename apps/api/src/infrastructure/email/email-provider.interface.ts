/**
 * Token de injeção para o provedor de envio de e-mail.
 * Mantém a regra de negócio (resumo diário) desacoplada do serviço concreto
 * (Noop, SMTP ou Resend), permitindo trocar de provedor apenas por variável de ambiente.
 */
export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');

export type EmailProviderName = 'noop' | 'smtp' | 'resend';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailSendResult {
  provider: EmailProviderName;
  messageId?: string;
  skipped?: boolean;
}

export interface EmailProvider {
  readonly name: EmailProviderName;
  send(message: EmailMessage): Promise<EmailSendResult>;
}
