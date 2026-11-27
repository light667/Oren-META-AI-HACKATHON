/**
 * Paiements (migration 20261127000200_billing.sql), sur un vrai PostgreSQL :
 * - un paiement réussi crédite une seule fois, au montant exact ;
 * - le Pro prolonge le forfait de 30 jours ;
 * - un échec ne touche jamais un paiement déjà validé ;
 * - le patron lit ses paiements, l'employé non ; personne n'écrit en direct.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IDS, asOwnerA, asStaffA, createMigratedDb, seedTwoBusinesses, type Db } from "./harness";

let db: Db;
const A = IDS.businessA;
const B = IDS.businessB;

async function newPayment(business: string, kind: "pro" | "top_up", ref: string, amount: number, credits: number) {
  await db.exec(`insert into public.billing_payments (business_id, kind, amount_fcfa, credits, external_reference, provider_reference)
                 values ('${business}', '${kind}', ${amount}, ${credits}, '${ref}', 'SANDBOX-${ref}')`);
}

async function complete(ref: string, amount: number) {
  const r = await db.query<{ applied: boolean; status: string; balance: number; pro_until: string | null }>(
    `select * from public.billing_complete_payment('${ref}', 'SANDBOX-${ref}', ${amount}, 'sandbox')`,
  );
  return r.rows[0];
}

async function balance(business: string) {
  const r = await db.query<{ balance: number }>(`select balance from public.credit_wallets where business_id = '${business}'`);
  return Number(r.rows[0]?.balance ?? 0);
}

beforeAll(async () => {
  db = await createMigratedDb();
  await seedTwoBusinesses(db);
}, 120_000);

afterAll(async () => {
  await db.close();
});

describe("validation d'un paiement", () => {
  it("une recharge réussie ajoute ses crédits une seule fois", async () => {
    await newPayment(A, "top_up", "oren-recharge-0001", 1000, 200);
    const first = await complete("oren-recharge-0001", 1000);
    expect(first).toMatchObject({ applied: true, status: "completed", balance: 200 });
    const again = await complete("oren-recharge-0001", 1000);
    expect(again).toMatchObject({ applied: false, status: "completed", balance: 200 });
    expect(await balance(A)).toBe(200);
  });

  it("refuse un montant différent du montant dû, sans rien créditer", async () => {
    await newPayment(A, "top_up", "oren-recharge-0002", 1000, 200);
    await expect(complete("oren-recharge-0002", 500)).rejects.toThrow(/montant/);
    const r = await db.query<{ status: string }>(`select status from public.billing_payments where external_reference = 'oren-recharge-0002'`);
    expect(r.rows[0].status).toBe("pending");
    expect(await balance(A)).toBe(200);
  });

  it("le Pro ajoute ses crédits et 30 jours, prolongés à chaque paiement", async () => {
    await newPayment(B, "pro", "oren-pro-0001", 5000, 1500);
    const first = await complete("oren-pro-0001", 5000);
    expect(first.applied).toBe(true);
    expect(first.balance).toBe(1500);
    const until1 = new Date(first.pro_until!).getTime();
    expect(until1 - Date.now()).toBeGreaterThan(29.9 * 86_400_000);

    await newPayment(B, "pro", "oren-pro-0002", 5000, 1500);
    const second = await complete("oren-pro-0002", 5000);
    expect(second.balance).toBe(3000);
    expect(new Date(second.pro_until!).getTime() - until1).toBeGreaterThan(29.9 * 86_400_000);
  });

  it("un échec ne change jamais un paiement déjà validé", async () => {
    const r = await db.query<{ s: string }>(`select public.billing_mark_payment('oren-recharge-0001', 'failed') as s`);
    expect(r.rows[0].s).toBe("completed");
    await newPayment(A, "top_up", "oren-recharge-0003", 1000, 200);
    const failed = await db.query<{ s: string }>(`select public.billing_mark_payment('oren-recharge-0003', 'cancelled') as s`);
    expect(failed.rows[0].s).toBe("cancelled");
    const late = await complete("oren-recharge-0003", 1000);
    expect(late.applied).toBe(false);
    expect(await balance(A)).toBe(200);
  });

  it("un paiement inconnu est refusé", async () => {
    await expect(complete("oren-inconnu-0000", 1000)).rejects.toThrow(/inconnu/);
  });
});

describe("droits d'accès", () => {
  it("le patron lit ses paiements, jamais ceux de l'autre", async () => {
    await asOwnerA(db, async () => {
      const r = await db.query<{ business_id: string }>(`select business_id from public.billing_payments`);
      expect(r.rows.length).toBeGreaterThan(0);
      expect(new Set(r.rows.map((row) => row.business_id))).toEqual(new Set([A]));
      const plans = await db.query(`select * from public.business_plans`);
      expect(plans.rows).toHaveLength(0); // A n'est pas Pro ; le Pro de B reste invisible
    });
  });

  it("l'employé ne voit pas les paiements", async () => {
    await asStaffA(db, async () => {
      const r = await db.query(`select id from public.billing_payments`);
      expect(r.rows).toHaveLength(0);
    });
  });

  it("personne ne valide un paiement ni ne se donne le Pro en direct", async () => {
    await newPayment(A, "pro", "oren-pro-0003", 5000, 1500);
    await asOwnerA(db, async () => {
      await expect(db.query(`select * from public.billing_complete_payment('oren-pro-0003', 'x', 5000, 'sandbox')`)).rejects.toThrow(/permission denied/i);
      await expect(
        db.query(`update public.billing_payments set status = 'completed' where external_reference = 'oren-pro-0003'`),
      ).rejects.toThrow(/permission denied/i);
      await expect(
        db.query(`insert into public.business_plans (business_id, pro_until) values ('${A}', now() + interval '1 year')`),
      ).rejects.toThrow(/permission denied/i);
      await expect(
        db.query(`insert into public.billing_payments (business_id, kind, amount_fcfa, credits, external_reference)
                  values ('${A}', 'top_up', 1, 99999, 'oren-triche-0001')`),
      ).rejects.toThrow(/permission denied/i);
    });
  });
});
