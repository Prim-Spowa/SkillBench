import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate } from '../src/checks.js';
import { ClaudeRunner, parseStream } from '../src/claude.js';
import { compare, hasRegression } from '../src/compare.js';
import { hashSkill, runSuite } from '../src/execute.js';
import { checkoutSkill } from '../src/git.js';
import { markdown } from '../src/report.js';
import { load, save } from '../src/store.js';
import { loadSuite, parseCheck } from '../src/suite.js';
import type { Execution, RunRequest, SuiteResult } from '../src/types.js';

const CLI = fileURLToPath(new URL('../src/cli.js', import.meta.url));
const execution = (output: string, extra: Partial<Execution> = {}): Execution => ({ output, skillsUsed: [], costUsd: 0, durationMs: 1, ...extra });

function project(yaml = 'skill: ./demo\ncases:\n  - name: a\n    prompt: bonjour\n    checks:\n      - contains: OK\n'): string {
  const dir = mkdtempSync(join(tmpdir(), 'sb-spec-'));
  mkdirSync(join(dir, 'demo'));
  writeFileSync(join(dir, 'demo', 'SKILL.md'), 'Réponds OK\n');
  writeFileSync(join(dir, 'suite.yaml'), yaml);
  return dir;
}

/** Faux `claude` : répond avec le contenu du SKILL.md présent dans l'espace de travail. */
function fakeClaude(dir: string): string {
  const bin = join(dir, 'claude-fake.cjs');
  writeFileSync(
    bin,
    `#!/usr/bin/env node
const skill = require('fs').readFileSync('.claude/skills/demo/SKILL.md', 'utf8');
console.log(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'demo' } }] } }));
console.log(JSON.stringify({ type: 'result', subtype: 'success', result: skill, total_cost_usd: 0.01, duration_ms: 5 }));
`,
  );
  chmodSync(bin, 0o755);
  return bin;
}

describe('suite', () => {
  it('charge une suite et applique les valeurs par défaut', () => {
    const suite = loadSuite(join(project(), 'suite.yaml'));
    expect(suite.skill).toBe('demo');
    expect([suite.runs, suite.threshold, suite.timeoutSeconds]).toEqual([1, 1, 300]);
    expect(suite.allowedTools).not.toContain('Bash');
  });
  it('refuse les suites incohérentes avec un message clair', () => {
    for (const [yaml, message] of [
      ['skill: ./absent\ncases: []\n', 'aucun SKILL.md'],
      ['skill: ./demo\ncases: []\n', 'au moins un cas'],
      ['skill: ./demo\nthreshold: 2\ncases:\n  - {name: a, prompt: p, checks: [{contains: x}]}\n', 'threshold'],
      ['skill: ./demo\ncases:\n  - {name: a, prompt: p, checks: [{inconnu: x}]}\n', 'inconnu'],
    ]) {
      expect(() => loadSuite(join(project(yaml), 'suite.yaml'))).toThrowError(new RegExp(message));
    }
    expect(() => parseCheck('f', { matches: '(' })).toThrowError(/invalide/);
  });
});

describe('vérifications', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'sb-check-'));
  writeFileSync(join(cwd, 'out.txt'), 'bonjour');
  const check = (raw: unknown, e: Execution) => evaluate(parseCheck('f', raw), e, cwd);

  it('vérifie texte, sections et longueur', () => {
    const e = execution('## Résumé\nTout va bien');
    expect(check({ contains: 'TOUT', ignore_case: true }, e)).toBeUndefined();
    expect(check({ not_contains: 'bien' }, e)).toContain('interdit');
    expect(check({ section: 'résumé' }, e)).toBeUndefined();
    expect(check({ section: 'Tout va bien' }, e)).toContain('absente');
    expect(check({ max_words: 2 }, e)).toContain('maximum');
    expect(check({ min_words: 2 }, e)).toBeUndefined();
  });
  it('vérifie les fichiers et le déclenchement du skill', () => {
    const e = execution('', { skillsUsed: ['plugin:demo'] });
    expect(check({ file_exists: 'out.txt' }, e)).toBeUndefined();
    expect(check({ file_contains: { path: 'out.txt', value: 'jour' } }, e)).toBeUndefined();
    expect(check({ skill_used: 'demo' }, e)).toBeUndefined();
    expect(check({ skill_used: 'autre' }, e)).toContain('déclenché');
  });
  it('ignore les fichiers hors de l\'espace de travail', () => {
    symlinkSync('/etc/hostname', join(cwd, 'lien'));
    expect(check({ file_exists: 'lien' }, execution(''))).toContain('non créé');
    expect(check({ file_exists: '../../etc/hostname' }, execution(''))).toContain('non créé');
  });
});

