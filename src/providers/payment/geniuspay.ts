import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * GeniusPay (API marchand) : encaissement des recharges et du forfait Pro
 * d'Oren. Documentation : docs/API_NOTES.md (section GeniusPay).
 *
 * - Authentification : en-têtes X-API-Key + X-API-Secret. Vérifié en
 *   sandbox le 2026-11-27 : X-API-Key = clé « sk_sandbox_… »,
 *   X-API-Secret = clé « ss_sandbox_… » (la doc publique dit pk_/sk_).
 * - Paiement en mode « checkout » : sans payment_method, GeniusPay renvoie
 *   une page où le client choisit son moyen (Wave, Orange, MTN, carte…).
 * - external_reference = notre référence ET clé d'idempotence.
 * - Webhooks signés : HMAC-SHA256 hex de `${timestamp}.${corps brut}`.
 */

export type GeniusPayStatus = "pending" | "processing" | "completed" | "failed" | "cancelled" | "refunded";

export interface GeniusPayPayment {
  reference: string;
  externalReference: string | null;
  amount: number;
  status: GeniusPayStatus;
  checkoutUrl: string | null;
  environment: "sandbox" | "live" | null;
}

export interface GeniusPayConfig {
  baseUrl: string;
  apiKey: string;
  apiSecret: string;
  webhookSecret: string | null;
}

export class GeniusPayError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null,
  ) {
    super(message);
    this.name = "GeniusPayError";
  }
}

/** Configuration lue dans l'environnement (noms canoniques, puis noms déjà en place). */
export function geniusPayConfigFromEnv(env: NodeJS.ProcessEnv = process.env): GeniusPayConfig | null {
  const apiKey = (env.GENIUSPAY_API_KEY ?? env.GENIUS_SANDBOX_KEY ?? "").trim();
  const apiSecret = (env.GENIUSPAY_API_SECRET ?? env.GENIUS_SECRET_KEY ?? "").trim();
  if (!apiKey || !apiSecret) return null;
  return {
    baseUrl: (env.GENIUSPAY_API_BASE_URL ?? "https://geniuspay.ci/api/v1/merchant").trim().replace(/\/$/, ""),
    apiKey,
    apiSecret,
    webhookSecret: env.GENIUSPAY_WEBHOOK_SECRET?.trim() || null,
  };
}

function toPayment(data: Record<string, unknown>): GeniusPayPayment {
  const env = data.environment;
  return {
    reference: String(data.reference ?? ""),
    externalReference: typeof data.external_reference === "string" ? data.external_reference : null,
    amount: Number(data.amount ?? 0),
    status: String(data.status ?? "pending") as GeniusPayStatus,
    checkoutUrl: typeof data.checkout_url === "string" ? data.checkout_url : null,
    environment: env === "sandbox" || env === "live" ? env : null,
  };
}

export class GeniusPayClient {
  constructor(
    private readonly config: GeniusPayConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private async request(path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
    const response = await this.fetchImpl(`${this.config.baseUrl}${path}`, {
      ...init,
      headers: {
        "X-API-Key": this.config.apiKey,
        "X-API-Secret": this.config.apiSecret,
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(init.headers ?? {}),
      },
      signal: init.signal ?? AbortSignal.timeout(20_000),
    });
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (!response.ok || !body || body.success !== true) {
      const error = (body?.error ?? {}) as Record<string, unknown>;
      const code = typeof error.code === "string" ? error.code : typeof body?.code === "string" ? body.code : null;
      throw new GeniusPayError(`GeniusPay HTTP ${response.status}${code ? ` ${code}` : ""}`, response.status, code);
    }
    return body;
  }

  /** Crée un paiement « checkout ». Rejouer la même référence renvoie le même paiement. */
  async createPayment(input: {
    amountFcfa: number;
    externalReference: string;
    description: string;
    successUrl: string;
    errorUrl: string;
    customer?: { name?: string; email?: string; phone?: string };
    metadata?: Record<string, string>;
  }): Promise<GeniusPayPayment> {
    if (!Number.isInteger(input.amountFcfa) || input.amountFcfa < 200) {
      throw new Error("Montant GeniusPay invalide (entier, 200 FCFA minimum).");
    }
    const body = await this.request("/payments", {
      method: "POST",
      headers: { "Idempotency-Key": input.externalReference },
      body: JSON.stringify({
        amount: input.amountFcfa,
        currency: "XOF",
        external_reference: input.externalReference,
        description: input.description.slice(0, 500),
        success_url: input.successUrl,
        error_url: input.errorUrl,
        ...(input.customer ? { customer: input.customer } : {}),
        ...(input.metadata ? { metadata: input.metadata } : {}),
      }),
    });
    return toPayment(body.data as Record<string, unknown>);
  }

  /** Relit un paiement chez GeniusPay (source de vérité avant de créditer). */
  async getPayment(reference: string): Promise<GeniusPayPayment> {
    const body = await this.request(`/payments/${encodeURIComponent(reference)}`, { method: "GET" });
    return toPayment(body.data as Record<string, unknown>);
  }
}

/** Fenêtre acceptée entre l'horodatage signé et maintenant (rejeux bloqués au-delà). */
export const WEBHOOK_TOLERANCE_SECONDS = 300;

/**
 * Vérifie la signature d'un webhook GeniusPay sur le CORPS BRUT.
 * Comparaison à temps constant ; horodatage trop ancien ou futur refusé.
 */
export function verifyWebhookSignature(input: {
  rawBody: string;
  timestamp: string | null;
  signature: string | null;
  secret: string;
  nowSeconds?: number;
}): boolean {
  const { rawBody, timestamp, signature, secret } = input;
  if (!timestamp || !signature || !secret || !/^\d{1,12}$/.test(timestamp)) return false;
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestamp)) > WEBHOOK_TOLERANCE_SECONDS) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  const given = signature.trim().replace(/^sha256=/, "").toLowerCase();
  if (given.length !== expected.length || !/^[0-9a-f]+$/.test(given)) return false;
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(given, "hex"));
}
