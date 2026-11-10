/**
 * Chaîne de repli entre fournisseurs LLM.
 * Ordre par défaut : Meta (principal, requis hackathon) → Mistral →
 * Gemini. Si un fournisseur échoue (clé absente/épuisée, quota 402/429,
 * 401, 5xx, réseau) ou n'est pas adapté à la tâche (ex. Meta refuse
 * un audio non-WAV, ou un tool_choice forcé), le suivant prend le
 * relais pour le même appel. Échec seulement si tous échouent.
 * Ordre réglable : LLM_PROVIDER_ORDER=meta,mistral,gemini
 *
 * Mise à l'écart temporaire : un fournisseur dont le COMPTE est en
 * défaut (clé refusée, facturation, quota) échouera de la même façon
 * au message suivant. Le réessayer à chaque appel ajoute un aller-retour
 * perdu à chaque réponse de l'assistant ; il est donc sauté quelques
 * minutes, puis réessayé. Si tous sont à l'écart, tous sont réessayés.
 */
import {
  LlmProviderError,
  type ChatMessage,
  type ChatOptions,
  type ChatResult,
  type LlmProvider,
  type TranscribeInput,
  type TranscribeResult,
} from "./types";

const ACCOUNT_COOLDOWN_MS = 10 * 60_000;
const QUOTA_COOLDOWN_MS = 60_000;

/** nom du fournisseur → instant (ms) jusqu'auquel il est sauté. État par instance serveur. */
const cooldownUntil = new Map<string, number>();

/** Pour les tests : oublie les mises à l'écart. */
export function resetLlmCooldowns(): void {
  cooldownUntil.clear();
}

function cooldownFor(error: unknown): number {
  if (!(error instanceof LlmProviderError)) return 0;
  if (error.code === "MISSING_API_KEY") return ACCOUNT_COOLDOWN_MS;
  if (error.status === 401 || error.status === 402 || error.status === 403) {
    return ACCOUNT_COOLDOWN_MS;
  }
  if (error.status === 429) return QUOTA_COOLDOWN_MS;
  return 0;
}

export class FallbackLlmProvider implements LlmProvider {
  readonly name: string;
  readonly providers: LlmProvider[];

  constructor(providers: LlmProvider[]) {
    if (!providers.length) {
      throw new LlmProviderError("Aucun fournisseur LLM configuré.", {
        code: "MISSING_API_KEY",
      });
    }
    this.providers = providers;
    this.name = `fallback:${providers.map((p) => p.name).join(">")}`;
  }

  private async tryAll<T>(label: string, run: (p: LlmProvider) => Promise<T>): Promise<T> {
    const failures: string[] = [];
    const now = Date.now();
    const available = this.providers.filter((p) => (cooldownUntil.get(p.name) ?? 0) <= now);
    // Tous à l'écart : mieux vaut réessayer que refuser sans appeler personne.
    const candidates = available.length > 0 ? available : this.providers;

    for (const provider of candidates) {
      try {
        const result = await run(provider);
        cooldownUntil.delete(provider.name);
        return result;
      } catch (error) {
        const detail =
          error instanceof LlmProviderError
            ? `${provider.name}: ${error.message}${error.status ? ` (HTTP ${error.status})` : ""}${error.code ? ` [${error.code}]` : ""}`
            : `${provider.name}: ${error instanceof Error ? error.message : String(error)}`;
        failures.push(detail);
        const pause = cooldownFor(error);
        if (pause > 0) cooldownUntil.set(provider.name, Date.now() + pause);
        // Trace serveur (journaux Vercel) : quel fournisseur a lâché et
        // pourquoi. Jamais de clé ni de contenu client dans ce message.
        console.warn(
          `[llm] ${label} : échec ${detail.slice(0, 300)} → relais${pause > 0 ? ` (mis à l'écart ${Math.round(pause / 1000)} s)` : ""}`,
        );
      }
    }
    throw new LlmProviderError(
      `Tous les fournisseurs LLM ont échoué pour ${label} — ${failures.join(" ; ")}`,
      { code: "ALL_PROVIDERS_FAILED" },
    );
  }

  chat(messages: ChatMessage[], options?: ChatOptions): Promise<ChatResult> {
    return this.tryAll("chat", (p) => p.chat(messages, options));
  }

  transcribe(audio: TranscribeInput): Promise<TranscribeResult> {
    return this.tryAll("transcribe", (p) => p.transcribe(audio));
  }
}
