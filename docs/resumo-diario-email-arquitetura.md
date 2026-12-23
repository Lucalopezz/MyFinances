# Arquitetura e guia de revisão: resumo diário discreto por e-mail

Este documento explica em detalhes como a funcionalidade da issue **#26** (sub-issue de **#25**) foi desenhada, por que cada decisão segue os padrões arquiteturais do MyFinances e onde encontrar cada regra no código (com referências exatas de arquivo e linha para facilitar a revisão).

---

## 1. Visão geral do problema e decisões de arquitetura

O MyFinances roda na **Vercel** (plano gratuito, funções serverless efêmeras) e guarda dados financeiros sensíveis dos usuários. Antes desta entrega, as notificações (`UPCOMING`, `OVERDUE`, `AUTO_DEBIT_SUCCEEDED`, `AUTO_DEBIT_FAILED`) só eram sincronizadas quando o usuário abria o aplicativo.

Para avisar o usuário por e-mail sem depender de servidor contínuo nem expor dados financeiros, a arquitetura adotou **6 invariantes fundamentais**:

1. **Opt-in explícito por usuário (`emailNotificationsEnabled = false` por padrão):** ninguém recebe e-mails sem ativar voluntariamente em `/config`.
2. **Privacidade por construção:** o gerador de e-mail recebe **exclusivamente contagens numéricas** (`DigestCounts`) e `appUrl`. Ele não recebe nomes de despesas, bancos, cartões, categorias nem valores monetários — tornando estruturalmente impossível vazar dados financeiros no e-mail.
3. **Provedor plugável via injeção de dependência (`EMAIL_PROVIDER`):**
   - `noop` (padrão seguro em dev, testes e Previews da Vercel);
   - `smtp` (via `nodemailer` — pronto para Gmail SMTP com Senha de app sem precisar de domínio próprio, ou Mailpit local);
   - `resend` (via `fetch` nativo — pronto para migrar para domínio próprio apenas trocando variáveis de ambiente).
4. **Agendamento externo seguro (Vercel-friendly):** o GitHub Actions dispara o endpoint 1x/dia às `11:00 UTC` (`08:00 BRT`) com `Authorization: Bearer <CRON_SECRET>`. O proxy Next.js (`/api/cron/daily-email-digest`) valida o segredo em tempo constante e encaminha para a API privada (`POST /internal/jobs/daily-email-digest`) via `BACKEND_INTERNAL_URL`.
5. **Idempotência estrita via banco de dados (`DailyEmailDigestDelivery`):** o índice único composto `@@unique([userId, dayKey])` (dia civil de `America/Sao_Paulo`) garante no máximo **1 e-mail por usuário por dia**, inclusive sob execuções simultâneas ou re-disparos manuais.
6. **Isolamento de falhas e zero PII nos logs:** um erro de rede/SMTP para um usuário grava o recibo como `FAILED` (permitindo nova tentativa no mesmo dia), incrementa `summary.failed` e segue processando os demais usuários sem nunca registrar e-mail ou valores nos logs.

---

## 2. Fluxo ponta a ponta

```mermaid
sequenceDiagram
    participant GH as GitHub Actions (08:00 BRT)
    participant Web as Next.js Route Handler (/api/cron/daily-email-digest)
    participant Guard as NestJS CronSecretGuard
    participant Job as DailyEmailDigestService
    participant Sync as NotificationSyncService
    participant Repo as DailyEmailDigestRepository (MongoDB)
    participant Mail as EmailProvider (noop / smtp / resend)

    GH->>Web: POST + Authorization: Bearer CRON_SECRET
    Web->>Web: timingSafeEqual(SHA-256)
    Web->>Guard: POST ${BACKEND_INTERNAL_URL}/internal/jobs/daily-email-digest
    Guard->>Guard: timingSafeEqual(SHA-256)
    Guard->>Job: runDailyDigest()

    loop Lotes paginados de usuários com emailNotificationsEnabled=true
        Job->>Sync: synchronize(user.id) (recorrências + débito auto + avisos)
        Job->>Job: summarizeDigestNotifications(notifications, today)
        alt Sem avisos relevantes hoje
            Job->>Job: skippedNoAlerts++ (não cria recibo nem envia)
        else Possui avisos relevantes
            Job->>Repo: claimDelivery(userId, dayKey) -> status PROCESSING
            alt Já estava SENT ou PROCESSING
                Job->>Job: skippedAlreadySent++
            else Reservado com sucesso (novo ou recuperado de FAILED)
                Job->>Job: buildDiscreteDigestEmail({ appUrl, counts })
                Job->>Mail: send({ to, subject, text, html })
                alt Sucesso
                    Job->>Repo: markSent(userId, dayKey, sentAt)
                else Falha transitória
                    Job->>Repo: markFailed(userId, dayKey)
                end
            end
        end
    end

    Job-->>Web: DailyEmailDigestRunSummary (JSON sem PII)
    Web-->>GH: HTTP 200 (Cache-Control: no-store)
```

