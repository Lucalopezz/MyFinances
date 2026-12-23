import { dayKey } from 'src/common/date/civil-date';

export interface DigestNotificationSource {
  read: boolean;
  resolvedAt: Date | null;
  event:
    | 'UPCOMING'
    | 'OVERDUE'
    | 'AUTO_DEBIT_SUCCEEDED'
    | 'AUTO_DEBIT_FAILED'
    | null;
  dueDateKey: string | null;
  createdAt: Date;
}

export interface DigestCounts {
  upcoming: number;
  overdue: number;
  autoDebitSucceeded: number;
  autoDebitFailed: number;
  other: number;
  total: number;
}

/**
 * Agrupa apenas as contagens de avisos relevantes para o resumo diário.
 * Por design (privacidade por construção), não recebe nem retorna nomes de
 * despesas, valores monetários, cartões ou categorias.
 */
export function summarizeDigestNotifications(
  notifications: DigestNotificationSource[],
  today: string,
): DigestCounts | null {
  const counts: DigestCounts = {
    upcoming: 0,
    overdue: 0,
    autoDebitSucceeded: 0,
    autoDebitFailed: 0,
    other: 0,
    total: 0,
  };

  for (const notification of notifications) {
    // Avisos já lidos ou encerrados não entram no resumo diário.
    if (notification.read || notification.resolvedAt) continue;

    if (notification.event === 'UPCOMING') {
      counts.upcoming++;
      counts.total++;
      continue;
    }

    if (notification.event === 'OVERDUE') {
      counts.overdue++;
      counts.total++;
      continue;
    }

    if (notification.event === 'AUTO_DEBIT_FAILED') {
      counts.autoDebitFailed++;
      counts.total++;
      continue;
    }

    if (notification.event === 'AUTO_DEBIT_SUCCEEDED') {
      // Confirmações de débito automático só entram no resumo do próprio dia,
      // evitando repetir avisos antigos que o usuário não clicou no sininho.
      const happenedToday =
        notification.dueDateKey === today ||
        dayKey(notification.createdAt) === today;
      if (happenedToday) {
        counts.autoDebitSucceeded++;
        counts.total++;
      }
      continue;
    }

    if (dayKey(notification.createdAt) === today) {
      counts.other++;
      counts.total++;
    }
  }

  return counts.total > 0 ? counts : null;
}

function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

/**
 * Monta assunto, texto puro e HTML discreto a partir exclusivamente das contagens.
 * Nunca exibe valores em reais, nomes de despesas, bancos ou cartões.
 */
export function buildDiscreteDigestEmail(params: {
  appUrl: string;
  counts: DigestCounts;
}): { subject: string; text: string; html: string } {
  const baseUrl = params.appUrl.replace(/\/+$/, '');
  const expensesUrl = `${baseUrl}/fixed-expenses`;
  const configUrl = `${baseUrl}/config`;
  const { counts } = params;

  const lines: string[] = [];
  if (counts.upcoming > 0) {
    lines.push(
      `${plural(counts.upcoming, 'despesa fixa próxima do vencimento', 'despesas fixas próximas do vencimento')}`,
    );
  }
  if (counts.overdue > 0) {
    lines.push(
      `${plural(counts.overdue, 'despesa fixa vencida', 'despesas fixas vencidas')}`,
    );
  }
  if (counts.autoDebitSucceeded > 0) {
    lines.push(
      `${plural(counts.autoDebitSucceeded, 'débito automático efetuado hoje', 'débitos automáticos efetuados hoje')}`,
    );
  }
  if (counts.autoDebitFailed > 0) {
    lines.push(
      `${plural(counts.autoDebitFailed, 'falha no débito automático que precisa de atenção', 'falhas no débito automático que precisam de atenção')}`,
    );
  }
  if (counts.other > 0) {
    lines.push(
      `${plural(counts.other, 'outro aviso financeiro aberto', 'outros avisos financeiros abertos')}`,
    );
  }

  const subject = `MyFinances: você tem ${plural(counts.total, 'aviso financeiro', 'avisos financeiros')} hoje`;

  const text = [
    'Resumo diário do MyFinances',
    '',
    'Você possui avisos financeiros aguardando sua conferência:',
    ...lines.map((line) => `- ${line}`),
    '',
    'Por privacidade, este e-mail não exibe nomes de despesas nem valores.',
    `Conferir despesas fixas: ${expensesUrl}`,
    `Ver avisos abertos ou desativar este e-mail: ${configUrl}`,
  ].join('\n');

  const htmlItems = lines
    .map((line) => `<li style="margin:6px 0;">${line}</li>`)
    .join('');

  const html = `<!doctype html>
<html lang="pt-BR">
  <body style="font-family:Arial,Helvetica,sans-serif;background:#f8fafc;color:#0f172a;padding:24px;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px;">
      <h1 style="font-size:18px;margin:0 0 12px 0;">Resumo diário do MyFinances</h1>
      <p style="font-size:14px;line-height:1.5;margin:0 0 12px 0;">
        Você possui avisos financeiros aguardando sua conferência hoje:
      </p>
      <ul style="font-size:14px;line-height:1.5;padding-left:20px;margin:0 0 16px 0;">
        ${htmlItems}
      </ul>
      <p style="font-size:12px;color:#475569;margin:0 0 20px 0;">
        Por privacidade, este resumo não exibe nomes de despesas, cartões nem valores.
      </p>
      <p style="margin:0 0 16px 0;">
        <a href="${expensesUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;font-size:14px;font-weight:600;">
          Abrir MyFinances
        </a>
      </p>
      <p style="font-size:12px;color:#64748b;margin:0;">
        Para ver os avisos abertos ou desativar o resumo diário por e-mail, acesse
        <a href="${configUrl}" style="color:#2563eb;">Configurações</a>.
      </p>
    </div>
  </body>
</html>`;

  return { subject, text, html };
}
