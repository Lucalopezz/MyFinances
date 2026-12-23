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

const DEFAULT_FROM = 'MyFinances <no-reply@myfinances.local>';
const DEFAULT_APP_URL = 'https://my-finances-front.vercel.app';

/**
 * Lê e normaliza a configuração de e-mail a partir de variáveis de ambiente.
 * O padrão seguro é 'noop', garantindo que ambientes locais e testes nunca
 * disparem e-mails reais sem configuração explícita.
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
  const from = env.EMAIL_FROM?.trim() || DEFAULT_FROM;
  const appUrl = (env.APP_URL?.trim() || DEFAULT_APP_URL).replace(/\/+$/, '');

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