---

## 3. Mapa camada por camada (com linhas exatas para revisão)

### 3.1 Banco de dados (Prisma + MongoDB)

- **Arquivo:** `apps/api/prisma/schema.prisma`
  - **Linhas 11–19:** campo `emailNotificationsEnabled Boolean @default(false)` no modelo `User`. O valor padrão `false` garante compatibilidade retroativa com contas antigas sem envio indesejado.
  - **Linhas 250–268:** enum `DailyEmailDigestStatus` (`PROCESSING`, `SENT`, `FAILED`) e modelo `DailyEmailDigestDelivery`.
  - **Linhas 266–267:** `@@unique([userId, dayKey])` garante unicidade atômica no MongoDB (mesma filosofia já usada em `NotificationDelivery` e `CalendarReceipt`), e `@@index([dayKey, status])` facilita auditoria operacional por dia.

> **Atenção no deploy:** o build na Vercel executa apenas `prisma generate` (não `prisma db push`). Antes de habilitar o cron em produção, é necessário rodar `npx prisma db push` com backup prévio para criar o índice único `DailyEmailDigestDelivery`.

---

### 3.2 Preferência de opt-in no módulo `users` (API)

Seguindo o padrão do backend (`DTO Zod strict` → `Service` → `Repository` com `select` explícito sem expor `password`):

- **Validação Zod:** `apps/api/src/modules/users/dto/update-user.dto.ts` (**linhas 17–24**)
  - Aceita `emailNotificationsEnabled?: boolean` com mensagem clara em português e mantém `.strict()` para rejeitar campos desconhecidos.
- **Serviço:** `apps/api/src/modules/users/users.service.ts` (**linhas 113–143**)
  - Na linha **133**, verifica `typeof updateUserDto?.emailNotificationsEnabled === 'boolean'` (e não apenas `if (updateUserDto.emailNotificationsEnabled)`) — detalhe fundamental porque desativar envia `false`, que é *falsy* em JavaScript.
- **Repositório:** `apps/api/src/modules/users/repositories/users.repository.ts` (**linhas 170–214**)
  - Inclui `emailNotificationsEnabled: true` no `select` de `create` (linha **177**), `findPublic` (linha **190**) e `updatePublic` (linha **211**), mantendo o hash de senha estritamente fora das respostas públicas.

---

### 3.3 Infraestrutura plugável de e-mail (`apps/api/src/infrastructure/email/`)

Isolada em `src/infrastructure/email/` (seguindo o mesmo padrão de `src/infrastructure/prisma/` e `src/infrastructure/encryption/`), para que o domínio nunca importe `nodemailer` nem `fetch` diretamente.

| Arquivo | Linhas | Responsabilidade e motivo |
| --- | --- | --- |
| `email-provider.interface.ts` | **1–26** | Define o token `Symbol('EMAIL_PROVIDER')` e a interface `EmailProvider`. O uso de `Symbol` desacopla o `DailyEmailDigestService` da implementação concreta e simplifica substituição em testes via `.overrideProvider(EMAIL_PROVIDER)`. |
| `email.config.ts` | **31–103** | Lê e valida `EMAIL_PROVIDER` (`noop` \| `smtp` \| `resend`), `EMAIL_FROM`, `APP_URL`, `SMTP_*` e `RESEND_API_KEY`. Em `noop`, usa fallbacks locais seguros (`no-reply@myfinances.local` e `FRONTEND_URL` ou `http://localhost:3000`). Quando `EMAIL_PROVIDER` é `smtp` ou `resend`, exige explicitamente `EMAIL_FROM`, `APP_URL` e a credencial do provedor (`SMTP_HOST` ou `RESEND_API_KEY`) em fail-fast (linhas **49–59** e **90–100**). Remove barras finais de `APP_URL` (linhas **62–66**) para evitar `//fixed-expenses`. |
| `noop-email.provider.ts` | **12–23** | Implementação padrão. Não abre socket externo e retorna `{ provider: 'noop', skipped: true }`. Evita envios acidentais em dev/CI/Previews. |
| `smtp-email.provider.ts` | **13–56** | Usa `nodemailer`. Só envia bloco `auth` quando `SMTP_USER` existe (linhas **25–32**) — isso permite usar tanto Gmail SMTP autenticado em produção quanto servidores locais sem autenticação (Mailpit/Mailhog) nos testes. Define timeouts curtos (`10s` conexão/saudação, `15s` socket, linhas **34–36**) para não prender função serverless. |
| `resend-email.provider.ts` | **15–54** | Chama `POST https://api.resend.com/emails` com `fetch` nativo do Node e `AbortSignal.timeout(15_000)` (linha **35**). Evita adicionar SDK extra enquanto o projeto ainda não possui domínio próprio. |
| `email.module.ts` | **12–30** | Factory NestJS que lê `resolveEmailConfig()` e registra o provedor ativo no container de DI. |

