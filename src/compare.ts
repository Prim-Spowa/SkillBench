import type { CaseResult, SuiteResult } from './types.js';

export type Verdict = 'regression' | 'improvement' | 'same' | 'new' | 'removed';

export interface Line {
  name: string;
  verdict: Verdict;
  base?: CaseResult;
  head?: CaseResult;
}

/** Compare deux résultats, cas par cas (appariés par nom). */
export function compare(base: SuiteResult, head: SuiteResult): Line[] {
  if (base.skill !== head.skill) throw new Error(`résultats de deux skills différents : ${base.skill} et ${head.skill}`);
  const before = new Map(base.cases.map((c) => [c.name, c]));
  const lines: Line[] = head.cases.map((current) => {
    const previous = before.get(current.name);
    before.delete(current.name);
    if (!previous) return { name: current.name, verdict: 'new', head: current };
    let verdict: Verdict = 'same';
    if (current.passRate < previous.passRate) verdict = 'regression';
    else if (current.passRate > previous.passRate) verdict = 'improvement';
    return { name: current.name, verdict, base: previous, head: current };
  });
  for (const previous of before.values()) lines.push({ name: previous.name, verdict: 'removed', base: previous });
  return lines;
}

/** Une baisse du taux de réussite, ou un nouveau cas qui échoue, bloque. */
export function hasRegression(lines: Line[]): boolean {
  return lines.some((l) => l.verdict === 'regression' || (l.verdict === 'new' && !l.head?.passed));
}
