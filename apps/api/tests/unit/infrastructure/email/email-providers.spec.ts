import * as nodemailer from 'nodemailer';
import { resolveEmailConfig } from 'src/infrastructure/email/email.config';
import { NoopEmailProvider } from 'src/infrastructure/email/noop-email.provider';
import { ResendEmailProvider } from 'src/infrastructure/email/resend-email.provider';
import { SmtpEmailProvider } from 'src/infrastructure/email/smtp-email.provider';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
}));

describe('Infraestrutura de e-mail', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    jest.clearAllMocks();
    global.fetch = originalFetch;
  });

  describe('resolveEmailConfig', () => {
    it('usa noop com fallbacks locais seguros quando EMAIL_PROVIDER não está definido', () => {
      const config = resolveEmailConfig({});

      expect(config.provider).toBe('noop');
      expect(config.from).toContain('no-reply@myfinances.local');
      expect(config.appUrl).toBe('http://localhost:3000');

      const withFrontendUrl = resolveEmailConfig({
        FRONTEND_URL: 'http://localhost:3005/',
      });
      expect(withFrontendUrl.appUrl).toBe('http://localhost:3005');
    });

    it('rejeita provedor desconhecido ou variáveis obrigatórias ausentes em provedores reais', () => {
      expect(() =>
        resolveEmailConfig({ EMAIL_PROVIDER: 'sendgrid' }),
      ).toThrow(/EMAIL_PROVIDER inválido/);

      expect(() =>
        resolveEmailConfig({
          EMAIL_PROVIDER: 'smtp',
          SMTP_HOST: 'smtp.example.test',
          APP_URL: 'https://app.example.test',
        }),
      ).toThrow(/EMAIL_FROM/);

      expect(() =>
        resolveEmailConfig({
          EMAIL_PROVIDER: 'smtp',
          SMTP_HOST: 'smtp.example.test',
          EMAIL_FROM: 'MyFinances <avisos@example.test>',
        }),
      ).toThrow(/APP_URL/);

      expect(() =>
        resolveEmailConfig({
          EMAIL_PROVIDER: 'smtp',
          EMAIL_FROM: 'MyFinances <avisos@example.test>',
          APP_URL: 'https://app.example.test',
        }),
      ).toThrow(/SMTP_HOST/);

      expect(() =>
        resolveEmailConfig({
          EMAIL_PROVIDER: 'resend',
          EMAIL_FROM: 'MyFinances <avisos@example.test>',
          APP_URL: 'https://app.example.test',
        }),
      ).toThrow(/RESEND_API_KEY/);
    });

    it('normaliza configurações de SMTP e remove barras finais de APP_URL', () => {
      const smtpPass = ['test', 'smtp', 'token'].join('-');
      const config = resolveEmailConfig({
        EMAIL_PROVIDER: 'smtp',
        EMAIL_FROM: 'MyFinances <avisos@example.test>',
        APP_URL: 'https://app.example.test///',
        SMTP_HOST: 'smtp.example.test',
        SMTP_PORT: '587',
        SMTP_SECURE: 'false',
        SMTP_USER: 'mailer@example.test',
        SMTP_PASS: smtpPass,
      });

      expect(config.provider).toBe('smtp');
      expect(config.appUrl).toBe('https://app.example.test');
      expect(config.smtp).toEqual({
        host: 'smtp.example.test',
        port: 587,
        secure: false,
        user: 'mailer@example.test',
        pass: smtpPass,
      });
    });
  });

  describe('NoopEmailProvider', () => {
    it('não dispara envio externo e sinaliza o envio como ignorado', async () => {
      const provider = new NoopEmailProvider();
      const result = await provider.send({
        to: 'usuario@exemplo.com',
        subject: 'Teste',
        text: 'Conteúdo',
        html: '<p>Conteúdo</p>',
      });

      expect(result).toEqual({ provider: 'noop', skipped: true });
    });
  });

  describe('SmtpEmailProvider', () => {
    it('configura transporter sem auth quando SMTP_USER está vazio (compatível com Mailpit local)', async () => {
      const sendMail = jest.fn().mockResolvedValue({ messageId: '<smtp-1>' });
      (nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail });

      const config = resolveEmailConfig({
        EMAIL_PROVIDER: 'smtp',
        EMAIL_FROM: 'MyFinances <avisos@local.test>',
        APP_URL: 'http://localhost:3000',
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: '1025',
        SMTP_SECURE: 'false',
      });

      const provider = new SmtpEmailProvider(config);
      const result = await provider.send({
        to: 'pessoa@exemplo.com',
        subject: 'Resumo diário',
        text: 'Texto discreto',
        html: '<p>Texto discreto</p>',
      });

      expect(nodemailer.createTransport).toHaveBeenCalledWith(
        expect.objectContaining({
          host: '127.0.0.1',
          port: 1025,
          secure: false,
        }),
      );
      const transportArg = (nodemailer.createTransport as jest.Mock).mock
        .calls[0][0];
      expect(transportArg.auth).toBeUndefined();
      expect(sendMail).toHaveBeenCalledWith({
        from: 'MyFinances <avisos@local.test>',
        to: 'pessoa@exemplo.com',
        subject: 'Resumo diário',
        text: 'Texto discreto',
        html: '<p>Texto discreto</p>',
      });
      expect(result).toEqual({ provider: 'smtp', messageId: '<smtp-1>' });
    });

    it('envia credenciais SMTP quando SMTP_USER e SMTP_PASS estão definidos', () => {
      (nodemailer.createTransport as jest.Mock).mockReturnValue({
        sendMail: jest.fn(),
      });

      const smtpPass = ['test', 'only', 'credential'].join('-');
      const config = resolveEmailConfig({
        EMAIL_PROVIDER: 'smtp',
        EMAIL_FROM: 'MyFinances <avisos@example.test>',
        APP_URL: 'https://app.example.test',
        SMTP_HOST: 'smtp.example.test',
        SMTP_PORT: '465',
        SMTP_USER: 'mailer@example.test',
        SMTP_PASS: smtpPass,
      });

      new SmtpEmailProvider(config);

      expect(nodemailer.createTransport).toHaveBeenCalledWith(
        expect.objectContaining({
          host: 'smtp.example.test',
          port: 465,
          secure: true,
          auth: {
            user: 'mailer@example.test',
            pass: smtpPass,
          },
        }),
      );
    });
  });

  describe('ResendEmailProvider', () => {
    it('envia payload JSON para a API REST do Resend e retorna o id', async () => {
      const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ id: 're_123456' }),
      });
      global.fetch = fetchMock as unknown as typeof fetch;

      const config = resolveEmailConfig({
        EMAIL_PROVIDER: 'resend',
        EMAIL_FROM: 'MyFinances <avisos@meudominio.com>',
        APP_URL: 'https://app.example.test',
        RESEND_API_KEY: 're_live_secret',
      });

      const provider = new ResendEmailProvider(config);
      const result = await provider.send({
        to: 'usuario@exemplo.com',
        subject: 'Assunto',
        text: 'Texto',
        html: '<p>Texto</p>',
      });

      expect(fetchMock).toHaveBeenCalledWith(
        'https://api.resend.com/emails',
        expect.objectContaining({
          method: 'POST',
          headers: {
            Authorization: 'Bearer re_live_secret',
            'Content-Type': 'application/json',
          },
        }),
      );
      expect(result).toEqual({ provider: 'resend', messageId: 're_123456' });
    });

    it('lança erro quando o Resend responde com status HTTP de erro', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 422,
      }) as unknown as typeof fetch;

      const config = resolveEmailConfig({
        EMAIL_PROVIDER: 'resend',
        EMAIL_FROM: 'MyFinances <avisos@meudominio.com>',
        APP_URL: 'https://app.example.test',
        RESEND_API_KEY: 're_invalid',
      });

      const provider = new ResendEmailProvider(config);
      await expect(
        provider.send({
          to: 'usuario@exemplo.com',
          subject: 'Assunto',
          text: 'Texto',
          html: '<p>Texto</p>',
        }),
      ).rejects.toThrow('Resend retornou HTTP 422.');
    });
  });
});
