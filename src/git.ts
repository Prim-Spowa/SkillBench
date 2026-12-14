import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';

function git(cwd: string, args: string[]): Buffer {
  return execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
}

/**
 * Reconstitue le dossier d'un skill tel qu'il était à une révision Git,
 * sans toucher à la copie de travail.
 */
export function checkoutSkill(skillDir: string, ref: string): { dir: string; cleanup: () => void } {
  if (ref.startsWith('-')) throw new Error(`révision Git invalide : ${ref}`);
  const real = realpathSync(skillDir);
  const top = realpathSync(git(real, ['rev-parse', '--show-toplevel']).toString().trim());
  const prefix = relative(top, real).replaceAll('\\', '/');
  const sha = git(top, ['rev-parse', '--verify', `${ref}^{commit}`]).toString().trim();
  const listed = git(top, ['ls-tree', '-r', '-z', '--name-only', sha, '--', prefix || '.']).toString().split('\0').filter(Boolean);
  if (listed.length === 0) throw new Error(`le skill n'existe pas à la révision ${ref}`);

  const root = mkdtempSync(join(tmpdir(), 'skillbench-ref-'));
  const dir = join(root, basename(real));
  for (const file of listed) {
    const target = join(dir, prefix ? file.slice(prefix.length + 1) : file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, git(top, ['cat-file', 'blob', `${sha}:${file}`]));
  }
  return { dir, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}
