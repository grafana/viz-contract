// Shared helpers of the contract scripts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CONTRACT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const read = (rel) => fs.readFileSync(path.join(CONTRACT, rel), 'utf8');
export const readJSON = (rel) => JSON.parse(read(rel));
export const json = (value) => JSON.stringify(value, null, 2) + '\n';

export const SCHEMAS = ['query-datasource-args', 'field-config', 'chart-options-args', 'chart-options', 'chart-image-args', 'tool-result', 'save-chart-args', 'save-chart-result', 'saved-panel', 'viz-spec', 'debug-report', 'registry'];

// The summary of the frames and the matcher of the condition rule language (schemas/registry.schema.json).
const FIELD_TYPES = ['time', 'number', 'string', 'boolean', 'trace', 'geo', 'enum', 'other', 'frame', 'nestedFrames'];
// The label pairs that the conditions of the registry files name. The summary reads only these pairs, so its
// work does not grow with the number of labels of a field.
const LABEL_PAIRS = [...new Set(fs.readdirSync(path.join(CONTRACT, 'registry')).flatMap((file) => read(`registry/${file}`).match(/hasLabelPair\.[^."]+\.[^."]+/g) || []))].map((key) => key.split('.').slice(1));

// hasLabel reports whether the labels of a field give the name, as an own property, with a string value that is not
// empty. A consumer that reads the labels as a string map sees the same, so an inherited name such as constructor
// is absent.
export const hasLabel = (labels, name) => labels != null && Object.hasOwn(labels, name) && typeof labels[name] === 'string' && labels[name] !== '';

// isClassicHistogram reports whether the frames are the buckets of one classic histogram, in the shape that
// renderer.116 converts: the frames of one entry, each a timeseries-multi frame with one time field and one number
// field. The number fields have the same labels except le. The le values are distinct numbers, at least one is a finite
// decimal number, and one is the literal +Inf. A decimal text that overflows, such as 1e309, is not a bound.
const FINITE_BOUND = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

const entriesOf = (results) =>
  Object.values(results)
    .map((r) => (r.frames || []).filter((f) => f.schema?.meta?.dataTopic !== 'annotations'))
    .filter((frames) => frames.length > 0);

export function isClassicHistogram(results) {
  const entries = entriesOf(results);
  return entries.length === 1 && isOneHistogram(entries[0]);
}

// isClassicHistograms reports whether each entry with frames is one classic histogram, and one entry has frames.
export function isClassicHistograms(results) {
  const entries = entriesOf(results);
  return entries.length > 0 && entries.every(isOneHistogram);
}

