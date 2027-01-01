// Tests of check.mjs as a script.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { CONTRACT } from './lib.mjs';

const cases = [
  {
    from: 'smoke-stat/state.json',
    to: 'smoke-stat/extra.json',
    copy: true,
    errors: [/smoke-stat\/extra\.json: unknown fixture file/],
  },
  {
    from: 'smoke-stat/state.json',
    to: 'smoke-stat/stat.json',
    errors: [/smoke-stat\/stat\.json: unknown fixture file/, /smoke-stat.*missing state\.json/],
  },
  {
    from: 'stat-thresholds/spec.json',
    to: 'stat-thresholds/spec.jsn',
    errors: [/stat-thresholds.*missing spec\.json/],
  },
  {
    from: 'smoke-stat/state.json',
    errors: [/smoke-stat.*missing state\.json/],
  },
];

for (const { from, to, copy, errors } of cases) {
  test(`rejects ${to ? `${copy ? "copy" : "rename"} ${from} to ${to}` : `missing ${from}`}`, (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'viz-contract-check-'));
    t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
    fs.cpSync(CONTRACT, tmp, {
      recursive: true,
      filter: (src) => path.basename(src) !== '.git',
    });
    const fixture = path.join(tmp, 'fixtures', from);
    if (copy) fs.copyFileSync(fixture, path.join(tmp, 'fixtures', to));
    else if (to) fs.renameSync(fixture, path.join(tmp, 'fixtures', to));
    else fs.unlinkSync(fixture);
    const run = spawnSync(process.execPath, [path.join(tmp, 'scripts', 'check.mjs')], { encoding: 'utf8' });
    assert.equal(run.status, 1, run.stderr || run.stdout);
    for (const error of errors) assert.match(run.stdout, error);
  });
}
