// Regression tests of check.mjs. Usage: node --test, in scripts/
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { CONTRACT } from './lib.mjs';

const checkWith = (t, change) => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'viz-contract-check-'));
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
  const root = path.join(temporary, 'contract');
  fs.cpSync(CONTRACT, root, {
    recursive: true,
    filter: (source) => !['.git', 'node_modules', '.npm-cache'].includes(path.basename(source)),
  });
  fs.symlinkSync(path.join(CONTRACT, 'scripts/node_modules'), path.join(root, 'scripts/node_modules'), 'dir');
  change(path.join(root, 'fixtures'));
  return spawnSync(process.execPath, ['scripts/check.mjs'], { cwd: root, encoding: 'utf8' });
};

test('the existing fixture sets pass, including Source-only sets and Renderer error sets', (t) => {
  const result = checkWith(t, () => {});
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

for (const [set, from, to] of [
  ['smoke-stat', 'state.json', 'stat.json'],
  ['stat-thresholds', 'spec.json', 'spec.jsn'],
]) {
  test(`reject a misspelled ${set}/${from}`, (t) => {
    const result = checkWith(t, (fixtures) => fs.renameSync(path.join(fixtures, set, from), path.join(fixtures, set, to)));
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stdout, /FAIL \[fixtures\]/);
    assert.ok(result.stdout.includes(`${set}: spec.json and state.json must be present together`), result.stdout);
    if (to.endsWith('.json')) assert.ok(result.stdout.includes(`${set}/${to}: unknown fixture file`), result.stdout);
  });
}

for (const file of ['spec.json', 'state.json']) {
  test(`reject a Renderer set missing ${file}`, (t) => {
    const result = checkWith(t, (fixtures) => fs.rmSync(path.join(fixtures, 'smoke-stat', file)));
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.ok(result.stdout.includes('smoke-stat: spec.json and state.json must be present together'), result.stdout);
  });
}

test('reject an unknown JSON file even in a complete set', (t) => {
  const result = checkWith(t, (fixtures) => fs.writeFileSync(path.join(fixtures, 'smoke-stat', 'extra.json'), '{}'));
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.ok(result.stdout.includes('smoke-stat/extra.json: unknown fixture file'), result.stdout);
});

test('ignore non-JSON supporting files', (t) => {
  const result = checkWith(t, (fixtures) => fs.writeFileSync(path.join(fixtures, 'smoke-stat', 'README.md'), 'Notes'));
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
