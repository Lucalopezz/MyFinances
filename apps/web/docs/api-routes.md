# Rotas da API

Contrato HTTP consumido pelo frontend. Consulte o [índice da documentação](README.md) para os guias de domínio e o [changelog](../CHANGELOG.md) para o histórico de versões.

Base local: `http://localhost:3001`

Rotas protegidas exigem:

```http
Authorization: Bearer <accessToken>
```

Datas devem ser enviadas como string válida, preferencialmente `YYYY-MM-DD`.

O frontend usa as integrações documentadas por padrão, sem variáveis de
ativação. Publique a API e sincronize o schema antes do frontend.

---

## Health

`GET /health` é público e retorna `{ "status": "ok" }`, sem consultar dados do usuário.
O `BackendConnectionProvider`, montado no layout global, chama `/api/health`
ao abrir o site e a cada cinco minutos enquanto a aba está visível. Ao voltar
à aba ou recuperar a internet, verifica novamente se o último contato está
antigo. Chamadas simultâneas compartilham a mesma tentativa.

O handler Next usa `BACKEND_INTERNAL_URL` no deploy unificado e `BACKEND_URL`
no desenvolvimento local, sem cache, JWT ou conteúdo de
resposta no browser. Retorna `204` quando a API responde com sucesso e `503`
em falha HTTP, de rede ou timeout. O timeout é de 20 segundos; `maxDuration`
é de 30 segundos. O browser limita cada tentativa a 22 segundos e faz até
três tentativas, com pausas de dois e cinco segundos. Depois oferece tentativa
manual; a verificação periódica continua apenas com a aba visível.

A renderização pública continua disponível durante o aquecimento. Falhas
exibem um aviso de conexão e nunca alteram a sessão. Abas congeladas, navegador
fechado e dispositivos suspensos não garantem execução de pings. Esta solução
não garante disponibilidade quando o MongoDB ou o serviço Nest falham.

## Auth

### `POST /auth`

Faz login e retorna o token JWT. E-mail válido e senha de 8 a 128 caracteres.
`400` indica validação; `401` indica credenciais inválidas (sem distinguir conta
inexistente de senha incorreta); `5xx` recebe mensagem segura de indisponibilidade.

Entrada:

```json
{
  "email": "user@email.com",
  "password": "12345678"
}
```

Resposta:

```json
{
  "accessToken": "jwt.token.aqui"
}
```

---

## User

### `POST /user`

Cria um usuário. Nome de 3 a 50 caracteres, e-mail válido e senha de 8 a 128
caracteres. `400` retorna mensagens de validação em `message` (array); `409`
retorna `message: "E-mail já cadastrado"`; `5xx` recebe fallback público no front.
O formulário e a Server Action validam esses limites antes do POST.
Veja a [política de feedback](error-feedback.md).

Entrada:

```json
{
  "name": "Lucas Lopes",
  "email": "lucas@email.com",
  "password": "12345678"
}
```

Resposta:

```json
{
  "message": "Usuário criado com sucesso",
  "user": {
    "id": "64f000000000000000000001",
    "name": "Lucas Lopes",
    "email": "lucas@email.com",
    "createdAt": "2026-07-06T12:00:00.000Z"
  }
}
```

### `GET /user/get-one`

Protegida. Retorna o usuário autenticado, incluindo `emailNotificationsEnabled` (padrão `false`).

Entrada: não possui body.

Resposta:

```json
{
  "id": "64f000000000000000000001",
  "name": "Lucas Lopes",
  "email": "lucas@email.com",
  "emailNotificationsEnabled": false,
  "createdAt": "2026-07-06T12:00:00.000Z"
}
```

### `PATCH /user/update`

Protegida. Atualiza nome, senha e/ou a preferência `emailNotificationsEnabled` (booleano).

Entrada:

```json
{
  "name": "Lucas Atualizado",
  "password": "novaSenha123",
  "emailNotificationsEnabled": true
}
```

Resposta:

```json
{
  "message": "Usuário atualizado com sucesso",
  "user": {
    "id": "64f000000000000000000001",
    "name": "Lucas Atualizado",
    "email": "lucas@email.com",
    "emailNotificationsEnabled": true
  }
}
```

---

## Transactions

Todas as rotas de transações são protegidas.

Categorias de `INCOME`: `SALARY`, `FREELANCE`, `INVESTMENTS`, `GIFTS_RECEIVED`, `REFUNDS`, `OTHER_INCOME`.

Categorias de `EXPENSE`: `FOOD`, `TRANSPORT`, `ENTERTAINMENT`, `UTILITIES`, `HEALTH`, `EDUCATION`, `SHOPPING`, `SUBSCRIPTIONS`, `HOUSING`, `TRAVEL`, `PETS`, `TAXES`, `INSURANCE`, `PERSONAL_CARE`, `DEBT_PAYMENT`, `OTHER`.

### `POST /transactions`

Cria uma transação. Despesas (`type: "EXPENSE"`) aceitam opcionalmente `debitCardId` (cartão de débito ativo do usuário); receitas (`type: "INCOME"`) rejeitam `debitCardId`.

Entrada:

```json
{
  "type": "EXPENSE",
  "value": 120.5,
  "date": "2026-07-06",
  "category": "FOOD",
  "description": "Mercado",
  "debitCardId": "64f000000000000000000051"
}
```

Resposta:

```json
{
  "id": "64f000000000000000000010",
  "value": 120.5,
  "date": "2026-07-06T00:00:00.000Z",
  "category": "FOOD",
  "description": "Mercado",
  "type": "EXPENSE",
  "createdAt": "2026-07-06T12:00:00.000Z",
  "updatedAt": "2026-07-06T12:00:00.000Z",
  "userId": "64f000000000000000000001"
}
```

### `GET /transactions`

Lista as transações do usuário com paginação.

Query params opcionais:

- `page`: página solicitada (inteiro positivo; padrão: `1`).
- `limit`: quantidade de itens por página (inteiro positivo; padrão: `20`).

