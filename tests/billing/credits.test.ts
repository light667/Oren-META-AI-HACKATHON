import { describe, expect, it } from "vitest";
import { createHandleMessage } from "@/core/handle-message";
import { isDisposableEmail, normalizeEmailIdentity } from "@/billing/email-identity";
import { CREDIT_COSTS, TRIAL_CREDITS, balanceLevel } from "@/billing/pricing";
import { signupSchema } from "@/lib/validation";
import { fr } from "@/i18n/fr";
import type { LlmProvider } from "@/providers/llm/types";
import { FakeStore } from "../core/fake-store";
import { ScriptedLlm } from "../core/scripted-llm";

const BIZ = "biz-1";

describe("identité d'essai : une boîte = un seul essai", () => {
  it("ramène les variantes d'une même adresse à une seule forme", () => {
    expect(normalizeEmailIdentity("  Jean.Dupont+essai@GMAIL.com ")).toBe("jeandupont@gmail.com");
    expect(normalizeEmailIdentity("j.e.a.n.dupont@googlemail.com")).toBe("jeandupont@gmail.com");
    expect(normalizeEmailIdentity("ama+2@boutique.tg")).toBe("ama@boutique.tg");
    // Hors Gmail, les points comptent.
    expect(normalizeEmailIdentity("a.ma@boutique.tg")).toBe("a.ma@boutique.tg");
    expect(normalizeEmailIdentity("pas-une-adresse")).toBeNull();
    expect(normalizeEmailIdentity("+@x.tg")).toBeNull();
  });

  it("reconnaît les adresses jetables, sous-domaines compris", () => {
    expect(isDisposableEmail("abc@yopmail.com")).toBe(true);
    expect(isDisposableEmail("abc@Mailinator.com")).toBe(true);
    expect(isDisposableEmail("abc@x.guerrillamail.com")).toBe(true);
    expect(isDisposableEmail("ama@gmail.com")).toBe(false);
    expect(isDisposableEmail("ama@boutique.tg")).toBe(false);
  });

  it("le formulaire d'inscription refuse une adresse jetable avec un message clair", () => {
    const result = signupSchema.safeParse({
      businessName: "Boutique Ama",
      businessType: "restaurant",
      slug: "boutique-ama",
      phone: "+22890000000",
      email: "ama@yopmail.com",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).toContain(fr.billing.disposableEmail);
  });
});

describe("barème", () => {
  it("coûts entiers et positifs, essai plus grand que toute activité", () => {
    for (const cost of Object.values(CREDIT_COSTS)) {
      expect(Number.isInteger(cost)).toBe(true);
      expect(cost).toBeGreaterThan(0);
      expect(TRIAL_CREDITS).toBeGreaterThan(cost);
    }
  });

  it("niveau du solde : vide, bas, normal, illimité", () => {
    expect(balanceLevel(0)).toBe("empty");
    expect(balanceLevel(5)).toBe("low");
    expect(balanceLevel(500)).toBe("ok");
    expect(balanceLevel(0, true)).toBe("ok");
  });
});

describe("l'agent et les crédits", () => {
  function setup(llm: LlmProvider, balance: number) {
    const store = new FakeStore();
    store.seedChezTest(BIZ);
    store.credits.set(BIZ, balance);
    const handle = createHandleMessage({ store, llm });
    return { store, handle };
  }

  it("une réponse coûte un crédit", async () => {
    const { store, handle } = setup(new ScriptedLlm([{ type: "text", content: "Bonjour" }]), 10);
    const reply = await handle(BIZ, "sess-1", "web", "Bonjour");
    expect(reply.text).toBe("Bonjour");
    expect(store.credits.get(BIZ)).toBe(10 - CREDIT_COSTS.chat_reply);
  });

  it("sans crédit : aucun appel au modèle, le client est passé au commerçant", async () => {
    const llm = new ScriptedLlm([{ type: "text", content: "ne doit pas servir" }]);
    const { store, handle } = setup(llm, 0);
    const reply = await handle(BIZ, "sess-2", "web", "Vous avez ce sac en noir ?");
    expect(llm.calls).toHaveLength(0);
    expect(reply.handedToHuman).toBe(true);
    expect(reply.text).toBe(fr.assistant.noCreditsReply);
    const conversation = [...store.conversations.values()][0];
    expect(conversation.status).toBe("a_reprendre");
    expect(store.audit.some((a) => a.action === "credits_exhausted")).toBe(true);
    expect(store.credits.get(BIZ)).toBe(0);
  });

  it("si le modèle tombe en panne, le crédit est rendu", async () => {
    const broken: LlmProvider = {
      name: "panne",
      chat: async () => {
        throw new Error("fournisseur indisponible");
      },
      transcribe: async () => {
        throw new Error("non utilisé");
      },
    };
    const { store, handle } = setup(broken, 10);
    await expect(handle(BIZ, "sess-3", "web", "Bonjour")).rejects.toThrow(/indisponible/);
    expect(store.credits.get(BIZ)).toBe(10);
  });
});

describe("tarifs affichés", () => {
  it("formules en FCFA entiers, Pro plus avantageux que les recharges", async () => {
    const { PLANS, formatAmount } = await import("@/billing/pricing");
    for (const value of [PLANS.pro.priceFcfa, PLANS.pro.monthlyCredits, PLANS.topUp.priceFcfa, PLANS.topUp.credits]) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThan(0);
    }
    const proCostPerCredit = PLANS.pro.priceFcfa / PLANS.pro.monthlyCredits;
    const topUpCostPerCredit = PLANS.topUp.priceFcfa / PLANS.topUp.credits;
    expect(proCostPerCredit).toBeLessThan(topUpCostPerCredit);
    expect(formatAmount(5000)).toBe("5 000");
    expect(formatAmount(1500)).toBe("1 500");
    expect(formatAmount(200)).toBe("200");
  });

  it("la réponse « Combien ça coûte ? » reprend les vrais chiffres", async () => {
    const { PLANS, TRIAL_CREDITS } = await import("@/billing/pricing");
    const { en } = await import("@/i18n/en");
    const frAnswer = fr.landing.faq[0].a.replace(/\s/g, "");
    for (const n of [TRIAL_CREDITS, PLANS.pro.priceFcfa, PLANS.pro.monthlyCredits, PLANS.topUp.priceFcfa, PLANS.topUp.credits]) {
      expect(frAnswer).toContain(String(n));
      expect(en.landing.faq[0].a.replace(/[\s,]/g, "")).toContain(String(n));
    }
  });
});
