import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';
import { Request } from 'express';

/**
 * Compara duas strings em tempo constante usando hash SHA-256 de tamanho fixo,
 * evitando vazamento por tamanho ou tempo de comparação da credencial de cron.
 */
export function constantTimeTokenEquals(
  provided: string,
  expected: string,
): boolean {
  const providedDigest = createHash('sha256').update(provided).digest();
  const expectedDigest = createHash('sha256').update(expected).digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}

/**
 * Protege rotas internas de agendamento com `Authorization: Bearer <CRON_SECRET>`.
 * Nunca aceita JWT de usuário comum nem executa quando CRON_SECRET estiver ausente.
 */
@Injectable()
export class CronSecretGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const expectedSecret = process.env.CRON_SECRET?.trim();
    if (!expectedSecret) {
      throw new ServiceUnavailableException(
        'Agendamento interno não configurado.',
      );
    }

    const request = context.switchToHttp().getRequest<Request>();
    const authorization = request.headers.authorization;
    if (!authorization || !authorization.startsWith('Bearer ')) {
      throw new UnauthorizedException('Credencial de agendamento inválida.');
    }

    const token = authorization.slice('Bearer '.length).trim();
    if (!token || !constantTimeTokenEquals(token, expectedSecret)) {
      throw new UnauthorizedException('Credencial de agendamento inválida.');
    }

    return true;
  }
}
