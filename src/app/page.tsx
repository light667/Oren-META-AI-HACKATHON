"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { PublicFooter, PublicHeader } from "@/components/public-chrome";
import { ScrollStory } from "@/components/landing/scroll-story";
import { useI18n } from "@/i18n/context";

/**
 * Vitrine : trois écrans qui défilent sur une scène (un titre, une phrase,
 * un bouton), puis les questions des commerçants. Rien d'autre.
 */
export default function Home() {
  const { t, locale } = useI18n();
  const L = t.landing;
  const signup = { href: "/inscription", label: L.createAssistant };
  const demo = { href: `/${t.home.demoSlug}`, label: L.tryDemo };

  return (
    <div className="landing">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: t.app.title,
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web",
            inLanguage: locale,
            description: t.app.seo.description,
          }),
        }}
      />
      <PublicHeader />

      <main>
        <ScrollStory actions={[signup, demo, signup]} />

        <section id="questions" className="ln-faq" aria-labelledby="ln-faq-title">
          <h2 id="ln-faq-title">{L.faqTitle}</h2>
          <div className="ln-faq-list">
            {L.faq.map((entry) => (
              <details key={entry.q}>
                <summary>
                  {entry.q}
                  <ChevronDown aria-hidden />
                </summary>
                <p>{entry.a}</p>
              </details>
            ))}
          </div>
          <div className="ln-final">
            <p>{L.finalTitle}</p>
            <Link href={signup.href} className="ln-pill ln-pill-lg">
              {signup.label}
            </Link>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
