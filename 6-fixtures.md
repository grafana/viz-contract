# 6. Fixtures

The fixtures are the conformance tests of the contract. Each component runs the fixtures of its part. The fixtures
are in `fixtures/`, one directory for each set.

## Files of a set

| File | Content | Used by |
| ---- | ------- | ------- |
| `args.json` | The tool arguments | Source, App |
| `request.json` | The expected `/api/ds/query` request body of the Source | Source |
| `response.json` | The `/api/ds/query` response: `status` (the HTTP status) and `body` | Source |
| `meta.json` | The clock of the set: `now` and `capturedAt`, in epoch milliseconds | Source, App |
| `result.json` | The expected tool result, or the expected tool error | Source, App |
| `data-lines.json` | The expected data lines: a list of text lines | Source |
| `debug-report.json` | The expected debug report, with no values of the fields. A test does not compare `renderer` and `entries` | App |
| `spec.json` | The expected viz spec | App, Renderer |
| `state.json` | The expected state, error and notices of `onState` | Renderer |
| `message.json` | `cases`: a list. Each case has a `description`, a `request` (a `MessageRequest`), the expected `text` of the message or `null`, and `renderer`. With `renderer` `true`, the Renderer must give the `request` for a point of `spec.json` | App, Renderer |
| `image.json` | The expected values of the image controls for the chart of `spec.json`: `fileName` (the name of the downloaded file), `uri` (the `uri` of `ui/download-file`) and `text` (the text of the message) | App |
| `query-message.json` | The expected `text` of the message of Explain query of `spec.json` (`state.39`) | App |
| `rows.json` | The expected cell counts of the converted buckets of `spec.json`: for each upper bound, the counts in timestamp order (`renderer.117`) | Renderer |
| `report.json` | The expected lines of the chart report of `spec.json`: a list of text lines, with no options line, no plot line and no pixels line (`fixtures.48`) | Renderer |
| `chart-options.json` | A `chart-options.json`, as the Renderer build writes it | Source |
| `options-args.json` | The arguments of `get_chart_options` | Source |
| `options-result.json` | The expected tool result of `get_chart_options` | Source |
| `image-args.json` | The arguments of `get_chart_image` | Source |
| `image-result.json` | The expected result of `get_chart_image` with no `data` in its image item, or the expected tool error | Source |
| `retry-args.json` | The expected tool arguments of the second call of a refresh | App |
| `save-args.json` | The arguments of `save_chart` | Source, App |
| `grafana.json` | The answers of the fake Grafana to a save: `read` for the read of the dashboard, and `write` for the write of the dashboard. An answer is `ok`, `conflict`, `forbidden` or `not-found`. The file can also have `version`: the version of the fake Grafana, or `null` when the Source cannot read it | Source |
| `save-result.json` | The expected result of `save_chart`, or the expected tool error | Source, App |
| `save-retry-args.json` | The expected arguments of the second call of a save | App |
| `core-panel.json` | `cases`: a list. Each case has a `description`, a `chart`, the `panel` of that chart, the expected `core` (the core panel, or `null` for a chart with no core panel) and the expected `dropped` list | Source |
| `core-fits.json` | `cases`: a list. Each case has a `description`, a `chart`, `results` (the frames, as `data.results` of a viz spec), and `fits`: `true` when the frames fit the core panel of the chart | Source |
| `core-version.json` | `cases`: a list. Each case has a `description`, a `version` (the version of the Grafana of the save, or `null` when the Source cannot read it) and the expected `result`: `allowed`, `older` or `not-known` | Source |
| `time-range.json` | `cases`: a list. Each case has a `description`, `args` (the `from` and the `to` of the tool arguments of a save, or none of them), the expected `dashboard` (the `from` and the `to` of a new dashboard) and the expected `url` (the values of the query parameters `from` and `to`) | Source |
| `available.json` | `cases`: a list. Each case has a `description`, `listed` (`true` when the server lists `save_chart`), `actions` (the Grafana actions of the user, each with the list of its scopes, or `null` when the Source cannot read them) and the expected `available` (the `available` of the `save` of the tool result) | Source |
| `place.json` | `datasourceType` (the type of the data source of each chart), and `cases`: a list. Each case has a `description`, `args` (the arguments of `save_chart`), `dashboard` (the dashboard before the save) or `newDashboard` (the schema that the fake Grafana writes for a new dashboard: `v1`, or the API version of the v2 schema), and the expected `saved` (the dashboard of the write). A case whose saved panel is in a collapsed row also has `inCollapsedRow` with the value `true` | Source |
| `notebook.json` | `cases`: a list. Each case has a `description`, `args` (the arguments of `save_chart`), `notebook` (the notebook before the save, or none for a new notebook) and the expected `saved` (the notebook of the write) | Source |

- `fixtures.1` A set has only the files that its tests need. For example, a pick set has no `request.json`.
- `fixtures.2` `args.json`, `spec.json` and a `result.json` that holds a tool result validate against their schemas.
  The `spec.json` of an error set (`fixtures.12`) can break its schema on purpose.
- `fixtures.3` A test resolves relative times, for example `now-6h`, with `now` of `meta.json`. Thus the result is
  the same on each run.

## Sets

- `fixtures.4` Focus sets for the time series chart:
  - `prometheus-line`: a Prometheus range query with one series for each label value.
  - `no-data`: a query that gives frames with no rows.
  - `partial-error`: one correct query and one failed query. The response has the HTTP status 400, as Grafana gives
    for a partial failure.
  - `epoch-range`: `from` and `to` are integers. `request.json` has them as strings, with the default
    `maxDataPoints` and `intervalMs` (`tool.6`, `tool.12`).
  - `hostile-label`: series names and label values with HTML and script text. The Renderer shows them as text.
  - `title`: the query of `prometheus-line` with a `title` that has HTML text. Each panel of `result.json` and the
    panel of `spec.json` have the title (`tool.31`, `spec.15`). The Renderer shows it as text (`renderer.88`).
  - `hostile-message`: the set has `spec.json`, `state.json`, `message.json`, `image.json` and
    `query-message.json` only. The title, the series names and the labels have quotes, HTML text, control
    characters and characters that do not show. The `expr` of the target has the text of the placeholders `<chart>`
    and `<from>`, so the text of `query-message.json` tests that the App fills the pattern in one pass (`state.39`).
    One series has more labels than `maxMessageLabels`. `spec.json` has a `timeZone`, so the text of x does not
    depend on the browser.
    The cases of `message.json` cover each step of `state.23`, each pattern of `messages.json`, and the length rule
    of `state.25`. A case with `renderer` `true` is a point of `spec.json`. A case with `renderer` `false` tests
    the App only. Its series or its point can be absent from `spec.json`, for example a category x, because the
    App uses the `request` as it is. `image.json` has the values for this title (`state.32`, `state.35`). The
    title has a `#` and a `%`, so the `uri` has their percent-encoding. It also has two spaces with U+202E
    between them, so the file name has one `-` for them. The name is longer than `maxImageNameChars`, so the
    file name is cut.
    `query-message.json` has the text for this title (`state.39`). The `expr` of the target has quotes and a line
    break, so `<queries>` has their JSON escapes.
  - `message-no-title`: the same files, with no `panel.title`. The text has the panel type (`state.22`), and so
    has the file name (`state.32`) and the text of `query-message.json` (`state.39`).
  - `image-hidden-title`: the `spec.json` and the `state.json` of `message-no-title` with a `panel.title`, and an
    `image.json`. The title has only U+200B, so the file name is `chart` (`state.32`). No set has a surrogate
    with no pair, because a JSON file with one is not valid for each parser. The check of `delivery.33` makes
    that title at run time.
  - `too-large`: the set has `args.json` and `meta.json` only. The test makes the response at run time: it repeats
    the frames of `prometheus-line` with new label values until the tool result is larger than `maxResultBytes`.
    The expected result is the `too-large` tool error.
