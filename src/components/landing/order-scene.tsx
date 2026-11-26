"use client";

import type { CSSProperties, ReactNode } from "react";
import { Camera, Check, ChevronLeft, ScanLine, Send } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { useI18n } from "@/i18n/context";
import { cssCue } from "./scroll-math";

/**
 * Scène de la vitrine : un téléphone dont l'histoire avance avec le
 * défilement. Tout est piloté en CSS par la variable --p (0..1) posée sur
 * un parent : aucun rendu React pendant le défilement.
 *
 *   0.00-0.27  le client demande, l'assistant répond            (écran 1)
 *   0.24-0.63  la photo du menu devient une liste de plats      (écran 2)
 *   0.62-0.80  récapitulatif calculé, « oui » du client          (écran 3)
 *   0.78-1.00  le ticket arrive chez le patron, puis accepté
 */

/** Apparition entre a et b, disparition éventuelle entre c et d. */
function cue(a: number, b: number, c?: number, d?: number): CSSProperties {
  return {
    "--in": a === b ? "1" : cssCue(a, b),
    "--out": c === undefined || d === undefined ? "1" : `calc(1 - ${cssCue(c, d)})`,
  } as CSSProperties;
}

function Bubble({
  from,
  wide,
  style,
  children,
}: {
  from: "client" | "assistant";
  wide?: boolean;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div className={`ln-cue ln-bubble ln-bubble-${from}${wide ? " ln-bubble-wide" : ""}`} style={style}>
      {children}
    </div>
  );
}

function ChatHeader({ business, notice }: { business: string; notice: string }) {
  return (
    <div className="ln-app-head">
      <ChevronLeft className="ln-icon" aria-hidden />
      <span className="ln-avatar">
        <LogoMark className="h-4 w-4" />
      </span>
      <span className="ln-app-title">
        <strong>{business}</strong>
        <span>{notice}</span>
      </span>
    </div>
  );
}

function ChatInput({ placeholder }: { placeholder: string }) {
  return (
    <div className="ln-input">
      <span>{placeholder}</span>
      <span className="ln-send">
        <Send className="h-3.5 w-3.5" aria-hidden />
      </span>
    </div>
  );
}

export function OrderScene() {
  const { t } = useI18n();
  const s = t.landing.scene;

  return (
    <div className="ln-device-wrap" role="img" aria-label={s.label}>
      <div className="ln-device" aria-hidden>
        <div className="ln-screen">
          <div className="ln-status">
            <span>19:42</span>
            <span className="ln-island" />
            <span className="ln-battery" />
          </div>

          {/* Écran 1 : la question du client, la réponse de l'assistant */}
          <div className="ln-layer" style={cue(0, 0, 0.22, 0.27)}>
            <ChatHeader business={s.business} notice={s.aiNotice} />
            <div className="ln-thread">
              <Bubble from="client">{s.ask}</Bubble>
              <Bubble from="assistant">{s.answer}</Bubble>
              <Bubble from="client" style={cue(0.06, 0.13)}>
                {s.order}
              </Bubble>
            </div>
            <ChatInput placeholder={s.placeholder} />
          </div>

          {/* Écran 2 : la photo du menu devient un catalogue */}
          <div className="ln-layer" style={cue(0.24, 0.3, 0.58, 0.63)}>
            <div className="ln-app-head">
              <Camera className="ln-icon" aria-hidden />
              <span className="ln-app-title">
                <strong>{s.setupTitle}</strong>
                <span>{s.setupSub}</span>
              </span>
            </div>
            <div className="ln-setup">
              <div className="ln-paper">
                <p className="ln-paper-title">{s.paperTitle}</p>
                {s.dishes.map((dish) => (
                  <p key={dish.name} className="ln-paper-row">
                    <span>{dish.name}</span>
                    <span className="ln-paper-dots" />
                    <span>{dish.price}</span>
                  </p>
                ))}
                <span className="ln-scan" style={{ "--scan": cssCue(0.33, 0.52) } as CSSProperties}>
                  <ScanLine className="h-3.5 w-3.5" aria-hidden />
                </span>
              </div>
              <p className="ln-found">{s.found}</p>
              <ul className="ln-dishes">
                {s.dishes.map((dish, i) => (
                  <li key={dish.name} className="ln-cue" style={cue(0.36 + i * 0.035, 0.4 + i * 0.035)}>
                    <span>{dish.name}</span>
                    <span className="ln-num">
                      {dish.price} {s.currency}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Écran 3 : récapitulatif calculé par le code, puis « oui » */}
          <div className="ln-layer" style={cue(0.62, 0.66)}>
            <ChatHeader business={s.business} notice={s.aiNotice} />
            <div className="ln-thread">
              <Bubble from="client">{s.order}</Bubble>
              <Bubble from="assistant" wide style={cue(0.64, 0.68)}>
                {s.recap}
                <span className="ln-summary">
                  <span>
                    <span>{s.summaryItem}</span>
                    <span className="ln-num">{s.summaryItemPrice}</span>
                  </span>
                  <span className="ln-muted">
                    <span>{s.summaryDelivery}</span>
                    <span className="ln-num">{s.summaryDeliveryPrice}</span>
                  </span>
                  <span className="ln-summary-total">
                    <span>{s.summaryTotal}</span>
                    <span className="ln-num">{s.summaryTotalPrice}</span>
                  </span>
                </span>
              </Bubble>
              <Bubble from="client" style={cue(0.7, 0.74)}>
                {s.yes}
              </Bubble>
              <Bubble from="assistant" style={cue(0.74, 0.78)}>
                {s.sent}
              </Bubble>
            </div>
            <ChatInput placeholder={s.placeholder} />
          </div>
        </div>
      </div>

      {/* Le ticket du patron : la seule touche de couleur de la page */}
      <div className="ln-ticket" style={cue(0.78, 0.86)} aria-hidden>
        <p className="ln-ticket-label">{s.ticketLabel}</p>
        <p className="ln-ticket-line">{s.ticketLine}</p>
        <div className="ln-ticket-foot">
          <span className="ln-ticket-total ln-num">{s.ticketTotal}</span>
          <span className="ln-ticket-status">
            <span className="ln-ticket-accept" style={cue(0, 0, 0.88, 0.92)}>
              {s.accept}
            </span>
            <span className="ln-ticket-accepted" style={cue(0.88, 0.92)}>
              <Check className="h-3.5 w-3.5" aria-hidden />
              {s.accepted}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
