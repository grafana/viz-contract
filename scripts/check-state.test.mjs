// Tests of state.json validation in check.mjs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { CONTRACT } from './lib.mjs';

const cases = [
  ['unknown renderer state', 'smoke-stat', (s) => { s.state = 'banana'; }, /unknown state banana/],
  ['error in a ready state', 'smoke-stat', (s) => { s.error = { code: 'not-a-code', message: 'error' }; }, /error is only allowed in the error state/],
  ['missing error', 'error-unsupported-spec-version', (s) => { delete s.error; }, /error state needs an error/],
  ['non-text error message', 'error-unsupported-spec-version', (s) => { s.error.message = 7; }, /error message must be a string/],
  ['non-text notice message', 'partial-error', (s) => { s.notices[0].message = 7; }, /notice message must be a string/],
  ['notices is not an array', 'smoke-stat', (s) => { s.notices = null; }, /notices must be an array/],
];

for (const [name, set, change, error] of cases) {
  test(`rejects ${name}`, (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'viz-contract-state-'));
    t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
    fs.cpSync(CONTRACT, tmp, {
      recursive: true,
      filter: (src) => path.basename(src) !== '.git',
    });
    const file = path.join(tmp, 'fixtures', set, 'state.json');
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    change(state);
    fs.writeFileSync(file, JSON.stringify(state));
    const run = spawnSync(process.execPath, [path.join(tmp, 'scripts', 'check.mjs')], { encoding: 'utf8' });
    assert.equal(run.status, 1, run.stderr || run.stdout);
    assert.match(run.stdout, /FAIL \[fixtures\]/);
    assert.match(run.stdout, error);
  });
}