- `fixtures.5` One smoke set for each row of `registry/chart-types.json`. It has `spec.json` and `state.json` with
  the state `ready`. A test makes sure that each row has a set.
- `fixtures.6` One pick set for each rule of `registry/pick.json`. It has the frames and the expected chart name. A
  test makes sure that each rule has a set.
- `fixtures.7` One `type-mismatch` set. Its `result.json` is the expected tool error.
- `fixtures.51` Two pick sets for frames that do not fit the chart of the rule (`tool.68`). Their arguments have
  no `type`. The frames of each one match only the last rule of `pick.json`, and they do not fit its chart:
  - `pick-log-lines`: a time field and a string field. Two charts fit. The chart is the first of them, and the
    other one is the alternative.
  - `pick-strings-only`: two string fields. No chart fits. Thus `result.json` is the `pick-mismatch` tool error,
    and not a chart name (`fixtures.6`).

  One more set, `type-mismatch-none`, has the frames of `pick-strings-only` and a `type`. Its `result.json` is the
  `type-mismatch` tool error with `none` as `<charts>` (`tool.20`). A test makes sure that the three sets are
  present.
- `fixtures.52` Five sets for edges that have their endpoints in labels (`tool.20`). A test makes sure that the
  five sets are present. In one set, the frames fit the chart:
  - `sankey-labels`: `args.json` has a Prometheus query and the `type` `sankey`. Each frame of `response.json` is
    one series: it has the fields `Time` and `Value`, and the `Value` field has the labels `client` and `server`.
    No field has the name `source` or `target`. Thus the frames fit the chart only by a `hasLabelPair` condition
    of its `fits`, and `result.json` is a tool result with the chart `sankey`, not the `type-mismatch` tool
    error. The set also has `spec.json`, and a `state.json` with the state `ready`.

  In the other four sets, no number field has the two labels of a pair with a value, so no `hasLabelPair`
  condition matches. The `result.json` of each one is the `type-mismatch` tool error:
  - `sankey-labels-case`: the frames of `sankey-labels` with the labels `Client` and `Server`. The summary does
    not change the case of a label name.
  - `nodeGraph-labels-string`: the `type` is `nodeGraph`. Each frame has a `Time` field, a string `Value` field
    that has the labels `source` and `target`, and a number field with no labels.
  - `chord-labels-split`: the `type` is `chord`. The number field of one frame has only the label `source`, and
    the number field of the other frame has only the label `target`.
  - `sankey-labels-empty`: the `type` is `sankey`. The number field of each frame has the labels `source` and
    `target`, and the value of `source` is empty.
- `fixtures.17` Sets for the chart options. Each one uses the `chart-options.json` of the set `options`. That file
  is an example with a few options and two presets of the time series chart, and one option of the pie chart. It
  is not the file of a Renderer.
  - `options`: the query of `prometheus-line` with a `type`, a `preset`, `options`, and a `fieldConfig` that has
    an override. One key of `options` has dots. One option of `options` and one path of `fieldConfig.defaults`
    each replace a value of the preset. The panel of the chart in `result.json` has the options and the values
    of the preset as nested objects (`tool.83`). The panels of the alternatives do not have them (`tool.41`).
  - `options-invalid`: each problem of `tool.38` to `tool.40`. The set has no `response.json`, because the Source
    does not query. The expected result is the `invalid-options` tool error. The arguments have these parts:
    - A `preset` that is not a preset of the chart (`tool.82`).
    - In `options`: a path that is not an option, the same path from two keys, a path that is set two times, a
      value that does not validate, and a value that must be an object. Two keys are not ASCII: `Ａ` (U+FF21) and
      `😀` (U+1F600). Their problems are in code point order, which is not the order of their UTF-16 code units
      (`tool.39`).
    - In `fieldConfig.defaults`: a path that is not an option, a path that is set two times, and a value that does
      not validate. The arguments also have a `unit`, and the defaults give `unit`, so that path is set two times
      (`tool.38`).
    - In the first override: an `id` that is not an option, a value that does not validate, and an `id` that is
      set two times.
    - Two overrides that do not have the override form: one has the matcher `byRegexp`, which is not allowed
      (`tool.40`), and one has no `properties`.
    - A key of `fieldConfig` that is not `defaults` or `overrides`.
  - `options-no-preset`: a `preset` with the `type` `piechart`, a chart that has no preset in the file. The
    expected result is the `invalid-options` tool error with the problem `preset is not an option` (`tool.82`).
    The set has no `response.json`, because the Source does not query.
  - `options-stale`: a refresh after a Renderer version removed an option (`refresh.19`). `args.json` is the last
    tool arguments of the App. Its `options` have one option of the chart, and one path that is not an option. Its
    `preset` and its `fieldConfig` are correct. `result.json` is the `invalid-options` tool error.
    `retry-args.json` is `args.json` with no `preset`, no `options` and no `fieldConfig` (`refresh.21`). The set
    has no `response.json`, because the Source does not query.
  - `options-list`: `get_chart_options` with no `advanced`. The text has the line of the advanced options that
    are not listed (`tool.44`), and the preset lines (`tool.84`).
  - `options-list-advanced`: `get_chart_options` with `advanced` set to true.
  - `options-list-unknown`: `get_chart_options` with a `type` that is not a chart. The expected result is the
    `unknown-chart` tool error (`tool.43`).
- `fixtures.20` One `options-legend` set for a legend action on a series that has an override of the viz spec
  (`renderer.69`). It has `spec.json` and `state.json`, with the data of `prometheus-line`. One override of
  `panel.fieldConfig` gives the series `/api/health` a fixed `color` and a line style. Only the Renderer test uses
  the set. The test draws `spec.json`, and picks another color for that series in the legend. The series must then
  have the color of the legend and the line style of the override. The same must be true after an `update` with
  the same viz spec (`renderer.35`).
