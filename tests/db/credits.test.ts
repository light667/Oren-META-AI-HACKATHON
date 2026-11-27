/**
 * Crédits (migration 20261127000100_credits.sql), sur un vrai PostgreSQL :
 * - le solde ne passe jamais sous zéro, chaque mouvement est tracé ;
 * - un même événement n'est jamais compté deux fois (référence) ;
 * - l'essai gratuit n'est accordé qu'une fois par identité et par compte ;
 * - le patron lit son registre, l'employé lit seulement le solde, personne
 *   ne lit chez l'autre ni n'écrit directement, le public n'a rien.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IDS, asOwnerA, asRole, asStaffA, createMigratedDb, seedTwoBusinesses, type Db } from "./harness";

let db: Db;
const A = IDS.businessA;
const B = IDS.businessB;

async function balance(businessId: string): Promise<number> {
  const r = await db.query<{ balance: number }>(
    `select balance from public.credit_wallets where business_id = '${businessId}'`,
  );
  return Number(r.rows[0]?.balance ?? 0);
}

async function grant(businessId: string, amount: number, kind: string, reference: string | null) {
  const ref = reference === null ? "null" : `'${reference}'`;
  const r = await db.query<{ applied: boolean; balance: number }>(
    `select * from public.credit_grant('${businessId}', ${amount}, '${kind}', ${ref})`,
  );
  return r.rows[0];
}

async function debit(businessId: string, amount: number, reference: string | null) {
  const ref = reference === null ? "null" : `'${reference}'`;
  const r = await db.query<{ ok: boolean; balance: number }>(
    `select * from public.credit_debit('${businessId}', ${amount}, 'chat_reply', ${ref})`,
  );
  return r.rows[0];
}

beforeAll(async () => {
  db = await createMigratedDb();
  await seedTwoBusinesses(db);
}, 120_000);

afterAll(async () => {
  await db.close();
});

describe("débit et ajout", () => {
  it("ajoute puis débite, et trace chaque mouvement avec le solde après", async () => {
    expect(await grant(A, 10, "top_up", "recharge-1")).toEqual({ applied: true, balance: 10 });
    expect(await debit(A, 3, "rep-1")).toEqual({ ok: true, balance: 7 });
    const ledger = await db.query<{ delta: number; balance_after: number; kind: string }>(
      `select delta, balance_after, kind from public.credit_ledger
       where business_id = '${A}' order by created_at, delta desc`,
    );
    expect(ledger.rows).toEqual([
      { delta: 10, balance_after: 10, kind: "top_up" },
      { delta: -3, balance_after: 7, kind: "usage" },
    ]);
  });

  it("refuse un débit plus grand que le solde, sans rien débiter", async () => {
    expect(await debit(A, 8, "rep-trop")).toEqual({ ok: false, balance: 7 });
    expect(await balance(A)).toBe(7);
  });

  it("ne compte jamais deux fois le même événement", async () => {
    expect(await grant(A, 10, "top_up", "recharge-1")).toEqual({ applied: false, balance: 7 });
    expect(await debit(A, 3, "rep-1")).toEqual({ ok: true, balance: 7 });
    expect(await balance(A)).toBe(7);
  });

  it("le solde ne peut pas devenir négatif, même en écrivant directement", async () => {
    await expect(
      db.exec(`update public.credit_wallets set balance = -1 where business_id = '${A}'`),
    ).rejects.toThrow(/check/i);
  });

  it("un commerce illimité n'est jamais débité", async () => {
    await db.exec(`update public.credit_wallets set unlimited = true where business_id = '${A}'`);
    expect(await debit(A, 500, "rep-illimite")).toEqual({ ok: true, balance: 7 });
    await db.exec(`update public.credit_wallets set unlimited = false where business_id = '${A}'`);
  });

  it("refuse un montant nul, négatif ou un type inconnu", async () => {
    await expect(debit(A, 0, null)).rejects.toThrow(/montant/);
    await expect(grant(A, -5, "top_up", null)).rejects.toThrow(/montant/);
    await expect(grant(A, 5, "cadeau", null)).rejects.toThrow(/type/);
  });
});

describe("essai gratuit", () => {
  it("n'est accordé qu'une fois par identité, même pour un autre commerce", async () => {
    const first = await db.query<{ granted: boolean }>(
      `select public.credit_grant_trial('patron@b.example', '${IDS.ownerUserB}', '${B}', 200) as granted`,
    );
    expect(first.rows[0].granted).toBe(true);
    expect(await balance(B)).toBe(200);

    // Même e-mail, autre compte : refusé.
    const sameEmail = await db.query<{ granted: boolean }>(
      `select public.credit_grant_trial('patron@b.example', '${IDS.spareUser1}', '${A}', 200) as granted`,
    );
    expect(sameEmail.rows[0].granted).toBe(false);
    // Même compte, autre e-mail : refusé aussi.
    const sameUser = await db.query<{ granted: boolean }>(
      `select public.credit_grant_trial('autre@b.example', '${IDS.ownerUserB}', '${A}', 200) as granted`,
    );
    expect(sameUser.rows[0].granted).toBe(false);
    expect(await balance(A)).toBe(7);
  });
});

describe("droits d'accès", () => {
  it("le patron lit son solde et son registre, jamais ceux de l'autre", async () => {
    await asOwnerA(db, async () => {
      const wallets = await db.query<{ business_id: string }>(`select business_id from public.credit_wallets`);
      expect(wallets.rows.map((r) => r.business_id)).toEqual([A]);
      const ledger = await db.query<{ business_id: string }>(`select business_id from public.credit_ledger`);
      expect(ledger.rows.length).toBeGreaterThan(0);
      expect(new Set(ledger.rows.map((r) => r.business_id))).toEqual(new Set([A]));
    });
  });

  it("l'employé voit le solde mais pas le registre", async () => {
    await asStaffA(db, async () => {
      const wallets = await db.query(`select balance from public.credit_wallets`);
      expect(wallets.rows).toHaveLength(1);
      const ledger = await db.query(`select id from public.credit_ledger`);
      expect(ledger.rows).toHaveLength(0);
    });
  });

  it("personne ne s'ajoute des crédits ni ne se déclare illimité", async () => {
    await asOwnerA(db, async () => {
      await expect(
        db.query(`update public.credit_wallets set balance = 99999 where business_id = '${A}'`),
      ).rejects.toThrow(/permission denied/i);
      await expect(
        db.query(`update public.credit_wallets set unlimited = true where business_id = '${A}'`),
      ).rejects.toThrow(/permission denied/i);
      await expect(
        db.query(
          `insert into public.credit_ledger (business_id, delta, balance_after, kind)
           values ('${A}', 1000, 1007, 'top_up')`,
        ),
      ).rejects.toThrow(/permission denied/i);
      await expect(db.query(`select * from public.credit_grant('${A}', 1000, 'top_up', null)`)).rejects.toThrow(
        /permission denied/i,
      );
      await expect(db.query(`select * from public.credit_debit('${B}', 1, 'x', null)`)).rejects.toThrow(
        /permission denied/i,
      );
      await expect(db.query(`select id from public.trial_grants`)).rejects.toThrow(/permission denied/i);
    });
    expect(await balance(A)).toBe(7);
  });

  it("le serveur (service_role) peut débiter et ajouter", async () => {
    await asRole(db, "service_role", null, async () => {
      const r = await db.query<{ ok: boolean }>(`select * from public.credit_debit('${A}', 1, 'chat_reply', 'srv-1')`);
      expect(r.rows[0].ok).toBe(true);
    });
    expect(await balance(A)).toBe(6);
  });
});

describe("déploiement sur une base existante", () => {
  it("les commerces existants reçoivent 200 crédits d'essai, une seule fois", async () => {
    const fresh = await createMigratedDb();
    try {
      // Commerce créé avant la migration des crédits : on rejoue la migration.
      await fresh.exec(`insert into public.businesses (id, name, slug) values ('${A}', 'Ancien', 'ancien')`);
      const { readFileSync } = await import("node:fs");
      const { join } = await import("node:path");
      const sql = readFileSync(join(process.cwd(), "supabase", "migrations", "20261127000100_credits.sql"), "utf8");
      await fresh.exec(sql);
      await fresh.exec(sql); // ré-exécutable sans doubler
      const r = await fresh.query<{ balance: number; n: number }>(
        `select w.balance, (select count(*) from public.credit_ledger l where l.business_id = w.business_id) as n
         from public.credit_wallets w where w.business_id = '${A}'`,
      );
      expect(Number(r.rows[0].balance)).toBe(200);
      expect(Number(r.rows[0].n)).toBe(1);
    } finally {
      await fresh.close();
    }
  }, 120_000);
});