function isOneHistogram(frames) {
  let others;
  const bounds = new Set();
  for (const f of frames) {
    const fields = f.schema?.fields || [];
    const number = fields.find((field) => field.type === 'number');
    if (f.schema?.meta?.type !== 'timeseries-multi' || fields.length !== 2 || !fields.some((field) => field.type === 'time') || !number) return false;
    if (!hasLabel(number.labels, 'le')) return false;
    const { le, ...rest } = number.labels;
    const key = JSON.stringify(Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    if (others !== undefined && key !== others) return false;
    others = key;
    if (le !== '+Inf' && !FINITE_BOUND.test(le)) return false;
    const bound = le === '+Inf' ? Infinity : Number(le);
    if (le !== '+Inf' && !Number.isFinite(bound)) return false;
    if (bounds.has(bound)) return false;
    bounds.add(bound);
  }
  return bounds.has(Infinity) && bounds.size > 1;
}

export function summary(results) {
  const frames = Object.values(results)
    .flatMap((r) => r.frames || [])
    .filter((f) => f.schema?.meta?.dataTopic !== 'annotations');
  const s = { frameCount: frames.length, rowCountTotal: 0, rowCountMax: 0, fieldCount: 0, fieldCountMax: 0 };
  const counts = {};
  let hasTime = false;
  let first;
  let instant = true;
  for (const f of frames) {
    const rows = f.data?.values?.[0]?.length || 0;
    s.rowCountTotal += rows;
    s.rowCountMax = Math.max(s.rowCountMax, rows);
    const fields = f.schema?.fields || [];
    s.fieldCount += fields.length;
    s.fieldCountMax = Math.max(s.fieldCountMax, fields.length);
    if (f.schema?.meta?.type) s[`hasDataFrameType.${f.schema.meta.type}`] = true;
    if (f.schema?.meta?.preferredVisualisationType) {
      s[`hasPreferredVisualisationType.${f.schema.meta.preferredVisualisationType}`] = true;
    }
    fields.forEach((field, i) => {
      const type = f.data?.enums?.[i] ? 'string' : field.type || 'other';
      counts[type] = (counts[type] || 0) + 1;
      s[`hasFieldName.${String(field.name).toLowerCase()}`] = true;
      if (type === 'number') for (const [a, b] of LABEL_PAIRS) if (hasLabel(field.labels, a) && hasLabel(field.labels, b)) s[`hasLabelPair.${a}.${b}`] = true;
      if (type !== 'time') return;
      hasTime = true;
      for (const v of f.data?.values?.[i] || []) {
        if (typeof v !== 'number') continue;
        if (first === undefined) first = v;
        else if (v !== first) instant = false;
      }
    });
  }
  const names = ['min', 'q1', 'median', 'q3', 'max'];
  const complete = (fields) => names.every((name) => fields.includes(name));
  const samples = frames.map((frame) => (frame.schema?.fields ?? [])
    .filter((field, i) => field.type === 'number' && !frame.data?.enums?.[i]));
  const numeric = samples.map((fields) => fields.map((field) => String(field.name).toLowerCase()));
  const summaryLegend = samples.some((fields) => fields.some((field) =>
    names.includes(String(field.config?.displayNameFromDS).toLowerCase())));
  const all = numeric.flat();
  const canJoin = frames.every((frame) => frame.schema?.fields?.some((field, i) =>
    field.type === 'time' || field.type === 'string' || frame.data?.enums?.[i]));
  s.isBoxplot = numeric.some(complete) || (canJoin && complete(all)) ||
    (all.length > 0 && !summaryLegend && !all.some((name) => names.includes(name)));
  s.isInstant = hasTime && first !== undefined && instant;
  s.isClassicHistogram = isClassicHistogram(results);
  s.isClassicHistograms = isClassicHistograms(results);
  for (const t of FIELD_TYPES) {
    s[`fieldCountByType.${t}`] = counts[t] || 0;
    s[`hasFieldType.${t}`] = (counts[t] || 0) > 0;
  }
  return s;
}

export function matches(s, condition) {
  return Object.entries(condition).every(([key, want]) => {
    const value = s[key] ?? false;
    if (Array.isArray(want)) return want.includes(value);
    if (want && typeof want === 'object') {
      return typeof value === 'number' && (want.min === undefined || value >= want.min) && (want.max === undefined || value <= want.max);
    }
    return value === want;
  });
}

export const fits = (s, chart) => chart.fits.some((condition) => matches(s, condition));

// The time of a from or to value, in epoch milliseconds. It knows the forms that the fixtures use.
export function resolveTime(t, now) {
  if (typeof t === 'number') return t;
  if (/^\d+$/.test(t)) return Number(t);
  if (t === 'now') return now;
  const m = /^now-(\d+)([smhdw])$/.exec(t);
  if (!m) throw new Error(`time ${t} is not a form that the fixtures use`);
  return now - Number(m[1]) * { s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5 }[m[2]];
}

// The /api/ds/query request body of the Source (tool.5, tool.6 and tool.12).
export function sourceRequest(args, now, constants) {
  const from = args.from ?? constants.defaultFrom.value;
  const to = args.to ?? constants.defaultTo.value;
  const range = resolveTime(to, now) - resolveTime(from, now);
  return {
    from: String(from),
    to: String(to),
    queries: args.queries.map((q) => {
      const maxDataPoints = q.maxDataPoints ?? constants.defaultMaxDataPoints.value;
      return { ...q, datasource: q.datasource ?? { uid: args.datasourceUid }, maxDataPoints, intervalMs: q.intervalMs ?? Math.floor(range / maxDataPoints) };
    }),
  };
}

// The available of the save of the tool result (tool.51). listed is true when the server lists save_chart. actions
// has the Grafana actions of the user as its keys. It is null when the Source cannot read them.
export const SAVE_ACTIONS = ['dashboards:write', 'dashboards:create'];
export const saveAvailable = (listed, actions) => listed === true && actions !== null && SAVE_ACTIONS.some((a) => Object.hasOwn(actions, a));

// The time range of a save (save.20, save.23 and save.24): the time range of a new dashboard, and the values of
// the query parameters from and to of the URL. For a value that does not start with now, it knows epoch
// milliseconds and a duration, for example 6h.
export function saveTimeRange(args, now, constants) {
  // A duration, for example 6h, is now minus the duration (save.20).
  const absolute = (t) => resolveTime(/^\d+$/.test(String(t)) ? t : `now-${t}`, now);
  const encode = (text) => text.replace(/[^A-Za-z0-9\-._~]/g, (c) => [...Buffer.from(c)].map((b) => `%${b.toString(16).toUpperCase().padStart(2, '0')}`).join(''));
  const one = (t) => {
    if (typeof t === 'string' && t.startsWith('now')) return { dashboard: t, url: encode(t) };
    const ms = absolute(t);
    return { dashboard: new Date(ms).toISOString(), url: String(ms) };
  };
  const from = one(args.from ?? constants.defaultFrom.value);
  const to = one(args.to ?? constants.defaultTo.value);
  return { dashboard: { from: from.dashboard, to: to.dashboard }, url: { from: from.url, to: to.url } };
}

// The code point order of two texts (tool.39). The < of JavaScript gives the order of the UTF-16 code units, which
// is another order for a character above U+FFFF.
export function byCodePoint(a, b) {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0) - y[i].codePointAt(0);
    if (d) return d;
  }
  return x.length - y.length;
}

// The type text of an option (tool.45).
export function typeText(schema) {
  if (schema.anyOf) return schema.anyOf.map(typeText).join(' | ');
  if (schema.const !== undefined) return JSON.stringify(schema.const);
  if (schema.enum) return schema.enum.map((v) => JSON.stringify(v)).join(' | ');
  if (Array.isArray(schema.type)) return schema.type.map((type) => typeText({ ...schema, type })).join(' | ');
  if (schema.type === 'boolean' || schema.type === 'string' || schema.type === 'null') return schema.type;
  if (schema.type === 'integer' || schema.type === 'number') {
    const { minimum: min, maximum: max } = schema;
    if (min !== undefined && max !== undefined) return `${schema.type} ${min}..${max}`;
    if (min !== undefined) return `${schema.type} >=${min}`;
    if (max !== undefined) return `${schema.type} <=${max}`;
    return schema.type;
  }
  if (schema.type === 'array' && schema.items) return `array of ${typeText(schema.items)}`;
  if (schema.type === 'object' && schema.properties) {
    const names = Object.keys(schema.properties).sort(byCodePoint);
    return `{${names.map((n) => `${n}${schema.required?.includes(n) ? '' : '?'}: ${typeText(schema.properties[n])}`).join(', ')}}`;
  }
  return JSON.stringify(schema);
}

// The override form of line 5 of the text of get_chart_options (tool.44), and of the problem of tool.40.
const OVERRIDE_FORM =
  '{"matcher":{"id":"byName"|"byFrameRefID","options":"<name or refId>"},"properties":[{"id":"<path>","value":<value>}]}';

