import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { parse } from 'yaml';
import type { Check, Suite, TestCase } from './types.js';

export class SuiteError extends Error {}

const DEFAULT_TOOLS = ['Skill', 'Read', 'Glob', 'Grep', 'Write', 'Edit'];

function fail(file: string, message: string): never {
  throw new SuiteError(`${file} : ${message}`);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(file: string, value: unknown, what: string): string {
  if (typeof value !== 'string' || value.trim() === '') fail(file, `${what} doit être un texte non vide`);
  return value;
}

function positive(file: string, value: unknown, what: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) fail(file, `${what} doit être un nombre positif`);
  return value;
}

/** Transforme une entrée YAML `{ type: valeur }` en vérification typée. */
export function parseCheck(file: string, raw: unknown): Check {
  if (!isObject(raw)) fail(file, 'chaque vérification est un objet, par exemple `- contains: "texte"`');
  const keys = Object.keys(raw).filter((k) => k !== 'ignore_case');
  if (keys.length !== 1) fail(file, `une vérification a exactement un type (reçu : ${keys.join(', ') || 'aucun'})`);
  const type = keys[0];
  const value = raw[type];
  const ignoreCase = raw['ignore_case'] === true;
  switch (type) {
    case 'contains':
    case 'not_contains':
      return { type, value: text(file, value, type), ignoreCase };
    case 'matches': {
      const pattern = text(file, value, type);
      try {
        new RegExp(pattern, 'm');
      } catch {
        fail(file, `expression régulière invalide : ${pattern}`);
      }
      return { type, value: pattern };
    }
    case 'section':
    case 'file_exists':
    case 'skill_used':
      return { type, value: text(file, value, type) };
    case 'max_words':
    case 'min_words':
      return { type, value: positive(file, value, type) };
    case 'file_contains': {
      if (!isObject(value)) fail(file, 'file_contains attend `{ path, value }`');
      return { type, path: text(file, value['path'], 'file_contains.path'), value: text(file, value['value'], 'file_contains.value') };
    }
    default:
      fail(file, `type de vérification inconnu : ${type}`);
  }
}

/** Charge et valide une suite de tests. Les chemins sont relatifs au fichier YAML. */
export function loadSuite(path: string): Suite {
  const file = resolve(path);
  if (!existsSync(file)) fail(path, 'fichier introuvable');
  let doc: unknown;
  try {
    doc = parse(readFileSync(file, 'utf8'));
  } catch (error) {
    fail(path, `YAML illisible : ${(error as Error).message}`);
  }
  if (!isObject(doc)) fail(path, 'la suite doit être un objet YAML');

  const skillDir = resolve(dirname(file), text(path, doc['skill'], 'skill'));
  if (!existsSync(resolve(skillDir, 'SKILL.md'))) fail(path, `aucun SKILL.md dans ${skillDir}`);

  const rawCases = doc['cases'];
  if (!Array.isArray(rawCases) || rawCases.length === 0) fail(path, '`cases` doit contenir au moins un cas');

  const names = new Set<string>();
  const cases: TestCase[] = rawCases.map((raw, index) => {
    if (!isObject(raw)) fail(path, `le cas n°${index + 1} doit être un objet`);
    const name = text(path, raw['name'], `cases[${index}].name`);
    if (names.has(name)) fail(path, `deux cas portent le nom « ${name} »`);
    names.add(name);
    const checks = raw['checks'];
    if (!Array.isArray(checks) || checks.length === 0) fail(path, `le cas « ${name} » n'a aucune vérification`);
    let fixtures: string | undefined;
    if (raw['fixtures'] !== undefined) {
      fixtures = resolve(dirname(file), text(path, raw['fixtures'], 'fixtures'));
      if (!existsSync(fixtures) || !statSync(fixtures).isDirectory()) fail(path, `dossier de fixtures introuvable : ${fixtures}`);
    }
    return { name, prompt: text(path, raw['prompt'], `cases[${index}].prompt`), fixtures, checks: checks.map((c) => parseCheck(path, c)) };
  });

  const runs = doc['runs'] === undefined ? 1 : positive(path, doc['runs'], 'runs');
  if (!Number.isInteger(runs)) fail(path, 'runs doit être un entier');
  const threshold = doc['threshold'] === undefined ? 1 : positive(path, doc['threshold'], 'threshold');
  if (threshold > 1) fail(path, 'threshold doit être compris entre 0 (exclu) et 1');

  const tools = doc['allowed_tools'];
  if (tools !== undefined && (!Array.isArray(tools) || tools.some((t) => typeof t !== 'string'))) {
    fail(path, 'allowed_tools doit être une liste de noms d\'outils');
  }

  return {
    file,
    skill: basename(skillDir),
    skillDir,
    runs,
    threshold,
    model: doc['model'] === undefined ? undefined : text(path, doc['model'], 'model'),
    allowedTools: (tools as string[] | undefined) ?? DEFAULT_TOOLS,
    timeoutSeconds: doc['timeout_seconds'] === undefined ? 300 : positive(path, doc['timeout_seconds'], 'timeout_seconds'),
    maxBudgetUsd: doc['max_budget_usd'] === undefined ? undefined : positive(path, doc['max_budget_usd'], 'max_budget_usd'),
    cases,
  };
}
