# Documentation

Le guide utilisateur est dans le [README](../README.md).

## Maintenance
- **Format de Claude Code** : `parseStream` (`src/claude.ts`) lit les blocs `tool_use` nommés `Skill` et l'événement `result`. Si le format change, c'est le seul endroit à adapter.
- **Options du CLI** : `ClaudeRunner.args`. Vérifiées dans l'aide de Claude Code 2.1.346.
- **Ajouter une vérification** : l'ajouter à `Check` (`types.ts`), `parseCheck` (`suite.ts`) et `evaluate` (`checks.ts`) ; le compilateur signale un cas oublié.
- **Résultats** : JSON dans `.skillbench/` (ignoré par Git). L'empreinte `skillHash` identifie la version testée.

## Limites connues
- Pas encore essayé contre un vrai Claude Code.
- Exécutions séquentielles.
- Sur Windows, si `claude` est un script `.cmd`, indiquez l'exécutable avec `SKILLBENCH_CLAUDE_BIN`.
