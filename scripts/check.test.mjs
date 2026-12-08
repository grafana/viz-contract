// Tests of the fixture checks. Usage: npm test, in scripts/
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { after, test } from 'node:test';
import { CONTRACT } from './lib.mjs';

// Mutate a copy so the tests never change the contract fixtures.
const contract = fs.mkdtempSync(path.join(os.tmpdir(), 'viz-contract-check-'));
after(() => fs.rmSync(contract, { recursive: true, force: true }));
fs.cpSync(CONTRACT, contract, {
  recursive: true,
  filter: (file) => !['.git', 'node_modules'].includes(path.basename(file)),
});
fs.symlinkSync(path.join(CONTRACT, 'scripts/node_modules'), path.join(contract, 'scripts/node_modules'), 'dir');
const file = path.join(contract, 'fixtures/partial-error/state.json');
const original = fs.readFileSync(file, 'utf8');

const cases = [
  ['unknown state', (s) => { s.state = 'banana'; }, 'unknown state banana'],
  ['missing state', (s) => { delete s.state; }, 'unknown state undefined'],
  ['error outside the error state', (s) => { s.error = { code: 'panel-error', message: 'Failed' }; }, 'error is present only in the error state'],
  ['unknown error outside the error state', (s) => { s.error = { code: 'unknown', message: 'Failed' }; }, 'error is present only in the error state'],
  ['null error outside the error state', (s) => { s.error = null; }, 'error is present only in the error state'],
  ['missing error', (s) => { s.state = 'error'; }, 'unknown error code'],
  ['null error', (s) => { s.state = 'error'; s.error = null; }, 'unknown error code'],
  ['unknown error', (s) => { s.state = 'error'; s.error = { code: 'unknown', message: 'Failed' }; }, 'unknown error code'],
  ['non-string error message', (s) => { s.state = 'error'; s.error = { code: 'panel-error', message: 42 }; }, 'error message is not a string'],
  ['missing error message', (s) => { s.state = 'error'; s.error = { code: 'panel-error' }; }, 'error message is not a string'],
  ['non-string notice message', (s) => { s.notices[0].message = 42; }, 'notice query-failed message is not a string'],
  ['missing notice message', (s) => { delete s.notices[0].message; }, 'notice query-failed message is not a string'],
  ['unknown notice', (s) => { s.notices[0].code = 'unknown'; }, 'unknown notice unknown'],
  ['missing notices', (s) => { delete s.notices; }, 'notices is not an array'],
  ['non-array notices', (s) => { s.notices = {}; }, 'notices is not an array'],
  ['null notice', (s) => { s.notices = [null]; }, 'unknown notice undefined'],
];
for (const [name, mutate, message] of cases) {
  test(`state.json rejects ${name} (fixtures.10)`, () => {
    const state = JSON.parse(original);
    mutate(state);
    fs.writeFileSync(file, JSON.stringify(state));
    try {
      const result = spawnSync(process.execPath, [path.join(contract, 'scripts/check.mjs')], { encoding: 'utf8' });
      assert.equal(result.status, 1, result.stdout + result.stderr);
      assert.ok(result.stdout.includes(`FAIL [fixtures] partial-error/state.json: ${message}`), result.stdout + result.stderr);
      assert.equal(result.stderr, '');
    } finally {
      fs.writeFileSync(file, original);
    }
  });
}
test('valid state fixtures still pass (fixtures.10)', () => {
  const result = spawnSync(process.execPath, [path.join(contract, 'scripts/check.mjs')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