// The description of type in the schema of the tool arguments (tool.50).
export const TYPE_DESCRIPTION =
  'Optional chart to draw. With no type, the chart comes from the data. get_chart_options gives the data that a chart needs.';

// The tool error of get_chart_options for a type that is not a chart (tool.43).
export const unknownChartText = (type, charts) => `unknown-chart: ${type} is not a chart. The charts are: ${charts.join(', ')}.`;

// The invalid-options tool error (tool.39). problems is the list of optionProblems.
export const invalidOptionsText = (chart, problems) =>
  `invalid-options: ${chart} does not accept these options: ${problems.join('; ')}. get_chart_options lists the options of ${chart}.`;

// The tool error of save_chart for the answers of the fake Grafana (save.38 to save.40). answers is the
// grafana.json of a set, args is its save-args.json, and toolErrors is the toolErrors list of
// registry/states.json. An answer that is not ok is the end of the code: conflict gives save-conflict. The
// result is undefined when each answer is ok.
export function saveErrorText(answers, args, toolErrors) {
  const answer = answers.read !== undefined && answers.read !== 'ok' ? answers.read : answers.write;
  if (answer === undefined || answer === 'ok') return undefined;
  const code = `save-${answer}`;
  const kind = args.notebookUid !== undefined ? 'notebook' : args.dashboardUid === undefined ? 'folder' : 'dashboard';
  return `${code}: ${toolErrors.find((e) => e.code === code).message.replace('<kind>', kind)}`;
}

// The text of a result of save_chart (save.45). result is its structured content, and chart is the chart of the
// arguments. A save to a notebook has notebook in the place of dashboard (save.77).
export function saveText({ dashboard, notebook, panel, dropped }, chart) {
  const target = notebook ?? dashboard;
  return [
    `Saved ${chart.type} as panel ${panel.id} (${panel.type}) of the ${notebook ? 'notebook' : 'dashboard'} ${target.uid}.`,
    `Title: ${target.title.replace(/\s+/g, ' ')}`,
    ...(target.url ? [`URL: ${target.url}`] : []),
    ...(dropped.length ? [`Options not saved: ${dropped.join(', ')}.`] : []),
    ...(panel.inCollapsedRow ? ['The panel is in a collapsed row. Open the row to see the panel.'] : []),
  ].join('\n');
}

// The text of the message that the App sends when the Host refuses a call of save_chart (save.54). args is the
// arguments of the call, and patterns is the messages list of registry/messages.json. The order of the keys is
// free, so a test compares the JSON after the pattern, not the text.
export const saveMessageText = (args, patterns) =>
  patterns.find((p) => p.code === 'save-chart').message.replace('<arguments>', () => JSON.stringify(args));

// The text of get_chart_options for one entry of chart-options.json (tool.44). dataShape is the dataShape of
// the chart in chart-types.json.
export function optionsText(chart, dataShape, entry, advanced) {
  const shown = (list) => list.filter((o) => advanced || o.tier !== 'advanced');
  const line = (o) => `${o.path}: ${typeText(o.schema)}${o.default === undefined ? '' : ` = ${JSON.stringify(o.default)}`} // ${o.description}`;
  const hidden = advanced ? 0 : [...entry.options, ...entry.fieldConfig].filter((o) => o.tier === 'advanced').length;
  return [
    `Options of ${chart}. It needs ${dataShape}. Set them in options.`,
    ...shown(entry.options).map(line),
    `Field options of ${chart}. Set them in fieldConfig.defaults for all fields, or in the properties of an override.`,
    ...shown(entry.fieldConfig).map(line),
    `An override is ${OVERRIDE_FORM}.`,
    ...(hidden ? [`Advanced options not listed: ${hidden}. Set advanced to true to list them.`] : []),
    // The preset lines (tool.84).
    ...(entry.presets?.length
      ? [`Presets of ${chart}. Set one in preset. A value of options or fieldConfig.defaults replaces a value of the preset.`, ...entry.presets.map((p) => `${p.name} // ${p.description}`)]
      : []),
  ].join('\n');
}

// The options of a root object (tool.38): found has [path, value, option], and wrong has [path, type]. The type
// is object for a value that must be an object, and it is not set for a path that is not an option.
function findOptions(root, list, prefix = '', out = { found: [], wrong: [] }) {
  for (const [key, value] of Object.entries(root ?? {})) {
    const p = prefix ? `${prefix}.${key}` : key;
    const option = list.find((o) => o.path === p);
    if (option) out.found.push([p, value, option]);
    else if (!list.some((o) => o.path.startsWith(`${p}.`))) out.wrong.push([p]);
    else if (value && typeof value === 'object' && !Array.isArray(value)) findOptions(value, list, p, out);
    else out.wrong.push([p, 'object']);
  }
  return out;
}

