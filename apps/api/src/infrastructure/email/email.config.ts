import { EmailProviderName } from './email-provider.interface';

export interface EmailRuntimeConfig {
  provider: EmailProviderName;
  from: string;
  appUrl: string;
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    user?: string;
    pass?: string;
  };
  resend: {
    apiKey: string;
  };
}

// Fallbacks usados exclusivamente no modo `noop` (desenvolvimento local e testes)
// para evitar exigir configuração de e-mail quando o envio externo está desligado.
const NOOP_DEFAULT_FROM = 'MyFinances <no-reply@myfinances.local>';
const NOOP_DEFAULT_APP_URL = 'http://localhost:3000';

/**
 * Lê e normaliza a configuração de e-mail a partir de variáveis de ambiente.
 * - O padrão seguro é `noop`, garantindo que dev, testes e Previews não enviem
 *   e-mails reais sem configuração explícita.
 * - Quando `EMAIL_PROVIDER` for `smtp` ou `resend`, `EMAIL_FROM` e `APP_URL`
 *   passam a ser obrigatórios para evitar remetentes locais ou URLs incorretas.
 */
export function resolveEmailConfig(
  env: NodeJS.ProcessEnv = process.env,
): EmailRuntimeConfig {
  const rawProvider = (env.EMAIL_PROVIDER ?? 'noop').trim().toLowerCase();
  if (
    rawProvider !== 'noop' &&
    rawProvider !== 'smtp' &&
    rawProvider !== 'resend'
  ) {
    throw new Error(
      `EMAIL_PROVIDER inválido ("${rawProvider}"). Use "noop", "smtp" ou "resend".`,
    );
  }

  const provider = rawProvider as EmailProviderName;
  const rawFrom = env.EMAIL_FROM?.trim();
  const rawAppUrl = env.APP_URL?.trim();

  if (provider !== 'noop' && !rawFrom) {
    throw new Error(
      `EMAIL_FROM é obrigatório quando EMAIL_PROVIDER=${provider}.`,
    );
  }

  if (provider !== 'noop' && !rawAppUrl) {
    throw new Error(
      `APP_URL é obrigatória quando EMAIL_PROVIDER=${provider}.`,
    );
  }

  const from = rawFrom || NOOP_DEFAULT_FROM;
  const appUrl = (
    rawAppUrl ||
    env.FRONTEND_URL?.trim() ||
    NOOP_DEFAULT_APP_URL
  ).replace(/\/+$/, '');

  const port = Number(env.SMTP_PORT || 465);
  const secure =
    env.SMTP_SECURE !== undefined
      ? env.SMTP_SECURE.trim().toLowerCase() === 'true'
      : port === 465;

  const config: EmailRuntimeConfig = {
    provider,
    from,
    appUrl,
    smtp: {
      host: env.SMTP_HOST?.trim() || '',
      port: Number.isFinite(port) && port > 0 ? port : 465,
      secure,
      user: env.SMTP_USER?.trim() || undefined,
      pass: env.SMTP_PASS?.trim() || undefined,
    },
    resend: {
      apiKey: env.RESEND_API_KEY?.trim() || '',
    },
  };

  if (provider === 'smtp' && !config.smtp.host) {
    throw new Error(
      'SMTP_HOST é obrigatório quando EMAIL_PROVIDER=smtp.',
    );
  }

  if (provider === 'resend' && !config.resend.apiKey) {
    throw new Error(
      'RESEND_API_KEY é obrigatória quando EMAIL_PROVIDER=resend.',
    );
  }

  return config;
}
