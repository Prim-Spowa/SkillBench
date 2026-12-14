# PROJET : SkillBench

- **Étape** : Livré (MVP v0.1.0)
- **Origine** : top 3 du 10/12/2026, idée n°2, notée « J'aime »
- **Dépôt** : https://github.com/Prim-Spowa/SkillBench
- **Groupe GitHub** : `group-claude-tooling`

## Décisions
- CLI Node.js/TypeScript (stack du top 3), dépendance unique `yaml`.
- Exécution isolée : `--setting-sources project --strict-mcp-config`, sans `Bash` par défaut.

## Hypothèses à confirmer
- Vérifications déterministes seulement.
- La CI n'appelle pas Claude.

## Prochaines actions
- Essayer sur un vrai skill du pipeline et ajuster la lecture du flux si besoin.
- Plus tard : exécutions en parallèle, notation par un modèle juge.