// The problems of the options and the fieldConfig of the tool arguments (tool.39). valid(schema, value) is true
// when the value validates. overrideSchema is the override definition of field-config.schema.json (tool.40).
export function optionProblems(args, entry, valid, overrideSchema) {
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const { defaults, overrides, ...others } = args.fieldConfig ?? {};
  // also has the paths that another argument sets: the unit argument sets the path unit of the defaults (tool.38).
  const check = (root, list, prefix, also = []) => {
    const { found, wrong } = findOptions(root, list);
    // A path that two keys give, for example legend.placement and legend: { placement }, is set two times (tool.38).
    const times = new Map();
    for (const [p] of found) times.set(p, (times.get(p) ?? 0) + 1);
    for (const p of also) if (times.has(p)) times.set(p, times.get(p) + 1);
    // One problem for each path (tool.39): two keys can give the same path that is not an option.
    const wrongOnce = wrong.filter(([p], i) => wrong.findIndex(([q]) => q === p) === i);
    return [
      ...wrongOnce.map(([p, type]) => [p, type ? `must be ${type}` : 'is not an option']),
      ...[...times].filter(([, n]) => n > 1).map(([p]) => [p, 'is set two times']),
      ...found.filter(([p, value, o]) => times.get(p) === 1 && !valid(o.schema, value)).map(([p, , o]) => [p, `must be ${typeText(o.schema)}`]),
    ]
      .sort((a, b) => byCodePoint(a[0], b[0]))
      .map(([p, text]) => `${prefix}${p} ${text}`);
  };
  // A preset that is not a preset of the chart is the first problem (tool.82).
  const names = (entry.presets ?? []).map((p) => JSON.stringify(p.name));
  const problems = args.preset === undefined || names.includes(JSON.stringify(args.preset)) ? [] : [names.length ? `preset must be ${names.join(' | ')}` : 'preset is not an option'];
  problems.push(...check(args.options, entry.options, 'options.'));
  if (defaults !== undefined && !isObject(defaults)) problems.push('fieldConfig.defaults must be object');
  else problems.push(...check(defaults, entry.fieldConfig, 'fieldConfig.defaults.', args.unit === undefined ? [] : ['unit']));
  if (overrides !== undefined && !Array.isArray(overrides)) problems.push('fieldConfig.overrides must be array');
  (Array.isArray(overrides) ? overrides : []).forEach((override, n) => {
    if (!valid(overrideSchema, override)) return problems.push(`fieldConfig.overrides[${n}] must be ${OVERRIDE_FORM}`);
    // One problem for each id, in the order of the first property that has the id (tool.40).
    const ids = override.properties.map((p) => p.id);
    override.properties.forEach(({ id, value }, i) => {
      if (ids.indexOf(id) !== i) return;
      const option = entry.fieldConfig.find((o) => o.path === id);
      if (!option) problems.push(`fieldConfig.overrides[${n}].${id} is not an option`);
      else if (ids.lastIndexOf(id) !== i) problems.push(`fieldConfig.overrides[${n}].${id} is set two times`);
      else if (!valid(option.schema, value)) problems.push(`fieldConfig.overrides[${n}].${id} must be ${typeText(option.schema)}`);
    });
  });
  for (const key of Object.keys(others).sort(byCodePoint)) problems.push(`fieldConfig.${key} is not an option`);
  return problems;
}

// The panel of the chart with the options and the fieldConfig of the tool arguments (tool.41). panel is the panel
// of tool.22 and tool.31.
export function panelWithOptions(panel, args, entry) {
  // Writes each option at its path, as nested objects, also when the key of the arguments had dots.
  const write = (target, root, list) => {
    for (const [p, value] of findOptions(root, list).found) {
      const keys = p.split('.');
      const last = keys.pop();
      keys.reduce((node, key) => (node[key] ??= {}), target)[last] = structuredClone(value);
    }
    return target;
  };
  // The values of the preset come first, so an option of the arguments replaces them (tool.83).
  const preset = entry.presets?.find((p) => p.name === args.preset);
  const out = { ...panel, options: write(write(structuredClone(panel.options), preset?.options, entry.options), args.options, entry.options) };
  if (args.fieldConfig || preset?.fieldConfig) {
    out.fieldConfig = structuredClone(args.fieldConfig ?? {});
    if (args.fieldConfig?.defaults || preset?.fieldConfig) {
      out.fieldConfig.defaults = write(write({}, preset?.fieldConfig, entry.fieldConfig), args.fieldConfig?.defaults, entry.fieldConfig);
    }
    if (args.unit) out.fieldConfig.defaults = { ...out.fieldConfig.defaults, unit: args.unit };
  }
  return out;
}

// The core panel of a chart and its dropped options (save.2 to save.5, save.10). panel is the panel of the chart,
// row is the row of chart-types.json, core is the row of core-panels.json, file is chart-options.json, and
// coreVersion is the constant. With no core panel, there is no result (save.7).
export function corePanel(panel, row, core, file, coreVersion) {
  if (core.panel === 'none') return undefined;
  const chart = file.charts[row.name] ?? { options: [], fieldConfig: [] };
  // A standard field option of the core row has its place at the same path (save.10): an entry with that path is
  // read as an entry with that core, and an id with no entry is read as an entry with only a path and that core.
  const same = (id) => ({ root: 'fieldConfig', path: id });
  const entry = {
    options: chart.options,
    fieldConfig: [
      ...chart.fieldConfig.map((o) => (!o.core && core.fieldOptions.includes(o.path) ? { ...o, core: same(o.path) } : o)),
      ...core.fieldOptions.filter((id) => !chart.fieldConfig.some((o) => o.path === id)).map((id) => ({ path: id, core: same(id) })),
    ],
  };
  const { type, pluginVersion, options, fieldConfig, ...rest } = panel;
  const out = { ...rest, type: core.panel, pluginVersion: coreVersion, options: structuredClone(core.options), fieldConfig: { defaults: {}, overrides: [] } };
  const dropped = [];
  // The paths of the options of the chart row. The core row takes their place (save.3).
  const leaves = (node, prefix = '') =>
    Object.entries(node).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? leaves(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
  const rowPaths = leaves(row.options);
  const inRow = (p) => rowPaths.some((l) => l === p || l.startsWith(`${p}.`) || p.startsWith(`${l}.`));
  const write = (o, value) => {
    const keys = o.core.path.split('.');
    const last = keys.pop();
    // delivery.26 does not allow a path through a value that is not an object. Such a value is replaced here, so
    // that the check reports the file and does not stop.
    const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
    keys.reduce((node, key) => (isObject(node[key]) ? node[key] : (node[key] = {})), o.core.root === 'options' ? out.options : out.fieldConfig.defaults)[last] = structuredClone(value);
  };
  // First the default of each entry with core whose option the panel does not have, then the options of the
  // panel (save.3). Thus the core panel draws an option that the panel does not have as the Renderer draws it.
  const set = [];
  const carry = (root, list, prefix, skip = () => false) => {
    const { found, wrong } = findOptions(root, list);
    const lost = wrong.map(([p]) => p).filter((p) => !skip(p));
    for (const o of list) if (o.core && o.default !== undefined && !found.some(([p]) => p === o.path)) write(o, o.default);
    for (const [p, value, o] of found) (o.core ? set.push([o, value]) : lost.push(p));
    dropped.push(...[...new Set(lost)].sort(byCodePoint).map((p) => `${prefix}${p}`));
  };
  carry(options, entry.options, 'options.', inRow);
  carry(fieldConfig?.defaults, entry.fieldConfig, 'fieldConfig.defaults.');
  for (const [o, value] of set) write(o, value);
  (fieldConfig?.overrides ?? []).forEach((override, n) => {
    const properties = [];
    for (const { id, value } of override.properties) {
      const o = entry.fieldConfig.find((x) => x.path === id);
      if (o?.core) properties.push({ id: o.core.path, value: structuredClone(value) });
      else dropped.push(`fieldConfig.overrides[${n}].${id}`);
    }
    if (properties.length) out.fieldConfig.overrides.push({ ...structuredClone(override), properties });
  });
  return { panel: out, dropped };
}

// The major, the minor and the patch number of a version that has the form of save.9.
const versionNumbers = (v) => /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:$|[-+])/.exec(v)?.slice(1).map(BigInt);

