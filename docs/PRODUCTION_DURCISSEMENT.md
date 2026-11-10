# Durcissement avant production

Ce qui a été fait : erreurs lisibles en français (plus de « Failed to fetch » ni de message Zod anglais), photo du menu réduite dans le navigateur avant envoi, message vocal limité à 2 minutes (WAV 16 kHz), session vérifiée sans appel réseau (`getClaims`), contexte patron en une requête, Conversations sans N+1, page publique en cache d'une minute invalidé à chaque modification, fournisseur IA en défaut mis à l'écart 10 minutes, limites de débit sur confirmation / humain / suivi, région Vercel `cdg1`, écrans `loading` et `error` de l'espace patron.

Comment l'essayer : `npm test`, `npm run build`, puis ouvrir `/chez-chef-t` et l'espace patron.

Reste à faire : facturation de la clé Meta (HTTP 402 aujourd'hui, l'assistant tourne sur le relais), revue UX/UI mobile complète, allègement du JavaScript des pages de connexion, compteurs de débit partagés entre instances.