- `fixtures.21` One `core-panel` set. It has `core-panel.json`, `core-fits.json` and `core-version.json` only.
  For each case of `core-panel.json`, the Source test makes the core panel of `panel` for the chart `chart`,
  with the `chart-options.json` of the set `options` (`fixtures.17`) and `coreVersion`. The core panel must
  equal `core`, and the list of the dropped options must equal `dropped` (`save.2` to `save.5`, `save.10`).
  With a `core` of `null`, the chart has no core panel (`save.7`). The cases cover these parts:
  - Each chart that has a core panel, with a panel that has no chart option. For a chart with an entry in
    `chart-options.json`, the core panel has the `default` of each entry with `core` (`save.3`).
  - One chart with no core panel.
  - Carried options of each `root`, and a carried option that replaces a value of the `options` of the core row.
  - A dropped option of `options`, of `fieldConfig.defaults` and of an override. One override has no carried
    property, and the override after it has a dropped property, so `<n>` counts both (`save.5`).
  - Three paths that are not options of the chart, next to a path of the chart row. Two of them are not ASCII,
    so their code point order is not the order of their UTF-16 code units (`save.5`).
  - Each part of `save.10`: a standard field option of `fieldConfig.defaults` and of an override that has no
    entry, a standard field option whose entry has a `default` and no `core`, and a standard field option of
    `fieldConfig.defaults` and of an override that the core panel does not register.

  For each case of `core-fits.json`, the frames of `results` fit the chart `chart`. The test makes sure that
  they fit the core panel only when `fits` is `true` (`save.8`). Each row of `core-panels.json` that has `fits`
  has one case of each kind. A check also makes sure that the data of the smoke set of each chart fits its core
  panel.

  For each case of `core-version.json`, the Source test gives `version` as the version of the Grafana of a save
  that needs the core panel, with `coreVersion` (`save.9`). With the `result` `allowed`, the save is not refused
  for its version. With `older`, the save is refused, and it tells the version and `coreVersion`. With
  `not-known`, the save is refused, and it tells that the version is not known. The cases cover these parts:
  - The version `coreVersion`, a newer version and an older version. One newer and one older version have a
    number of two digits next to a number of one digit, so a compare of the text gives the wrong order.
  - A build of `coreVersion` with a pre-release part and with a build part, and a build of an older version.
  - A version that the Source cannot read, and each kind of version that does not have the form of `save.9`.
- `fixtures.30` One `save-time-range` set. It has `time-range.json`, and a `meta.json` with `now` only. For each
  case of `time-range.json`, the Source test gives `args` as the `from` and the `to` of the tool arguments of a
  save, and `now` as the time of the save. The time range of a new dashboard must equal `dashboard` (`save.23`).
  The values of the query parameters `from` and `to` of the URL must equal `url` (`save.24`). The cases cover
  these parts:
  - A relative value, and arguments with no `from` and no `to`.
  - Epoch milliseconds as an integer and as a string.
  - An absolute time next to a relative value.
  - A value that does not start with `now` and is not epoch milliseconds (`save.20`).
  - A relative value with a character that the URL percent-encodes.
- `fixtures.31` One set or more for each tool error of `save_chart` that has a code in `states.json`. Each set
  has `save-args.json`, and its `save-result.json` is the expected tool error. The `type` of each `chart` is the
  chart of the set `prometheus-line`, but not in the set `save-no-core-panel`.
  - `save-conflict`: a dashboard that exists. The write gets the answer `conflict` (`save.38`). The set also has
    `args.json`. It is the `args.json` of the set `prometheus-line`, which has no `type`. The `chart` of
    `save-args.json` is these arguments with the chart of that set as `type` (`save.48`).
  - `save-forbidden`: a dashboard that exists. The write gets the answer `forbidden` (`save.39`).
  - `save-forbidden-read`: the read of the dashboard gets the answer `forbidden`. The Source makes no write.
  - `save-not-found`: the read of the dashboard gets the answer `not-found`. `<kind>` is `dashboard` (`save.40`).
  - `save-not-found-folder`: a new dashboard in a folder. The write gets the answer `not-found`. `<kind>` is
    `folder`.
  - `save-invalid-options`: the `chart` is the `args.json` of the set `options-stale`. The expected result is the
    `invalid-options` tool error (`save.33`). The set has no `grafana.json`, because the Source does not read the
    dashboard. `save-retry-args.json` is `save-args.json` with a `chart` that has no `preset`, no `options` and
    no `fieldConfig` (`save.51`, `save.83`).
  - `save-no-core-panel`: the `type` of the `chart` is `streamgraph`, a chart with no core panel (`save.7`,
    `save.60`). The set has no `grafana.json`, because the Source makes no request to Grafana. Only the Source
    test uses this set, because the App test draws the chart of the set `prometheus-line` (`fixtures.33`).
  - `save-old-grafana`: a dashboard that exists. The `version` of `grafana.json` is older than `coreVersion`
    (`save.9`, `save.60`). `grafana.json` has no `read` and no `write`, because the Source does not read the
    dashboard.
  - `save-unknown-grafana`: a new dashboard. The `version` of `grafana.json` is `null`, so the Source cannot
    read the version (`save.9`, `save.60`). `grafana.json` has no `write`.
  - `save-no-notebooks`: a notebook that exists. The `version` of `grafana.json` is older than `coreVersion`,
    so it is also older than `notebookVersion`. The expected tool error is `save-no-notebooks`, and not
    `save-old-grafana` (`save.71`). `grafana.json` has no `read` and no `write`, because the Source does not
    read the notebook.
  - `save-conflict-notebook`: a notebook that exists. The write gets the answer `conflict`. `<kind>` is
    `notebook` (`save.75`).
  - `save-not-found-notebook`: the read of the notebook gets the answer `not-found`. `<kind>` is `notebook`
    (`save.75`). The `version` of `grafana.json` is `notebookVersion`, because a fake Grafana with no `version`
    has the version `coreVersion` (`fixtures.32`).
- `fixtures.35` Four sets for a save that works, one for each kind of target (`save.30`, `save.70`). Each set
  has `save-args.json` and `save-result.json` only. `save-result.json` is a result: one text item and the
  structured content (`save.42` to `save.45`).
  - `save-result`: a dashboard that exists. The saved panel is the core panel of the chart. The `chart` has
    options that the core panel gets, and one option of `options` and one of `fieldConfig.defaults` that it
    drops, so `dropped` has two paths in the order of `save.5`. `dashboard.url` has the time range of the
    `chart` (`save.43`). The `panel` has `inCollapsedRow`, so the text has the line for it (`save.79`). The
    `panel` of the other two sets has none.
  - `save-result-new`: a new dashboard with no folder. The `chart` has no option that the core panel drops, so
    `dropped` is empty, and the text has no line for it.
  - `save-result-new-folder`: a new dashboard in a folder. `dashboard` has no `url`, so the text has no line for
    it.
  - `save-result-notebook`: a notebook that exists. The result has `notebook` in the place of `dashboard`, and
    `notebook.url` has the time range of the `chart` (`save.77`).

  Only the App test uses these sets (`fixtures.33`, `fixtures.34`). The Source test does not, because a set does
  not give the dashboard that the ID of the saved panel comes from. The set `save-place` gives it
  (`fixtures.39`). A check makes sure that the text, `dashboard.url` or `notebook.url`, and `dropped` follow
  from the structured content and the `chart`, and that the `dashboard` or the `notebook` is the target of the
  arguments: the `uid` of a target that exists, or the title of a new one. The check does not make sure of
  `inCollapsedRow`, because a set does not give the dashboard.
- `fixtures.36` Two sets for the `save` of the tool result (`tool.51`). Each set has `args.json`, `result.json`
  and `spec.json` only. `args.json` and `spec.json` are the files of the set `epoch-range`. `result.json` is the
  `result.json` of that set with a `save`. Thus `spec.json` has no `save` (`save.58`). Only the App test uses
  these sets (`fixtures.37`). The Source test does not, because it does not compare `save` (`fixtures.8`).
  - `save-available`: the `available` of `save` is `true`.
  - `save-not-available`: the `available` of `save` is `false`.
