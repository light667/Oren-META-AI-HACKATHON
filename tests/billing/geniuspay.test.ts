import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  GeniusPayClient,
  GeniusPayError,
  geniusPayConfigFromEnv,
  verifyWebhookSignature,
} from "@/providers/payment/geniuspay";
import { purchaseFor } from "@/billing/checkout";
import { PLANS } from "@/billing/pricing";

const SECRET = "whsec_test_secret";
const NOW = 1_800_000_000;

function sign(body: string, timestamp: number, secret = SECRET) {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

describe("webhook GeniusPay : signature", () => {
  const body = JSON.stringify({ event: "payment.success", data: { transaction: { reference: "SANDBOX-1" } } });

  it("accepte une signature valide sur le corps brut", () => {
    expect(
      verifyWebhookSignature({ rawBody: body, timestamp: String(NOW), signature: sign(body, NOW), secret: SECRET, nowSeconds: NOW }),
    ).toBe(true);
  });

  it("refuse un corps modifié, un mauvais secret ou une signature absente", () => {
    const signature = sign(body, NOW);
    expect(verifyWebhookSignature({ rawBody: body.replace("SANDBOX-1", "SANDBOX-2"), timestamp: String(NOW), signature, secret: SECRET, nowSeconds: NOW })).toBe(false);
    expect(verifyWebhookSignature({ rawBody: body, timestamp: String(NOW), signature: sign(body, NOW, "autre"), secret: SECRET, nowSeconds: NOW })).toBe(false);
    expect(verifyWebhookSignature({ rawBody: body, timestamp: String(NOW), signature: null, secret: SECRET, nowSeconds: NOW })).toBe(false);
    expect(verifyWebhookSignature({ rawBody: body, timestamp: null, signature, secret: SECRET, nowSeconds: NOW })).toBe(false);
    expect(verifyWebhookSignature({ rawBody: body, timestamp: String(NOW), signature: "zz", secret: SECRET, nowSeconds: NOW })).toBe(false);
  });

  it("refuse un webhook trop ancien (rejeu)", () => {
    const old = NOW - 3600;
    expect(verifyWebhookSignature({ rawBody: body, timestamp: String(old), signature: sign(body, old), secret: SECRET, nowSeconds: NOW })).toBe(false);
  });
});

describe("client GeniusPay", () => {
  function fakeFetch(status: number, payload: unknown, seen: { url?: string; init?: RequestInit } = {}) {
    return (async (url: string, init?: RequestInit) => {
      seen.url = url;
      seen.init = init;
      return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
    }) as unknown as typeof fetch;
  }
  const config = { baseUrl: "https://geniuspay.test/api/v1/merchant", apiKey: "sk_sandbox_x", apiSecret: "ss_sandbox_y", webhookSecret: null };

  it("crée un paiement checkout avec la référence comme clé d'idempotence", async () => {
    const seen: { url?: string; init?: RequestInit } = {};
    const client = new GeniusPayClient(
      config,
      fakeFetch(201, {
        success: true,
        data: { reference: "SANDBOX-AB", external_reference: "oren-recharge-1", amount: 1000, status: "pending", checkout_url: "https://geniuspay.test/checkout/SANDBOX-AB", environment: "sandbox" },
      }, seen),
    );
    const payment = await client.createPayment({
      amountFcfa: 1000,
      externalReference: "oren-recharge-1",
      description: "Recharge",
      successUrl: "https://oren.test/app/credits?paiement=oren-recharge-1",
      errorUrl: "https://oren.test/app/credits?paiement=oren-recharge-1&echec=1",
    });
    expect(payment).toMatchObject({ reference: "SANDBOX-AB", checkoutUrl: "https://geniuspay.test/checkout/SANDBOX-AB", environment: "sandbox" });
    expect(seen.url).toBe("https://geniuspay.test/api/v1/merchant/payments");
    const headers = seen.init?.headers as Record<string, string>;
    expect(headers["X-API-Key"]).toBe("sk_sandbox_x");
    expect(headers["X-API-Secret"]).toBe("ss_sandbox_y");
    expect(headers["Idempotency-Key"]).toBe("oren-recharge-1");
    const sent = JSON.parse(String(seen.init?.body));
    expect(sent).toMatchObject({ amount: 1000, currency: "XOF", external_reference: "oren-recharge-1" });
    expect(sent.payment_method).toBeUndefined();
  });

  it("transforme une erreur GeniusPay en GeniusPayError avec son code", async () => {
    const client = new GeniusPayClient(config, fakeFetch(401, { success: false, error: { code: "INVALID_API_KEY" } }));
    await expect(client.getPayment("SANDBOX-AB")).rejects.toMatchObject({ name: "GeniusPayError", code: "INVALID_API_KEY", status: 401 });
    await expect(client.getPayment("SANDBOX-AB")).rejects.toBeInstanceOf(GeniusPayError);
  });

  it("refuse un montant non entier ou sous le minimum", async () => {
    const client = new GeniusPayClient(config, fakeFetch(201, {}));
    const base = { externalReference: "oren-x-12345678", description: "x", successUrl: "u", errorUrl: "e" };
    await expect(client.createPayment({ ...base, amountFcfa: 150 })).rejects.toThrow(/Montant/);
    await expect(client.createPayment({ ...base, amountFcfa: 999.5 })).rejects.toThrow(/Montant/);
  });

  it("lit la configuration (noms canoniques puis noms déjà en place)", () => {
    expect(geniusPayConfigFromEnv({} as NodeJS.ProcessEnv)).toBeNull();
    const fromLegacy = geniusPayConfigFromEnv({ GENIUS_SANDBOX_KEY: "sk_a", GENIUS_SECRET_KEY: "ss_b" } as unknown as NodeJS.ProcessEnv);
    expect(fromLegacy).toMatchObject({ apiKey: "sk_a", apiSecret: "ss_b", baseUrl: "https://geniuspay.ci/api/v1/merchant" });
  });

  it("le montant et les crédits viennent du code, jamais de la requête", () => {
    expect(purchaseFor("pro")).toEqual({ amountFcfa: PLANS.pro.priceFcfa, credits: PLANS.pro.monthlyCredits });
    expect(purchaseFor("top_up")).toEqual({ amountFcfa: PLANS.topUp.priceFcfa, credits: PLANS.topUp.credits });
  });
});
