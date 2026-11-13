import assert from 'node:assert/strict';
import { test } from 'node:test';

import { extractConstraints } from './constraint-extractor.ts';

test('extracts a word limit', () => {
  const constraints = extractConstraints('Summarize the report in under 100 words.');
  assert.equal(constraints.length, 1);
  assert.equal(constraints[0].type, 'length');
  assert.match(constraints[0].text, /at most 100 words/);
});

test('extracts a paragraph limit written as "max 2 paragraphs"', () => {
  const constraints = extractConstraints('Explain it in max 2 paragraphs.');
  assert.equal(constraints.length, 1);
  assert.equal(constraints[0].type, 'length');
  assert.match(constraints[0].text, /at most 2 paragraphs/);
});

test('extracts a suffix word limit', () => {
  const constraints = extractConstraints('Describe the process in 50 words max.');
  assert.equal(constraints.length, 1);
  assert.equal(constraints[0].type, 'length');
  assert.match(constraints[0].text, /at most 50 words/);
});

test('extracts an exact count', () => {
  const constraints = extractConstraints('List exactly 3 items.');
  assert.equal(constraints.length, 1);
  assert.equal(constraints[0].type, 'length');
  assert.match(constraints[0].text, /exactly 3 items/);
});

test('extracts JSON formatting', () => {
  const constraints = extractConstraints('Reply in JSON with the top risks.');
  assert.equal(constraints.length, 1);
  assert.equal(constraints[0].type, 'format');
  assert.equal(constraints[0].text, 'JSON');
});

test('extracts bullet list formatting', () => {
  const constraints = extractConstraints('List the steps as a bullet list.');
  assert.equal(constraints.length, 1);
  assert.equal(constraints[0].type, 'format');
  assert.equal(constraints[0].text, 'bullet list');
});

test('extracts inclusion requirements', () => {
  const constraints = extractConstraints('Must include a recommendation.');
  assert.equal(constraints.length, 1);
  assert.equal(constraints[0].type, 'inclusion');
  assert.equal(constraints[0].text, 'recommendation');
});

test('extracts exclusion requirements', () => {
  const constraints = extractConstraints('Do not use the word cache.');
  assert.equal(constraints.length, 1);
  assert.equal(constraints[0].type, 'exclusion');
  assert.equal(constraints[0].text, 'cache');
});

test('does not treat "do not include X" as an inclusion constraint', () => {
  const constraints = extractConstraints('Do not include the appendix.');
  assert.equal(constraints.length, 1);
  assert.equal(constraints[0].type, 'exclusion');
});

test('returns no constraints for unconstrained prompts', () => {
  assert.deepEqual(extractConstraints('Explain how HTTP caching works.'), []);
  assert.deepEqual(extractConstraints(''), []);
});

test('finds several constraint types in one prompt', () => {
  const constraints = extractConstraints(
    'Under 100 words, in JSON, must include a title, and do not use emojis.',
  );
  const types = constraints.map((constraint) => constraint.type).sort();
  assert.deepEqual(types, ['exclusion', 'format', 'inclusion', 'length']);
});

test('deduplicates repeated constraints', () => {
  const constraints = extractConstraints('Keep it under 50 words. Again, under 50 words.');
  assert.equal(constraints.length, 1);
});