// The result of save.9 for the version of the Grafana of the save: allowed, older or not-known. version is not a
// string when the Source cannot read it. Only the major, the minor and the patch number count.
export function coreVersionResult(version, coreVersion) {
  const got = typeof version === 'string' ? versionNumbers(version) : undefined;
  if (!got) return 'not-known';
  const want = versionNumbers(coreVersion);
  const n = got.findIndex((x, i) => x !== want[i]);
  return n >= 0 && got[n] < want[n] ? 'older' : 'allowed';
}

// The tool error of a save that is refused (save.60), or undefined when the save is not refused. core is the row
// of core-panels.json, cores is the list of its rows, and version is the version of the Grafana of the save.
// The message has only the three numbers of the version. notebookVersion is the value of the constant for a save
// to a notebook (save.71), and undefined for a save to a dashboard.
export function saveRefusalText(chart, core, cores, version, coreVersion, toolErrors, notebookVersion) {
  const result = core.panel === 'none' ? 'none' : coreVersionResult(version, coreVersion);
  // The check of notebookVersion is before the check of coreVersion, so the user reads the version that the save needs.
  const noNotebooks = result !== 'none' && notebookVersion !== undefined && coreVersionResult(version, notebookVersion) === 'older';
  const code = noNotebooks ? 'save-no-notebooks' : { none: 'save-no-core-panel', older: 'save-old-grafana', 'not-known': 'save-unknown-grafana' }[result];
  if (!code) return undefined;
  const values = { chart, charts: cores.filter((c) => c.panel !== 'none').map((c) => c.chart).join(', '), version: versionNumbers(version ?? '')?.join('.'), coreVersion, notebookVersion };
  return `${code}: ${toolErrors.find((e) => e.code === code).message.replace(/<(\w+)>/g, (_, name) => values[name])}`;
}

// The parts of the saved panel that do not depend on the dashboard (save.61, save.62): the core panel of the
// chart, the data source and the targets. chart is the chart of the arguments of save_chart, row is the row of
// chart-types.json, core is the row of core-panels.json, and file is chart-options.json.
export function savedPanel(chart, row, core, file, coreVersion, datasourceType) {
  const plain = { type: row.panel, options: row.options };
  if (chart.title) plain.title = chart.title;
  if (chart.unit) plain.fieldConfig = { defaults: { unit: chart.unit } };
  const made = corePanel(panelWithOptions(plain, chart, file.charts[chart.type]), row, core, file, coreVersion);
  if (!made) return undefined;
  const datasource = { type: datasourceType, uid: chart.datasourceUid };
  const targets = chart.queries.map(({ maxDataPoints, intervalMs, ...query }) => ({ ...query, datasource }));
  return { panel: { ...made.panel, datasource, targets }, dropped: made.dropped };
}

// A new dashboard with no panel (save.69). schema is v1, or the API version of the v2 schema. range is the time
// range of save.23. In the v2 schema, it has only the fields that the contract gives.
export function newDashboard(schema, title, range, constants) {
  if (schema === 'v1') return { title, schemaVersion: constants.dashboardSchemaVersion.value, time: range, panels: [] };
  return { apiVersion: schema, kind: 'Dashboard', spec: { title, timeSettings: range, elements: {}, layout: { kind: 'GridLayout', spec: { items: [] } } } };
}

// A new notebook with no element (save.76). range is the time range of save.23.
export const newNotebook = (title, range) => ({
  apiVersion: 'dashboard.grafana.app/v2beta1',
  kind: 'Notebook',
  spec: { title, timeSettings: range, elements: {}, layout: { kind: 'NotebookLayout', spec: { cells: [] } } },
});

// The queryOptions of the saved panel of a notebook (save.74). range is the time range of save.23, and chart is
// the chart of the arguments. The saved panel keeps the time range only if the from or the to of the chart is
// epoch milliseconds. A duration, for example 6h, is a time before now, so it does not count.
export const isEpoch = (t) => /^\d+$/.test(String(t));
export const notebookQueryOptions = (range, chart) => (isEpoch(chart.from) || isEpoch(chart.to) ? { timeFrom: range.from, timeTo: range.to } : {});

