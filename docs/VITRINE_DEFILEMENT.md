# Vitrine à défilement

**Fait :** la page d'accueil devient trois écrans (un titre, une phrase, un bouton) qui apparaissent l'un après l'autre pendant que le défilement fait avancer un téléphone : la conversation du client, la photo du menu transformée en liste de plats, puis le ticket « Nouvelle commande » que le patron accepte. Ensuite viennent cinq questions et un pied de page d'une ligne. Les autres sections sont supprimées.
**Code :** `src/components/landing/` (`scroll-story.tsx` gère le défilement, `order-scene.tsx` la scène, pilotée en CSS par une seule variable `--p`, `scroll-math.ts` les calculs testés). Tous les textes sont dans `fr.ts`/`en.ts` (`landing`).
**Essayer :** `npm run dev`, ouvrir `/` et faire défiler, sur ordinateur puis en vue mobile (390 px), en clair et en sombre. Tests : `npm test` (`tests/landing/scroll-math.test.ts`).
**Vidéo réelle (plus tard) :** définir `NEXT_PUBLIC_LANDING_VIDEO_URL`, qui remplace la scène en code. Il faut un encodage tout en images clés pour un défilement fluide : `ffmpeg -i source.mp4 -an -c:v libx264 -g 1 -crf 23 -pix_fmt yuv420p -movflags +faststart -vf scale=1920:-2 vitrine.mp4`.
**Couleurs :** papier `#f4f1ea`, encre `#1f1b16`, turquoise réservé au logo et au ticket accepté. Les autres pages ne changent pas.
