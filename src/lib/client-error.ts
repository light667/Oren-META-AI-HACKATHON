import type { Translations } from "@/i18n/context";

/**
 * Message d'erreur montrable à l'utilisateur.
 * Une panne réseau du navigateur arrive sous forme technique et en
 * anglais (« Failed to fetch », « Load failed », « NetworkError… ») :
 * elle est remplacée par une phrase claire. Les messages venus de nos
 * routes (déjà en français) passent tels quels.
 */
const NETWORK_PATTERN = /failed to fetch|load failed|networkerror|network error|network request failed|err_/i;

export function clientErrorMessage(err: unknown, t: Translations, fallback?: string): string {
  if (err instanceof DOMException && (err.name === "AbortError" || err.name === "TimeoutError")) {
    return t.common.timeout;
  }
  if (err instanceof Error) {
    if (err.name === "TimeoutError" || err.name === "AbortError") return t.common.timeout;
    if (err instanceof TypeError || NETWORK_PATTERN.test(err.message)) {
      return t.common.networkError;
    }
    if (err.message) return err.message;
  }
  return fallback ?? t.common.error;
}