// The dashboard of the write of a save, the ID of the saved panel, and inCollapsedRow: true when the saved panel
// is in a collapsed row (save.63 to save.68, save.79). dashboard is the dashboard of the read, or a new
// dashboard. It has the v2 schema when it has a spec. panel is the panel of savedPanel. For a notebook (save.72,
// save.73), dashboard is the notebook, and cell has the name of the element that the Source picked and its
// queryOptions. With a save note (save.82), cell also has note: the name of its element and its text.
export function saveToDashboard(dashboard, panel, constants, cell) {
  const out = structuredClone(dashboard);
  const width = constants.savedPanelWidth.value;
  const height = constants.savedPanelHeight.value;
  const nextId = (ids, free = () => true) => {
    let id = Math.max(0, ...ids.filter(Number.isInteger)) + 1;
    while (!free(id)) id++;
    return id;
  };
  const bottom = (boxes, h) => Math.max(0, ...boxes.map((b) => (b?.y ?? 0) + (b?.[h] ?? 0)));
  if (out.spec === undefined) {
    out.panels ??= [];
    // The panels in a collapsed row count for the ID, and not for the place (save.65, save.66).
    const id = nextId(out.panels.flatMap((p) => [p, ...(p.panels ?? [])]).map((p) => p.id));
    // The lowest row: the largest y, and the last of the rows with that y (save.66).
    const row = out.panels.filter((p) => p.type === 'row').reduce((low, p) => (!low || (p.gridPos?.y ?? 0) >= (low.gridPos?.y ?? 0) ? p : low), undefined);
    const inCollapsedRow = row?.collapsed === true;
    // A collapsed lowest row gets the panel in its own panels, below its last panel or below the row.
    const list = inCollapsedRow ? (row.panels ??= []) : out.panels;
    const y = inCollapsedRow && !list.length ? bottom([row.gridPos], 'h') : bottom(list.map((p) => p.gridPos), 'h');
    list.push({ id, ...structuredClone(panel), gridPos: { x: 0, y, w: width, h: height } });
    return { dashboard: out, id, inCollapsedRow };
  }
  const elements = (out.spec.elements ??= {});
  // In a notebook, the name of the element does not come from the ID (save.72).
  const id = nextId(Object.values(elements).map((e) => e.spec?.id), (n) => cell !== undefined || !Object.hasOwn(elements, `panel-${n}`));
  const element = { kind: 'ElementReference', name: cell?.name ?? `panel-${id}` };
  const { type, pluginVersion, title, targets, options, fieldConfig } = structuredClone(panel);
  const queries = targets.map(({ refId, hide, datasource, ...spec }) => ({
    kind: 'PanelQuery',
    spec: { refId, hidden: hide === true, query: { kind: 'DataQuery', group: datasource.type, version: 'v0', datasource: { name: datasource.uid }, spec } },
  }));
  elements[element.name] = {
    kind: 'Panel',
    spec: {
      id,
      title: title ?? '',
      description: '',
      links: [],
      data: { kind: 'QueryGroup', spec: { queries, transformations: [], queryOptions: cell?.queryOptions ?? {} } },
      vizConfig: { kind: 'VizConfig', group: type, version: pluginVersion, spec: { options, fieldConfig } },
    },
  };
  // A notebook has an ordered list of cells. The saved panel is the new last cell (save.73).
  if (out.spec.layout.kind === 'NotebookLayout') {
    const item = (name) => ({ kind: 'NotebookLayoutItem', spec: { element: { kind: 'ElementReference', name }, source: 'assistant' } });
    // The save note is a text cell directly before the saved panel (save.82).
    if (cell?.note) {
      elements[cell.note.name] = { kind: 'Cell', spec: { content: { kind: 'Markdown', spec: { text: cell.note.text } } } };
      out.spec.layout.spec.cells.push(item(cell.note.name));
    }
    out.spec.layout.spec.cells.push(item(element.name));
    return { dashboard: out, id, inCollapsedRow: false };
  }
  // The layout of the last row or tab, until the layout is a grid or an auto grid (save.67).
  let layout = out.spec.layout;
  let inCollapsedRow = false;
  for (;;) {
    const [kind, list] = layout.kind === 'RowsLayout' ? ['RowsLayoutRow', layout.spec.rows] : layout.kind === 'TabsLayout' ? ['TabsLayoutTab', layout.spec.tabs] : [];
    if (!kind) break;
    if (!list.length) list.push({ kind, spec: { layout: { kind: 'GridLayout', spec: { items: [] } } } });
    // A collapsed row on the way hides the saved panel (save.79). A tab has no collapse.
    if (kind === 'RowsLayoutRow' && list.at(-1).spec.collapse === true) inCollapsedRow = true;
    layout = list.at(-1).spec.layout;
  }
  const items = layout.spec.items;
  if (layout.kind === 'GridLayout') items.push({ kind: 'GridLayoutItem', spec: { x: 0, y: bottom(items.map((i) => i.spec), 'height'), width, height, element } });
  else items.push({ kind: 'AutoGridLayoutItem', spec: { element } });
  return { dashboard: out, id, inCollapsedRow };
}

// JSON with the keys of each object in order. Two values that are equal give the same text.
export const canonical = (value) =>
  JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

// The text of the message that the App sends for a MessageRequest (state.22 to state.25). null when the text is
// too long with no labels. patterns is the messages list of registry/messages.json.
// Step 1 of state.23: Cc, Cf (but not the joiners U+200C and U+200D), Zl, Zp, the variation selectors and the
// blank letters. Step 2: a joiner that is first, last or next to another joiner.
const NOT_SHOWN = /(?![‌‍])[\p{Cc}\p{Cf}\p{Zl}\p{Zp}︀-️\u{e0100}-\u{e01ef}ᅟᅠ⠀ㅤﾠ]/gu;
const LOOSE_JOINERS = /^[‌‍]+|[‌‍]+$|[‌‍]{2,}/gu;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const shown = (value) => String(value).replace(NOT_SHOWN, '').replace(LOOSE_JOINERS, '');
// Steps 1 to 4 of state.23.
const quotedValue = (value, constants) => {
  const max = constants.maxMessageValueChars.value;
  const points = [...shown(value)];
  return JSON.stringify(points.length > max ? points.slice(0, max - 1).join('') + '…' : points.join(''));
};

