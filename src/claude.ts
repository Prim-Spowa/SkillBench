import { spawn } from 'node:child_process';
import type { Execution, RunRequest, Runner } from './types.js';

/** Lit la sortie `--output-format stream-json` : un événement JSON par ligne. */
export function parseStream(stdout: string): Omit<Execution, 'durationMs'> & { durationMs?: number } {
  const skills = new Set<string>();
  let result: Record<string, any> | undefined;
  for (const line of stdout.split('\n')) {
    let event: Record<string, any>;
    try {
      event = JSON.parse(line);
    } catch {
      continue; // lignes vides ou messages non JSON
    }
    if (event?.type === 'assistant') {
      for (const block of event.message?.content ?? []) {
        if (block?.type === 'tool_use' && block.name === 'Skill') {
          const name = block.input?.skill ?? block.input?.command;
          if (typeof name === 'string') skills.add(name.replace(/^\//, ''));
        }
      }
    }
    if (event?.type === 'result') result = event;
  }
  if (!result) return { output: '', skillsUsed: [...skills], costUsd: 0, error: 'aucun résultat renvoyé par Claude Code' };
  const failed = result.is_error === true || (result.subtype && result.subtype !== 'success');
  return {
    output: typeof result.result === 'string' ? result.result : '',
    skillsUsed: [...skills],
    costUsd: Number(result.total_cost_usd) || 0,
    durationMs: Number(result.duration_ms) || undefined,
    error: failed ? `Claude Code a signalé une erreur (${result.subtype ?? 'inconnue'}) ${String(result.result ?? '').slice(0, 200)}`.trim() : undefined,
  };
}

/** Exécute Claude Code en mode non interactif. */
export class ClaudeRunner implements Runner {
  constructor(private readonly bin = process.env['SKILLBENCH_CLAUDE_BIN'] ?? 'claude') {}

  args(request: RunRequest): string[] {
    const args = [
      '-p',
      '--output-format', 'stream-json',
      '--verbose',
      // Seuls les réglages et skills de l'espace de travail sont chargés : le test ne dépend pas de la machine.
      '--setting-sources', 'project',
      '--strict-mcp-config',
      '--no-session-persistence',
      '--permission-mode', 'acceptEdits',
      '--allowedTools', request.allowedTools.join(','),
    ];
    if (request.model) args.push('--model', request.model);
    if (request.maxBudgetUsd) args.push('--max-budget-usd', String(request.maxBudgetUsd));
    return args;
  }

  run(request: RunRequest): Promise<Execution> {
    const started = Date.now();
    return new Promise((done) => {
      // La demande passe par stdin : pas d'interprétation par un shell, pas de confusion avec une option.
      const child = spawn(this.bin, this.args(request), { cwd: request.cwd, stdio: ['pipe', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, request.timeoutSeconds * 1000);
      const finish = (execution: Execution) => {
        clearTimeout(timer);
        done(execution);
      };
      child.stdout.setEncoding('utf8').on('data', (d) => (stdout += d));
      child.stderr.setEncoding('utf8').on('data', (d) => (stderr += d));
      child.stdin.on('error', () => {}); // le processus peut se fermer avant d'avoir tout lu
      child.on('error', (error) =>
        finish({ output: '', skillsUsed: [], costUsd: 0, durationMs: Date.now() - started, error: `impossible de lancer « ${this.bin} » : ${error.message}` }),
      );
      child.on('close', (code) => {
        const parsed = parseStream(stdout);
        let error = parsed.error;
        if (timedOut) error = `délai dépassé (${request.timeoutSeconds} s)`;
        else if (code !== 0) error = `${parsed.error ?? 'échec de Claude Code'} (code ${code}) ${stderr.trim().slice(0, 300)}`.trim();
        finish({ ...parsed, durationMs: parsed.durationMs ?? Date.now() - started, error });
      });
      child.stdin.end(request.prompt);
    });
  }
}
