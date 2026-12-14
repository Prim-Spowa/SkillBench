import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { evaluate } from './checks.js';
import type { CaseResult, Runner, Suite, SuiteResult, TestCase } from './types.js';

function files(dir: string): string[] {
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? files(path) : [path];
    });
}

/** Empreinte courte du contenu d'un skill : change dès qu'un de ses fichiers change. */
export function hashSkill(skillDir: string): string {
  const hash = createHash('sha256');
  for (const file of files(skillDir)) {
    hash.update(relative(skillDir, file).replaceAll('\\', '/')).update('\0').update(readFileSync(file)).update('\0');
  }
  return hash.digest('hex').slice(0, 12);
}

async function runCase(suite: Suite, test: TestCase, runner: Runner, skillDir: string): Promise<CaseResult> {
  const failures = new Set<string>();
  let successes = 0;
  let costUsd = 0;
  let durationMs = 0;
  for (let i = 0; i < suite.runs; i++) {
    // Un espace de travail neuf par exécution : aucune exécution n'influence la suivante.
    const cwd = mkdtempSync(join(tmpdir(), 'skillbench-'));
    try {
      if (test.fixtures) cpSync(test.fixtures, cwd, { recursive: true });
      cpSync(skillDir, join(cwd, '.claude', 'skills', suite.skill), { recursive: true });
      const execution = await runner.run({
        prompt: test.prompt,
        cwd,
        model: suite.model,
        allowedTools: suite.allowedTools,
        timeoutSeconds: suite.timeoutSeconds,
        maxBudgetUsd: suite.maxBudgetUsd,
      });
      costUsd += execution.costUsd;
      durationMs += execution.durationMs;
      const reasons = execution.error
        ? [execution.error]
        : test.checks.map((c) => evaluate(c, execution, cwd)).filter((r): r is string => r !== undefined);
      if (reasons.length === 0) successes++;
      reasons.forEach((r) => failures.add(r));
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }
  const passRate = successes / suite.runs;
  return { name: test.name, passed: passRate >= suite.threshold, passRate, runs: suite.runs, failures: [...failures], costUsd, durationMs };
}

/** Exécute tous les cas d'une suite contre la version du skill située dans `skillDir`. */
export async function runSuite(
  suite: Suite,
  runner: Runner,
  options: { label: string; skillDir?: string; onCase?: (result: CaseResult) => void },
): Promise<SuiteResult> {
  const skillDir = options.skillDir ?? suite.skillDir;
  const cases: CaseResult[] = [];
  for (const test of suite.cases) {
    const result = await runCase(suite, test, runner, skillDir);
    options.onCase?.(result);
    cases.push(result);
  }
  return { label: options.label, skill: suite.skill, skillHash: hashSkill(skillDir), date: new Date().toISOString(), model: suite.model, cases };
}