- `fixtures.38` One `save-actions` set. It has `available.json` only. For each case, the Source test makes a
  server that lists `save_chart` only if `listed` is `true`. It gives `actions` to the Source as the actions of
  the user. With an `actions` of `null`, the Source cannot read the actions. The test then calls the Source, for
  example with the files of the set `epoch-range`. The `available` of the `save` of the tool result must equal
  `available` (`tool.51`). How the test gives the actions to the Source is not in this contract. The cases cover
  these parts:
  - `dashboards:write` with no `dashboards:create`: for all dashboards, for one folder only, and for one
    dashboard only.
  - `dashboards:create` with no `dashboards:write`.
  - Other actions only, and no action.
  - Actions that the Source cannot read.
  - A server that does not list `save_chart`, with a user who has `dashboards:write`.
- `fixtures.39` One `save-place` set. It has `place.json` only. For each case, the Source test gives `args` to
  `save_chart`, with the `chart-options.json` of the set `options`, as in `fixtures.18`. The fake Grafana has
  the version `coreVersion`, and the data source of `datasourceUid` with the type `datasourceType`. With a
  `dashboard`, the fake Grafana gives it to the read of the dashboard. A dashboard of the v1 schema is the
  dashboard JSON, and its `uid` is `dashboardUid`. A dashboard of the v2 schema is an object with `apiVersion`,
  `kind`, `metadata` and `spec`, and the `name` of its `metadata` is `dashboardUid`. With no `dashboard`, the
  arguments have a `title`, and the fake Grafana writes the schema of `newDashboard` for a new dashboard. The
  dashboard of the write must equal `saved` (`save.61` to `save.69`). In the v2 schema, the test compares only
  `apiVersion`, `kind` and `spec`, and the `name` and the `resourceVersion` of `metadata` if `saved` has a
  `metadata`. For a new dashboard of the v2 schema, `saved` has only the fields of the `spec` that `save.69`
  gives: `title`, `timeSettings` with `from` and `to`, `elements` and `layout`. The test compares only these
  fields of the `spec`, and it does not compare `metadata`. Thus a Source can give each other field the value
  that its Grafana needs. The `panel` of the result must have the `id` and the `type` of the saved panel of
  `saved` (`save.42`). If the case has `inCollapsedRow`, the `panel` must have `inCollapsedRow` with the value
  `true`. Otherwise it must have none (`save.79`). The cases cover these parts:
  - The v1 schema: a dashboard whose lowest row is open, and whose lowest panel is not the last object of
    `panels`. A dashboard whose lowest row is collapsed, and whose largest ID is in that row. A dashboard whose
    lowest row is collapsed and has no `panels` (`save.65`, `save.66`). A dashboard with no `panels`. A new
    dashboard (`save.69`).
  - The v2 schema: a `GridLayout` whose lowest item is not the last item, an `AutoGridLayout`, a `RowsLayout`
    and a `TabsLayout`, with a layout in the layout of a row of a tab (`save.67`). A `RowsLayout` with no row.
    A last row that is collapsed, and a row that is not (`save.79`). An element that has the name of the next
    ID (`save.65`). A new dashboard (`save.69`).
  - The saved panel: in each schema, a chart with a title and a chart with no title. An option that the core
    panel drops, and an override. A query with `hide`, with `maxDataPoints` and with its own `datasource`
    (`save.62` to `save.64`). A chart with a `preset` and no `options`: the saved panel has the values of the
    preset, and it does not have the name of the preset (`save.83`).

  A check makes sure that `saved` and `inCollapsedRow` follow from `args`, `dashboard` and `newDashboard`, that
  the saved panel of each case validates against `schemas/saved-panel.schema.json`, and that the cases cover
  each of these parts.
- `fixtures.40` One `save-notebook` set. It has `notebook.json` only. For each case, the Source test gives
  `args` to `save_chart`, as in `fixtures.39`. The fake Grafana has the version `notebookVersion`, and the data
  source of `datasourceUid` with the `datasourceType` of the set `save-place`. With a `notebook`, the fake
  Grafana gives it to the read of the notebook, and the `name` of its `metadata` is `notebookUid`. With no
  `notebook`, the arguments have a `notebookTitle`. The fake Grafana then refuses a write that has no
  `generateName` in its `metadata`, as Grafana does. The test also fails if that write has a `name`
  (`save.76`). The value of `generateName` is free, so the test does not compare it.

  The Source picks the name of the element of the saved panel (`save.72`). With a `note` in `args`, it also
  picks the name of the element of the save note (`save.82`). The test finds them: they are the elements of the
  notebook of the write that `notebook` does not have. One is a panel, and with a `note` one more is a `Cell`.
  Each name must have the form of its rule. The test then replaces each name with the name of the new element
  of `saved` that has the same `kind`, in `elements` and in the item of the layout. After that, the notebook of
  the write must equal `saved` (`save.72` to `save.76`, `save.82`). The test
  compares only `apiVersion`, `kind` and `spec`, and the `name` and the `resourceVersion` of `metadata` if
  `saved` has a `metadata`. The `panel` of the result must have the `id` and the `type` of the saved panel
  (`save.42`), and no `inCollapsedRow` (`save.77`). The cases cover these parts:
  - A notebook that exists, with an element that is not a panel, and with a panel that is not the last cell
    (`save.72`, `save.73`).
  - A new notebook (`save.76`).
  - A save note, in a notebook that exists and in a new notebook (`save.81`, `save.82`).
  - A relative time range and a duration, which the saved panel does not keep. A time range with two epoch
    times, and a time range with one epoch time, which the saved panel keeps (`save.74`).

  A check makes sure that `saved` follows from `args` and `notebook`, and that the saved panel of each case
  validates against the `notebook` definition of `schemas/saved-panel.schema.json`. A saved panel that keeps a
  time range must not validate as the saved panel of a dashboard (`save.21`). The check also makes sure that
  the cases cover each of these parts.