O endpoint legado permanece disponível. A tela de transações usa
`GET /transactions/search` com 50 itens por página, limitada ao mês selecionado,
e `GET /transactions/summary` para os totais completos dos mesmos filtros.
A exportação assíncrona continua independente da listagem e inclui todas as
transações do usuário quando nenhum filtro opcional é enviado.

Resposta:

```json
{
  "data": [
    {
      "id": "64f000000000000000000010",
      "value": 120.5,
      "date": "2026-07-06T00:00:00.000Z",
      "category": "FOOD",
      "description": "Mercado",
      "type": "EXPENSE",
      "createdAt": "2026-07-06T12:00:00.000Z",
      "updatedAt": "2026-07-06T12:00:00.000Z",
      "userId": "64f000000000000000000001"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 50,
    "total": 248,
    "totalPages": 5
  }
}
```

### `GET /transactions/search`

Busca todo o histórico do usuário em ordem decrescente de data e ID. Recebe
`cursor` opaco, `limit` (máximo `100`), `startDate`, `endDate`, `type`,
`category`, `debitCardId` e `search` opcionais. Datas seguem `YYYY-MM-DD` e são inclusivas.
Um cursor só pode ser reutilizado com os mesmos filtros e usuário.

```json
{
  "data": [{ "id": "64f000000000000000000010", "value": 120.5, "date": "2026-07-06T00:00:00.000Z", "category": "FOOD", "description": "Mercado", "type": "EXPENSE" }],
  "nextCursor": "cursor-opaco",
  "hasMore": true
}
```

Na última página, `nextCursor` é `null` e `hasMore` é `false`. Esta rota não
retorna total exato. `GET /transactions` mantém seu contrato paginado atual.

### `GET /transactions/summary`

Exige `startDate` e `endDate` válidos e inclusivos (`YYYY-MM-DD`). Aceita os mesmos
filtros opcionais `type`, `category`, `debitCardId` e `search` da busca. Retorna
`{ totalIncome, totalExpense, balance, count }` considerando todos os resultados,
independentemente da página da lista. O servidor percorre lotes de 100 registros
com os índices de usuário/data, soma em centavos e retorna apenas os totais.

### `GET /transactions/balance`

Protegida. Sem filtros. Retorna `{ totalIncome, totalExpense, balance, count }`
calculados em centavos sobre todo o histórico do usuário, inclusive transações
cadastradas com datas futuras. O saldo total na dashboard e na listagem mensal
consome esta rota e permanece independente do mês, da busca e da paginação.

Reservas da wishlist e previsões de receitas/despesas não alteram esse saldo.
Compras no cartão geram despesas no pagamento da fatura. O valor reflete os
lançamentos no aplicativo, sem sincronização bancária. Publique a API v2.2.2
antes do frontend.

### `GET /transactions/:id`

Busca uma transação pelo id.

Entrada: não possui body.

Resposta:

```json
{
  "id": "64f000000000000000000010",
  "value": 120.5,
  "date": "2026-07-06T00:00:00.000Z",
  "category": "FOOD",
  "description": "Mercado",
  "type": "EXPENSE",
  "createdAt": "2026-07-06T12:00:00.000Z",
  "updatedAt": "2026-07-06T12:00:00.000Z",
  "userId": "64f000000000000000000001"
}
```

### `PATCH /transactions/:id`

Atualiza uma transação. O campo `type` é obrigatório para validar a categoria correta.

Entrada:

```json
{
  "type": "EXPENSE",
  "value": 150,
  "date": "2026-07-06",
  "category": "FOOD",
  "description": "Mercado atualizado"
}
```

Resposta:

```json
{
  "id": "64f000000000000000000010",
  "value": 150,
  "date": "2026-07-06T00:00:00.000Z",
  "category": "FOOD",
  "description": "Mercado atualizado",
  "type": "EXPENSE",
  "createdAt": "2026-07-06T12:00:00.000Z",
  "updatedAt": "2026-07-06T12:10:00.000Z",
  "userId": "64f000000000000000000001"
}
```

### `DELETE /transactions/:id`

Remove uma transação.

Entrada: não possui body.

Resposta:

```json
{
  "message": "Deletado com sucesso!"
}
```

---

## Exports

Todas as rotas de exportação são protegidas. Na Vercel, o front usa
`GET /api/exports/transactions/direct?format=PDF|CSV|XLSX`, que lê o cookie
HTTP-only e chama `POST /exports/transactions/direct` na API privada. A API
gera e transmite o arquivo na mesma requisição, sem fila ou arquivo persistido.
As rotas assíncronas abaixo continuam válidas para o ambiente local.

### `POST /exports/transactions/direct`

Aceita os mesmos filtros e formatos do pedido assíncrono e responde `200 OK`
com `Content-Disposition: attachment` e o arquivo completo em stream.
Somente as transações do usuário autenticado entram no arquivo.

### `POST /exports/transactions`

Cria uma exportação assíncrona de transações e retorna `202 Accepted`.

Filtros opcionais no body:

```json
{
  "startDate": "2026-07-01",
  "endDate": "2026-07-31",
  "categoryId": "FOOD",
  "type": "EXPENSE",
  "format": "PDF"
}
```

Quando nenhum filtro é enviado, todas as transações do usuário são incluídas.
A opção `format` aceita `PDF`, `CSV` ou `XLSX` (padrão `PDF`). Solicitações antigas sem
`format` continuam gerando PDF.
A resposta deve identificar a exportação criada, por exemplo:

```json
{
  "id": "export-id",
  "status": "PENDING",
  "progress": 0,
  "format": "PDF"
}
```

### `GET /exports/status`

Consulta o status, o progresso e um eventual erro seguro da exportação mais
recente do usuário autenticado.

Resposta esperada:

```json
{
  "id": "export-id",
  "status": "PROCESSING",
  "progress": 50,
  "error": null,
  "format": "PDF"
}
```

