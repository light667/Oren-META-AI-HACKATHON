import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { settlePayment } from "@/billing/checkout";
import type { GeniusPayClient, GeniusPayPayment } from "@/providers/payment/geniuspay";

/** Base factice : une ligne billing_payments et les appels rpc enregistrés. */
function fakeAdmin(row: Record<string, unknown> | null) {
  const rpcs: { name: string; args: Record<string, unknown> }[] = [];
  const admin = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row }) }) }),
    }),
    rpc: async (name: string, args: Record<string, unknown>) => {
      rpcs.push({ name, args });
      return { data: [{ applied: true }], error: null };
    },
  } as unknown as SupabaseClient;
  return { admin, rpcs };
}

function gateway(payment: Partial<GeniusPayPayment>) {
  return {
    getPayment: async () => ({
      reference: "SANDBOX_X",
      externalReference: null,
      amount: 1000,
      status: "completed",
      checkoutUrl: null,
      environment: "sandbox",
      ...payment,
    }),
  } as unknown as GeniusPayClient;
}

const pendingRow = { status: "pending", provider_reference: "SANDBOX_X", amount_fcfa: 1000 };

describe("règlement d'un paiement", () => {
  it("crédite quand GeniusPay confirme le montant exact", async () => {
    const { admin, rpcs } = fakeAdmin(pendingRow);
    const result = await settlePayment(admin, gateway({}), "oren-recharge-1");
    expect(result).toEqual({ status: "completed", applied: true });
    expect(rpcs).toEqual([
      {
        name: "billing_complete_payment",
        args: { p_external_reference: "oren-recharge-1", p_provider_reference: "SANDBOX_X", p_amount_paid: 1000, p_environment: "sandbox" },
      },
    ]);
  });

  it("ne crédite pas si le montant payé diffère", async () => {
    const { admin, rpcs } = fakeAdmin(pendingRow);
    await expect(settlePayment(admin, gateway({ amount: 500 }), "oren-recharge-1")).rejects.toThrow(/montant/);
    expect(rpcs).toHaveLength(0);
  });

  it("ne crédite pas un paiement qui appartient à une autre référence", async () => {
    const { admin, rpcs } = fakeAdmin(pendingRow);
    await expect(
      settlePayment(admin, gateway({ externalReference: "oren-autre" }), "oren-recharge-1"),
    ).rejects.toThrow(/référence/);
    expect(rpcs).toHaveLength(0);
  });

  it("attend tant que GeniusPay n'a pas confirmé, marque les échecs", async () => {
    const pending = fakeAdmin(pendingRow);
    expect(await settlePayment(pending.admin, gateway({ status: "processing" }), "r-12345678")).toEqual({ status: "pending", applied: false });
    expect(pending.rpcs).toHaveLength(0);
    const failed = fakeAdmin(pendingRow);
    expect(await settlePayment(failed.admin, gateway({ status: "failed" }), "r-12345678")).toEqual({ status: "failed", applied: false });
    expect(failed.rpcs[0].name).toBe("billing_mark_payment");
  });

  it("un paiement déjà réglé ou inconnu n'est pas relu", async () => {
    expect(await settlePayment(fakeAdmin({ ...pendingRow, status: "completed" }).admin, gateway({}), "r-12345678")).toEqual({ status: "completed", applied: false });
    expect(await settlePayment(fakeAdmin(null).admin, gateway({}), "r-12345678")).toEqual({ status: "unknown", applied: false });
  });
});
