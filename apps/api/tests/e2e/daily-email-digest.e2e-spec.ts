import { nextDay, todayKey } from 'src/common/date/civil-date';
import { createTestApp, TestApp, TestUser } from '../support/test-app';

/**
 * E2E HTTP do fluxo de resumo diário por e-mail:
 * valida preferência de opt-in no perfil do usuário e proteção do endpoint interno de cron.
 */
describe('Resumo diário discreto por e-mail pela API', () => {
  const originalCronSecret = process.env.CRON_SECRET;
  let context: TestApp;
  let user: TestUser;

  beforeAll(async () => {
    process.env.CRON_SECRET = 'e2e-cron-secret-value';
    context = await createTestApp();
  });

  beforeEach(async () => {
    user = await context.register();
  });

  afterAll(async () => {
    await context?.close();
    if (originalCronSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalCronSecret;
    }
  });

  it('inicia com emailNotificationsEnabled=false e permite alternar via PATCH /user/update', async () => {
    const initial = await context
      .http()
      .get('/user/get-one')
      .auth(user.token, { type: 'bearer' })
      .expect(200);

    expect(initial.body.emailNotificationsEnabled).toBe(false);

    const enabled = await context
      .http()
      .patch('/user/update')
      .auth(user.token, { type: 'bearer' })
      .send({ emailNotificationsEnabled: true })
      .expect(200);

    expect(enabled.body.user.emailNotificationsEnabled).toBe(true);

    const reloaded = await context
      .http()
      .get('/user/get-one')
      .auth(user.token, { type: 'bearer' })
      .expect(200);

    expect(reloaded.body.emailNotificationsEnabled).toBe(true);
  });

  it('protege POST /internal/jobs/daily-email-digest com CRON_SECRET e executa com deduplicação', async () => {
    // Sem header nem com JWT comum de usuário o endpoint interno pode ser executado.
    await context.http().post('/internal/jobs/daily-email-digest').expect(401);
    await context
      .http()
      .post('/internal/jobs/daily-email-digest')
      .auth(user.token, { type: 'bearer' })
      .expect(401);
    await context
      .http()
      .post('/internal/jobs/daily-email-digest')
      .auth('segredo-errado', { type: 'bearer' })
      .expect(401);

    await context
      .http()
      .patch('/user/update')
      .auth(user.token, { type: 'bearer' })
      .send({ emailNotificationsEnabled: true })
      .expect(200);

    const tomorrow = nextDay(todayKey());
    await context
      .http()
      .post('/fixed-expenses')
      .auth(user.token, { type: 'bearer' })
      .send({
        name: 'Energia Elétrica',
        amount: 250,
        category: 'UTILITIES',
        dueDate: tomorrow,
        recurrence: 'MONTHLY',
      })
      .expect(201);

    const firstRun = await context
      .http()
      .post('/internal/jobs/daily-email-digest')
      .auth('e2e-cron-secret-value', { type: 'bearer' })
      .expect(201);

    expect(firstRun.headers['cache-control']).toBe('no-store');
    expect(firstRun.body).toMatchObject({
      dayKey: todayKey(),
      provider: 'noop',
      sent: 1,
      failed: 0,
    });

    // Segunda execução no mesmo dia não reenvia para o mesmo usuário.
    const secondRun = await context
      .http()
      .post('/internal/jobs/daily-email-digest')
      .auth('e2e-cron-secret-value', { type: 'bearer' })
      .expect(201);

    expect(secondRun.body.sent).toBe(0);
    expect(secondRun.body.skippedAlreadySent).toBeGreaterThanOrEqual(1);
  });
});
