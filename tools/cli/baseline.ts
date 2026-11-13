import { analyzeTurn } from '../../packages/core/index.ts';
import { loadFixtures, FIXTURES_PATH } from './fixtures.ts';

/**
 * Baseline comparison: coaching (analysis of the response as-is) versus a
 * simulated auto-rewriter.
 *
 * The rewrite is modeled as appending "Ensure all constraints are strictly
 * met" to the prompt. That generic sentence cannot supply a requirement the
 * prompt never stated, so it resolves capability-bound failures (the
 * constraint was explicit) and leaves intent-gap failures untouched. This is a
 * deterministic simulation, not a live model run.
 */

const GENERIC_REWRITE = 'Ensure all constraints are strictly met';

function pct(value: number, total: number): string {
  return total === 0 ? '0.0%' : `${((value / total) * 100).toFixed(1)}%`;
}

function main(): void {
  const fixtures = loadFixtures(FIXTURES_PATH);

  let coachingPass = 0;
  let rewritingPass = 0;

  const rows = fixtures.map((fixture) => {
    const findings = analyzeTurn(fixture);
    const errors = findings.filter((finding) => finding.severity === 'error');
    const coaching = errors.length === 0;
    const unresolved = errors.filter(
      (finding) => !finding.attribution || finding.attribution.startsWith('Intent-gap'),
    );
    const rewriting = coaching || unresolved.length === 0;

    if (coaching) coachingPass += 1;
    if (rewriting) rewritingPass += 1;

    return {
      fixture: fixture.id,
      human: fixture.human_label,
      violations: errors.length,
      'coaching pass': coaching ? 'yes' : 'no',
      'rewrite pass': rewriting ? 'yes' : 'no',
      'remaining after rewrite': unresolved.length,
    };
  });

  const total = fixtures.length;

  console.log('Per-fixture outcomes');
  console.table(rows);

  console.log(`Simulated rewrite appends: "${GENERIC_REWRITE}"`);

  console.log('Coaching Pass Rate vs Rewriting Pass Rate');
  console.table([
    {
      strategy: 'Coaching (analysis only)',
      passed: coachingPass,
      total,
      'pass rate': pct(coachingPass, total),
    },
    {
      strategy: 'Auto-rewrite (simulated)',
      passed: rewritingPass,
      total,
      'pass rate': pct(rewritingPass, total),
    },
  ]);

  console.log(
    `Simulated rewrite delta: ${rewritingPass - coachingPass} fixture(s) ` +
      `(${pct(rewritingPass - coachingPass, total)}).`,
  );
  console.log(
    'Assumption: the appended sentence fixes only capability-bound failures; ' +
      'intent-gap failures stay unresolved because the prompt never stated the requirement.',
  );
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