// The <paths> of option-unknown, option-not-nested and option-not-applied (state.57). paths has each path one time, in the order of the rule.
export const noticePaths = (paths, constants) => {
  const max = constants.maxNoticePaths.value;
  const list = paths.slice(0, max).map((p) => quotedValue(p, constants)).join(', ');
  return paths.length > max ? `${list} and ${paths.length - max} more` : list;
};

// <chart>, <from> and <to> of state.35, which state.39 also uses.
const chartValues = (spec, constants) => ({
  chart: quotedValue(chartName(spec), constants),
  from: new Date(spec.data.range.from).toISOString(),
  to: new Date(spec.data.range.to).toISOString(),
});
const chartName = (spec) => String(spec.panel.title ?? spec.panel.type).replace(/\p{Cs}/gu, '');

// The values of the image controls for a viz spec: the name of the downloaded file, the uri of ui/download-file
// (state.32), and the text of the message (state.35). patterns is the messages list of registry/messages.json.
// With the u flag, \p{Cs} matches only a surrogate that has no pair. After shown, \s matches only the category Zs.
export function imageValues(spec, constants, patterns) {
  const name = [...shown(chartName(spec)).replace(/\s+|[/\\:*?"<>|]/g, '-')].slice(0, constants.maxImageNameChars.value).join('') || 'chart';
  const values = chartValues(spec, constants);
  return {
    fileName: `${name}.png`,
    uri: `file:///${encodeURIComponent(name)}.png`,
    text: patterns.find((p) => p.code === 'chart-image').message.replace(/<(\w+)>/g, (_, key) => values[key]),
  };
}

// The spec of a default debug report (state.48): in place of each frame, its refId, and the name, the type, the
// labels and the number of values of each field. With frames that it cannot read, the spec has no data.
const reportFrame = (f) => ({
  ...(f.schema.refId === undefined ? {} : { refId: f.schema.refId }),
  fields: f.schema.fields.map((x, i) => ({ name: x.name, type: x.type, ...(x.labels ? { labels: x.labels } : {}), valueCount: f.data.values[i].length })),
});
export function reportSpec(spec) {
  try {
    const results = Object.entries(spec.data.results).map(([key, r]) => [key, r.frames ? { ...r, frames: r.frames.map(reportFrame) } : r]);
    return { ...spec, data: { ...spec.data, results: Object.fromEntries(results) } };
  } catch {
    const { data, ...rest } = spec;
    return rest;
  }
}

// The strings of a JSON value: each key and each string value.
const strings = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [...(Array.isArray(v) ? [] : [k]), ...strings(x)]) : []);

// state.38 and state.39: false if the viz spec has no panel.targets or no panel.datasource.uid, or if a string of
// the queries or the uid has a character that step 1 or step 2 of state.23 removes. Step 1 tests the JSON text, as
// the message has it, so a line break written as \n keeps the control. Then the App shows no Explain query.
export const queryControlShown = (spec) =>
  Array.isArray(spec.panel.targets) && typeof spec.panel.datasource?.uid === 'string' &&
  strings([spec.panel.targets, spec.panel.datasource.uid]).every((v) => !JSON.stringify(v).match(NOT_SHOWN) && !v.match(LOOSE_JOINERS));

// state.39: the text of Explain query.
export function queryMessageText(spec, constants, patterns) {
  const values = {
    queries: JSON.stringify(spec.panel.targets),
    datasource: JSON.stringify(spec.panel.datasource.uid),
    ...chartValues(spec, constants),
  };
  return patterns.find((p) => p.code === 'query').message.replace(/<(\w+)>/g, (_, key) => values[key]);
}

// The labels of state.23 as [key, value] pairs of JSON strings, with no duplicate key. The caller does the cap.
function quotedLabels(labels, constants) {
  const out = [];
  for (const [key, value] of Object.entries(labels ?? {})) {
    const k = quotedValue(key, constants);
    if (!out.some(([seen]) => seen === k)) out.push([k, quotedValue(value, constants)]);
  }
  return out;
}
// The first n labels as one JSON object. With more, … is the last entry: the object does not have each label (tool.58).
const labelsText = (labels, n, more = false) => `{${[...labels.slice(0, n).map(([k, v]) => `${k}:${v}`), ...(more ? ['…'] : [])].join(',')}}`;

// The text of a number of a field line (tool.56): 4 significant digits at most, and no zeros at the end of the
// fraction. It rounds the shortest decimal text of the number, and a 5 moves away from zero. After the round, the
// number has an exponent where JSON.stringify writes one: from 1e21, and below 1e-6. -0 has the text 0.
export function dataNumberText(value) {
  if (value === 0) return '0'; // Also -0.
  const [mantissa, exponent] = Math.abs(value).toExponential().split('e');
  let digits = mantissa.replace('.', '');
  let point = Number(exponent) + 1; // The number of digits before the decimal point.
  if (digits.length > 4) {
    digits = String(Number(digits.slice(0, 4)) + (digits[4] >= '5' ? 1 : 0));
    if (digits.length > 4) point++; // 9999 became 10000.
  }
  digits = digits.replace(/0+$/, '');
  const sign = value < 0 ? '-' : '';
  if (point > 21 || point < -5) return `${sign}${digits[0]}${digits.length > 1 ? `.${digits.slice(1)}` : ''}e${point > 0 ? '+' : '-'}${Math.abs(point - 1)}`;
  const text =
    point <= 0 ? `0.${'0'.repeat(-point)}${digits}` : point >= digits.length ? digits + '0'.repeat(point - digits.length) : `${digits.slice(0, point)}.${digits.slice(point)}`;
  return sign + text;
}

// The data lines of a tool result (tool.53 to tool.58). results is the results object of the response.
export function dataLines(args, results, constants) {
  const s = summary(results);
  const refIds = args.queries.map((q) => q.refId);
  // Object.keys gives the keys that look like integers first, so the other results need the sort of tool.55.
  const keys = [...refIds.filter((r) => Object.hasOwn(results, r)), ...Object.keys(results).filter((k) => !refIds.includes(k)).sort(byCodePoint)];
  // The number fields that the summary counts, in the order of tool.55.
  const fields = keys
    .flatMap((k) => results[k].frames || [])
    .filter((f) => f.schema?.meta?.dataTopic !== 'annotations')
    .flatMap((f) => (f.schema?.fields || []).map((field, i) => ({ frame: f, field, i })))
    .filter(({ frame, field, i }) => field.type === 'number' && !frame.data?.enums?.[i]);
  const maxLines = constants.maxDataLines.value;
  const maxChars = constants.maxDataLineChars.value;
  const lines = [`Data: ${s.frameCount} frames, ${s['fieldCountByType.number']} number fields, ${s.rowCountTotal} rows.`];
  for (const { frame, field, i } of fields.slice(0, maxLines)) {
    const values = frame.data?.values?.[i] || [];
    const points = values.filter((v) => v !== null);
    // A loop, not Math.min(...points): a long field has more values than a call can have arguments.
    let min = Infinity;
    let max = -Infinity;
    for (const v of points) {
      if (v < min) min = v;
      if (v > max) max = v;
    }
    const numbers = points.length ? `, min ${dataNumberText(min)}, max ${dataNumberText(max)}, last ${dataNumberText(points.at(-1))}` : '';
    const refId = frame.schema.refId === undefined ? 'null' : quotedValue(frame.schema.refId, constants);
    const name = field.config?.displayName || field.config?.displayNameFromDS || field.name || '';
    const head = `${points.length} points, ${values.length - points.length} nulls${numbers}: ${refId} ${quotedValue(name, constants)} `;
    const all = quotedLabels(field.labels, constants);
    const labels = all.slice(0, constants.maxMessageLabels.value);
    let line;
    for (let n = labels.length; n >= 0; n--) {
      line = [...(head + labelsText(labels, n, n < all.length))];
      if (line.length <= maxChars) break;
    }
    lines.push(line.length > maxChars ? line.slice(0, maxChars - 1).join('') + '…' : line.join(''));
  }
  if (fields.length > maxLines) lines.push(`… ${fields.length - maxLines} more not shown`);
  return lines;
}

// The lines of report.json for a viz spec (fixtures.48): the axis lines, the series lines and the legend line of
// its chart report (renderer.105 to renderer.107). undefined when the check cannot make them.
// shortcut: the check knows the lines only of a chart with a legend, a time axis that shows data.range, and one
// linear y axis with the min and the max of fieldConfig.defaults. Each item is a number field that the chart
// shows, with a displayNameFromDS and the fixed color of a byFrameRefID override. Upgrade it when a set has
// another chart, a hidden item or a zoom.
export function reportLines(spec, constants) {
  const { min, max, unit } = spec.panel.fieldConfig?.defaults ?? {};
  const color = (refId) =>
    spec.panel.fieldConfig?.overrides?.find((o) => o.matcher.id === 'byFrameRefID' && o.matcher.options === refId)?.properties.find((p) => p.id === 'color')?.value?.fixedColor;
  const items = spec.panel.targets
    .flatMap((t) => spec.data.results[t.refId]?.frames ?? [])
    .flatMap((f) => f.schema.fields.map((field, i) => ({ field, color: color(f.schema.refId), points: f.data.values[i].filter((v) => v !== null).length })))
    .filter(({ field }) => field.type === 'number');
  if (typeof min !== 'number' || typeof max !== 'number') return undefined;
  if (items.some(({ field, color }) => !field.config?.displayNameFromDS || !/^#[0-9A-F]{6}$/.test(color ?? ''))) return undefined;
  const most = constants.maxReportSeries.value;
  const [from, to] = [spec.data.range.from, spec.data.range.to].map((t) => new Date(t).toISOString());
  return [
    `Axis x: time, ${from} to ${to}`,
    `Axis y: linear, ${dataNumberText(min)} to ${dataNumberText(max)}, unit ${unit === undefined ? 'null' : quotedValue(unit, constants)}`,
    `Series: ${items.length} shown, 0 hidden`,
    ...items.slice(0, most).map(({ field, color, points }) => `shown ${color} ${points} points: ${quotedValue(field.config.displayNameFromDS, constants)}`),
    ...(items.length > most ? [`… ${items.length - most} more not shown`] : []),
    'Legend: shown',
  ];
}

export function messageText(request, spec, constants, patterns) {
  const quoted = (value) => quotedValue(value, constants);
  const { series, point } = request;
  const labels = quotedLabels(series.labels, constants).slice(0, constants.maxMessageLabels.value);
  const isTime = point.xType === 'time' && ISO_UTC.test(point.xIso ?? '');
  const code = `point-${point.xType === 'time' && !isTime ? 'string' : point.xType}`;
  const pattern = patterns.find((p) => p.code === code).message;
  const values = {
    y: quoted(point.y),
    series: quoted(series.name),
    refId: series.refId === undefined ? 'null' : quoted(series.refId),
    x: quoted(point.x),
    xIso: point.xIso,
    chart: quoted(spec.panel.title ?? spec.panel.type),
    from: new Date(spec.data.range.from).toISOString(),
    to: new Date(spec.data.range.to).toISOString(),
  };
  for (let n = labels.length; n >= 0; n--) {
    values.labels = labelsText(labels, n);
    const text = pattern.replace(/<(\w+)>/g, (_, name) => values[name]);
    if ([...text].length <= constants.maxMessageChars.value) return text;
  }
  return null;
}
