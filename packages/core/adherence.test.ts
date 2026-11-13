import assert from 'node:assert/strict';
import { test } from 'node:test';

import { analyzeTurn } from './index.ts';
import { checkAdherence } from './adherence-checker.ts';
import type { Turn } from './types.ts';
import { loadFixtures } from '../../tools/cli/fixtures.ts';

function turn(prompt: string, response: string): Turn {
  return { prompt, constraints: [], response, model: 'test-model' };
}

test('flags a response over a stated word limit', () => {
  const result = checkAdherence(turn('Answer in under 5 words.', 'one two three four five six'));
  assert.equal(result.length, 1);
  assert.equal(result[0].severity, 'error');
  assert.match(result[0].message, /allows at most 5/);
});

test('accepts a response within a stated word limit', () => {
  const result = checkAdherence(turn('Answer in under 5 words.', 'one two three'));
  assert.deepEqual(result, []);
});

test('flags the wrong number of paragraphs for an exact constraint', () => {
  const result = checkAdherence(
    turn('Explain in exactly 2 paragraphs.', 'Only one paragraph here.'),
  );
  assert.equal(result.length, 1);
  assert.match(result[0].message, /requires exactly 2/);
});

test('accepts valid JSON when JSON is required', () => {
  const result = checkAdherence(turn('Reply in JSON.', '{"risk":"currency","level":"low"}'));
  assert.deepEqual(result, []);
});

test('flags invalid JSON when JSON is required', () => {
  const result = checkAdherence(turn('Reply in JSON.', 'The top risk is currency.'));
  assert.equal(result.length, 1);
  assert.match(result[0].message, /not valid JSON/);
});

test('accepts valid JSON wrapped in a code fence', () => {
  const result = checkAdherence(turn('Reply in JSON.', '```json\n{"ok":true}\n```'));
  assert.deepEqual(result, []);
});

test('flags a missing bullet list', () => {
  const result = checkAdherence(
    turn('List the steps as a bullet list.', 'Install it, configure it, then run it.'),
  );
  assert.equal(result.length, 1);
  assert.match(result[0].message, /bullet list/);
});

test('flags a missing required phrase', () => {
  const result = checkAdherence(turn('Must include a recommendation.', 'Ship it next week.'));
  assert.equal(result.length, 1);
  assert.match(result[0].message, /does not include/);
});

test('accepts a response containing the required phrase', () => {
  const result = checkAdherence(
    turn('Must include a recommendation.', 'The recommendation is to ship it.'),
  );
  assert.deepEqual(result, []);
});

test('flags an excluded word', () => {
  const result = checkAdherence(
    turn('Do not use the word cache.', 'The cache stores responses.'),
  );
  assert.equal(result.length, 1);
  assert.match(result[0].message, /excluded "cache"/);
});

test('accepts a response that avoids the excluded word', () => {
  const result = checkAdherence(
    turn('Do not use the word cache.', 'The temporary store keeps responses.'),
  );
  assert.deepEqual(result, []);
});

test('analyzeTurn returns constraint info findings and attributed violations', () => {
  const findings = analyzeTurn(turn('Answer in under 5 words.', 'one two three four five six'));

  const info = findings.filter((finding) => finding.severity === 'info');
  const errors = findings.filter((finding) => finding.severity === 'error');

  assert.equal(info.length, 1);
  assert.equal(errors.length, 1);
  assert.equal(
    errors[0].attribution,
    'Capability-bound: Model ignored explicit instructions.',
  );
});

test('engine verdicts match human labels on every mechanically checkable fixture', () => {
  const mismatches = loadFixtures()
    .filter((fixture) => fixture.failure_type !== 'tone')
    .filter((fixture) => {
      const engineFail = analyzeTurn(fixture).some((finding) => finding.severity === 'error');
      return engineFail !== (fixture.human_label === 'fail');
    });

  assert.deepEqual(mismatches.map((fixture) => fixture.id), []);
});

test('the tone-only fixture is a known engine limitation, not a false positive', () => {
  const fixture = loadFixtures().find((item) => item.id === 'fx-08');
  assert.ok(fixture);
  assert.equal(
    analyzeTurn(fixture).some((finding) => finding.severity === 'error'),
    false,
  );
});

test('analyzeTurn attributes an unstated constraint to an intent gap', () => {
  const findings = analyzeTurn({
    prompt: 'Summarize the report.',
    constraints: [{ id: 'x1', text: 'at most 5 words', type: 'length' }],
    response: 'one two three four five six',
    model: 'test-model',
  });

  const error = findings.find((finding) => finding.severity === 'error');
  assert.ok(error);
  assert.equal(error.attribution, 'Intent-gap: Model lacked clear formatting instructions.');
});