---

### 3.4 Proteção da rota interna (`CronSecretGuard`)

- **Arquivo:** `apps/api/src/common/guards/cron-secret.guard.ts`
  - **Linhas 15–22 (`constantTimeTokenEquals`):** faz hash SHA-256 de ambas as strings antes de chamar `crypto.timingSafeEqual`. Por que o SHA-256? Porque `timingSafeEqual` lança erro se os buffers tiverem tamanhos diferentes; o digest de 32 bytes normaliza o comprimento e impede vazamento por tempo de resposta ou tamanho do segredo.
  - **Linhas 28–50 (`CronSecretGuard.canActivate`):**
    - Sem `CRON_SECRET` no ambiente → `503 ServiceUnavailableException` (linhas **31–35**). O endpoint nunca fica aberto por descuido.
    - Sem header `Authorization: Bearer ...` ou segredo diferente → `401 UnauthorizedException` (linhas **38–47**). Nunca aceita JWT comum de usuário.

---

### 3.5 Domínio puro do resumo discreto (`daily-email-digest.ts`)

- **Arquivo:** `apps/api/src/modules/notifications/domain/daily-email-digest.ts`
  - **Linhas 28–80 (`summarizeDigestNotifications`):**
    - Ignora qualquer notificação já lida (`read === true`) ou já resolvida (`resolvedAt !== null`) — linha **42**.
    - Conta `UPCOMING`, `OVERDUE` e `AUTO_DEBIT_FAILED` enquanto estiverem abertas (linhas **44–60**).
    - **Regra importante em `AUTO_DEBIT_SUCCEEDED` (linhas 62–72):** confirmações de débito automático entram **apenas no dia em que ocorreram** (`dueDateKey === today || dayKey(createdAt) === today`). Sem isso, um usuário que não clicou no sininho receberia todo dia a mesma confirmação antiga.
    - Retorna `null` quando `counts.total === 0` (linha **80**), sinalizando ao serviço que nenhum e-mail deve ser disparado.
  - **Linhas 90–176 (`buildDiscreteDigestEmail`):**
    - Assinatura recebe apenas `{ appUrl, counts }` (linhas **90–93**): privacidade garantida por tipagem.
    - Gera versão `text` (texto puro, linhas **128–138**) e `html` responsivo inline (linhas **144–173**) com pluralização correta em português.
    - Links apontam para rotas privadas reais do app: `${baseUrl}/fixed-expenses` e `${baseUrl}/config` (linhas **95–96**) — pois não existe rota `/notifications` separada no frontend.

Trecho ilustrativo da assinatura que impõe a privacidade por construção:

```ts
export function buildDiscreteDigestEmail(params: {
  appUrl: string;
  counts: DigestCounts;
}): { subject: string; text: string; html: string }
```

---

### 3.6 Repositório idempotente e orquestrador do job (API)

- **Repositório:** `apps/api/src/modules/notifications/repositories/daily-email-digest.repository.ts`
  - **Linhas 19–30 (`findEligibleUsersBatch`):** paginação baseada em cursor (`orderBy: { id: 'asc' }`, `cursor`, `skip: 1`) buscando apenas `{ id, email }` de usuários com `emailNotificationsEnabled: true`. Evita carregar toda a base em memória.
  - **Linhas 39–77 (`claimDelivery`):** coração da idempotência concorrente:
    1. Tenta `create` com status `PROCESSING` (linhas **46–54**). Se dois workers rodarem no mesmo milissegundo, o índice único `(userId, dayKey)` no MongoDB aceita apenas o primeiro e rejeita o segundo com erro Prisma `P2002`.
    2. No `catch` de `P2002` (linhas **56–76**), executa `updateMany` condicional `where: { userId, dayKey, status: FAILED }` para `PROCESSING`.
       - Se o recibo estava `SENT` ou `PROCESSING`: `reclaimed.count === 0` → retorna `false` (bloqueia duplicidade).
       - Se estava `FAILED` (falha transitória anterior): apenas o primeiro concorrente consegue `reclaimed.count === 1` → retorna `true` e tenta reenviar!
  - **Linhas 79–96:** `markSent` (grava `SENT` + `sentAt`) e `markFailed` (libera para nova tentativa).