- `fixtures.42` Five sets for the data lines (`tool.52` to `tool.58`). Each set has `args.json` with `dataLines`
  `true`, `meta.json`, `response.json`, `result.json` and `data-lines.json`. The Source test of `fixtures.8` runs
  for the set. The data lines that the Source gives to `render_grafana_app` must also equal `data-lines.json`.
  If `result.json` is a tool error, `data-lines.json` is an empty list, and the Source must give no data lines.
  For each other set of `fixtures.8`, the Source must give no data lines. Thus the sets with no `dataLines`
  test a call that does not ask for them. The sets are:
  - `data-lines`: the query and the response of `prometheus-line`. The response has more number fields than
    `maxDataLines`, so the last line is the `more not shown` line.
  - `data-lines-no-data`: the query and the response of `no-data`. The field has 0 points.
  - `data-lines-nulls`: two queries. The response has the result of the second query first, so the order of the
    field lines is not the order of the response. One field has nulls, and a value that is NaN in
    `data.entities`. Its frame has the rows from the newest to the oldest, so `<last>` is not the latest value
    in time (`tool.55`). One field has only nulls, with a +Inf and a -Inf in `data.entities`. One frame has two
    number fields. One frame is an annotation frame, which the summary does not count. The response also has
    two results whose keys are not the `refId` of a query. Their keys look like integers, so the order of
    `tool.55` is not the order that JavaScript gives to them. The values cover the number rule of `tool.56`: a
    5 that rounds up, a round that adds a digit, a negative number, `-0`, numbers with an exponent, and the
    largest and the smallest number of a 64-bit float.
  - `data-lines-hostile`: field names, `refId` values and labels with quotes, HTML text, control characters and
    characters that do not show. They cover each step of `state.23`. One field has more labels than
    `maxMessageLabels`, and two label keys that are equal after the steps. One field line is longer than
    `maxDataLineChars` with its labels, and one is longer with no labels. The `<labels>` of each of these lines
    that the cut does not remove has the `…` of `tool.58`. One frame has no `refId`, and one field
    has a `config.displayName`. Each character of the set is in Unicode 6.0, so a Source and a check with
    different Unicode tables give the same lines.
  - `data-lines-error`: the response of `pick-single-value-frames`, with a `type` that does not fit. The result
    is the `type-mismatch` tool error, so `data-lines.json` is an empty list (`tool.53`).

  A check makes sure that `data-lines.json` follows from `args.json`, `response.json` and `result.json`, and
  that a set has the file only if its `args.json` has `dataLines` `true`.
- `fixtures.48` One `report` set for the chart report (`renderer.102` to `renderer.110`). It has `spec.json`,
  `state.json` and `report.json` only. The Renderer test draws `spec.json` and calls `toReport` in the state
  `ready`. The lines of the chart report, without the options line, the plot line and the pixels line, must
  equal `report.json`. The test does not compare the options line, because the options of a chart are data of
  the Renderer (`version.13`). It does not compare the plot line and the pixels line, because they depend on
  the fonts of the machine and on how the Renderer draws. The viz spec has a `min` and a `max` in
  `fieldConfig.defaults`, and an override gives each series a fixed color. Thus the axis lines and the colors
  do not depend on the range and on the palette that a Renderer picks. One series name has quotes, HTML text, a
  line break and a character that does not show, and one is longer than `maxMessageValueChars`
  (`renderer.109`). One field has a `null` value. A check makes sure that each line of `report.json`
  follows from `spec.json`: the range of each axis, the unit, the colors, the points and the names.
- `fixtures.43` Two sets for the debug lines (`tool.59` to `tool.64`). Each set has `args.json` with `debug`
  `true`, `meta.json`, `response.json` and `result.json`. The Source test of `fixtures.8` runs for the set.
  `result.json` does not have the debug lines, and no set has the expected debug lines, because a test does not
  compare their text (`tool.61`). The Source must give one or more debug lines to `render_grafana_app`, and
  `maxDebugLines` at most. Each debug line must start with the four keys of `tool.61`, with the `part` `source`.
  No debug line is longer than `maxDebugLineChars`, and no debug line has a line break (`tool.63`). No debug
  line of the set `debug` has the text of a value of the number field of `response.json`, as `JSON.stringify`
  writes it (`tool.62`). Each of these values has four digits after the decimal point. Thus a time or a count
  in a debug line does not equal one of them by chance. For each other set of `fixtures.8`, the Source must give
  no debug lines. Thus the sets with no `debug` test a call that does not ask for them. The sets are:
  - `debug`: the query of the set `epoch-range`, with `debug` `true` and with other values of the number field.
    The set also has `debug-report.json` (`fixtures.44`).
  - `debug-error`: the response of `pick-single-value-frames`, with a `type` that does not fit. The result is
    the `type-mismatch` tool error, and the Source must still give debug lines (`tool.64`).

  A check makes sure that one set with `debug` `true` has a tool result, and that one has a tool error. It also
  makes sure that each value of the number field of the set `debug` has four digits after the decimal point.
- `fixtures.49` Five sets for `get_chart_image`. Each set has `image-args.json` and `image-result.json` only.
  - `image` and `image-high`: a call that gives an image. The `chart` of `image-args.json` is the `args.json` of
    the set `prometheus-line`. `image` has no `detail`, and `image-high` has the `detail` `high`.
    `image-result.json` is the result of `tool.72`, and its text has the size of that `detail` (`tool.74`). Its
    image item has no `data`. No set has an expected PNG, because the contract does not say how the Source draws
    the image (`tool.73`).
  - `image-unavailable`, `image-no-chart` and `image-timeout`: the tool errors of `tool.75`. The name of a set is
    the code of its tool error, and `image-result.json` is that tool error. The set has no `detail`. The `chart`
    is the `args.json` of the set `prometheus-line`. In `image-no-chart`, it is the `args.json` of the set
    `no-data`.

  A check makes sure that the two files of each set follow from the `args.json` of its `chart`, from
  `states.json` and from the constants. Thus a set with a wrong `detail` fails the check.

## Conformance tests

- `fixtures.8` The Source test gives `args.json` to the Source. A fake `/api/ds/query` answers with the `status` and
  the `body` of `response.json`. The Source resolves relative times with `now` of `meta.json`, and its
  `data.capturedAt` is `capturedAt` of `meta.json`. If the set has
  `request.json`, the request body must equal it. The tool result must equal `result.json`, but the test does not
  compare `grafanaUrl` and `save`. The test of `fixtures.38` covers `save`. If the `status` is not 200, one tool
  error for the whole call is also correct (`tool.16`).
- `fixtures.18` For a set of `fixtures.17`, the Source test gives the `chart-options.json` of the set `options` to
  the Source in place of the file of the Renderer. The test does not run the checks of `tool.48` on this file,
  because it has an entry for two charts only. A set with `options-args.json` is a test of
  `get_chart_options`: the test gives `options-args.json` to the tool, and the tool result must equal
  `options-result.json`. `chart-options.json` and `options-args.json` validate against their schemas, as the files
  of `fixtures.2` do.
- `fixtures.19` For a set with `retry-args.json`, the App test shows a chart whose last tool arguments are
  `args.json`, and the Renderer asks for a refresh with the cause `refresh`. The test answers the first call with
  `result.json`. The tool arguments of the second call must equal `retry-args.json`. `retry-args.json` validates
  against the schema of the tool arguments. It is the `args.json` of the set `prometheus-line` with the `type` of
  the chart of that set. Thus the test answers the second call with the `result.json` of the set
  `prometheus-line`. The viz spec of the `update` must equal the `spec.json` of that set with one more field: a
  `notices` list that has only the `options-dropped` notice (`refresh.19`).
- `fixtures.47` The App test gives the `args.json` and the `result.json` of the set `options` to the App. The user
  picks the alternative `barchart`, and the Renderer asks for a refresh with the cause `refresh`. The tool
  arguments of the call must equal `args.json` with the `type` `barchart`, with no `preset`, with no `options`
  and with no `fieldConfig` (`refresh.9`, `refresh.20`, `refresh.21`). The test runs this refresh two times, with
  these answers:
  - A tool error of `refresh.11`. Then the user picks the chart of `result.json` again, and the Renderer asks for
    a refresh. The tool arguments of that call must equal `args.json`, because the App keeps the options.
  - A tool result. The test makes it from the `result.json` of the set `prometheus-line`, which has the same
    query: the `chart` and the `panel` of that result change places with the `chart` and the `panel` of its
    alternative `barchart`. Thus the tool result is the answer of the Source to the call. Then the user picks
    the alternative that has the chart of the `type` of `args.json`, and the Renderer asks for a refresh. The
    tool arguments of that call must equal `args.json` with no `preset`, with no `options` and with no
    `fieldConfig`, because the App removed them.