Os status usados pelo front são `PENDING`, `PROCESSING`, `COMPLETED` e
`FAILED`.

### `GET /exports/:id/download`

Baixa o PDF, CSV ou XLSX da exportação quando o status for `COMPLETED`. O formato
persistido determina o `Content-Type` e o nome do arquivo. CSV usa UTF-8 com
BOM, cabeçalho `id,date,type,category,description,value`, datas ISO e valores
numéricos sem formatação local. O armazenamento de arquivos é local e efêmero;
um download pode deixar de funcionar após reinicialização ou deploy da API.

XLSX é uma planilha nativa com **Data, Descrição, Categoria, Tipo e Valor**. Datas e valores são células tipadas; categorias e tipos são exibidos em português. O arquivo contém cabeçalho fixo, filtros nas colunas e formatação monetária em reais. O `Content-Type` é `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` e o nome termina em `.xlsx`.

O seletor oferece **PDF para leitura e impressão**, **Abrir no Excel (.csv)** e **Excel nativo (.xlsx)**. Status e download preservam o formato da exportação ao recarregar a página. As três opções incluem todo o histórico; os filtros visuais da listagem não são enviados por essa tela.

---

## Wishlist — metas e compras

Todas as rotas exigem autenticação e isolam dados pelo usuário. Valores monetários usam BRL em duas casas decimais; datas de entrada usam `YYYY-MM-DD` em UTC. `targetDate` é opcional (`null`).

- `POST /wishlist`: `{ name, desiredValue, targetDate? }` cria meta ativa com reserva zero. `savedAmount` enviado pelo cliente é ignorado/rejeitado pela validação.
- `GET /wishlist`: lista metas ativas e concluídas, mais movimentos. `GET /wishlist/:id` retorna uma meta.
- `GET /wishlist/summary`: `{ financialBalance, totalReserved, freeBalance, insufficient }`. Saldo financeiro soma transações realizadas; saldo livre = financeiro − reservas ativas. `insufficient` sinaliza despesas posteriores que consumiram o saldo livre sem apagar reservas.
- `PATCH /wishlist/:id`: altera `name`, `desiredValue` e/ou `targetDate` de meta ativa. Não altera reservas.
- `POST /wishlist/:id/movements`: `{ kind: "DEPOSIT" | "WITHDRAWAL", value, date, note? }`. Aporte exige saldo livre suficiente entre todas as metas; retirada não pode exceder a reserva da meta. Não cria transação. Valor e observação são criptografados.
- `POST /wishlist/settle-migration`: marca a distribuição inicial como concluída após o usuário decidir seus aportes. Nenhum valor antigo é convertido automaticamente.
- `POST /wishlist/:id/complete`: `{ value, date, category, description }`. Cria uma única despesa, consome até o valor pago da reserva e libera a sobra em operação atômica. Retorna `{ item, transaction, coveredAmount, releasedAmount, uncoveredAmount, alreadyCompleted }`. Repetir a conclusão retorna a compra original. `value` pode superar a reserva.
- `DELETE /wishlist/:id`: exclui apenas meta ativa e libera sua reserva sem criar despesa. Compra concluída permanece no histórico.

Cada meta retornada inclui `reservedAmount`, `remainingAmount`, `progressPercent`, `monthlySuggestion`, `deadlineState`, `legacySavedAmount`, `reservationMigrationState`, `status`, `completedAt`, `purchaseTransactionId` e `movements`. Um movimento inclui `id`, `kind`, `value`, `date`, `note` e `createdAt`. `kind` também pode ser `CONSUMPTION` ou `RELEASE` na conclusão. O saldo reservado é a soma dos aportes menos retiradas, consumo e liberação. A sugestão usa os meses civis de UTC, incluindo o mês atual e o mês do prazo, com divisão arredondada para cima em centavos. Meta alcançada, sem prazo ou vencida não recebe sugestão.

Registros antigos preservam `savedAmount` como `legacySavedAmount` e começam com `reservationMigrationState: "PENDING"`; a reserva real inicia em zero. Novos registros começam em `SETTLED`. A mudança de schema exige sincronização do Prisma com MongoDB antes de ativar o frontend. Transações vinculadas a compras concluídas não podem ser editadas ou excluídas pelas rotas genéricas.

## Fixed Expenses

Todas as rotas de despesas fixas são protegidas.

Categorias aceitas: todas as categorias ativas de despesa do catálogo (`GET /categories`), incluindo personalizadas. Os códigos anteriores continuam válidos.

Recorrências aceitas: `MONTHLY`, `YEARLY`.

### `POST /fixed-expenses`

Cria uma despesa fixa.

Entrada:

```json
{
  "name": "Aluguel",
  "amount": 1800,
  "category": "HOUSING",
  "dueDate": "2026-08-10",
  "recurrence": "MONTHLY"
}
```

Resposta:

```json
{
  "id": "64f000000000000000000030",
  "name": "Aluguel",
  "amount": 1800,
  "category": "HOUSING",
  "dueDate": "2026-08-10T00:00:00.000Z",
  "isPaid": false,
  "paidAt": null,
  "paidTransactionId": null,
  "recurrence": "MONTHLY",
  "lastNotificationDueDate": null,
  "createdAt": "2026-07-06T12:00:00.000Z",
  "updatedAt": "2026-07-06T12:00:00.000Z",
  "userId": "64f000000000000000000001"
}
```

### `GET /fixed-expenses`

Lista as despesas fixas.

Entrada: não possui body.

Resposta:

```json
[
  {
    "id": "64f000000000000000000030",
    "name": "Aluguel",
    "amount": 1800,
    "category": "HOUSING",
    "dueDate": "2026-08-10T00:00:00.000Z",
    "isPaid": false,
    "paidAt": null,
    "paidTransactionId": null,
    "recurrence": "MONTHLY",
    "lastNotificationDueDate": null,
    "createdAt": "2026-07-06T12:00:00.000Z",
    "updatedAt": "2026-07-06T12:00:00.000Z",
    "userId": "64f000000000000000000001"
  }
]
```

