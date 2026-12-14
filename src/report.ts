import { hasRegression, type Line } from './compare.js';
import type { CaseResult, SuiteResult } from './types.js';

const percent = (rate: number) => `${Math.round(rate * 100)} %`;
const dollars = (value: number) => `${value.toFixed(3)} $`;
/** Empêche un nom de cas ou un message de casser le tableau Markdown. */
const cell = (value: string) => value.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');

export function caseLine(result: CaseResult): string {
  const head = `${result.passed ? 'OK   ' : 'ÉCHEC'} ${result.name} (${percent(result.passRate)} sur ${result.runs})`;
  return [head, ...(result.passed ? [] : result.failures.map((f) => `        ${f}`))].join('\n');
}

export function summary(result: SuiteResult): string {
  const passed = result.cases.filter((c) => c.passed).length;
  const cost = result.cases.reduce((sum, c) => sum + c.costUsd, 0);
  return `${passed}/${result.cases.length} cas réussis · skill ${result.skill} (${result.skillHash}) · coût estimé ${dollars(cost)}`;
}

const LABELS = { regression: 'Régression', improvement: 'Amélioration', same: 'Stable', new: 'Nouveau', removed: 'Supprimé' };

export function markdown(base: SuiteResult, head: SuiteResult, lines: Line[]): string {
  const total = (r: SuiteResult) => r.cases.reduce((sum, c) => sum + c.costUsd, 0);
  const rows = lines.map(
    (l) =>
      `| ${cell(l.name)} | ${LABELS[l.verdict]} | ${l.base ? percent(l.base.passRate) : '—'} | ${l.head ? percent(l.head.passRate) : '—'} | ${
        l.head && !l.head.passed ? cell(l.head.failures.join(' ; ')) : ''
      } |`,
  );
  return [
    `## SkillBench : ${head.skill}`,
    '',
    hasRegression(lines) ? '**Régression détectée.**' : '**Aucune régression.**',
    '',
    `Référence \`${cell(base.label)}\` (${base.skillHash}) → \`${cell(head.label)}\` (${head.skillHash}). Coût estimé : ${dollars(total(base))} → ${dollars(total(head))}.`,
    '',
    '| Cas | Verdict | Avant | Après | Détail |',
    '|---|---|---|---|---|',
    ...rows,
    '',
  ].join('\n');
}
