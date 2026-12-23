import { Logger } from '@nestjs/common';
import {
  EmailMessage,
  EmailProvider,
  EmailSendResult,
} from './email-provider.interface';
import { EmailRuntimeConfig } from './email.config';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

/**
 * Integração direta com a API REST do Resend via fetch nativo do Node.
 * Evita adicionar SDK extra e permite migrar para domínio próprio apenas
 * trocando EMAIL_PROVIDER=resend, RESEND_API_KEY e EMAIL_FROM.
 */
export class ResendEmailProvider implements EmailProvider {
  readonly name = 'resend' as const;
  private readonly logger = new Logger(ResendEmailProvider.name);

  constructor(private readonly config: EmailRuntimeConfig) {}

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.resend.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.config.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      this.logger.warn(
        `Falha ao enviar e-mail via Resend (status=${response.status}).`,
      );
      throw new Error(`Resend retornou HTTP ${response.status}.`);
    }

    const payload = (await response.json().catch(() => ({}))) as {
      id?: string;
    };
    return {
      provider: this.name,
      messageId: payload.id,
    };
  }
}
