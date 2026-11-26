# Vitrine : Oren, l'agent

**Fait :** Oren devient la mascotte et le logo officiel (`src/components/logo.tsx`, `src/app/icon.svg`, icônes et `og.png` régénérés par `npx tsx scripts/brand-icons.ts`). La vitrine a trois écrans : Oren en pied sur son socle, avec un client qui lui écrit ; « Ce qu'il fait », en gros plan sur sa tête ; puis « Ses promesses », où son écran affiche un guillemet. Viennent ensuite les questions. Les textes ne parlent plus de restaurant mais de tout commerce qui vend des produits.
**3D :** `src/components/landing/oren-robot-scene.ts` (three.js 0.160, construit en code, aucun fichier à télécharger) est chargé après l'affichage du texte. Pendant le chargement, en mode économie de données ou sans WebGL, la tête vectorielle reste affichée. Les poses de caméra sont dans `robot-math.ts`, testées dans `tests/landing/robot-math.test.ts`.
**Essayer :** `npm run dev`, ouvrir `/`, faire défiler les trois écrans et bouger la souris (Oren suit le pointeur). Recommencer en vue mobile (390 px) et en mode sombre.
**Pas de faux avis :** à la place des témoignages du modèle, les « promesses » reprennent les vraies règles du produit (confirmation, prix du catalogue, passage à un humain, transparence IA).
**Reste :** l'inscription et l'espace patron parlent encore de « menu » et de « restaurant ».
