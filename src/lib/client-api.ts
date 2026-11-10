import { fr } from "@/i18n/fr";

/** Erreur renvoyée par une de nos routes (message déjà lisible). */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface ApiOptions {
  method?: string;
  /** Corps JSON (sérialisé ici). */
  body?: unknown;
  /** Corps multipart (fichier) : prioritaire sur `body`. */
  form?: FormData;
  /** Délai maximal avant abandon (défaut 60 s). */
  timeoutMs?: number;
}

function timeoutSignal(ms: number): AbortSignal | undefined {
  return typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
    ? AbortSignal.timeout(ms)
    : undefined;
}

/** Message par défaut selon le code HTTP, quand la route n'en fournit pas. */
export function httpStatusMessage(status: number): string {
  if (status === 401) return fr.common.sessionExpired;
  if (status === 413) return fr.setup.photoTooLarge;
  if (status === 408 || status === 504) return fr.common.timeout;
  return fr.common.error;
}

/**
 * Appel d'une route interne depuis le navigateur.
 * - délai maximal : un réseau mobile qui décroche ne bloque plus l'écran ;
 * - message d'erreur de la route s'il existe, sinon un message clair
 *   selon le code HTTP (y compris quand l'hébergeur répond en HTML) ;
 * - les pannes réseau remontent telles quelles : `clientErrorMessage`
 *   les traduit en phrase lisible.
 */
export async function apiJson<T = Record<string, unknown>>(
  path: string,
  options: ApiOptions = {},
): Promise<T> {
  const { method = "POST", body, form, timeoutMs = 60_000 } = options;
  const response = await fetch(path, {
    method,
    headers: form || body === undefined ? undefined : { "Content-Type": "application/json" },
    body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
    signal: timeoutSignal(timeoutMs),
  });
  const data = (await response.json().catch(() => null)) as (T & { error?: unknown }) | null;
  if (!response.ok) {
    const message =
      data && typeof data.error === "string" && data.error
        ? data.error
        : httpStatusMessage(response.status);
    throw new ApiError(response.status, message);
  }
  return (data ?? {}) as T;
}