### `GET /fixed-expenses/:id`

Busca uma despesa fixa.

Entrada: não possui body.

Resposta:

```json
{
  "id": "64f000000000000000000030",
  "name": "Aluguel",
  "amount": 1800,
  "category": "HOUSING",
  "dueDate": "2026-08-10T00:00:00.000Z",
  "isPaid": false,
  "paidAt": null,
  "paidTransactionId": null,
  "recurrence": "MONTHLY",
  "lastNotificationDueDate": null,
  "createdAt": "2026-07-06T12:00:00.000Z",
  "updatedAt": "2026-07-06T12:00:00.000Z",
  "userId": "64f000000000000000000001"
}
```

### `PATCH /fixed-expenses/:id`

Atualiza uma despesa fixa.

Entrada:

```json
{
  "name": "Aluguel reajustado",
  "amount": 1900,
  "category": "HOUSING",
  "dueDate": "2026-08-10",
  "recurrence": "MONTHLY"
}
```

Resposta:

```json
{
  "id": "64f000000000000000000030",
  "name": "Aluguel reajustado",
  "amount": 1900,
  "category": "HOUSING",
  "dueDate": "2026-08-10T00:00:00.000Z",
  "isPaid": false,
  "paidAt": null,
  "paidTransactionId": null,
  "recurrence": "MONTHLY",
  "lastNotificationDueDate": null,
  "createdAt": "2026-07-06T12:00:00.000Z",
  "updatedAt": "2026-07-06T12:10:00.000Z",
  "userId": "64f000000000000000000001"
}
```

### `PATCH /fixed-expenses/:id/payment`

Marca ou desmarca uma despesa fixa como paga.

Entrada:

```json
{
  "isPaid": true
}
```

Use `isPaid: false` para desmarcar o pagamento. Nesse caso, a API remove a transação criada automaticamente para essa despesa fixa.

Resposta:

```json
{
  "id": "64f000000000000000000030",
  "name": "Aluguel reajustado",
  "amount": 1900,
  "category": "HOUSING",
  "dueDate": "2026-08-10T00:00:00.000Z",
  "isPaid": true,
  "paidAt": "2026-07-06T12:15:00.000Z",
  "paidTransactionId": "64f000000000000000000010",
  "recurrence": "MONTHLY",
  "lastNotificationDueDate": null,
  "createdAt": "2026-07-06T12:00:00.000Z",
  "updatedAt": "2026-07-06T12:15:00.000Z",
  "userId": "64f000000000000000000001"
}
```

### `DELETE /fixed-expenses/:id`

Remove uma despesa fixa.

Entrada: não possui body.

Resposta:

```json
{
  "id": "64f000000000000000000030",
  "name": "Aluguel reajustado",
  "amount": 1900,
  "category": "HOUSING",
  "dueDate": "2026-08-10T00:00:00.000Z",
  "isPaid": true,
  "paidAt": "2026-07-06T12:15:00.000Z",
  "paidTransactionId": "64f000000000000000000010",
  "recurrence": "MONTHLY",
  "lastNotificationDueDate": null,
  "createdAt": "2026-07-06T12:00:00.000Z",
  "updatedAt": "2026-07-06T12:15:00.000Z",
  "userId": "64f000000000000000000001"
}
```

---

## Budgets

Todas as rotas de orçamento são protegidas e isoladas por usuário. `monthKey`
e o parâmetro `month` seguem `YYYY-MM`; `category` aceita apenas categorias de
despesa e `limitAmount` deve ser positivo.

- `GET /budgets?month=2026-07`: lista os orçamentos do mês.
- `POST /budgets`: cria com `{ "monthKey": "2026-07", "category": "FOOD", "limitAmount": 800 }`. A combinação usuário, mês e categoria é única; duplicação retorna `409`.
- `PATCH /budgets/:id`: altera mês, categoria e/ou limite.
- `DELETE /budgets/:id`: remove o orçamento.
- `GET /budgets/summary?month=2026-07`: retorna os orçamentos com gasto e saldo restantes, ou `[]` quando não há orçamentos.

Exemplo de item do resumo:

```json
{
  "id": "64f000000000000000000050",
  "userId": "64f000000000000000000001",
  "monthKey": "2026-07",
  "category": "FOOD",
  "limitAmount": 800,
  "spentAmount": 650,
  "remainingAmount": 150,
  "createdAt": "2026-07-01T00:00:00.000Z",
  "updatedAt": "2026-07-01T00:00:00.000Z"
}
```

---

## Notifications

Todas as rotas de notificações são protegidas.

Tipos aceitos: `ALERT`, `REMINDER`, `INFO`.

### `POST /notifications`

Cria uma notificação para o usuário autenticado. O `userId` enviado no body é sobrescrito pelo usuário do token.

Entrada:

```json
{
  "title": "Conta próxima do vencimento",
  "message": "A despesa Aluguel vence em breve.",
  "type": "REMINDER",
  "userId": "64f000000000000000000001"
}
```

Resposta:

```json
{
  "id": "64f000000000000000000040",
  "title": "Conta próxima do vencimento",
  "message": "A despesa Aluguel vence em breve.",
  "type": "REMINDER",
  "read": false,
  "createdAt": "2026-07-06T12:00:00.000Z",
  "userId": "64f000000000000000000001"
}
```

### `POST /notifications/sync`

Sincroniza despesas fixas do usuário autenticado durante a requisição, sem cron. Não recebe body; campos enviados como `userId`/`force` não controlam a operação. Retorna HTTP `201`:

```json
{
  "processed": true,
  "created": 1,
  "resolved": 0,
  "checkedAt": "2026-10-13T12:00:00.000Z"
}
```

Uma rodada recente retorna `processed: false`, contadores zero e o timestamp da última rodada. O intervalo é cinco minutos por usuário, ignorado na virada do dia de São Paulo; mutações de despesas forçam avaliação na API. `created`/`resolved` contam somente a rodada atual, não o total da lista.

