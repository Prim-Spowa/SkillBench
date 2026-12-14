import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import type { Check, Execution } from './types.js';

/** Chemin d'un fichier produit, limité à l'espace de travail (liens symboliques compris). */
function inside(cwd: string, path: string): string | undefined {
  const target = resolve(cwd, path);
  if (!existsSync(target)) return undefined;
  const real = realpathSync(target);
  return real.startsWith(realpathSync(cwd) + sep) ? real : undefined;
}

function words(value: string): number {
  return value.split(/\s+/).filter(Boolean).length;
}

/** Retourne `undefined` si la vérification passe, sinon la raison de l'échec. */
export function evaluate(check: Check, execution: Execution, cwd: string): string | undefined {
  const { output } = execution;
  switch (check.type) {
    case 'contains':
    case 'not_contains': {
      const haystack = check.ignoreCase ? output.toLowerCase() : output;
      const needle = check.ignoreCase ? check.value.toLowerCase() : check.value;
      const found = haystack.includes(needle);
      if (check.type === 'contains') return found ? undefined : `texte absent : « ${check.value} »`;
      return found ? `texte interdit présent : « ${check.value} »` : undefined;
    }
    case 'matches':
      return new RegExp(check.value, 'm').test(output) ? undefined : `aucune correspondance avec /${check.value}/`;
    case 'section': {
      const wanted = check.value.trim().toLowerCase();
      const found = output.split('\n').some((line) => /^#{1,6}\s/.test(line) && line.replace(/^#+/, '').trim().toLowerCase() === wanted);
      return found ? undefined : `section absente : « ${check.value} »`;
    }
    case 'max_words':
      return words(output) <= check.value ? undefined : `${words(output)} mots, maximum ${check.value}`;
    case 'min_words':
      return words(output) >= check.value ? undefined : `${words(output)} mots, minimum ${check.value}`;
    case 'file_exists':
      return inside(cwd, check.value) ? undefined : `fichier non créé : ${check.value}`;
    case 'file_contains': {
      const file = inside(cwd, check.path);
      if (!file) return `fichier non créé : ${check.path}`;
      return readFileSync(file, 'utf8').includes(check.value) ? undefined : `« ${check.value} » absent de ${check.path}`;
    }
    case 'skill_used':
      // Un skill peut être préfixé par son plugin (`plugin:nom`).
      return execution.skillsUsed.some((s) => s === check.value || s.endsWith(`:${check.value}`))
        ? undefined
        : `le skill « ${check.value} » n'a pas été déclenché`;
  }
}
