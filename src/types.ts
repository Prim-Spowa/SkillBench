/** Une vérification appliquée au résultat d'une exécution. */
export type Check =
  | { type: 'contains'; value: string; ignoreCase: boolean }
  | { type: 'not_contains'; value: string; ignoreCase: boolean }
  | { type: 'matches'; value: string }
  | { type: 'section'; value: string }
  | { type: 'max_words'; value: number }
  | { type: 'min_words'; value: number }
  | { type: 'file_exists'; value: string }
  | { type: 'file_contains'; path: string; value: string }
  | { type: 'skill_used'; value: string };

export interface TestCase {
  name: string;
  prompt: string;
  /** Dossier (relatif à la suite) copié dans l'espace de travail avant l'exécution. */
  fixtures?: string;
  checks: Check[];
}

export interface Suite {
  /** Chemin absolu du fichier YAML. */
  file: string;
  /** Nom du skill testé (nom du dossier). */
  skill: string;
  /** Chemin absolu du dossier du skill. */
  skillDir: string;
  runs: number;
  /** Part minimale d'exécutions réussies pour qu'un cas passe (0 à 1). */
  threshold: number;
  model?: string;
  allowedTools: string[];
  timeoutSeconds: number;
  maxBudgetUsd?: number;
  cases: TestCase[];
}

/** Ce qu'une exécution de Claude Code a produit. */
export interface Execution {
  output: string;
  skillsUsed: string[];
  costUsd: number;
  durationMs: number;
  /** Renseigné quand l'exécution elle-même a échoué (délai, erreur CLI…). */
  error?: string;
}

export interface RunRequest {
  prompt: string;
  cwd: string;
  model?: string;
  allowedTools: string[];
  timeoutSeconds: number;
  maxBudgetUsd?: number;
}

export interface Runner {
  run(request: RunRequest): Promise<Execution>;
}

export interface CaseResult {
  name: string;
  passed: boolean;
  passRate: number;
  runs: number;
  /** Raisons d'échec distinctes, toutes exécutions confondues. */
  failures: string[];
  costUsd: number;
  durationMs: number;
}

export interface SuiteResult {
  label: string;
  skill: string;
  /** Empreinte du contenu du skill au moment de l'exécution. */
  skillHash: string;
  date: string;
  model?: string;
  cases: CaseResult[];
}
