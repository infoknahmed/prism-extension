import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Turn } from '../../packages/core/types.ts';

/** A Turn with the human judgement used to score the engine. */
export interface LabelledFixture extends Turn {
  id: string;
  human_label: 'pass' | 'fail';
  failure_type: string;
}

const here = dirname(fileURLToPath(import.meta.url));
export const FIXTURES_PATH = join(here, 'fixtures.json');

export function loadFixtures(path: string = FIXTURES_PATH): LabelledFixture[] {
  let raw: string;
  try {
    raw = readFileSync(path, 'utf8');
  } catch (error) {
    throw new Error(`Could not read fixtures at ${path}: ${String(error)}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Fixtures at ${path} are not valid JSON: ${String(error)}`);
  }

  if (!Array.isArray(parsed)) {
    throw new Error(`Fixtures at ${path} must be a JSON array.`);
  }

  return parsed as LabelledFixture[];
}

export function isEngineFailure(findings: Array<{ severity: string }>): boolean {
  return findings.some((finding) => finding.severity === 'error');
}
