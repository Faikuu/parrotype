#!/usr/bin/env node
// Release gate: runs every check a release needs, in order, and stops at the first failure.
// Usage: npm run release:check            (all steps)
//        npm run release:check -- --quick (skips the backend e2e suite and the production builds)
// Exit code 0 means every step passed. Each step's output is shown as it runs.
import { spawnSync } from 'node:child_process';

const quick = process.argv.includes('--quick');

const steps = [
  { name: 'lint (all workspaces)', args: ['run', 'lint'] },
  { name: 'typecheck: engine', args: ['--workspace', 'stack/engine', 'run', 'typecheck'] },
  { name: 'typecheck: frontend', args: ['--workspace', 'stack/frontend', 'run', 'typecheck'] },
  { name: 'test: engine', args: ['--workspace', 'stack/engine', 'test'] },
  { name: 'test: backend (unit)', args: ['--workspace', 'stack/backend', 'test'] },
  { name: 'test: frontend', args: ['--workspace', 'stack/frontend', 'test', '--', '--run'] },
  ...(quick
    ? []
    : [
        { name: 'build: engine, backend, frontend', args: ['run', 'build'] },
        { name: 'test: backend (e2e)', args: ['--workspace', 'stack/backend', 'run', 'test:e2e'] },
      ]),
];

const results = [];
for (const step of steps) {
  console.log(`\n== ${step.name}`);
  const started = Date.now();
  const run = spawnSync('npm', step.args, { stdio: 'inherit' });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const ok = run.status === 0;
  results.push({ name: step.name, ok, seconds });
  if (!ok) break;
}

console.log('\n== Summary');
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name} (${r.seconds}s)`);
const skipped = steps.length - results.length;
if (skipped > 0) console.log(`SKIP  ${skipped} step(s) after the first failure`);
const failed = results.some((r) => !r.ok);
if (failed) {
  console.log('\nRelease check failed.');
  process.exit(1);
}
console.log(`\nRelease check passed${quick ? ' (quick mode: e2e and builds not run)' : ''}.`);
