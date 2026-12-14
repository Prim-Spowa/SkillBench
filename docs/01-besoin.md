# Recueil du besoin

**Problème.** Rien ne dit si une modification d'un skill Claude Code l'a dégradé.
**Utilisateur.** Un développeur qui maintient plusieurs skills (ici une suite de 6 skills en pipeline).
**Objectif.** Rejouer des cas de test à chaque modification et comparer deux versions.
**Contraintes.** Node.js/TypeScript, Claude Code en mode non interactif, cas en YAML, tests Jasmine, GitHub Actions.
**Succès.** Une modification qui casse un cas fait échouer la commande et le rapport dit lequel et pourquoi.

Source : top 3 du Dojo quotidien du 10/12, idée notée « J'aime ».

## Hypothèses (non confirmées)
- Utilisation en ligne de commande par une seule personne.
- Vérifications déterministes seulement : pas de notation par un second modèle dans le MVP.
- La CI du dépôt teste l'outil ; elle n'appelle pas Claude (aucune clé n'est configurée).
