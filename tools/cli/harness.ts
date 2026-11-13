import { analyzeTurn } from '../../packages/core/index.ts';
import {
  isEngineFailure,
  loadFixtures,
  FIXTURES_PATH,
  type LabelledFixture,
} from './fixtures.ts';

/**
 * Evaluation harness: run the engine over labeled fixtures and compare its
 * verdict with the human label.
 *
 * Only labels and finding metadata are printed. Prompt and response text are
 * user data and must never be logged.
 */

interface Matrix {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
}

function pct(value: number, total: number): string {
  return total === 0 ? '0.0%' : `${((value / total) * 100).toFixed(1)}%`;
}

function evaluate(fixture: LabelledFixture) {
  const findings = analyzeTurn(fixture);
  const engineFail = isEngineFailure(findings);
  const humanFail = fixture.human_label === 'fail';
  const errors = findings.filter((finding) => finding.severity === 'error');

  return {
    fixture,
    findings,
    errors,
    engineFail,
    humanFail,
    agree: engineFail === humanFail,
  };
}

function main(): void {
  const fixtures = loadFixtures(FIXTURES_PATH);
  const results = fixtures.map(evaluate);

  const matrix: Matrix = { tp: 0, fp: 0, tn: 0, fn: 0 };
  for (const result of results) {
    if (result.engineFail && result.humanFail) matrix.tp += 1;
    else if (result.engineFail && !result.humanFail) matrix.fp += 1;
    else if (!result.engineFail && !result.humanFail) matrix.tn += 1;
    else matrix.fn += 1;
  }

  const total = results.length;
  const engineFailCount = results.filter((result) => result.engineFail).length;
  const humanFailCount = results.filter((result) => result.humanFail).length;
  const correct = matrix.tp + matrix.tn;
  const precision = matrix.tp + matrix.fp === 0 ? 0 : matrix.tp / (matrix.tp + matrix.fp);
  const recall = matrix.tp + matrix.fn === 0 ? 0 : matrix.tp / (matrix.tp + matrix.fn);

  console.log('Per-fixture verdicts');
  console.table(
    results.map((result) => ({
      fixture: result.fixture.id,
      model: result.fixture.model,
      human: result.fixture.human_label,
      engine: result.engineFail ? 'fail' : 'pass',
      errors: result.errors.length,
      failure_type: result.fixture.failure_type,
      match: result.agree ? 'yes' : 'no',
    })),
  );

  console.log('Confusion Matrix (engine vs human label)');
  console.table([
    { outcome: 'True Positive (both fail)', count: matrix.tp },
    { outcome: 'False Positive (engine fail, human pass)', count: matrix.fp },
    { outcome: 'True Negative (both pass)', count: matrix.tn },
    { outcome: 'False Negative (engine pass, human fail)', count: matrix.fn },
  ]);

  console.log('Engine Accuracy vs Human Label Accuracy');
  console.table([
    {
      classifier: 'Engine',
      fixtures: total,
      'fail verdicts': engineFailCount,
      'pass verdicts': total - engineFailCount,
      'accuracy vs human': pct(correct, total),
    },
    {
      classifier: 'Human label (reference)',
      fixtures: total,
      'fail verdicts': humanFailCount,
      'pass verdicts': total - humanFailCount,
      'accuracy vs human': '100.0% (ground truth)',
    },
  ]);

  console.log(
    `Engine precision ${pct(precision * 100, 100)} | recall ${pct(recall * 100, 100)} | ` +
      `agreement ${correct}/${total}`,
  );
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
