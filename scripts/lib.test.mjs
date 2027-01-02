// Tests of lib.mjs. Usage: npm test, in scripts/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasLabel, isClassicHistogram, isClassicHistograms, optionsText, readJSON } from './lib.mjs';

test('a label with a value is present', () => {
  assert.equal(hasLabel({ le: '0.5' }, 'le'), true);
});

test('an empty, absent or non-string label is absent', () => {
  assert.equal(hasLabel({ le: '' }, 'le'), false);
  assert.equal(hasLabel({ LE: '0.5' }, 'le'), false);
  assert.equal(hasLabel({ le: 5 }, 'le'), false);
  assert.equal(hasLabel(undefined, 'le'), false);
  assert.equal(hasLabel(null, 'le'), false);
});

test('an inherited name is absent', () => {
  for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    assert.equal(hasLabel({}, name), false, name);
  }
  assert.equal(hasLabel(JSON.parse('{"__proto__":"x"}'), '__proto__'), true);
  assert.equal(hasLabel(JSON.parse('{"constructor":"x"}'), 'constructor'), true);
});

const bucket = (le, labels = {}) => ({
  schema: { meta: { type: 'timeseries-multi' }, fields: [{ name: 'Time', type: 'time' }, { name: 'Value', type: 'number', labels: { ...labels, le } }] },
  data: { values: [[1], [1]] },
});

test('the buckets of one histogram are a classic histogram', () => {
  assert.equal(isClassicHistogram({ A: { frames: [bucket('0.1'), bucket('+Inf')] } }), true);
});

test('frames that are not one histogram are not a classic histogram', () => {
  const cases = {
    'no +Inf': { A: { frames: [bucket('0.1'), bucket('0.5')] } },
    'only +Inf': { A: { frames: [bucket('+Inf')] } },
    'a bound two times': { A: { frames: [bucket('0.1'), bucket('0.1'), bucket('+Inf')] } },
    'one bound in two texts': { A: { frames: [bucket('1'), bucket('1.0'), bucket('+Inf')] } },
    'a bound that is not a number': { A: { frames: [bucket('x'), bucket('+Inf')] } },
    'a bound that overflows to Infinity': { A: { frames: [bucket('1'), bucket('1e309')] } },
    'a hex bound': { A: { frames: [bucket('0x10'), bucket('+Inf')] } },
    'a bound with a space': { A: { frames: [bucket(' 0.1'), bucket('+Inf')] } },
    'two groups': { A: { frames: [bucket('0.1', { job: 'a' }), bucket('+Inf', { job: 'a' }), bucket('0.1', { job: 'b' }), bucket('+Inf', { job: 'b' })] } },
    'two entries': { A: { frames: [bucket('0.1'), bucket('+Inf')] }, B: { frames: [bucket('0.1'), bucket('+Inf')] } },
    'a field with no le': { A: { frames: [bucket('0.1'), bucket('+Inf'), { ...bucket(''), schema: { ...bucket('').schema, fields: [{ name: 'Time', type: 'time' }, { name: 'Value', type: 'number' }] } }] } },
    'not timeseries-multi': { A: { frames: [bucket('0.1'), { ...bucket('+Inf'), schema: { ...bucket('+Inf').schema, meta: { type: 'timeseries-wide' } } }] } },
    'no frames': { A: { frames: [] } },
  };
  for (const [name, results] of Object.entries(cases)) assert.equal(isClassicHistogram(results), false, name);
});

test('each entry is one histogram', () => {
  const one = { frames: [bucket('0.1'), bucket('+Inf')] };
  assert.equal(isClassicHistograms({ A: one }), true);
  assert.equal(isClassicHistograms({ A: one, B: one, C: { frames: [] } }), true);
  assert.equal(isClassicHistograms({ A: one, B: { frames: [bucket('0.1')] } }), false);
  assert.equal(isClassicHistograms({ A: { frames: [] } }), false);
});

test('chart options distinguish query data from options in both display modes', () => {
  const { charts } = readJSON('registry/chart-types.json');
  const entry = {
    options: [
      { path: 'legend.showLegend', schema: { type: 'boolean' }, description: 'Show the legend' },
      { path: 'advancedOption', schema: { type: 'boolean' }, description: 'Advanced option', tier: 'advanced' },
    ],
    fieldConfig: [],
  };
  for (const chart of charts) {
    for (const advanced of [false, true]) {
      const lines = optionsText(chart.name, chart.dataShape, entry, advanced).split('\n');
      assert.deepEqual(lines.slice(0, 2), [
        `Options of ${chart.name}. Set the chart options in options.`,
        `Data of ${chart.name}: ${chart.dataShape}. The data comes from the queries, not from options.`,
      ], chart.name);
      assert.equal(lines[2], 'legend.showLegend: boolean // Show the legend');
      assert.equal(lines.includes('advancedOption: boolean // Advanced option'), advanced);
    }
  }
});