Novos avisos vinculados a despesas incluem os campos opcionais `sourceExpenseId`, `dueDateKey` (`YYYY-MM-DD`), `event` (`UPCOMING` ou `OVERDUE`), `resolvedAt` e `resolution`. Avisos legados podem devolver esses campos como `null`. Resoluções: `PAID`, `EXPENSE_DELETED`, `DUE_DATE_CHANGED`, `SUPERSEDED`. Avisos resolvidos são marcados como lidos e continuam no histórico. A exclusão mantém o recibo de entrega e impede recriar o mesmo evento.

### `GET /notifications`

Atualiza recorrências e gera lembretes/alertas de atraso antes de listar as notificações do usuário, incluindo o histórico resolvido. A geração ocorre na própria requisição autenticada, sem cron, fila ou worker e sem exigir `POST /notifications/sync` prévio. Usa somente o usuário do token; parâmetros `userId` e `force` não alteram esse comportamento.

A mesma política do endpoint de sincronização limita as rodadas a cinco minutos por usuário, exceto na virada do dia financeiro. Recibos únicos impedem avisos duplicados em leituras concorrentes ou repetidas. A resposta usa `Cache-Control: private, no-store`. Falhas na geração retornam erro e não confirmam a rodada; a próxima consulta pode tentar novamente.

Entrada: não possui body.

Resposta:

```json
[
  {
    "id": "64f000000000000000000040",
    "title": "Conta próxima do vencimento",
    "message": "A despesa Aluguel vence em breve.",
    "type": "REMINDER",
    "read": false,
    "createdAt": "2026-07-06T12:00:00.000Z",
    "userId": "64f000000000000000000001"
  }
]
```

### `PATCH /notifications/mark-all-as-read`

Marca como lidas apenas as notificações não lidas do usuário autenticado.
Não recebe body. Retorna `{ "count": 3 }`; uma chamada repetida retorna
`{ "count": 0 }`.

### `PATCH /notifications/:id/mark-as-read`

Marca uma notificação como lida.

Entrada:

```json
{
  "read": true
}
```

Resposta:

```json
{
  "id": "64f000000000000000000040",
  "title": "Conta próxima do vencimento",
  "message": "A despesa Aluguel vence em breve.",
  "type": "REMINDER",
  "read": true,
  "createdAt": "2026-07-06T12:00:00.000Z",
  "userId": "64f000000000000000000001"
}
```

### `DELETE /notifications/:id`

Remove uma notificação.

Entrada: não possui body.

Resposta:

```json
{
  "id": "64f000000000000000000040",
  "title": "Conta próxima do vencimento",
  "message": "A despesa Aluguel vence em breve.",
  "type": "REMINDER",
  "read": true,
  "createdAt": "2026-07-06T12:00:00.000Z",
  "userId": "64f000000000000000000001"
}
```

### `GET|POST /api/cron/daily-email-digest` (proxy Next.js) → `POST /internal/jobs/daily-email-digest` (API)

Endpoint de agendamento protegido por `Authorization: Bearer <CRON_SECRET>` (comparado em tempo constante; não usa cookie de sessão nem JWT). O handler Next valida `CRON_SECRET` e encaminha a chamada para `POST ${getServerBackendUrl()}/internal/jobs/daily-email-digest` usando `BACKEND_INTERNAL_URL` na Vercel, com `Cache-Control: no-store`.

Acionado diariamente pelo workflow `.github/workflows/daily-email-digest.yml` (e manualmente via `workflow_dispatch`). Retorna `200` com o resumo numérico (`dayKey`, `provider`, `evaluated`, `sent`, `skippedNoAlerts`, `skippedAlreadySent`, `failed`), `401` sem credencial válida, `503` sem `CRON_SECRET` configurado e `502` em erro de comunicação com a API.

---

## Dashboard

Todas as rotas de dashboard são protegidas.

### `GET /dashboard?startDate=2026-07-01&endDate=2026-07-31`

Retorna o resumo financeiro do período.

Entrada via query params:

```json
{
  "startDate": "2026-07-01",
  "endDate": "2026-07-31"
}
```

Resposta:

```json
{
  "balance": 2500,
  "totalIncomes": 5000,
  "totalExpenses": 2500,
  "economyRate": 50,
  "highestSpendingCategory": {
    "category": "HOUSING",
    "total": 1800
  },
  "period": {
    "start": "2026-07-01T00:00:00.000Z",
    "end": "2026-07-31T00:00:00.000Z"
  }
}
```

### `GET /dashboard/forecast`

Projeta o fechamento do mês financeiro de São Paulo, usando a mesma agenda de `/calendar`. O saldo real é acumulado até hoje, sem repetir movimentos já incluídos no saldo-base. `pendingFixedExpenses` soma despesas fixas previstas e `pendingCardInvoices` soma faturas pendentes, inclusive vencidas. Cada evento aparece uma única vez nos totais e em `expenses`; compromissos pagos não são descontados novamente. A consulta não cria transações.

```json
{
  "month": "2026-07",
  "currentBalance": 2500,
  "pendingFixedExpenses": 800,
  "pendingCardInvoices": 0,
  "projectedBalance": 1700,
  "expenses": [{ "id": "64f000000000000000000030", "name": "Aluguel", "amount": 800, "dueDate": "2026-07-10T00:00:00.000Z" }]
}
```

### `GET /dashboard/monthly-comparison?startDate=2026-01-01&endDate=2026-07-31`

Retorna o comparativo mensal do período.

No comparativo semestral, o front consulta essa rota para os seis meses até o
mês atual. Também consulta `GET /dashboard` para os totais do semestre atual e
dos seis meses anteriores. Como a API ainda não possui uma rota de gastos por
categoria, o front pagina `GET /transactions` no servidor e agrega apenas as
transações `EXPENSE` pertencentes ao semestre atual.

Entrada via query params:

