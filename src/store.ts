import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { SuiteResult } from './types.js';

export const RESULTS_DIR = '.skillbench';

function path(root: string, skill: string, label: string): string {
  if (!/^[\w.-]+$/.test(label) || label.startsWith('.')) throw new Error(`étiquette invalide : « ${label} » (lettres, chiffres, . _ -)`);
  return join(root, RESULTS_DIR, skill, `${label}.json`);
}

export function save(root: string, result: SuiteResult): string {
  const file = path(root, result.skill, result.label);
  mkdirSync(join(root, RESULTS_DIR, result.skill), { recursive: true });
  writeFileSync(file, JSON.stringify(result, null, 2) + '\n');
  return resolve(file);
}

export function load(root: string, skill: string, label: string): SuiteResult {
  const file = path(root, skill, label);
  if (!existsSync(file)) throw new Error(`aucun résultat « ${label} » pour ${skill} (${file})`);
  return JSON.parse(readFileSync(file, 'utf8')) as SuiteResult;
}
