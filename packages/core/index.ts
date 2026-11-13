import { attributeFailure } from './attribution.ts';
import { checkAdherence } from './adherence-checker.ts';
import { extractConstraints } from './constraint-extractor.ts';
import type { Constraint, Finding, Turn } from './types.ts';

export type { Constraint, Finding, Turn } from './types.ts';
export { checkAdherence } from './adherence-checker.ts';
export { extractConstraints } from './constraint-extractor.ts';
export { attributeFailure } from './attribution.ts';

function mergeConstraints(
  declared: Constraint[] | undefined,
  extracted: Constraint[],
): Constraint[] {
  const merged: Constraint[] = [];
  const seen = new Set<string>();

  for (const constraint of [...(declared || []), ...extracted]) {
    const key = `${constraint.type}:${constraint.text.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(constraint);
  }

  return merged;
}

/**
 * Analyze a single turn: list its checkable constraints as info findings and
 * report any constraint the response violates as an error finding, attributed
 * to either unclear intent or model capability.
 *
 * Pure and synchronous: no DOM, no browser APIs, no I/O.
 */
export function analyzeTurn(turn: Turn): Finding[] {
  const extracted = extractConstraints(turn.prompt);
  const constraints = mergeConstraints(turn.constraints, extracted);
  const scopedTurn: Turn = { ...turn, constraints };

  const findings: Finding[] = constraints.map((constraint) => ({
    id: `constraint-${constraint.id}`,
    severity: 'info',
    message: `Constraint (${constraint.type}): ${constraint.text}`,
  }));

  for (const violation of checkAdherence(scopedTurn)) {
    findings.push({
      ...violation,
      attribution: attributeFailure(scopedTurn, [violation]),
    });
  }

  return findings;
}
