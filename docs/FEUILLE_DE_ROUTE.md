# Feuille de route : d'Oren-démo à Oren-produit (décidée le 2026-11-27)

Une étape à la fois, chacune livrée, testée et déployée avant la suivante.

1. **Crédits + inscription solide**, fait (voir `CREDITS.md`).
2. **Recharge GeniusPay + Gratuit / Pro.** Le Pro est un abonnement mensuel payé avec GeniusPay : il inclut des crédits chaque mois et débloque les fonctions lourdes. Des recharges ponctuelles s'y ajoutent. La confirmation de paiement est vérifiée côté serveur, sans doublon, puis le compte est crédité. Le gratuit reste minimal mais donne envie du Pro. **Prix décidés (2026-11-27)** : Pro à 5 000 FCFA par mois avec 1 500 crédits, photos et notes vocales, équipe, agents avancés (bientôt) ; recharge à 1 000 FCFA pour 200 crédits, pour tous ; essai de 200 crédits. Source unique : `PLANS` dans `src/billing/pricing.ts`, déjà affichée sur la vitrine (section Tarifs). *Bloquant : la documentation de l'API GeniusPay (paiement, notification de paiement et sa signature, mode test).*
3. **Modèles par métier + rôles de l'agent.** « Menu » devient « catalogue ». Chaque domaine d'activité a son modèle prêt à l'emploi. Le patron coche les rôles de son agent et ajoute ses informations.
4. **Mode agentique Claude / Gemini (Pro).** Fournisseur Claude ajouté à `src/providers/llm`. LangGraph.js sert uniquement aux traitements lourds (documents, audio, images, puis extraction, vérification par le patron et action). Le chat client garde la boucle maison (confirmation, prix calculés par le code, journal d'audit).
5. **Espace patron plus simple et plus pro.** Moins d'écrans, rien de superflu.
6. **Mise en production.** Domaine, Vercel, e-mails Firebase et Resend avec le domaine (fin du spam), domaine autorisé dans Firebase, Supabase de production.

Plus tard : vérification du numéro par SMS (un essai par téléphone), Mobile Money pour les clients finaux.
