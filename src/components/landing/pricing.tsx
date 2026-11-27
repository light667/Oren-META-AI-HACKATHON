"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { PLANS, TRIAL_CREDITS, formatAmount } from "@/billing/pricing";
import { useI18n } from "@/i18n/context";

/**
 * Tarifs de la vitrine : un titre, une phrase, trois cartes. Les montants
 * viennent de src/billing/pricing.ts (source unique, aussi pour GeniusPay).
 */
export function Pricing() {
  const { t } = useI18n();
  const P = t.landing.pricing;

  const plans = [
    {
      id: "free",
      name: P.free.name,
      price: P.free.price,
      period: null,
      line: P.free.line,
      features: P.free.features.map((f) => f.replace("{n}", formatAmount(TRIAL_CREDITS))),
      soon: null,
      cta: P.free.cta,
      href: "/inscription",
      featured: false,
    },
    {
      id: "pro",
      name: P.pro.name,
      price: formatAmount(PLANS.pro.priceFcfa),
      period: P.perMonth,
      line: P.pro.line,
      features: P.pro.features.map((f) => f.replace("{n}", formatAmount(PLANS.pro.monthlyCredits))),
      soon: P.pro.soonFeature,
      cta: P.pro.cta,
      href: "/inscription",
      featured: true,
    },
    {
      id: "top-up",
      name: P.topUp.name,
      price: formatAmount(PLANS.topUp.priceFcfa),
      period: null,
      line: P.topUp.line,
      features: P.topUp.features.map((f) => f.replace("{n}", formatAmount(PLANS.topUp.credits))),
      soon: null,
      cta: P.topUp.cta,
      href: "/inscription",
      featured: false,
    },
  ];

  return (
    <section id="tarifs" className="ln-pricing" aria-labelledby="ln-pricing-title">
      <p className="ln-small">{P.eyebrow}</p>
      <h2 id="ln-pricing-title" className="ln-pricing-title">
        {P.title}
      </h2>
      <p className="ln-sub">{P.body}</p>

      <div className="ln-plans">
        {plans.map((plan) => (
          <article key={plan.id} className={plan.featured ? "ln-plan is-featured" : "ln-plan"}>
            <h3 className="ln-plan-name">{plan.name}</h3>
            <p className="ln-plan-price">
              <span className="ln-num">{plan.price}</span>
              <span className="ln-plan-unit">
                {P.currency}
                {plan.period ? ` ${plan.period}` : ""}
              </span>
            </p>
            <p className="ln-plan-line">{plan.line}</p>
            <ul className="ln-plan-features">
              {plan.features.map((feature) => (
                <li key={feature}>
                  <Check className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                  <span>{feature}</span>
                </li>
              ))}
              {plan.soon && (
                <li className="is-soon">
                  <Check className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                  <span>
                    {plan.soon} <span className="ln-soon">{P.soon}</span>
                  </span>
                </li>
              )}
            </ul>
            <Link href={plan.href} className={plan.featured ? "ln-pill ln-pill-lg" : "ln-pill-ghost"}>
              {plan.cta}
            </Link>
          </article>
        ))}
      </div>
      <p className="ln-pricing-note">{P.creditNote}</p>
    </section>
  );
}
