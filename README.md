<p align="center">
  <img src="assets/logo.svg" alt="Logo SkillBench" width="96" height="96">
</p>

# SkillBench

Banc d'essai pour les **skills Claude Code**. On décrit des cas de test (une demande, ce qu'on attend de la réponse), SkillBench rejoue le skill, et **signale les régressions entre deux versions** : une suite de tests pour des instructions.

> Statut : MVP (v0.1.0). Les tests automatisés utilisent un faux `claude` ; l'outil n'a pas encore été essayé contre un vrai Claude Code.

## Pourquoi

Modifier une phrase d'un `SKILL.md` peut améliorer un cas et en casser trois autres sans que rien ne le signale. Avec plusieurs skills enchaînés en pipeline, la dégradation se voit tard. SkillBench rend chaque modification vérifiable.

## Ce que fait SkillBench

1. **Décrit les cas en YAML** : la demande, des fichiers de départ éventuels et les vérifications.
2. **Exécute chaque cas dans un espace de travail neuf**, avec seulement le skill testé : ni vos réglages personnels ni vos autres skills ou serveurs MCP ne sont chargés.
3. **Répète les exécutions** (`runs`) et applique un **seuil de réussite** (`threshold`), car une réponse d'IA varie d'un essai à l'autre.
4. **Vérifie** la réponse et les fichiers produits (liste ci-dessous).
5. **Compare deux versions** : la version committée du skill contre la version en cours de modification (`diff`), ou deux résultats enregistrés (`compare`).
6. **Produit un rapport Markdown** (verdict par cas, taux avant et après, raisons des échecs, coût estimé) et un code de sortie utilisable en CI.

## Installation

Prérequis : Node.js 20+, Git, et [Claude Code](https://code.claude.com) installé et connecté.

```bash
git clone https://github.com/Prim-Spowa/SkillBench.git
cd SkillBench
npm ci
npm run build
npm link          # rend la commande `skillbench` disponible
```

## Démarrage

```bash
skillbench init                      # crée skillbench.yaml et un skill d'exemple
skillbench validate skillbench.yaml  # vérifie la suite, sans appeler Claude
skillbench run skillbench.yaml       # exécute les cas
# … modifiez SKILL.md …
skillbench diff skillbench.yaml      # avant (HEAD) contre après (copie de travail)
```

`diff` demande que le skill soit déjà committé dans un dépôt Git.

## Format d'une suite

```yaml
skill: ./skills/commit-message   # dossier contenant SKILL.md
runs: 3                          # exécutions par cas (défaut 1)
threshold: 0.66                  # part de réussites exigée (défaut 1)
model: sonnet                    # facultatif
timeout_seconds: 300             # par exécution (défaut 300)
max_budget_usd: 0.5              # plafond de dépense par exécution
allowed_tools: [Skill, Read, Glob, Grep, Write, Edit]   # valeur par défaut
cases:
  - name: correction de bug
    prompt: "/commit-message J'ai corrigé un plantage."
    fixtures: ./fixtures         # dossier copié dans l'espace de travail
    checks:
      - matches: "^fix"
      - max_words: 40
```

Les chemins sont relatifs au fichier YAML. Commencez la demande par `/nom-du-skill` pour l'appeler explicitement ; sans cela, `skill_used` vérifie qu'il se déclenche tout seul grâce à sa description.

## Vérifications disponibles

| Vérification | Réussit si |
|---|---|
| `contains: "texte"` | la réponse contient le texte (`ignore_case: true` possible) |
| `not_contains: "texte"` | la réponse ne le contient pas |
| `matches: "regex"` | l'expression correspond (`^` et `$` valent par ligne) |
| `section: "Résumé"` | un titre Markdown porte ce nom |
| `min_words: 10` / `max_words: 200` | la longueur de la réponse respecte la borne |
| `file_exists: notes.md` | le fichier a été créé |
| `file_contains: {path: notes.md, value: "x"}` | le fichier contient le texte |
| `skill_used: commit-message` | le skill a été déclenché par l'outil `Skill` |

`skill_used` ne convient pas aux demandes qui commencent par `/nom-du-skill` : le skill est alors injecté directement, sans appel à l'outil `Skill`.

## Commandes

| Commande | Effet |
|---|---|
| `init` | crée une suite d'exemple (n'écrase rien) |
| `validate <suite>` | contrôle la suite |
| `run <suite> [--label v2]` | exécute et enregistre dans `.skillbench/<skill>/<label>.json` |
| `compare <suite> <avant> <après> [--report r.md]` | compare deux résultats |
| `diff <suite> [--base <révision>] [--report r.md]` | compare une révision Git à la copie de travail |

Codes de sortie : `0` succès, `1` cas en échec (`run`) ou régression (`compare`, `diff`), `2` erreur d'utilisation.

Une **régression** est une baisse du taux de réussite d'un cas, même s'il reste au-dessus du seuil, ou un nouveau cas qui échoue. Avec peu d'exécutions, une baisse peut venir du hasard : augmentez `runs` avant de conclure.

## Sécurité et coût

- Chaque exécution **appelle réellement Claude** : `cas × runs` appels (le double avec `diff`). Le coût affiché est l'estimation de Claude Code.
- `Bash` n'est pas autorisé par défaut. Ne l'ajoutez à `allowed_tools` que pour un skill que vous avez relu : l'espace de travail temporaire n'est **pas** un bac à sable.
- N'exécutez pas une suite, un skill ou des fixtures d'une source inconnue : un dossier `.claude/` dans les fixtures peut déclencher des hooks sur votre machine.

## Développement

```bash
npm test      # compile et lance les tests Jasmine
```

```
src/suite.ts    lecture et validation du YAML
src/claude.ts   appel de `claude -p` et lecture du flux JSON
src/execute.ts  espaces de travail, répétitions, seuil
src/checks.ts   vérifications
src/compare.ts  régressions entre deux résultats
src/git.ts      version d'un skill à une révision Git
src/cli.ts      commandes
```

Documentation du projet : [`docs/`](docs/).
