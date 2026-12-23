import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/cron/daily-email-digest/route";

vi.mock("@/lib/backend", () => ({
  getServerBackendUrl: () => "http://internal-api",
}));

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", "super-cron-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Proxy de cron /api/cron/daily-email-digest", () => {
  it("retorna 503 sem chamar o backend quando CRON_SECRET não está configurado", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      new Request("http://localhost/api/cron/daily-email-digest", {
        method: "POST",
        headers: { Authorization: "Bearer qualquer" },
      }),
    );

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("retorna 401 quando o header Authorization está ausente ou incorreto", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const missing = await GET(
      new Request("http://localhost/api/cron/daily-email-digest"),
    );
    expect(missing.status).toBe(401);
    expect(missing.headers.get("cache-control")).toBe("no-store");

    const invalid = await POST(
      new Request("http://localhost/api/cron/daily-email-digest", {
        method: "POST",
        headers: { Authorization: "Bearer segredo-errado" },
      }),
    );
    expect(invalid.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("encaminha GET e POST autorizados para POST /internal/jobs/daily-email-digest na API interna", async () => {
    const summary = {
      dayKey: "2026-12-23",
      provider: "smtp",
      evaluated: 3,
      sent: 2,
      skippedNoAlerts: 1,
      skippedAlreadySent: 0,
      failed: 0,
    };
    const fetchMock = vi.fn(async () => Response.json(summary, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    for (const [method, handler] of [
      ["GET", GET],
      ["POST", POST],
    ] as const) {
      const response = await handler(
        new Request("http://localhost/api/cron/daily-email-digest", {
          method,
          headers: { Authorization: "Bearer super-cron-secret" },
        }),
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toEqual(summary);
    }

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://internal-api/internal/jobs/daily-email-digest",
      expect.objectContaining({
        method: "POST",
        cache: "no-store",
        headers: {
          Authorization: "Bearer super-cron-secret",
          "Content-Type": "application/json",
        },
      }),
    );
  });

  it("retorna 502 sem vazar detalhes internos quando o backend responde com erro", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("stack trace interno", { status: 500 })),
    );

    const response = await POST(
      new Request("http://localhost/api/cron/daily-email-digest", {
        method: "POST",
        headers: { Authorization: "Bearer super-cron-secret" },
      }),
    );

    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(JSON.stringify(body)).not.toContain("stack trace interno");
  });
});
