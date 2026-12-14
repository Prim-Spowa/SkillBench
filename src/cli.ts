#!/usr/bin/env node
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { ClaudeRunner } from './claude.js';
import { compare, hasRegression } from './compare.js';
import { runSuite } from './execute.js';
import { checkoutSkill } from './git.js';
import { caseLine, markdown, summary } from './report.js';
import { load, save } from './store.js';
import { loadSuite } from './suite.js';
import type { Suite, SuiteResult } from './types.js';

const HELP = `SkillBench : tests de non-régression pour les skills Claude Code

Usage
  skillbench init                               crée une suite d'exemple
  skillbench validate <suite.yaml>              vérifie la suite sans appeler Claude
  skillbench run <suite.yaml> [--label nom]     exécute la suite et enregistre le résultat
  skillbench compare <suite.yaml> <avant> <après>   compare deux résultats enregistrés
  skillbench diff <suite.yaml> [--base HEAD]    compare la version Git <base> à la copie de travail

Options
  --report <fichier.md>   écrit le rapport de comparaison (compare, diff)

Codes de sortie : 0 succès · 1 échec ou régression · 2 erreur d'utilisation`;

const EXAMPLE_SKILL = `---
name: mon-skill
description: Rédige un message de commit à partir d'une description de changement.
---

Réponds uniquement par un message de commit au format Conventional Commits.
`;

const EXAMPLE_SUITE = `skill: ./skills/mon-skill
runs: 3
threshold: 0.66
cases:
  - name: correction de bug
    prompt: "/mon-skill J'ai corrigé un plantage quand la liste est vide."
    checks:
      - matches: "^fix(\\\\(.+\\\\))?: "
      - max_words: 40
`;

function init(): void {
  if (existsSync('skillbench.yaml') || existsSync('skills/mon-skill/SKILL.md')) throw new Error('des fichiers existent déjà, rien n\'a été écrit');
  mkdirSync('skills/mon-skill', { recursive: true });
  writeFileSync('skills/mon-skill/SKILL.md', EXAMPLE_SKILL);
  writeFileSync('skillbench.yaml', EXAMPLE_SUITE);
  console.log('Créé : skillbench.yaml et skills/mon-skill/SKILL.md');
}

async function execute(suite: Suite, label: string, skillDir?: string): Promise<SuiteResult> {
  console.log(`\n${label} : ${suite.cases.length} cas × ${suite.runs} exécution(s)`);
  const result = await runSuite(suite, new ClaudeRunner(), { label, skillDir, onCase: (c) => console.log(caseLine(c)) });
  save(process.cwd(), result);
  console.log(summary(result));
  return result;
}

function report(base: SuiteResult, head: SuiteResult, file?: string): number {
  const lines = compare(base, head);
  const text = markdown(base, head, lines);
  if (file) writeFileSync(file, text);
  console.log('\n' + text);
  return hasRegression(lines) ? 1 : 0;
}

export async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { label: { type: 'string' }, base: { type: 'string' }, report: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
  });
  const [command, file, ...rest] = positionals;
  if (values.help || !command) {
    console.log(HELP);
    return 0;
  }
  if (command === 'init') {
    init();
    return 0;
  }
  if (!['validate', 'run', 'compare', 'diff'].includes(command) || !file) {
    console.error(HELP);
    return 2;
  }
  const suite = loadSuite(file);
  switch (command) {
    case 'validate':
      console.log(`Suite valide : ${suite.cases.length} cas pour le skill ${suite.skill}.`);
      return 0;
    case 'run': {
      const result = await execute(suite, values.label ?? 'latest');
      return result.cases.every((c) => c.passed) ? 0 : 1;
    }
    case 'compare': {
      if (rest.length !== 2) throw new Error('compare attend deux étiquettes : <avant> <après>');
      return report(load(process.cwd(), suite.skill, rest[0]), load(process.cwd(), suite.skill, rest[1]), values.report);
    }
    default: {
      const previous = checkoutSkill(suite.skillDir, values.base ?? 'HEAD');
      try {
        const base = await execute(suite, 'base', previous.dir);
        const head = await execute(suite, 'head');
        return report(base, head, values.report);
      } finally {
        previous.cleanup();
      }
    }
  }
}

main(process.argv.slice(2)).then(
  (code) => (process.exitCode = code),
  (error: Error) => {
    console.error(`Erreur : ${error.message}`);
    process.exitCode = 2;
  },
);