- **Serviço orquestrador:** `apps/api/src/modules/notifications/services/daily-email-digest.service.ts`
  - **Linhas 44–84 (`runDailyDigest`):** define `today = todayKey()` (fuso `America/Sao_Paulo`, igual ao restante do domínio financeiro), limita lotes (`DEFAULT_BATCH_SIZE = 25`, `DEFAULT_MAX_USERS = 200`) e devolve `DailyEmailDigestRunSummary` (apenas contadores operacionais, zero PII).
  - **Linhas 86–143 (`processSingleUser`):**
    1. Chama `this.notificationSync.synchronize(user.id)` (linha **97**) — essencial porque o usuário pode não ter aberto o site hoje; isso garante que despesas vencendo/vencidas e débitos automáticos do dia já tenham sido processados antes do resumo.
    2. Resume contagens (linha **102**); se `null`, incrementa `skippedNoAlerts` e **não** grava recibo (assim, se surgir uma despesa/alerta mais tarde no mesmo dia e o job rodar de novo, o usuário ainda poderá ser avisado).
    3. Reserva via `claimDelivery` (linhas **109–118**).
    4. Monta o e-mail discreto e chama `emailProvider.send` (linhas **120–126**).
    5. Em erro (`catch`, linhas **130–142**): reverte para `FAILED` somente se `claimed === true`, registra log estruturado sem e-mail nem valores, incrementa `summary.failed` e permite que o loop siga para os próximos usuários.

- **Controller interno e módulo:**
  - `apps/api/src/modules/notifications/internal-notifications.controller.ts` (**linhas 1–21**): expõe `POST /internal/jobs/daily-email-digest` com `@UseGuards(CronSecretGuard)` e `@Header('Cache-Control', 'no-store')`.
  - `apps/api/src/modules/notifications/notifications.module.ts` (**linhas 1–41**): importa `EmailModule` e registra `InternalNotificationsController`, `DailyEmailDigestRepository`, `DailyEmailDigestService` e `CronSecretGuard`.

---

### 3.7 Frontend Next.js (`apps/web`)

Seguindo exatamente o padrão de autenticação e tratamento de erros (`ActionResult` + `runServerAction`) do frontend:

1. **Modelo e validação:** `apps/web/src/models/user.model.ts` (**linhas 7 e 33**)
   - Adiciona `emailNotificationsEnabled?: boolean` em `User` e `updateUserSchema`.
2. **Server Action:** `apps/web/src/actions/user/update-user-action.ts` (**linhas 10–77**)
   - `updateEmailNotificationsAction(enabled)` (**linhas 55–77**) encapsula a chamada em `runServerAction`, envia `PATCH /user/update` pelo helper `updateUser` (que lê o cookie `mf_token` no servidor e nunca o expõe ao browser), revalida `revalidateTag("get-user")` + `revalidatePath("/config")` e retorna `ActionResult<boolean>` para preservar mensagens seguras da API mesmo em produção.
3. **UI em `/config`:**
   - `apps/web/src/components/config/update-user-form/email-notifications-card.tsx` (**linhas 1–114**):
     - Criado como card separado de `PreferencesCard` porque `PreferencesCard` guarda preferências locais em `localStorage` (tema/modo compacto), enquanto o resumo por e-mail é salvo no servidor.
     - Mostra para qual endereço (`userEmail`) o aviso será enviado, o aviso explícito de privacidade (linhas **93–101**) e o `Switch` acessível (`aria-label="Receber resumo diário por e-mail"`).
     - Em falha (**linhas 46–55**), reverte o switch para `previousValue` (nunca mente o estado salvo), exibe `toast.error` e renderiza `<p role="alert">` usando `resolveClientErrorMessage`.
   - `apps/web/src/components/config/update-user-form/index.tsx` (**linhas 24 e 110–113**): monta `<EmailNotificationsCard>` logo abaixo de `<AccountCard>`.