describe('Claude Code', () => {
  it('lit le résultat, le coût et les skills déclenchés', () => {
    const out = [
      'bruit',
      JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'demo' } }] } }),
      JSON.stringify({ type: 'result', subtype: 'success', result: 'fin', total_cost_usd: 0.2 }),
    ].join('\n');
    expect(parseStream(out)).toEqual(jasmine.objectContaining({ output: 'fin', costUsd: 0.2, skillsUsed: ['demo'], error: undefined }));
    expect(parseStream('').error).toContain('aucun résultat');
    expect(parseStream(JSON.stringify({ type: 'result', subtype: 'error_max_budget_usd' })).error).toContain('error_max_budget_usd');
  });
  it('isole l\'exécution des réglages de la machine et ne met pas la demande en argument', () => {
    const request: RunRequest = { prompt: 'secret', cwd: '.', allowedTools: ['Read'], timeoutSeconds: 1 };
    const args = new ClaudeRunner('claude').args(request);
    expect(args).toContain('--strict-mcp-config');
    expect(args[args.indexOf('--setting-sources') + 1]).toBe('project');
    expect(args).not.toContain('secret');
  });
  it('signale un binaire absent', async () => {
    const result = await new ClaudeRunner('/n/existe/pas').run({ prompt: 'p', cwd: '.', allowedTools: [], timeoutSeconds: 5 });
    expect(result.error).toContain('impossible de lancer');
  });
});

describe('exécution et comparaison', () => {
  const result = (label: string, rates: Record<string, number>): SuiteResult => ({
    label, skill: 'demo', skillHash: label, date: '',
    cases: Object.entries(rates).map(([name, passRate]) => ({ name, passRate, passed: passRate >= 1, runs: 2, failures: ['a|b'], costUsd: 0, durationMs: 0 })),
  });

  it('applique le seuil de réussite sur plusieurs exécutions', async () => {
    const dir = project('skill: ./demo\nruns: 2\nthreshold: 0.5\ncases:\n  - {name: a, prompt: p, checks: [{contains: OK}]}\n');
    let n = 0;
    const runner = { run: async () => execution(n++ === 0 ? 'OK' : 'non') };
    const [c] = (await runSuite(loadSuite(join(dir, 'suite.yaml')), runner, { label: 'x' })).cases;
    expect([c.passed, c.passRate, c.failures.length]).toEqual([true, 0.5, 1]);
  });
  it('détecte les régressions, les nouveaux cas en échec et les cas supprimés', () => {
    const lines = compare(result('v1', { a: 1, b: 0.5, c: 1 }), result('v2', { a: 0.5, b: 1, d: 0 }));
    expect(lines.map((l) => l.verdict)).toEqual(['regression', 'improvement', 'new', 'removed']);
    expect(hasRegression(lines)).toBeTrue();
    expect(hasRegression(compare(result('v1', { a: 1 }), result('v2', { a: 1 })))).toBeFalse();
    expect(markdown(result('v1', { a: 1 }), result('v2', { a: 0 }), compare(result('v1', { a: 1 }), result('v2', { a: 0 })))).toContain('a\\|b');
  });
  it('enregistre et relit un résultat, sans sortir du dossier', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sb-store-'));
    save(dir, result('v1', { a: 1 }));
    expect(load(dir, 'demo', 'v1').cases.length).toBe(1);
    expect(() => load(dir, 'demo', '../x')).toThrowError(/invalide/);
  });
});

describe('versions Git', () => {
  it('compare la version committée à la copie de travail', () => {
    const dir = project();
    const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, stdio: 'pipe' });
    git('init', '-q');
    git('add', '.');
    git('commit', '-qm', 'v1');
    const before = hashSkill(join(dir, 'demo'));
    writeFileSync(join(dir, 'demo', 'SKILL.md'), 'Réponds NON\n');

    const previous = checkoutSkill(join(dir, 'demo'), 'HEAD');
    expect(hashSkill(previous.dir)).toBe(before);
    expect(readFileSync(join(previous.dir, 'SKILL.md'), 'utf8')).toBe('Réponds OK\n');
    previous.cleanup();
    expect(() => checkoutSkill(join(dir, 'demo'), '--output=x')).toThrowError(/invalide/);

    // Bout en bout : le CLI doit sortir en 1 quand la modification casse le cas.
    const run = spawnSync('node', [CLI, 'diff', 'suite.yaml', '--report', 'r.md'], {
      cwd: dir, encoding: 'utf8', env: { ...process.env, SKILLBENCH_CLAUDE_BIN: fakeClaude(dir) },
    });
    expect(run.status).withContext(run.stdout + run.stderr).toBe(1);
    expect(readFileSync(join(dir, 'r.md'), 'utf8')).toContain('Régression détectée');
    rmSync(dir, { recursive: true, force: true });
  });
});
