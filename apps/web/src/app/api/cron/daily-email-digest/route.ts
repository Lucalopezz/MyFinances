import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

import { getServerBackendUrl } from "@/lib/backend";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Compara o segredo recebido com CRON_SECRET em tempo constante usando SHA-256
 * de tamanho fixo, evitando vazamento por tamanho ou tempo de comparação.
 */
function constantTimeTokenEquals(provided: string, expected: string): boolean {
  const providedDigest = createHash("sha256").update(provided).digest();
  const expectedDigest = createHash("sha256").update(expected).digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}

/**
 * Proxy interno de agendamento para o resumo diário discreto por e-mail.
 *
 * Por que o GitHub Actions chama esta rota no Next.js em vez da API direto:
 * - A URL pública do app na Vercel já está estável, enquanto a API pode rodar
 *   via binding interno (`BACKEND_INTERNAL_URL`) sem expor credenciais no cliente.
 * - Aceita GET e POST para compatibilidade tanto com Vercel Cron quanto com
 *   agendadores externos (ex.: GitHub Actions).
 */
async function handleCronRequest(request: Request) {
  const expectedSecret = process.env.CRON_SECRET?.trim();
  if (!expectedSecret) {
    return NextResponse.json(
      { error: "Agendamento interno não configurado." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const authorization = request.headers.get("authorization");
  if (!authorization || !authorization.startsWith("Bearer ")) {
    return NextResponse.json(
      { error: "Não autorizado." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const providedToken = authorization.slice("Bearer ".length).trim();
  if (!providedToken || !constantTimeTokenEquals(providedToken, expectedSecret)) {
    return NextResponse.json(
      { error: "Não autorizado." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const backendUrl = getServerBackendUrl();
    const response = await fetch(
      `${backendUrl}/internal/jobs/daily-email-digest`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${expectedSecret}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
        // Margem de 10s abaixo do maxDuration=60 para responder erro limpo antes de timeout da Vercel.
        signal: AbortSignal.timeout(50_000),
      },
    );

    if (!response.ok) {
      return NextResponse.json(
        { error: "Falha ao executar o resumo diário na API." },
        { status: 502, headers: { "Cache-Control": "no-store" } },
      );
    }

    const summary = await response.json();
    return NextResponse.json(summary, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível contatar a API para o resumo diário." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function GET(request: Request) {
  return handleCronRequest(request);
}

export async function POST(request: Request) {
  return handleCronRequest(request);
}
