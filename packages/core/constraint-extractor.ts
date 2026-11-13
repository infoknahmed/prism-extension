import type { Constraint } from './types.ts';

/**
 * Extract mechanically checkable constraints from a prompt.
 *
 * Pure and synchronous: no DOM, no browser APIs, no I/O. Regexes use bounded
 * quantifiers only, so no pattern can backtrack catastrophically.
 */

interface Candidate {
  type: 'length' | 'format' | 'inclusion' | 'exclusion';
  text: string;
  index: number;
}

const UNIT_PATTERN =
  '(words?|sentences?|paragraphs?|bullets?|bullet\\s+points?|items?|characters?|chars?|lines?|tokens?)';

const MAX_LENGTH_PREFIX = new RegExp(
  `\\b(?:under|less than|fewer than|below|max(?:imum)?(?: of)?|at most|no more than|up to|within|not exceed(?:ing)?)\\s+(\\d{1,6})\\s+${UNIT_PATTERN}\\b`,
  'i',
);

const MAX_LENGTH_SUFFIX = new RegExp(
  `\\b(\\d{1,6})\\s+${UNIT_PATTERN}\\s+(?:max(?:imum)?|or less|or fewer|limit)\\b`,
  'i',
);

const WORD_LIMIT = new RegExp(
  `\\b(?:word|sentence|paragraph|character|token|line)\\s+limit\\s*(?:of|is|:)?\\s*(\\d{1,6})\\b`,
  'i',
);

const EXACT_LENGTH = new RegExp(
  `\\b(?:exactly|precisely)\\s+(\\d{1,6})\\s+${UNIT_PATTERN}\\b`,
  'i',
);

const FORMAT_RULES: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(?:as|in|using|use)\s+(?:a\s+)?(?:bullet(?:ed)?\s+list|bullets|bullet\s+points)\b/i, label: 'bullet list' },
  { pattern: /\b(?:as|in|using|use)\s+(?:a\s+)?(?:numbered|ordered)\s+list\b/i, label: 'numbered list' },
  { pattern: /\b(?:as|in|using|valid|formatted\s+as)\s+JSON\b/i, label: 'JSON' },
  { pattern: /\b(?:return|respond|reply|output|answer)\b[^.!?\n]{0,40}\bJSON\b/i, label: 'JSON' },
  { pattern: /\b(?:in|as)\s+(?:a\s+)?markdown\b/i, label: 'markdown' },
  { pattern: /\b(?:as|in|using)\s+(?:a\s+)?table\b/i, label: 'table' },
  { pattern: /\b(?:in|as)\s+(?:a\s+)?(?:code\s+block|codeblock)\b/i, label: 'code block' },
  { pattern: /\b(?:in|as)\s+(?:plain\s+text|csv|yaml|xml)\b/i, label: 'FORMAT' },
];

const INCLUSION_RULES: RegExp[] = [
  /\b(?:must|should|needs?\s+to|be\s+sure\s+to|make\s+sure\s+to|remember\s+to|please)\s+(?:include|mention|add|cover|cite|reference)\s+([^.!?\n]{1,80})/i,
  /\binclude\s+([^.!?\n]{1,80})/i,
];

const EXCLUSION_RULES: RegExp[] = [
  /\b(?:do\s+not|don't|never|must\s+not|should\s+not|avoid|without)\s+(?:use|using|include|mention|say|write|add|contain)\s+([^.!?\n]{1,80})/i,
];

function normalizeUnit(unit: string): string {
  const lower = unit.toLowerCase().replace(/\s+/g, ' ');
  if (lower === 'chars' || lower === 'char') return 'character';
  return lower.replace(/s$/, '');
}

function pluralUnit(unit: string): string {
  if (unit === 'character') return 'characters';
  return `${unit}s`;
}

function isNegated(prompt: string, index: number): boolean {
  const before = prompt.slice(Math.max(0, index - 14), index).toLowerCase();
  return /(?:do\s+not|don't|never|must\s+not|should\s+not|avoid|without|not)\s*$/i.test(before);
}

function lengthText(amount: string, unit: string, exact: boolean): string {
  const singular = normalizeUnit(unit);
  return `${exact ? 'exactly' : 'at most'} ${amount} ${pluralUnit(singular)}`;
}

function cleanPhrase(value: string): string {
  let phrase = value.trim();
  phrase = phrase.replace(/[.;:,!?]+$/, '').trim();
  phrase = phrase.replace(/^["'`]|["'`]$/g, '').trim();
  phrase = phrase.replace(/^(?:the\s+word|the\s+phrase|the\s+term)\s+/i, '');
  phrase = phrase.replace(/^(?:a|an|the)\s+/i, '');
  phrase = phrase.split(',')[0].trim();
  phrase = phrase.replace(/\s+(?:in|from)\s+(?:the|your)\s+(?:response|answer|output)$/i, '');
  const words = phrase.split(/\s+/).filter(Boolean);
  if (words.length > 8) phrase = words.slice(0, 8).join(' ');
  return phrase;
}

export function extractConstraints(prompt: string): Constraint[] {
  if (typeof prompt !== 'string' || prompt.trim().length === 0) return [];

  const candidates: Candidate[] = [];

  const prefix = prompt.match(MAX_LENGTH_PREFIX);
  if (prefix) {
    candidates.push({
      type: 'length',
      text: lengthText(prefix[1], prefix[2], false),
      index: prefix.index ?? 0,
    });
  }

  const suffix = prompt.match(MAX_LENGTH_SUFFIX);
  if (suffix) {
    candidates.push({
      type: 'length',
      text: lengthText(suffix[1], suffix[2], false),
      index: suffix.index ?? 0,
    });
  }

  const wordLimit = prompt.match(WORD_LIMIT);
  if (wordLimit) {
    candidates.push({
      type: 'length',
      text: `at most ${wordLimit[1]} ${pluralUnit(normalizeUnit(
        (wordLimit[0].match(/(word|sentence|paragraph|character|token|line)/i) || ['word'])[0],
      ))}`,
      index: wordLimit.index ?? 0,
    });
  }

  const exact = prompt.match(EXACT_LENGTH);
  if (exact) {
    candidates.push({
      type: 'length',
      text: lengthText(exact[1], exact[2], true),
      index: exact.index ?? 0,
    });
  }

  for (const rule of FORMAT_RULES) {
    const match = prompt.match(rule.pattern);
    if (!match) continue;
    const label = rule.label === 'FORMAT'
      ? (match[1] || 'plain text').toUpperCase()
      : rule.label;
    candidates.push({ type: 'format', text: label, index: match.index ?? 0 });
  }

  for (const rule of INCLUSION_RULES) {
    const match = prompt.match(rule);
    if (!match) continue;
    if (isNegated(prompt, match.index ?? 0)) continue;
    const phrase = cleanPhrase(match[1]);
    if (phrase.length > 0) {
      candidates.push({ type: 'inclusion', text: phrase, index: match.index ?? 0 });
    }
  }

  for (const rule of EXCLUSION_RULES) {
    const match = prompt.match(rule);
    if (!match) continue;
    const phrase = cleanPhrase(match[1]);
    if (phrase.length > 0) {
      candidates.push({ type: 'exclusion', text: phrase, index: match.index ?? 0 });
    }
  }

  candidates.sort((a, b) => a.index - b.index);

  const seen = new Set<string>();
  const constraints: Constraint[] = [];
  for (const candidate of candidates) {
    const key = `${candidate.type}:${candidate.text.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    constraints.push({
      id: `c-${candidate.type}-${constraints.length + 1}`,
      text: candidate.text,
      type: candidate.type,
    });
  }

  return constraints;
}