- `fixtures.32` For a set of `fixtures.31`, the Source test gives `save-args.json` to `save_chart`. The
  Source uses the `chart-options.json` of the set `options`, as in `fixtures.18`. A fake Grafana gives the answer
  `read` of `grafana.json` to the read of the dashboard, and the answer `write` to the write of the dashboard.
  For `conflict`, `forbidden` and `not-found`, it answers as Grafana does in that case. For the `read` `ok`, it
  gives a dashboard that the test makes, with the UID of the arguments. `grafana.json` has a `read` only if the
  arguments have a `dashboardUid` or a `notebookUid` and the Source can get to the read, and it has a `write`
  only if the Source can get to the write. The fake Grafana has the `version` of `grafana.json` as its
  version. With no `version`, it has the version `coreVersion`. It has the data source of `datasourceUid`,
  with the `datasourceType` of the set `save-place` (`save.61`), and it writes the v1 schema for a new
  dashboard (`save.69`). The test runs a set that has a `read` two times: with a dashboard of the v1 schema,
  and with a dashboard of the v2 schema (`save.37`). It runs a set whose target is a notebook one time, with a
  notebook that the test makes (`save.75`). The tool result must equal `save-result.json`. With no
  `grafana.json`, the Source must make no request to Grafana. With no `write`, it must make no write.
  `save-args.json` and `save-retry-args.json` validate against the schema of the arguments of `save_chart`.
- `fixtures.33` This test and the test of `fixtures.34` are for an App that can show the Save control
  (`save.46`). If the App shows the control only with a setting, the test turns the setting on. An App that
  cannot show the control skips both tests (`delivery.28`). The two tests do not use the set
  `save-no-core-panel` (`fixtures.31`). An App that leaves the notebook out of its form (`save.78`) skips each
  set whose `save-args.json` has a `notebookUid` or a `notebookTitle`. For each other set with
  `save-args.json`, the App test draws
  the chart of the set `prometheus-line` with the `result.json` of that set. The test adds a `save` with the
  `available` `true` to that tool result, so the App shows the Save control (`save.58`). If the set has
  `args.json`, the last tool arguments of the App are `args.json`. Otherwise they are the `chart` of
  `save-args.json`. The user saves the chart to the target of `save-args.json`. The arguments of the call of
  `save_chart` must equal `save-args.json`. The test answers the call with `save-result.json`. If the set has
  `save-retry-args.json`, the App must call `save_chart` a second time, and the arguments of that call must
  equal `save-retry-args.json` (`save.51`). Otherwise the App must make no second call. If `save-result.json`
  is a tool error, the App must show the message of the tool error (`save.52`). If it is a result, the App must
  show the title of the dashboard or the notebook, a link to `dashboard.url` or `notebook.url`, and each path
  of `dropped` (`save.50`, `save.78`). If `panel` has `inCollapsedRow`, the App must also tell the user that
  the panel is in a collapsed row (`save.79`).
- `fixtures.34` For each set that the test of `fixtures.33` uses, the App test also runs the save of
  `fixtures.33` with a Host that answers the call of `save_chart` with a JSON-RPC error. The App must send no
  message before the user uses the control of `save.53`. Then it must send one message. The text must be the
  `save-chart` pattern of `messages.json`, and its `<arguments>` must be JSON with no white space that equals
  `save-args.json` (`save.54`). Thus the text of each set is not longer than `maxSaveMessageChars`.
- `fixtures.46` This test is for an App that can show the Save control, as the test of `fixtures.33`. The App
  test gives the `args.json` and the `result.json` of the set `options` to the App, with a `save` whose
  `available` is `true` in that tool result. The user picks the alternative `barchart` and saves the chart. The
  `chart` of the call of `save_chart` must equal `args.json` with the `type` `barchart`, with no `preset`, with
  no `options` and with no `fieldConfig`. The test answers the call with a tool error of `save.52`, so the form
  stays open. Then the user picks the chart of `result.json` again and saves the chart. The `chart` of that call
  must equal `args.json` (`refresh.20`, `refresh.21`, `save.48`).
- `fixtures.9` The App test gives `args.json` and `result.json` to the App. The viz spec must equal `spec.json`.
- `fixtures.37` In the test of `fixtures.9`, an App that can show the Save control (`save.46`) must show the
  control if `result.json` has a `save` whose `available` is `true` (`save.58`), and the chart that the user
  sees has a core panel (`save.80`). Otherwise it must show none. If
  the App shows the control only with a setting, the test turns the setting on, as in `fixtures.33`. Thus the
  App shows the control for the set `save-available`. It shows no control for the set `save-not-available`, and
  for a set whose `result.json` has no `save`, for example `prometheus-line`. An App that cannot show the
  control must show none for each set.

  The test also makes a refresh with the sets `save-available` and `save-not-available`, which have the same
  `args.json`. In each case, the App draws the chart of the first set, and the Renderer asks for a refresh with
  the cause `refresh`:
  - From `save-available` to `save-not-available`: the test answers the call with the `result.json` of the set
    `save-not-available`. The App must then show no Save control.
  - From `save-available` to `save-not-available` with the form of a save open: the user opens the form before
    the refresh. After the refresh, the form must stay open, and the user must be able to save. After the user
    closes the form, the App must show no Save control.
  - From `save-not-available` to `save-available`: the test answers the call with the `result.json` of the set
    `save-available`. The App must then show the control.
  - A refresh that fails, one time for each set: the test answers the call with a tool error of `refresh.11`.
    The control must stay as it was before the refresh.

  The test also picks a chart with the set `save-available`. The chart of its `result.json` has a core panel,
  and its `alternatives` have a chart with no core panel, for example `funnel`. The user picks that alternative.
  The App must then show no Save control (`save.80`). Then the user picks the chart of `result.json` again, and
  the App must show the control.
- `fixtures.10` The Renderer test draws `spec.json`. The value of `onState` must equal `state.json`.
- `fixtures.11` Before a consumer copies a set into another repository, it makes sure that no recorded response
  has a secret, an internal host name or a private URL.
- `fixtures.12` One error set for each of the errors `invalid-spec`, `unsupported-spec-version`,
  `unsupported-panel-type` and `all-queries-failed` of `states.json`. It has `spec.json` and a `state.json` with the
  state `error` and the error code. The `all-queries-failed` set has two failed queries (`state.18`).
- `fixtures.13` Focus sets for the gauge chart and the stat chart. Each set has `spec.json` and `state.json`. Only
  the Renderer test uses them (`fixtures.10`):
  - `gauge-thresholds` and `stat-thresholds`: `panel.fieldConfig.defaults` has the unit `percent`, a `min`, a `max`
    and three threshold steps. No tool argument sets these fields. The state is `ready`.
  - `gauge-no-data` and `stat-no-data`: the frame has a number field and no rows. The state is `no-data`
    (`state.4`).
