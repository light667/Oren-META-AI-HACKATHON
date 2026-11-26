"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { PublicFooter, PublicHeader } from "@/components/public-chrome";
import { ActionsStrip, Promises, TypingPrompt } from "@/components/landing/landing-parts";
import { activeSection } from "@/components/landing/robot-math";
import { useI18n } from "@/i18n/context";
import "@/components/landing/landing.css";

// three.js arrive après le premier affichage : le texte n'attend jamais la 3D.
const OrenRobot = dynamic(() => import("@/components/landing/oren-robot").then((m) => m.OrenRobot), {
  ssr: false,
});

const SECTION_IDS = ["oren", "ce-quil-fait", "promesses"];

/**
 * Vitrine : Oren, l'agent, au centre. Trois écrans (qui il est, ce qu'il
 * fait, ses promesses), puis les questions. Un titre, une phrase, un bouton.
 */
export default function Home() {
  const { t, locale } = useI18n();
  const L = t.landing;
  const [section, setSection] = useState(0);

  useEffect(() => {
    const onScroll = () => setSection(activeSection(window.scrollY / Math.max(window.innerHeight, 1)));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    // Apparition douce de chaque écran la première fois qu'il entre dans la vue.
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            observer.unobserve(entry.target);
          }
        }),
      { threshold: 0.15 },
    );
    document.querySelectorAll(".ln-section").forEach((el) => observer.observe(el));
    return () => {
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, []);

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
      <div className="ln-guides" aria-hidden>
        <i />
        <i />
        <i />
      </div>
      <OrenRobot />
      <PublicHeader />

      <nav className="ln-rail" aria-label={L.sectionsLabel}>
        {L.sections.map((name, i) => (
          <a key={name} href={`#${SECTION_IDS[i]}`} className={i === section ? "is-active" : undefined}>
            <span className="ln-rail-dot" aria-hidden />
            <span className="ln-rail-name">{name}</span>
          </a>
        ))}
      </nav>

      <main className="ln-main">
        {/* 1. Oren */}
        <section id={SECTION_IDS[0]} className="ln-section ln-intro is-in" aria-labelledby="ln-intro-title">
          <div className="rv">
            <TypingPrompt label={L.intro.chatLabel} prompts={L.intro.prompts} />
          </div>
          <div className="ln-hero">
            <p className="ln-small rv">{L.intro.eyebrow}</p>
            <h1 id="ln-intro-title" className="ln-title rv">
              <span className="ln-boxed ln-boxed-cut">{L.intro.titleA}</span>
              <span className="ln-boxed">{L.intro.titleB}</span>
            </h1>
            <p className="ln-sub rv">{L.intro.body}</p>
            <div className="ln-cta rv">
              <Link href="/inscription" className="ln-pill ln-pill-lg">
                {L.createAgent}
              </Link>
            </div>
          </div>
          <a href={`#${SECTION_IDS[1]}`} className="ln-scroll rv">
            {L.scrollHint}
            <ChevronDown className="h-4 w-4" aria-hidden />
          </a>
        </section>

        {/* 2. Ce qu'il fait */}
        <section id={SECTION_IDS[1]} className="ln-section ln-actions" aria-labelledby="ln-actions-title">
          <div className="rv">
            <ActionsStrip steps={L.actions.steps} />
          </div>
          <div className="ln-hero">
            <p className="ln-small rv">{L.actions.eyebrow}</p>
            <h2 id="ln-actions-title" className="ln-title ln-title-md rv">
              <span className="ln-boxed">{L.actions.titleA}</span>
              <span>{L.actions.titleB}</span>
            </h2>
            <p className="ln-sub rv">{L.actions.body}</p>
            <div className="ln-cta rv">
              <Link href={`/${t.home.demoSlug}`} className="ln-pill ln-pill-lg">
                {L.tryDemo}
              </Link>
            </div>
          </div>
        </section>

        {/* 3. Ses promesses */}
        <section id={SECTION_IDS[2]} className="ln-section ln-promises" aria-labelledby="ln-promises-title">
          <h2 id="ln-promises-title" className="ln-small ln-promises-label rv">
            {L.promises.eyebrow}
          </h2>
          <div className="rv">
            <Promises
              items={L.promises.items}
              signature={L.promises.signature}
              previousLabel={L.promises.previous}
              nextLabel={L.promises.next}
            />
          </div>
          <div className="ln-cta ln-promises-cta rv">
            <Link href="/inscription" className="ln-pill ln-pill-lg">
              {L.createAgent}
            </Link>
          </div>
        </section>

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
            <Link href="/inscription" className="ln-pill ln-pill-lg">
              {L.createAgent}
            </Link>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