```json
{
  "startDate": "2026-01-01",
  "endDate": "2026-07-31"
}
```

Resposta:

```json
{
  "months": [
    {
      "month": "2026-07",
      "totalExpenses": 2500,
      "totalIncomes": 5000,
      "balance": 2500,
      "economyRate": 50,
      "percentageChange": 12.5
    }
  ],
  "bestMonth": {
    "month": "2026-07",
    "balance": 2500,
    "economyRate": 50
  },
  "worstMonth": {
    "month": "2026-06",
    "balance": 1000,
    "economyRate": 20
  }
}
```

## Categorias personalizadas e regras

Todas as rotas abaixo exigem Bearer JWT e usam exclusivamente o usuário autenticado.

| Método e rota | Entrada / resposta |
| --- | --- |
| `GET /categories` | Catálogo padrão + categorias do usuário, incluindo arquivadas. Array de `{ id, name, type, color, icon, archived, isDefault }`. |
| `POST /categories` | `{ name, type, color, icon }`; retorna a categoria criada. |
| `PATCH /categories/:id` | Campos opcionais `name`, `color`, `icon`, `archived`. Apenas categorias personalizadas do usuário. Tipo imutável; sem exclusão física. |
| `GET /category-rules` | Array de `{ id, type, contains, category, priority, enabled }`, ordenado por `priority` crescente e `id` crescente. |
| `POST /category-rules` | `{ type, contains, category, priority, enabled }`; retorna a regra criada. |
| `PATCH /category-rules/:id` | Atualização parcial dos mesmos campos, limitada ao proprietário. |
| `DELETE /category-rules/:id` | Remove apenas a regra do usuário. |
| `POST /category-rules/test` | Campos completos da regra + `description`; retorna `{ matches, category }`, sem salvar. O teste verifica o trecho independentemente de `enabled`; não compara com outras regras. |
| `POST /categories/resolve` | `{ type, description, category? }`; retorna `{ category, ruleId, source }`. `source` é `manual`, `rule` ou `null`. Sem correspondência, os três valores são `null`. Não cria transação. |

`name`: 1–60 caracteres após trim. `color`: hexadecimal `#RRGGBB`. `type`: `INCOME` ou `EXPENSE`. `icon`: `Briefcase`, `Car`, `CircleDollarSign`, `CircleHelp`, `CreditCard`, `Dog`, `Film`, `Gift`, `GraduationCap`, `HandCoins`, `Heart`, `Home`, `Landmark`, `Plane`, `Receipt`, `Scissors`, `Shield`, `ShoppingBag`, `TrendingUp`, `Utensils` ou `Tag`.

`contains`: 1–100 caracteres, não vazio após normalização. `priority`: inteiro de 0 a 9999 (menor primeiro). `enabled`: booleano. `description` nos endpoints de teste/resolução: até 2000 caracteres. Comparação literal por trecho, com normalização NFD, remoção de marcas de acento, trim e minúsculas em português. Não usa expressões regulares fornecidas pelo usuário.

Os códigos padrão (`FOOD`, `SALARY` etc.) permanecem válidos. Categorias personalizadas usam ObjectId hexadecimal de 24 caracteres como referência estável no campo `category`. Os DTOs validam o formato; os serviços validam existência, proprietário, tipo e estado. Categorias padrão são imutáveis. Renomear uma categoria mantém todas as referências; rótulos do histórico refletem o nome atual, sem recategorizar transações.

Arquivamento impede novos lançamentos, novas associações de orçamento/despesa fixa e novos pagamentos com essa categoria. Edições de transações e despesas fixas podem manter a mesma categoria arquivada; em orçamento, também é necessário manter o mês. Para pagar uma despesa fixa arquivada, selecione uma categoria ativa ou restaure a anterior. Busca, relatórios e leituras preservam categorias arquivadas. Regras com destinos arquivados são ignoradas; é possível desativá-las, mas ativação requer destino ativo.

Uma categoria explícita em `/categories/resolve` prevalece sobre todas as regras e também é validada. `POST /transactions` continua exigindo categoria explícita: o formulário oferece a sugestão com “Usar sugestão”. Nenhuma regra altera histórico ou edições automaticamente. O mesmo resolvedor é usado na prévia e na confirmação da importação de extratos.

Transações, busca por código/nome, despesas fixas, orçamentos, dashboard e comparativos aceitam as referências personalizadas. Exportações filtram pelo mesmo identificador em `categoryId`; PDF mostra o nome atual, CSV preserva a coluna `category` com código/ID estável e o cabeçalho existente.

Erros: `400` para categoria inexistente, de outro usuário, incompatível ou arquivada em novo uso; `404` para edição de categoria/regra não pertencente ao usuário; `401` sem autenticação. Respostas nunca incluem campos criptografados.


## Importação de extratos

Rotas implementadas, protegidas por Bearer e isoladas por usuário:

| Método e rota | Contrato |
| --- | --- |
| `POST /transaction-imports/preview` | Multipart: `file` (até 2 MiB) e `options` (JSON, até 8 KiB). Retorna `201` com `batchId`, `expiresAt`, `rows`. Não cria transações. |
| `GET /transaction-imports/:id` | Retorna `batchId`, `expiresAt`, `expired`, `rows`, `results`, `summary`. Permite recuperar um lote após falha. |
| `POST /transaction-imports/:id/confirm` | JSON `{ rows: [{ rowId, selected, category?, allowDuplicate? }] }`. Retorna resultados por linha, resumo e `recalculationPending`. Repetir lote/linha não duplica transações. |
| `DELETE /transaction-imports/:id` | Descarta a prévia sem apagar transações já importadas. |

Opções CSV de exemplo:

```json
{ "format": "CSV", "encoding": "utf-8", "source": "banco:conta", "csv": { "delimiter": ";", "dateFormat": "DD/MM/YYYY", "decimalSeparator": ",", "header": true, "columns": { "date": 0, "description": 1, "value": 2 } } }
```