- `fixtures.14` Pick sets for the limits of the rule `single-value`. The number fields count over all frames:
  - `pick-single-value-frames`: three frames with one row each, as a Prometheus instant query gives. The chart is
    `stat`.
  - `pick-single-value-over-limit`: eleven such frames. That is more number fields than the rule allows, so the
    chart is the chart of the rule `default`.
- `fixtures.15` The App test draws `spec.json`. For each case of `message.json`, it calls the `onMessage` of the App
  with the `request`. The text of the message that the App sends must equal `text`. If `text` is `null`, the App
  must send no message (`state.25`).
- `fixtures.16` The Renderer test draws `spec.json` with `onMessage`. For each case of `message.json` with
  `renderer` `true`, it opens the tooltip at the x of `point.xRaw`, and clicks Ask in chat for the series
  `series.name`. `onMessage` must get one `MessageRequest` that equals `request` (`renderer.31`, `renderer.32`).
- `fixtures.41` This test is for an App that can show Download image or Send image to chat (`state.28`). For a
  set with `image.json`, the App test draws `spec.json` with a Host whose `hostCapabilities` have `downloadFile`.
  The user clicks each control that the App shows. The `uri` of the `ui/download-file` must equal
  `uri` (`state.31`, `state.32`). The text of the `ui/message` must equal `text` (`state.35`). `fileName` is the
  name of the file that a Host takes from `uri`. No set has an expected PNG, so the test does not compare the
  image.
- `fixtures.44` This test is for an App that can show Download debug report (`state.46`). For a set with
  `debug-report.json`, the App test shows a chart whose last tool arguments are `args.json` and whose tool result
  is `result.json`. The Host of the test has the `hostInfo` and the `hostCapabilities` of `debug-report.json`.
  The user clicks Download debug report, and does not click Include data values. The report of the
  `ui/download-file` must validate against `schemas/debug-report.schema.json`. Its `hostInfo`,
  `hostCapabilities`, `args`, `state`, `spec` and `dataValues` must equal those of `debug-report.json`. The test
  does not compare `renderer` and `entries`. But no entry of the report has the text of a value of the number
  field of `spec.json`, as `JSON.stringify` writes it (`tool.62`, `fixtures.43`). The `args.json` of the set has
  `debug` `true`, so the test also makes sure that this tool argument does not turn Include data values on
  (`state.49`). A check makes sure that `debug-report.json` validates against its schema, that its `args`,
  `state` and `spec` follow from `args.json`, `state.json` and `spec.json` (`state.48`), and that none of its
  `entries` has such a value.
- `fixtures.45` This test is for an App that can show Explain query (`state.38`). For a set with
  `query-message.json`, the App test draws `spec.json`, and the user clicks the control. The text of the
  `ui/message` must equal `text` (`state.39`). Thus the text of each set is not longer than `maxQueryMessageChars`.
- `fixtures.50` For a set of `fixtures.49`, the Source test gives `image-args.json` to `get_chart_image`. The fake
  `/api/ds/query` answers with the `response.json` of the set that gives the `chart`, and the clock is the
  `meta.json` of that set.
  - `image` and `image-high`: this test is for a Source that can draw an image. The tool result must have two
    items and no structured content. The first item must equal the text item of `image-result.json`
    (`tool.72`, `tool.76`). The second item must have the `type` `image` and the `mimeType` `image/png`, and its
    `data` must be a PNG as base64. The test reads the width and the height of the PNG from the PNG. They must
    be the width and the height of the text (`tool.74`). Thus a draw with a device pixel ratio that is not 1
    fails the test. The test does not compare the image.
  - The other sets: the tool result must equal `image-result.json`. In `image-unavailable`, the Source of the
    test has no way to draw an image, and the fake must get no request. In `image-timeout`, the draw of the test
    does not end. The test can move its clock by `chartImageTimeoutMs`.
- `fixtures.53` The Renderer test draws `prometheus-heatmap-buckets/spec.json`. Its frames are in the order of
  the label text, as Prometheus gives them, so `+Inf` comes first. For each upper bound in `rows.json`, the cell
  counts supplied to the panel must equal the listed counts in timestamp order (`renderer.117`). The panel must
  hide the zero cells and use y-axis unit `s`. The test repeats the draw with `panel.fieldConfig.defaults.unit`
  set to `reqps`. The y-axis unit must still be `s` (`renderer.118`).
- `fixtures.54` The Renderer test draws `prometheus-heatmap-buckets-no-format/spec.json`. It has the frames of
  `pick-histogram-buckets` in the order of the label text, and its target has no format. For each upper bound in `rows.json`, the cell counts
  supplied to the panel must equal the listed counts in timestamp order (`renderer.119`, `renderer.117`). The
  test then draws the `spec.json` of `pick-histogram-buckets-time-series` and of `pick-histogram-buckets-type`,
  and the counts must again equal `rows.json` (`tool.86`, `renderer.116`).
- `fixtures.55` Eight sets have the buckets of Prometheus histograms:
  - `pick-histogram-buckets`: the buckets of one histogram, over three instants. The chart is `heatmap`.
  - `pick-histogram-buckets-instant`: the same buckets at one instant. The rule `histogram-buckets` does not
    match, and the chart is `stat`.
  - `pick-histogram-buckets-two-groups`: the buckets of two values of `job`, as `sum by (le, job)` gives. The
    labels other than `le` are not the same, so the frames are not one histogram. The chart is `timeseries`.
  - `pick-histogram-buckets-mixed`: the buckets of one histogram in `A`, and a series with no `le` label in `B`.
    The frames are in two entries, so they are not one histogram. The chart is `timeseries`.
  - `pick-histogram-buckets-time-series`: the set `pick-histogram-buckets` with the format `time_series` on its
    query, as a query of a Grafana dashboard often has. The chart is `heatmap`, and `queries` of `result.json`
    has the format `heatmap` (`tool.86`). The `targets` of `spec.json` are those `queries` (`spec.3`).
    `result.json` has a `save` whose `available` is `true`, for the test of `fixtures.56`.
  - `pick-histogram-buckets-type`: the set `pick-histogram-buckets-time-series` with the `type` `heatmap`. The
    result, its `queries` and `spec.json` are the same (`tool.86`). A refresh of a heatmap that the user chose
    sends these arguments (`refresh.9`).
  - `pick-histogram-buckets-two-queries`: the set `pick-histogram-buckets-type` with two queries, `A` and `B`,
    each with no format. The result of each is one histogram, so each of `queries` has the format `heatmap`
    (`tool.86`). Thus the saved panel converts the same targets as the Renderer (`renderer.119`).
  - `pick-histogram-buckets-mixed-type`: the set `pick-histogram-buckets-mixed` with the `type` `heatmap`. The
    result of `B` is not one histogram, so the result has no `queries` (`tool.86`). The Renderer test draws its
    `spec.json`, and the panel must receive the original frames of `A` and `B` (`renderer.119`). A save gives the
    same targets with no format, so the saved panel also draws the original counts.

  In `pick-histogram-buckets-instant`, the alternative `heatmap` has `queries` with the format `heatmap`, and
  no other entry has `queries` (`tool.86`).
