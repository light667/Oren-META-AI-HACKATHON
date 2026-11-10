/** Écran de chargement de l'espace patron : s'affiche aussitôt, le temps que la page arrive. */
export default function AppLoading() {
  return (
    <div className="space-y-6" role="status" aria-busy="true" aria-live="polite">
      <div className="space-y-2">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-secondary" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded-lg bg-secondary/70" />
      </div>
      <div className="space-y-3">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="h-16 animate-pulse rounded-2xl border border-border/60 bg-card" />
        ))}
      </div>
      <span className="sr-only">Chargement…</span>
    </div>
  );
}