Opções OFX: `{ "format": "OFX", "encoding": "utf-8", "source": "banco:conta" }`. `source` é um nome estável de origem (banco/conta), repetido nos próximos extratos da mesma conta. Codificações: `utf-8` (padrão) e `windows-1252`. OFX aceita um extrato XML/SGML bancário ou de cartão em BRL. Limite: 1.000 registros; até 100 colunas no CSV. Prévia disponível por 24h, com dados criptografados e descarte automático do payload expirado.

CSV aceita delimitador vírgula, ponto e vírgula ou tabulação; datas `YYYY-MM-DD`, `DD/MM/YYYY`, `MM/DD/YYYY`; decimal `,` ou `.`. Índices começam em zero. Em lugar de `value`, podem ser usadas `income` e `expense` (positivos, apenas um lado preenchido). Opcionais: `category` (código/ID), `externalId`, `type` (INCOME/EXPENSE, com `value`). Datas CSV não incluem horário. Aspas escapadas, acentos e campos multilinha são suportados.

Cada linha de prévia contém `rowId`, campos normalizados disponíveis (`date`, `description`, `value`, `type`, `externalId`), `category`, `categorySource`, `ruleId`, `errors`, `categoryError`, `duplicates` e `selected`. Categorias inválidas podem ser corrigidas; erros em data/valor/descrição exigem corrigir o arquivo. Categoria explícita prevalece sobre regras; sem correspondência usa `OTHER`/`OTHER_INCOME`. Duplicatas por origem/ID externo ou data/valor/tipo/descrição normalizada vêm desmarcadas. `duplicates` usa `{ kind: "FILE", rowId, reason }` ou `{ kind: "HISTORY", transactionId, reason }`, com motivo `EXTERNAL_ID`/`FINGERPRINT`.

Confirmação aceita até 1.000 decisões sem linhas repetidas. Dados financeiros não podem ser reescritos pelo navegador. Linhas omitidas são ignoradas; recibos já importados permanecem definitivos. Suspeitas exigem `allowDuplicate: true`. Para categoria em lote, envie a mesma referência nas decisões compatíveis. O servidor revalida antes de gravar.

Resultado: `results: [{ rowId, status, reason, transactionId }]`, `summary: { imported, ignored, rejected, pending }`, `recalculationPending`. Estados: `IMPORTED`, `IGNORED`, `REJECTED`, `PENDING`. Motivos: `NOT_SELECTED`, `DUPLICATE_REQUIRES_APPROVAL`, `INVALID_CATEGORY`, `INVALID_ROW`, `RETRY_REQUIRED`, `EXPIRED_OR_CANCELLED`, `NOT_PROCESSED`. Contagens são cumulativas do lote, não devem ser somadas a cada tentativa. Falhas parciais preservam linhas já importadas; repetir tenta pendências. `recalculationPending` é mantido por compatibilidade e retorna `false`; reservas não são recalculadas por importações.

Erros globais: `400` opções/layout/linhas inválidos; `401` sessão inválida; `404` lote inexistente ou alheio; `410` confirmação expirada/cancelada; `413` tamanho excedido. Depois da expiração, GET retorna `rows: []` e preserva recibos. Idempotência é por lote/linha; reenvio do arquivo cria outro lote com sugestões de duplicatas. Confirmações simultâneas de lotes distintos não têm restrição única global.


## Calendário financeiro e receitas recorrentes

Implementado: `GET /calendar?month=YYYY-MM`, `GET /calendar/incomes`, `POST /calendar/incomes`, `PATCH /calendar/incomes/:id` e `POST /calendar/incomes/:id/occurrences/:date/confirm`. Todas as rotas exigem autenticação e isolamento por usuário. Não é criado lançamento por cadastrar ou consultar uma previsão.

Consulte [contrato completo, exemplos de campos, datas, projeção e implantação](financial-calendar.md). A API retorna agenda mensal, pendências anteriores e linha diária com saldo-base acumulado, impacto das pendências e primeiro dia negativo. Confirmações criam uma única transação criptografada por competência.

O endpoint legado `/dashboard/forecast` é mantido; o novo dashboard do frontend usa `/calendar`. Transações vinculadas a recibos não podem ser editadas/excluídas pelas rotas genéricas; pagamento de despesa pode ser desmarcado pelo fluxo específico.

## Cartões de crédito

Todas as chamadas exigem Bearer JWT, enviado somente no servidor pelas actions em `src/actions/cards/cards.ts`.

| Método e rota | Entrada / resposta |
| --- | --- |
| `GET /cards` | Lista cartões com limite, compras e faturas. |
| `POST /cards` | `{ name, limit, closingDay, dueDay, annualFee }`; cadastra cartão. |
| `GET /cards/:id` | Detalha cartão, compras e faturas. |
| `DELETE /cards/:id` | Arquiva o cartão preservando compras, recibos e transações. Faturas pendentes continuam disponíveis para pagamento. Retorna `{ message }`. |
| `POST /cards/:id/purchases` | `{ description, amount, date, category, installments }`; registra compra sem criar transação realizada. |
| `POST /cards/:id/invoices/:cycle/pay` | `{ date }`; quita integralmente fatura fechada e cria transações de despesa. Repetir a chamada não duplica a quitação. |

`date` usa `YYYY-MM-DD` e `cycle` usa `YYYY-MM`. A categoria deve ser uma despesa ativa. O retorno do cartão inclui `used`, `available`, `purchases` e `invoices`; cada fatura traz `total`, `annualFee`, `paid`, `paymentDate`, `status` e `lines`. Compras comprometem o limite no ato; faturas pendentes entram na projeção do calendário e o pagamento entra nas transações realizadas. Regras e limites no [guia de cartões da API](../../api/docs/credit-cards.md).

### Limite de cartão por ciclo

`POST /cards/:id/purchases` valida o valor de cada parcela junto aos demais valores e à anuidade na mesma fatura. `used` corresponde à maior fatura pendente e `available` ao limite menos esse valor.