- `fixtures.56` This test is for an App that can show the Save control, as the test of `fixtures.33`. The App
  test gives the `args.json` and the `result.json` of the set `pick-histogram-buckets-time-series` to the App,
  and the user saves the chart. The `chart` of the call of `save_chart` must equal `args.json` with the `type`
  `heatmap` and the `queries` of `result.json`. Thus Grafana converts the buckets of the saved panel as the
  Renderer does (`save.48`). The test answers the call with a tool error of `save.52`, so the form stays open.
  Then the user picks the alternative `timeseries` and saves the chart. The `chart` of that call must equal
  `args.json` with the `type` `timeseries`, with the queries of `args.json`. Then the user picks `heatmap` again,
  and the `targets` of the viz spec must be the `queries` of `result.json` (`spec.3`).
- `fixtures.57` The App test gives the `args.json` and the `result.json` of the set
  `pick-histogram-buckets-instant` to the App, and the user picks the alternative `heatmap`. The `targets` of the
  viz spec must be the `queries` of that alternative (`spec.3`).
- `fixtures.58` For the sets `pick-histogram-buckets-time-series` and `pick-histogram-buckets-type`, the Source
  test lists `save_chart`. The chart line must be `Chart: heatmap. get_chart_options lists its options.
  save_chart saves it to a dashboard. Save it with format heatmap on each query.` (`save.29`). For the set
  `pick-histogram-buckets-two-groups`, it must have no format sentence.
- `fixtures.74` Draw `internal-navigation/spec.json` with a test hook for
  `onNavigate`. Pin the second Requests point. Clicking Explore gives only `{ target: 'explore' }` and
  maps to `/grafana/explore` for a Grafana subpath of `/grafana`. Clicking Service gives a dashboard request with uid `services`, slug `overview`
  and variables `{ service: 'api & db' }`. Its destination has path `/grafana/d/services/overview` and one
  query parameter, `var-service`, with that raw value. Portal stays hidden.
  Refresh with the Service and Requests columns swapped in both schema and values, reverse the rows of
  every column, and change the service at the later timestamp to `worker`. After update the old tooltip
  cannot dispatch. Click Service at the later timestamp again. Its variable must now be `worker`.
  From the original spec, use `${__data.fields.Service}` instead. Expect the same service value.
  Then use `${__field.labels.handler}` and set the Requests field label `handler` to `api & db`.
  Expect the same value. Remove the label and check that Service disappears.
  Repeat the original case without `onNavigate`. All three fixture links stay hidden and clicking a point only pins it.
- `fixtures.60` Draw a fresh copy of `internal-navigation/spec.json` with neither hook, each hook alone
  and both hooks together. Pin the second Requests point. Pinning calls neither hook. Ask in chat shows
  only with `onMessage`. Explore and Service show only with `onNavigate`. Portal never shows. Click each
  visible link from a fresh pin. Ask in chat calls only `onMessage` once with the point request
  (`renderer.31`). Each navigation link calls only `onNavigate` once with the request in `fixtures.74`.
  With both hooks, make `onNavigate` throw on Explore. Check the error and unchanged chart and tooltip
  (`renderer.124`). Ask in chat must still work from that tooltip.
- `fixtures.61` Draw `internal-navigation/spec.json` with `onNavigate`. Override `links` by name for
  Requests with a single link titled Region to `/d/services/overview?var-region=us+east%26west%252F`.
  Pin the second Requests point. Show Region, Explore and Service in that order. Clicking Region gives the dashboard
  request of `fixtures.74` with variables `{ region: 'us east&west%2F' }` instead. The destination has
  one query parameter, `var-region`, with that raw value.
- `fixtures.62` Start each case with `internal-navigation/spec.json` and `onNavigate`. Replace the
  Service URL with each of these URLs in turn:
  - `/d//overview`
  - `/d/services/overview?var-service=%ZZ`
  - `/d/services/overview?var-service=a&var-service=b`
  - `/d/services/overview?var-service=${__value.raw}`
  - `/d/services/overview?var-service=${__data.fields["Missing"]}`

  In another case keep the original URL and append a copy of the Service field and its values to the
  frame so that two fields have that name. In every case pin the second Requests point. Service and
  Portal stay hidden. Pinning makes no request. Explore still calls `onNavigate` once as in `fixtures.74`.
- `fixtures.68` Move Explore to the Requests frame field's `config.links`. Pinning still makes no
  request despite `oneClick`. Both Explore and Service appear. Activate Explore normally and with
  Ctrl, Cmd and Shift separately. Each activation calls only the hook once, without native navigation.
  Remove panel links and repeat. Only Explore remains.
- `fixtures.69` Remove `/overview` from Service. Expect the same request without a slug and path
  `/grafana/d/services`. Test the resolver with Service values null, 42 and false in turn.
  Hide Service for null and pass the strings `42` and `false` for the other cases.
- `fixtures.63` In `frame-data-links`, pin the second point without `onNavigate` and with both `onOpenLink` and `onMessage`.
  Pinning calls neither hook. The tooltip shows View query and Ask in chat. Activating View query calls
  only `onOpenLink`, once with `https://example.org/query?from=1790352600000&value=2`. The App sends
  that URL to the host with `ui/open-link`. With only `onOpenLink`, only View query appears. With only
  `onMessage`, only Ask in chat appears. With neither hook, neither link appears. No Skip or Explore
  link appears in any case.
  Repeat View query with Ctrl, Cmd and Shift separately. Expect one identical hook call per click
  and no browser navigation or window. Pin again and update the range start to 1790352600001
  and the second value to 7. The old action cannot dispatch. Pin again and expect only
  `https://example.org/query?from=1790352600001&value=7` on activation.
- `fixtures.64` In a fresh copy of `frame-data-links`, rename the link with URL `/explore` to Local Explore.
  Supply both `onNavigate` and `onOpenLink`. Pin the second point. Clicking Local Explore calls only
  `onNavigate` once with `{ target: 'explore' }`. Pin again. Clicking View query calls only
  `onOpenLink` once with the URL in `fixtures.63`. Repeat with only `onNavigate`. Only Local Explore appears.
- `fixtures.75` With only `onOpenLink`, add Portal from `internal-navigation` to the panel defaults
  of `frame-data-links`. Portal stays hidden and View query still works. Make the hook throw and
  check the log and unchanged tooltip of `renderer.129`.
- `fixtures.66` Test the View query resolver directly with the selected raw string `x&env=dev#`.
  The URL ends in `&value=x%26env%3Ddev%23`. Reject null, a variable in the host and substitutions
  of `${__field.labels.pod}`, `${__data.fields.Service}` or `${__url_time_range}` even with a
  pod label, a Service field and a range present.
  Check that `?from=$__from&$top=10` and `?from=[[__from]]&$top=10` both yield
  `?from=1790352600000&$top=10`. Hide links with `?x=$name`, `?x=[[name]]` or
  `https://example.com/trace/${__value.raw}`.
- `fixtures.67` Without host `openLinks`, check that View query is absent. With support enabled,
  run `fixtures.63` and simulate denial and transport failure separately. Check one request,
  visible feedback, no window and a usable chart.
