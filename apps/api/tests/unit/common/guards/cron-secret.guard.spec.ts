import {
  ExecutionContext,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  CronSecretGuard,
  constantTimeTokenEquals,
} from 'src/common/guards/cron-secret.guard';

function createHttpContext(authorization?: string): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({
        headers: authorization ? { authorization } : {},
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('CronSecretGuard', () => {
  const originalSecret = process.env.CRON_SECRET;

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalSecret;
    }
  });

  it('compara tokens em tempo constante inclusive quando os tamanhos diferem', () => {
    expect(constantTimeTokenEquals('segredo-123', 'segredo-123')).toBe(true);
    expect(constantTimeTokenEquals('segredo-123', 'segredo-124')).toBe(false);
    expect(constantTimeTokenEquals('curto', 'muito-mais-longo')).toBe(false);
  });

  it('retorna 503 quando CRON_SECRET não está configurado no ambiente', () => {
    delete process.env.CRON_SECRET;
    const guard = new CronSecretGuard();

    expect(() =>
      guard.canActivate(createHttpContext('Bearer qualquer-valor')),
    ).toThrow(ServiceUnavailableException);
  });

  it('rejeita com 401 quando falta Authorization Bearer ou o segredo está errado', () => {
    process.env.CRON_SECRET = 'segredo-super-forte';
    const guard = new CronSecretGuard();

    expect(() => guard.canActivate(createHttpContext())).toThrow(
      UnauthorizedException,
    );
    expect(() =>
      guard.canActivate(createHttpContext('Basic segredo-super-forte')),
    ).toThrow(UnauthorizedException);
    expect(() =>
      guard.canActivate(createHttpContext('Bearer segredo-incorreto')),
    ).toThrow(UnauthorizedException);
  });

  it('autoriza quando o Bearer token corresponde exatamente ao CRON_SECRET', () => {
    process.env.CRON_SECRET = 'segredo-super-forte';
    const guard = new CronSecretGuard();

    expect(
      guard.canActivate(createHttpContext('Bearer segredo-super-forte')),
    ).toBe(true);
  });
});
