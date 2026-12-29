// Tests of generate.mjs as a script. Usage: npm test, in scripts/
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { CONTRACT } from './lib.mjs';

test('runs as a script from a path with a space', (t) => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'viz contract ')));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.cpSync(CONTRACT, tmp, {
    recursive: true,
    filter: (src) => !['.git', 'node_modules'].includes(path.basename(src)),
  });

  const run = spawnSync(process.execPath, [path.join(tmp, 'scripts', 'generate.mjs')], { encoding: 'utf8' });

  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /^wrote \d+ files/);
});

test('runs as a script from a path through a symbolic link', (t) => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'viz-contract-')));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const real = path.join(tmp, 'real');
  const link = path.join(tmp, 'link');
  fs.cpSync(CONTRACT, real, {
    recursive: true,
    filter: (src) => !['.git', 'node_modules'].includes(path.basename(src)),
  });
  fs.symlinkSync(real, link, 'junction');
  const readme = path.join(real, 'README.md');
  const current = fs.readFileSync(readme, 'utf8');
  const old = current.replace('| Name | Value |', '| Name | Old value |');
  assert.notEqual(old, current);
  fs.writeFileSync(readme, old);
  const generate = (...args) =>
    spawnSync(process.execPath, [path.join(link, 'scripts', 'generate.mjs'), ...args], { encoding: 'utf8' });

  const check = generate('--check');
  assert.equal(check.status, 1, check.stderr);
  assert.match(check.stdout, /^not current: README\.md$/m);

  const run = generate();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /^wrote \d+ files/);
  assert.equal(fs.readFileSync(readme, 'utf8'), current);
});