`DELETE /cards/:id` arquiva mesmo com pendências; `GET /cards` inclui cartões arquivados com `archived: true`. Faturas existentes continuam disponíveis para pagamento; novas compras são bloqueadas.

`POST /cards/:id/purchases/:purchaseId/refund` estorna integralmente e de forma idempotente. Cancela parcelas pendentes e gera receita pelo valor já pago; compras retornam `refundedAt`.

Despesas fixas aceitam `cardId: string | null` e `cardInstallments: number` (1–60). O valor informado é o total da contratação, e a recorrência é a frequência de renovação. Confirmar pagamento de uma despesa no cartão cria a compra parcelada e retorna `paidCardPurchaseId`, sem saída de saldo até pagar as faturas. Para desfazer a contratação, use o estorno na tela de cartões.

`GET /dashboard/forecast` compartilha a projeção de `/calendar`; retorna `pendingCardInvoices` separado de `pendingFixedExpenses` e `currentBalance` acumulado. Faturas pagas retornam `transactionIds`, usados para navegar aos lançamentos. Links `/cards?cardId=...` abrem o cartão da despesa fixa ou do evento no calendário.

`GET /exports/status` inclui `downloadName`; o download fornece nome com mês e data de geração em Brasília, por exemplo `transacoes-outubro-2026-gerado-em-13-10-2026.pdf`. O front preserva o `Content-Disposition` e deixa o navegador usar esse nome.

## Cartões de débito

Todas as chamadas exigem Bearer JWT e são executadas no servidor pelas actions em `src/actions/cards/debit-cards.ts`, sempre sem cache compartilhado. Os campos sensíveis (`name`, `institution` e `lastFourDigits`) são criptografados em `encryptedData` no MongoDB e isolados por usuário; nunca há limite, fechamento, vencimento, anuidade ou fatura.

| Método e rota | Entrada / resposta |
| --- | --- |
| `GET /debit-cards` | Lista cartões de débito do usuário (ativos e arquivados). Retorna `{ id, name, institution, lastFourDigits, archived, archivedAt, createdAt, updatedAt }`. |
| `POST /debit-cards` | `{ name, institution?, lastFourDigits? }`; cadastra cartão de débito (`name` 1–80 chars, `institution` até 60 chars, `lastFourDigits` 4 dígitos numéricos). |
| `PATCH /debit-cards/:id` | Atualiza parcialmente `name`, `institution` e `lastFourDigits` de um cartão ativo. |
| `DELETE /debit-cards/:id` | Arquiva o cartão (`archivedAt`), impedindo novos vínculos e preservando a identificação no histórico. Retorna `{ message }`. |

Despesas (`Transaction` com `type: "EXPENSE"`) e despesas fixas sem cartão de crédito aceitam `debitCardId: string | null`. Ao converter uma despesa para receita (`INCOME`), `debitCardId` é limpo automaticamente. Ao marcar uma despesa fixa como paga (manualmente ou em débito automático), o `debitCardId` é propagado para a `Transaction` e para o `CalendarReceipt`.

## Débito automático em despesas fixas

`POST /fixed-expenses` e `PATCH /fixed-expenses/:id` aceitam:

- `autoDebitEnabled: boolean` (padrão `false`)
- `autoDebitMethod: "AUTOMATIC_PIX" | "DEBIT" | "CREDIT" | null`
- `debitCardId: string | null` (opcional em pagamento direto ou modalidade `DEBIT`; incompatível com `cardId`)

Regras de validação e execução:

- `autoDebitEnabled: false` exige `autoDebitMethod: null`.
- `autoDebitEnabled: true` exige modalidade:
  - `AUTOMATIC_PIX`: rejeita `cardId` e `debitCardId`.
  - `DEBIT`: rejeita `cardId`; `debitCardId` é opcional.
  - `CREDIT`: exige `cardId` (cartão de crédito ativo); rejeita `debitCardId`; usa `cardInstallments` (1–60).
- Não é permitido alterar forma de pagamento, cartões ou débito automático enquanto o ciclo atual estiver pago (`isPaid: true`).
- Ao atingir `dueDate` (dia civil de São Paulo), `FixedExpenseAutoDebitService` efetiva o lançamento automaticamente de forma idempotente em leituras/sincronizações (`GET /fixed-expenses`, `GET /fixed-expenses/:id`, `GET /notifications`, `POST /notifications/sync`, `GET /calendar`, `GET /dashboard`), usando `dueDate` (12:00 UTC) como data do lançamento:
  - `AUTOMATIC_PIX` / `DEBIT`: cria `Transaction` (`EXPENSE`, criptografada) e `CalendarReceipt`.
  - `CREDIT`: cria `CardPurchase` + `CardInstallment` (saldo só muda ao pagar a fatura).
- Falhas esperadas (ex.: limite insuficiente ou cartão arquivado) ficam isoladas por despesa: mantêm `isPaid: false`, registram `lastAutoDebitFailedDueDate` e `lastAutoDebitFailureReason` (evitando retentativas em loop) e emitem notificação deduplicada `AUTO_DEBIT_FAILED` (`ALERT`).
- Desfazer o pagamento (`PATCH /fixed-expenses/:id/payment` com `isPaid: false`) ou estornar a compra (`POST /cards/:id/purchases/:purchaseId/refund`) grava `autoDebitSkippedDueDate`, evitando relançamento imediato no mesmo ciclo e retomando normalmente na renovação seguinte.
- Notificações de despesas em débito automático enviam lembrete prévio informativo (`UPCOMING`, tipo `INFO`), suprimem `OVERDUE` e registram `AUTO_DEBIT_SUCCEEDED` (`INFO`) ou `AUTO_DEBIT_FAILED` (`ALERT`) deduplicados em `NotificationDelivery`.
- Eventos de despesa fixa retornados por `GET /calendar` incluem `autoDebitEnabled` e `autoDebitMethod` quando configurados.
