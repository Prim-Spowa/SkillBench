# Stories techniques

**Stack** : Node.js 20+, TypeScript strict, une seule dépendance d'exécution (`yaml`), Jasmine. Un CLI suffit : pas de serveur ni de base.

| Story | Module | Definition of Done |
|---|---|---|
| T1 Suite (US1) | `suite.ts`, `types.ts` | erreurs explicites, valeurs par défaut testées |
| T2 Vérifications (US2) | `checks.ts` | chaque type testé, chemins confinés à l'espace de travail |
| T3 Exécution (US2) | `claude.ts`, `execute.ts` | `claude -p` en stream-json, demande via stdin, délai, dossier temporaire |
| T4 Comparaison (US3) | `compare.ts`, `store.ts`, `git.ts` | copie de travail intacte, test de bout en bout avec un faux `claude` |
| T5 CLI et rapport (US4, US5) | `cli.ts`, `report.ts` | codes de sortie 0/1/2 |

Le moteur dépend de l'interface `Runner`, ce qui permet de le tester sans Claude.
