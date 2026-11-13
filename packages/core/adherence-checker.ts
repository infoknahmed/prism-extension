import { extractConstraints } from './constraint-extractor.ts';
import type { Constraint, Finding, Turn } from './types.ts';

/**
 * Check a response against the constraints attached to a turn.
 *
 * Pure and synchronous: no DOM, no browser APIs, no I/O.
 */

interface Limit {
  op: 'max' | 'exact';
  amount: number;
  unit: string;
}

const LIMIT_TEXT = /^(exactly|at most)\s+(\d{1,6})\s+([a-z]+(?:\s+[a-z]+)?)$/i;

function parseLimit(text: string): Limit | null {
  const canonical = text.match(LIMIT_TEXT);
  if (canonical) {
    return {
      op: canonical[1].toLowerCase() === 'exactly' ? 'exact' : 'max',
      amount: Number(canonical[2]),
      unit: normalizeUnit(canonical[3]),
    };
  }

  const loose = text.match(/(\d{1,6})\s+(words?|sentences?|paragraphs?|bullets?|items?|characters?|chars?|lines?|tokens?)/i);
  if (!loose) return null;

  return {
    op: /exactly|precisely/i.test(text) ? 'exact' : 'max',
    amount: Number(loose[1]),
    unit: normalizeUnit(loose[2]),
  };
}

function normalizeUnit(unit: string): string {
  const lower = unit.toLowerCase().replace(/\s+/g, ' ');
  if (lower === 'chars' || lower === 'char') return 'character';
  if (lower === 'bullet' || lower === 'bullet point') return 'item';
  return lower.replace(/s$/, '');
}

function pluralUnit(unit: string): string {
  if (unit === 'character') return 'characters';
  return `${unit}s`;
}

function countWords(text: string): number {
  const matches = text.trim().match(/\S+/g);
  return matches ? matches.length : 0;
}

function countSentences(text: string): number {
  return text
    .trim()
    .split(/[.!?]+/)
    .filter((part) => part.trim().length > 0).length;
}

function countParagraphs(text: string): number {
  return text
    .trim()
    .split(/\n\s*\n/)
    .filter((part) => part.trim().length > 0).length;
}

function countItems(text: string): number {
  return text
    .split(/\r?\n/)
    .filter((line) => /^\s*(?:[-*•]|\d+[.)])\s+\S/.test(line)).length;
}

function countUnits(unit: string, text: string): number | null {
  switch (unit) {
    case 'word':
      return countWords(text);
    case 'sentence':
      return countSentences(text);
    case 'paragraph':
      return countParagraphs(text);
    case 'item':
      return countItems(text);
    case 'line':
      return text.trim().length === 0 ? 0 : text.trim().split(/\r?\n/).length;
    case 'character':
      return text.length;
    case 'token':
      return Math.ceil(countWords(text) * 1.3);
    default:
      return null;
  }
}

function checkLength(limit: Limit, response: string): string | null {
  const actual = countUnits(limit.unit, response);
  if (actual === null) return null;

  const unit = pluralUnit(limit.unit);
  if (limit.op === 'exact' && actual !== limit.amount) {
    return `Response has ${actual} ${unit}; the constraint requires exactly ${limit.amount}.`;
  }
  if (limit.op === 'max' && actual > limit.amount) {
    return `Response has ${actual} ${unit}; the constraint allows at most ${limit.amount}.`;
  }
  return null;
}

function stripCodeFence(text: string): string {
  const fenced = text.trim().match(/^```[a-z0-9-]*\s*\n([\s\S]*?)\n?```$/i);
  return fenced ? fenced[1].trim() : text.trim();
}

function checkFormat(kind: string, response: string): string | null {
  const format = kind.toLowerCase();
  const text = response.trim();
  if (text.length === 0) return `Response is empty; the constraint requires ${kind}.`;

  if (format === 'json') {
    try {
      JSON.parse(stripCodeFence(text));
      return null;
    } catch (_) {
      return 'Response is not valid JSON.';
    }
  }

  if (format === 'bullet list') {
    return /^\s*[-*•]\s+\S/m.test(text) ? null : 'Response is not formatted as a bullet list.';
  }

  if (format === 'numbered list') {
    return /^\s*\d+[.)]\s+\S/m.test(text) ? null : 'Response is not formatted as a numbered list.';
  }

  if (format === 'markdown') {
    return /(?:^#{1,6}\s|\*\*[^*\n]+\*\*|^[-*]\s|```)/m.test(text)
      ? null
      : 'Response is not formatted as markdown.';
  }

  if (format === 'table') {
    const hasPipeRows = text.split(/\r?\n/).filter((line) => line.includes('|')).length >= 2;
    return hasPipeRows && /\|\s*:?-{2,}/.test(text) ? null : 'Response is not formatted as a table.';
  }

  if (format === 'code block') {
    return text.includes('```') ? null : 'Response is not in a code block.';
  }

  if (format === 'csv') {
    const rows = text.split(/\r?\n/).filter((line) => line.includes(','));
    return rows.length >= 2 ? null : 'Response is not formatted as CSV.';
  }

  if (format === 'yaml') {
    return /^\s*[A-Za-z0-9_-]+\s*:/m.test(text) ? null : 'Response is not formatted as YAML.';
  }

  if (format === 'xml') {
    return /<[A-Za-z][^>]*>/.test(text) ? null : 'Response is not formatted as XML.';
  }

  if (format === 'plain text') {
    return /(?:```|^#{1,6}\s|\*\*[^*\n]+\*\*)/m.test(text)
      ? 'Response contains markup; the constraint requires plain text.'
      : null;
  }

  return null;
}

function checkInclusion(phrase: string, response: string): string | null {
  if (phrase.length === 0) return null;
  return response.toLowerCase().includes(phrase.toLowerCase())
    ? null
    : `Response does not include the required "${phrase}".`;
}

function checkExclusion(phrase: string, response: string): string | null {
  if (phrase.length === 0) return null;
  return response.toLowerCase().includes(phrase.toLowerCase())
    ? `Response contains the excluded "${phrase}".`
    : null;
}

function violates(constraint: Constraint, response: string): string | null {
  const type = constraint.type.toLowerCase();

  if (type === 'length') {
    const limit = parseLimit(constraint.text);
    return limit ? checkLength(limit, response) : null;
  }
  if (type === 'format') {
    return checkFormat(constraint.text, response);
  }
  if (type === 'inclusion') {
    return checkInclusion(constraint.text, response);
  }
  if (type === 'exclusion') {
    return checkExclusion(constraint.text, response);
  }
  return null;
}

export function checkAdherence(turn: Turn): Finding[] {
  const constraints = Array.isArray(turn.constraints) && turn.constraints.length > 0
    ? turn.constraints
    : extractConstraints(turn.prompt);
  const response = typeof turn.response === 'string' ? turn.response : '';

  const findings: Finding[] = [];
  for (const constraint of constraints) {
    const message = violates(constraint, response);
    if (!message) continue;
    findings.push({
      id: `${constraint.type}-violation-${constraint.id}`,
      severity: 'error',
      message,
    });
  }

  return findings;
}