4. **Proxy de cron:** `apps/web/src/app/api/cron/daily-email-digest/route.ts` (**linhas 1–95**)
   - `dynamic = "force-dynamic"` e `maxDuration = 60` (linhas **6–7**).
   - O middleware (`apps/web/src/middleware.ts`, linha **60**) já exclui `/api/*`, então esta rota não redireciona para `/login`.
   - Valida `CRON_SECRET` via `constantTimeTokenEquals` (linhas **13–17** e **29–52**), encaminha `POST ${getServerBackendUrl()}/internal/jobs/daily-email-digest` com timeout de `50_000ms` (margem de 10s abaixo do `maxDuration`), devolve `Cache-Control: no-store` e converte erros do backend em `502` sem vazar detalhes internos (linhas **68–86**).
   - Exporta `GET` e `POST` (linhas **89–95**) para funcionar tanto com GitHub Actions (`POST`) quanto com Vercel Cron (`GET`).

---

### 3.8 Agendador no GitHub Actions

- **Arquivo:** `.github/workflows/daily-email-digest.yml` (**linhas 1–43**)
  - `schedule: cron: '0 11 * * *'` (**linhas 4–6**): executa todo dia às `08:00 BRT`.
  - `workflow_dispatch` (**linha 8**): permite disparar manualmente pela aba **Actions** para testar imediatamente após o deploy.
  - `concurrency` com `cancel-in-progress: false` (**linhas 13–15**): impede sobreposição se um disparo manual coincidir com o horário agendado.
  - Verifica se `secrets.CRON_SECRET` está preenchido antes de chamar `curl --fail-with-body` (**linhas 28–42**).

---

## 4. Cobertura de testes criada

| Camada | Arquivo de teste | O que valida |
| --- | --- | --- |
| API Unit | `apps/api/tests/unit/modules/users/users.service.spec.ts` | Validação Zod e persistência de `emailNotificationsEnabled` (`true` e `false`) sem vazar hash de senha. |
| API Unit | `apps/api/tests/unit/common/guards/cron-secret.guard.spec.ts` | Comparação em tempo constante, `503` sem `CRON_SECRET`, `401` em header ausente/inválido, `true` quando válido. |
| API Unit | `apps/api/tests/unit/infrastructure/email/email-providers.spec.ts` | `resolveEmailConfig` (defaults e validações), `NoopEmailProvider`, `SmtpEmailProvider` (com e sem `auth`), `ResendEmailProvider` (200 e erro HTTP). |
| API Unit | `apps/api/tests/unit/modules/notifications/domain/daily-email-digest.spec.ts` | Filtragem de lidas/resolvidas/antigas, contagem por evento, retorno `null` sem alertas, pluralização e ausência de valores/nomes no e-mail. |
| API Unit | `apps/api/tests/unit/modules/notifications/services/daily-email-digest.service.spec.ts` | Paginação por cursor, isolamento de erro por usuário, `skippedNoAlerts`, `skippedAlreadySent` e transição `FAILED`. |
| API Integração (MongoDB real) | `apps/api/tests/integration/modules/notifications/daily-email-digest.integration.spec.ts` | Opt-in vs opt-out, `NotificationSyncService` gerando aviso real, privacidade estrita no texto/HTML, deduplicação concorrente via `Promise.all` + índice único, recuperação após `FAILED`. |
| API E2E (HTTP real) | `apps/api/tests/e2e/daily-email-digest.e2e-spec.ts` | `GET /user/get-one` + `PATCH /user/update`, bloqueio 401 sem/com JWT ou segredo inválido em `POST /internal/jobs/daily-email-digest`, resposta 201 com `Cache-Control: no-store` e segunda chamada deduplicada. |
| Web Integração (Route Handler) | `apps/web/tests/integration/routes/daily-email-digest-cron.test.ts` | `503` sem `CRON_SECRET`, `401` sem/com Bearer inválido, encaminhamento `GET` e `POST` via backend interno, `502` seguro sem vazar stack trace. |
| Web Integração (UI `/config`) | `apps/web/tests/integration/components/email-notifications-config.test.tsx` | Exibição de privacidade + endereço, ativação via Server Action, rollback do switch + `role="alert"` em erro. |
| Web Integração (Server Action) | `apps/web/tests/integration/actions/financial-actions.test.ts` | Chamada autenticada `PATCH /user/update` e revalidação de `get-user` e `/config`. |
