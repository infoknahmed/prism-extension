import { extractConstraints } from './constraint-extractor.ts';
import type { Finding, Turn } from './types.ts';

/**
 * Attribute an adherence failure to either unclear intent or model capability.
 *
 * Pure and synchronous: no DOM, no browser APIs, no I/O.
 */

const CAPABILITY_BOUND = 'Capability-bound: Model ignored explicit instructions.';
const INTENT_GAP = 'Intent-gap: Model lacked clear formatting instructions.';

function categoryOf(finding: Finding): string {
  const prefix = finding.id.split('-')[0].toLowerCase();
  if (
    prefix === 'length' ||
    prefix === 'format' ||
    prefix === 'inclusion' ||
    prefix === 'exclusion'
  ) {
    return prefix;
  }

  const message = finding.message.toLowerCase();
  if (/(word|sentence|paragraph|character|paragraph)/.test(message)) return 'length';
  if (/(json|bullet|markdown|table|code block|format)/.test(message)) return 'format';
  return '';
}

function statedInPrompt(turn: Turn, category: string): boolean {
  if (category.length === 0) return false;
  return extractConstraints(turn.prompt).some(
    (constraint) => constraint.type.toLowerCase() === category,
  );
}

export function attributeFailure(turn: Turn, findings: Finding[]): string {
  const finding = findings.find((item) => item.severity === 'error') || findings[0];
  if (!finding) return CAPABILITY_BOUND;

  const category = categoryOf(finding);
  const stated = statedInPrompt(turn, category);

  // A violated length or formatting constraint that was never written down is
  // an intent gap. If the prompt did state it, the model simply missed it.
  return stated ? CAPABILITY_BOUND : INTENT_GAP;
}
