# 9. Save

A save writes the chart to a Grafana dashboard as a new panel. The Source does the save. The App and the model
only ask for it, with the `save_chart` tool of mcp-grafana. This file gives the parts of a save: the core panel
of a chart, the time range of a saved panel, the `save_chart` tool, the saved panel, and its place in the
dashboard. A save can also write the chart to a Grafana notebook (`save.70`). A save of the panel of the chart
is not specified yet (`future.md`).

The panel of a chart is a Grafana panel plugin (`tool.22`). A Grafana can draw it only when that plugin is
installed. A core Grafana panel needs no plugin. The core panel of a chart is the core Grafana panel that is
nearest to the chart. A save needs the core panel when the Grafana of the save cannot draw the panel of the
chart. Each save needs the core panel (`save.59`). A Grafana of `coreVersion` or of a newer version can read
the core panel (`save.9`).

## The core panel

The map from a chart to its core panel has two parts. `registry/core-panels.json` gives the core panel of each
chart. The `chart-options.json` of the Renderer gives the place of each chart option in that core panel
(`delivery.25`). Thus the names of the options stay data of the Renderer (`version.13`). The standard field
options of Grafana are not options of one chart, so `registry/core-panels.json` gives their place (`save.10`).
The Source makes the core panel, because it reads both files (`tool.37`). Both parts are written for Grafana of
`coreVersion`. `coreVersion` is a version of Semantic Versioning 2.0.0 (`version.14`).

The rules are in the order of their IDs. The one exception is `save.10`: it is after `save.4`, because it adds
to `save.3` and `save.4`, and `save.5` uses it.

- `save.1` `registry/core-panels.json` has one row for each row of `registry/chart-types.json`, in the same
  order. The `panel` of a row is the type of the core panel of the chart, or `none`. A row with a core panel also
  has `options`: the options that the core panel gets. They have each option that the core panel
  needs to draw the data of the chart as the chart draws it. For example, the core `piechart` panel draws one
  part for each row only with `reduceOptions.values`. The core `heatmap` panel reads a panel with no options as
  a panel of an old version, and then it calculates the buckets from the values. Thus its `options` have
  `calculate`.
- `save.2` The core panel is made from the panel of the chart (`tool.22`, `tool.41`) and the row of the chart:
  - `type` is the `panel` of the row.
  - `pluginVersion` is `coreVersion`. Grafana then runs the migrations of the core panel from that version.
  - `options` starts as the `options` of the row.
  - `fieldConfig` has `defaults` and `overrides`. They start empty.
  - Each other key of the panel of the chart is in the core panel with no change, for example `title`.
- `save.3` The options of the panel of the chart are found key by key, as in `tool.38`: in `options` with the
  `options` list of the chart, and in `fieldConfig.defaults` with the `fieldConfig` list. A carried option is an
  option whose entry has `core`, or a standard field option that `save.10` carries. The core panel gets values in
  two steps:
  1. Each entry of the two lists that has `core` and a `default` gives its `default`, if the panel of the chart
     does not have the option. The Renderer applies that default to the chart (`tool.42`), and the core panel has
     its own defaults. Thus the core panel draws the option as the chart does.
  2. Each carried option of the panel of the chart gives its value.

  A value is written at the `path` of `core`, as nested objects. With the `root` `options`, the path starts at
  `options`, and the value can replace a value of the `options` of the core row. With the `root` `fieldConfig`,
  the path starts at `fieldConfig.defaults`. A path of the `options` of the chart row is not an option of the
  chart (`delivery.17`), and it is not a dropped option. The core panel does not get it, because the `type` and
  the `options` of the core row take its place.
- `save.4` Each override of the panel of the chart keeps its `matcher` with no change. A property whose `id` is
  the path of an entry of the `fieldConfig` list that has `core` is a carried property: its `id` becomes the
  `path` of `core`, and it keeps its `value`. A property that `save.10` carries is also a carried property. An
  override with no carried property is not in the core panel.
- `save.10` A standard field option is a field option that Grafana gives to each panel, for example `unit` or
  `color`. Its id and its meaning are the same in each panel that registers it. A row with a core panel has
  `fieldOptions`: the id of each standard field option that the core panel registers in Grafana of
  `coreVersion`. The list does not have `links`, `actions` and `filterable`, because the chart shows no panel-configured links,
  actions or filter buttons (`renderer.120`). An id is one key of `fieldConfig.defaults`. The core panel gets a
  standard field option of the list at the same place, and the chart needs no entry for it in
  `chart-options.json`:
  - A key of `fieldConfig.defaults` of the panel of the chart that is in `fieldOptions` is a carried option. Its
    value goes to the same key of `fieldConfig.defaults` of the core panel. The Source does not read the keys
    inside the value.
  - An override property whose `id` is in `fieldOptions` is a carried property. It keeps its `id` and its
    `value`.
  - An entry of the `fieldConfig` list whose `path` is in `fieldOptions` is read as an entry with a `core` of
    the `root` `fieldConfig` and that `path`. Thus the core panel also gets its `default` (`save.3`).

  For example, the `unit` of the arguments (`tool.22`) is in the core panel of each chart whose row has `unit`,
  also when the chart has no entry for `unit`. A core panel does not register each standard field option. For
  example, the core `heatmap` panel registers `unit` and no other option of the list, and the core `nodeGraph`
  panel registers none. Grafana removes a field option that the panel does not register, with no error. Thus
  the core panel gets a standard field option that is not in `fieldOptions` only at the `core` of its entry.
  With no such `core`, it is a dropped option (`save.5`).
- `save.5` The core panel does not have a dropped option. A dropped option is one of these:
  - An option of the panel of the chart whose entry has no `core`, and that `save.10` does not carry.
  - A path of the panel of the chart that is not an option of the chart, that is not a path of the `options` of
    the chart row (`save.3`), and that `save.10` does not carry.
  - An override property that is not carried.

  The map gives the list of the dropped options, in this order:
  1. `options.<path>` for each dropped option of `options`, in code point order.
  2. `fieldConfig.defaults.<path>` for each dropped option of `fieldConfig.defaults`, in code point order.
  3. `fieldConfig.overrides[<n>].<id>` for each dropped property, in the order of the overrides and of their
     properties. `<n>` is the position of the override in the panel of the chart, from 0. It also counts the
     overrides that are not in the core panel.
- `save.6` A save that writes the core panel saves it without the dropped options. It tells the user and the
  model each dropped option of the list.
- `save.7` A chart whose row has `none` has no core panel. When a save needs the core panel of such a chart, the
  save is refused: it writes no panel. It tells the user and the model that a save writes a core panel, and that
  the chart has no core panel. It names each chart that has one, in the order of `chart-types.json`. Thus the
  user can pick another chart, and no dashboard gets a panel that its Grafana cannot draw. The save does not
  tell that the Grafana of the save cannot draw the panel of the chart, because the Source does not know this
  (`save.59`).
- `save.8` A core panel does not draw each set of frames that its chart draws. A row can have `fits`: a list of
  conditions in the condition rule language of `registry.schema.json`. The frames fit the core panel when they
  fit the chart (`tool.20`) and one condition of `fits` matches. With no `fits`, the frames that fit the chart
  fit the core panel. For example, a `barchart` draws number fields with no other field, and the core `barchart`
  panel needs a string or time field. A core panel shows a message or no data for frames that do not fit it. The
  `fits` of a row come from the code of the core panel in Grafana of `coreVersion`. The core panel of `save.2` to
  `save.5` and `save.10` does not depend on the frames.
- `save.9` A Grafana of `coreVersion` or of a newer version reads the core panel, because it runs the migrations
  from `coreVersion`. An older Grafana does not know that form, and it ignores an option that it does not know.
  When a save needs the core panel and the version of the Grafana of the save is older than `coreVersion`, the
  save is refused: it writes no panel. It tells the user and the model the version of the Grafana and
  `coreVersion`.

  The Source compares only the major, the minor and the patch number of the two versions. It compares them as
  numbers, in that order. It does not read the text after the patch number, which is the pre-release part and
  the build part of Semantic Versioning 2.0.0. A Grafana reports a build of a version with such a part, for
  example `13.1.0-98765` in Grafana Cloud. In the precedence of Semantic Versioning 2.0.0, that build is older
  than the version with no part. Thus the precedence would refuse a build of `coreVersion`, and the Source does
  not use it.

  The version of the Grafana of the save is known when it has this form: three numbers with a `.` between them,
  and then nothing or a text that starts with `-` or `+`. A number has only the digits `0` to `9`. It is `0`, or
  it does not start with `0`. If the Source cannot read the version, or the version does not have this form, the
  save is also refused. It then tells the user and the model that the version is not known, and `coreVersion`.

## The time range

A save gets the tool arguments of the chart. The Source writes the dashboard from them. The saved panel is the
panel that the save adds to the dashboard.

The App keeps the `from` and the `to` of the last pick, zoom or pan in the last tool arguments (`refresh.9`). It
keeps them also if the refresh of that pick, zoom or pan fails. The chart on screen is then the old chart
(`refresh.5`). A zoom or a pan without `onRefresh` does not change the tool arguments (`renderer.73`). A save
from the App has the last tool arguments (`save.48`). Thus, in these two cases, the save has the time range of
the last tool arguments, and not the time range of the chart on screen.

`save.20` gives the time range of a save. It does not depend on the place of the save. `save.21` to `save.24`
are rules for a save to a dashboard only. A save to a notebook has its own rules for the time range
(`save.74`).

- `save.20` The time range of a save is the `from` and the `to` of the tool arguments of the save. If the
  arguments have no `from` or no `to`, that value is `defaultFrom` or `defaultTo`, as in `tool.5`. A value that
  starts with `now` is a relative value, for example `now-6h`. For each other value, the Source uses the
  absolute time of the value: it resolves the value to epoch milliseconds at the time of the save, as in
  `tool.14`. For example, epoch milliseconds resolve to the same number, and `6h` resolves to the time of the
  save minus 6 hours. A dashboard does not read each format that `/api/ds/query` accepts (`tool.6`). Thus the
  Source writes only a relative value or an absolute time. The time range of a save is not `data.range`, because
  `data.range` is always absolute (`tool.14`).
- `save.21` A saved panel follows the time range of its dashboard. The Source writes no time range to the saved
  panel: no `timeFrom`, no `timeShift`, no `timeCompare` and no `hideTimeOverride`. A Grafana panel cannot keep
  an absolute time range. A panel with its own relative time range does not follow the time picker of the
  dashboard. Thus each saved panel acts in the same way, for a relative value and for an absolute time.
- `save.22` A save to a dashboard that exists does not change the time range of that dashboard. The other panels
  of the dashboard use that time range.
- `save.23` A save that makes a new dashboard writes the time range of the save as the time range of the
  dashboard. It writes `from` and `to` each on its own:
  - A relative value is written with no change. Thus a relative time range stays relative, and the dashboard
    moves with the clock, as the chart does (`refresh.3`).
  - An absolute time is written as an ISO 8601 time in UTC with milliseconds, for example
    `2026-01-01T00:00:00.000Z`. Grafana writes an absolute time of a dashboard in this form.
- `save.24` When a save gives the URL of the dashboard, the URL has the time range of the save in the query
  parameters `from` and `to`. A relative value is written with no change. An absolute time is written as epoch
  milliseconds. The Source then percent-encodes each character of the value that is not a letter of ASCII, a
  digit, `-`, `.`, `_` or `~`. For example, `now+15m` becomes `now%2B15m`, because a `+` in a query parameter
  reads as a space. This rule is stricter than the standard functions. `encodeURIComponent` of JavaScript does
  not encode `!`, `*`, `'`, `(` and `)`. `url.QueryEscape` of Go writes a space as `+`, and this rule gives
  `%20`. Thus the dashboard opens with the time range of the chart, also when the dashboard has
  another time range (`save.22`). The URL does not change the dashboard.

## The save tool

The App and the model ask for a save with the `save_chart` tool of mcp-grafana. The Source does the save.

Shapes: `schemas/save-chart-args.schema.json` gives the arguments of `save_chart`.
`schemas/save-chart-result.schema.json` gives the structured content of its result.

- `save.25` `save_chart` is a tool of mcp-grafana. It is a registered tool with no App, as `get_chart_options` is
  (`tool.43`). Thus a call does not draw a view. The model and the App can call
  it. The Source does the save.
- `save.26` The server lists `save_chart` only if it lists `get_chart_options` (`tool.43`) and it does not run with
  `--disable-write`. Thus a server with `--disable-write` and `--enable-query` draws a chart and cannot save it
  (`tool.2`). A server can also leave `save_chart` out.
- `save.27` The description of `save_chart` is one sentence: `Save a chart of render_grafana_app to a Grafana
  dashboard or notebook as a new panel.` The schema of its arguments does not repeat the schema of the tool
  arguments (`save.31`). Thus the tool list of a Host grows by a small amount only (`tool.47`).
- `save.28` The annotations of the tool have `readOnlyHint` `false`, `destructiveHint` `false` and `idempotentHint`
  `false`. A save is not destructive, because it only adds (`save.36`), and it cannot remove the change of
  another user (`save.37`). MCP takes a tool with no `destructiveHint` as destructive, so the tool sets it. A save
  is not idempotent: a second call with the same arguments adds a second panel.
- `save.29` When the server lists `save_chart`, the chart line of `tool.46` has one more sentence: `Chart:
  <chart>. get_chart_options lists its options. save_chart saves it to a dashboard.` Thus the model reads the
  name of the tool in the turn of the chart, and the tool list of a Host does not grow. If the result has
  `queries` (`tool.86`), the sentence `Save it with format <format> on each query.` follows, with the `format` of
  those `queries`, because the model does not read the structured content (`tool.28`). If the chart line has the
  sentence of `tool.77`, it follows these sentences.

## The arguments

- `save.30` The target is the dashboard that gets the panel. The arguments give it in one of two ways:
  - `dashboardUid`: a dashboard that exists.
  - `title`: a new dashboard with this title. With a `folderUid`, the new dashboard is in that folder. With none,
    it is in the root folder of Grafana.

  The target can also be a notebook, with `notebookUid` or `notebookTitle` (`save.70`). Arguments with two of
  these four ways, or with none of them, do not validate.
- `save.31` `chart` holds the tool arguments of the chart: the arguments of a `query_datasource` call. The schema
  gives `chart` as an object that must have a `type`, and it gives no other part of `chart`. When the tool is
  called, the Source checks `chart` against the schema of the tool arguments, as in `tool.4`. `tool.10` applies
  to the queries of `chart`. `chart` must have a `type`, because the Source does not query (`save.35`), so it
  cannot pick the chart (`tool.18`). The `from` and the `to` of `chart` give the time range of the save
  (`save.20`).
- `save.32` If the arguments do not validate, or `chart` does not pass the checks of `save.31`, the Source returns
  a tool error with the validation message. It does not read and does not write the dashboard.
- `save.33` The Source checks the `options` and the `fieldConfig` of `chart` as in `tool.38` to `tool.40`, before
  it reads the dashboard. If one is not correct, the Source returns the `invalid-options` tool error (`tool.39`),
  and it does not write.
- `save.34` The arguments are not a panel JSON, and they have no field for the place of the panel. The Source
  makes the panel and chooses its place.
- `save.83` `chart` can have a `preset` (`tool.81`). The Source checks it in the check of `save.33` (`tool.82`),
  and the panel of the chart of `save.62` gets the values of the preset (`tool.83`). Thus the core panel gets a
  value of the preset as it gets the same option of the arguments (`save.3`), and a value whose entry has no
  `core` is a dropped option (`save.5`). The saved panel has the values. It does not have the name of the
  preset. Thus a saved panel does not change when a later Renderer version changes the preset. The App does
  with `preset` as it does with `options` and `fieldConfig` in `save.48` and `save.51` (`refresh.21`).

## The write

- `save.35` The Source does not query the data source. Thus it does not check that the chart fits the data
  (`tool.20`), and it has no frames for the `fits` of a core panel (`save.8`).
- `save.36` A save only adds. It adds one panel to a dashboard that exists, or it makes a new dashboard with one
  panel. It never changes and never removes a panel that the dashboard has.
- `save.37` For a dashboard that exists, the Source reads the dashboard, adds the panel, and writes the dashboard
  with the version that it read. It never writes with overwrite. Thus Grafana refuses the write if the dashboard
  changed after the read. This applies to a dashboard with the v1 schema and to one with the v2 schema. In v1, the
  version is the `version` of the dashboard, and the write has `overwrite` `false`. In v2, the version is
  `metadata.resourceVersion`.
- `save.38` If Grafana refuses the write because the dashboard changed after the read, the Source returns the
  `save-conflict` tool error of `states.json`. `<kind>` is `dashboard`. The Source does not read and write a
  second time. A new call reads
  the dashboard again. Only the write of a dashboard that exists gives `save-conflict`. The write of a new
  dashboard never gives it. The Source knows a dashboard that changed by the value that Grafana gives for it, and
  not by the HTTP status alone. In v1, the value is the `status` `version-mismatch` of the body
  ([errors.go](https://github.com/grafana/grafana/blob/main/pkg/services/dashboards/errors.go)). In v2, it is
  the reason `Conflict` of the Kubernetes API
  ([store.go](https://github.com/grafana/grafana/blob/main/pkg/storage/unified/apistore/store.go)). Another
  refusal can have the same HTTP status. For example, Grafana 11.4 refuses a new dashboard whose title is
  already in its folder with the `status` `name-exists`, and the v2 API refuses a name that exists with the
  reason `AlreadyExists`. Each of these is a tool error of `save.41`, because a new save fails in the same way.
- `save.39` If Grafana refuses the read or the write because the user does not have the permission, the Source
  returns the `save-forbidden` tool error.
- `save.40` If the dashboard of `dashboardUid` or the folder of `folderUid` does not exist, the Source returns the
  `save-not-found` tool error. `<kind>` is `dashboard` or `folder`. For a notebook, it is `notebook`
  (`save.75`).
- `save.41` If the read or the write fails for another cause, the Source returns a tool error with the cause. Its
  text does not start with a code of `states.json`. If the save is refused (`save.7`, `save.9`), the Source
  returns a tool error whose text tells what those rules give to the user and the model (`save.60`). Each tool
  error of `save_chart` has the form of `tool.25`.

## The saved panel

Grafana opens the saved panel with no Source and no App. Thus the JSON of the saved panel becomes frozen when
a Source that has `save_chart` ships (`version.16`).

Shape: `schemas/saved-panel.schema.json` gives the saved panel in the v1 schema and in the v2 schema of a
Grafana dashboard.

- `save.59` Each save needs the core panel. The contract gives no way to put the panel plugin of a chart in a
  Grafana. Thus the Source takes it that the Grafana of the save cannot draw the panel of the chart, and it
  does not read the plugins of that Grafana. A save writes the core panel of the chart (`save.2` to `save.5`,
  `save.10`), and no save writes the panel of the chart (`save.44`). `save.6`, `save.7` and `save.9` apply to
  each save.
- `save.60` The Source makes the checks of a save in this order. The first check that fails ends the save, and
  the Source then writes nothing:
  1. The arguments validate (`save.32`).
  2. The chart has a core panel (`save.7`). If not, the Source returns the `save-no-core-panel` tool error of
     `states.json`. `<chart>` is the `type` of `chart`. `<charts>` is the name of each chart that has a core
     panel, in the order of `chart-types.json`, joined with `, `. The Source makes no request to Grafana.
  3. The `options` and the `fieldConfig` of `chart` are correct (`save.33`).
  4. The version of the Grafana of the save is `coreVersion` or a newer version (`save.9`). For an older
     version, the Source returns the `save-old-grafana` tool error. `<version>` is the major, the minor and the
     patch number of the version, with a `.` between them. The message does not have the text after the patch
     number, because the Source does not read it. For a version that is not known, the Source returns the
     `save-unknown-grafana` tool error. In the two messages, `<coreVersion>` is the value of `coreVersion`.

  The check of the core panel is before the check of the options. Thus the App does not make the second call of
  `save.51` for a chart that the Source then refuses. How the Source reads the version of the Grafana is not in
  this contract.
- `save.61` The saved panel names the data source of the chart by its UID and its type. The arguments have only
  the UID (`datasourceUid`). Thus the Source reads the type of that data source from the Grafana of the save,
  after the checks of `save.60` and before it reads the dashboard. This is not a query (`save.35`). If the
  Source cannot read the type, for example because the data source does not exist, it returns a tool error with
  the cause, as in `save.41`, and it writes nothing. How the Source reads the type is not in this contract.
- `save.62` The saved panel has these parts, and no other part:
  - The core panel of the chart: its `type`, its `pluginVersion`, its `options` and its `fieldConfig` (`save.2`
    to `save.5`, `save.10`). The Source makes the panel of the chart from `chart` as it makes the `panel` of a
    tool result (`tool.22`, `tool.31`, `tool.41`). Then it makes the core panel from that panel.
  - The title: the `title` of `chart` (`tool.31`).
  - The data source: the UID and the type of `save.61`.
  - The queries: each query of `chart`, in the order of the arguments. A query keeps each of its keys with no
    change, but not `maxDataPoints` and `intervalMs`. Grafana gives these two values to each query of a
    dashboard panel from the width of the panel and the time range. Each query gets the data source of the
    saved panel. If a query has its own `datasource`, the data source of the saved panel replaces it. The `uid`
    of that `datasource` is `datasourceUid`, because the Source checks `chart` with `tool.10` (`save.31`). Thus
    the replacement does not change the data source of a query, and `dropped` does not name it.
  - The ID (`save.65`) and the place (`save.66`, `save.67`).

  The saved panel has no time range (`save.21`), no description, no links and no transformations.
- `save.63` In a dashboard of the v1 schema, the saved panel is one object of the `panels` list:
  - `id`: the ID.
  - `type`, `pluginVersion`, `options` and `fieldConfig`: those of the core panel.
  - `title`: the title. With no title, the object has no `title`.
  - `datasource`: an object with the `type` and the `uid` of the data source.
  - `targets`: one object for each query. It has the keys of the query, and the `datasource` of the panel.
  - `gridPos`: the place (`save.66`).
- `save.64` In a dashboard of the v2 schema, the saved panel is one element of `elements`. The name of the
  element is `panel-<id>`. The element is an object with the `kind` `Panel` and a `spec`:
  - `id`: the ID.
  - `title`: the title. With no title, it is the empty text, because the v2 schema requires a `title`.
  - `description`: the empty text. `links`: an empty list. The v2 schema of Grafana of `coreVersion` requires
    the two.
  - `data`: the `kind` `QueryGroup`, and a `spec` with `queries`, an empty `transformations` list and an empty
    `queryOptions` object. `queries` has one object for each query: the `kind` `PanelQuery`, and a `spec` with
    the `refId` of the query, `hidden` and `query`. `hidden` is `true` if the query has `hide` set to `true`.
    Otherwise it is `false`. `query` has the `kind` `DataQuery`, the type of the data source as `group`, the
    `version` `v0`, a `datasource` whose `name` is the UID of the data source, and a `spec`. The `spec` has each
    other key of the query, but not `refId`, `hide` and `datasource`.
  - `vizConfig`: the `kind` `VizConfig`, the `type` of the core panel as `group`, its `pluginVersion` as
    `version`, and a `spec` with its `options` and its `fieldConfig`.

  The Source reads and writes a dashboard of the v2 schema with the API version
  `dashboard.grafana.app/v2beta1` or `dashboard.grafana.app/v2`. The element has the same form in both. In
  `dashboard.grafana.app/v2alpha1`, an element has another form, and the Source does not use that API version.
- `save.65` The ID of the saved panel is an integer that no other panel of the dashboard has. It is 1 more than
  the largest `id` of the panels of the dashboard. With no panel, it is 1. In the v1 schema, the panels of the
  dashboard are the objects of `panels`, and the objects of the `panels` of each of them: a collapsed row holds
  its panels there. In the v2 schema, they are the elements of `elements`, and the `id` is in their `spec`. An
  `id` that is not an integer does not count. In the v2 schema, the name of an element is free. If an element
  has the name `panel-<id>` for that ID, the ID is the next integer whose name no element has.

## The place

The arguments give no place (`save.34`). The Source puts the saved panel after the last panel of the dashboard,
or after the last panel of its last row.

- `save.66` In the v1 schema, the saved panel is the new last object of `panels`. If the dashboard has no
  `panels`, the Source adds the list. The `gridPos` of the saved panel has the `x` 0, the `w` `savedPanelWidth`
  and the `h` `savedPanelHeight`. Its `y` is the largest sum of the `y` and the `h` of the `gridPos` of an
  object of `panels`. With no such object, it is 0. Thus the saved panel has the full width, below the lowest
  panel. The panels in a collapsed row do not count for the place, because the dashboard does not show them.
  The Source does not change the `gridPos` of another panel. Grafana gives a panel that is below an open row
  to that row.

  A row is an object of `panels` with the `type` `row`. The lowest row is the row with the largest `y`. If more
  than one row has that `y`, it is the last of them in `panels`. A collapsed row has `collapsed` set to `true`,
  and it holds its panels in its own `panels`. If the lowest row is collapsed, the saved panel is not an object
  of the `panels` of the dashboard. It is the new last object of the `panels` of that row. If the row has no
  `panels`, the Source adds the list. The `y` of the saved panel is then the largest sum of the `y` and the `h`
  of an object of the `panels` of the row. With no such object, it is the sum of the `y` and the `h` of the
  row. Grafana has two layouts for a dashboard of the v1 schema. For an object of `panels` after a collapsed
  row, one layout shows the panel below the row, and the other puts it in the row. The two read the `panels` of
  a collapsed row in the same way. Thus the saved panel is in the lowest row in each layout. It shows only when
  the user opens the row, as in the v2 schema (`save.67`), and the result tells this (`save.79`).
- `save.67` In the v2 schema, the Source adds one item for the saved panel to a layout. The item names the
  element with an `element` object: the `kind` `ElementReference` and the `name` of the element. The Source
  finds the layout from the `layout` of the `spec` of the dashboard:
  1. If the layout has the `kind` `RowsLayout`, the Source goes to the `layout` of its last row. If the layout
     has the `kind` `TabsLayout`, it goes to the `layout` of its last tab. It does this again until the layout
     has another `kind`. The other fields of the row or the tab do not change the place, for example `collapse`
     or `repeat`. The Source reads the `collapse` of each row that it goes to only for the result (`save.79`).
  2. If a `RowsLayout` has no row, the Source adds one row to it: the `kind` `RowsLayoutRow`, and a `spec` with
     only a `layout`. If a `TabsLayout` has no tab, the Source adds one tab in the same way, with the `kind`
     `TabsLayoutTab`. The `layout` is a `GridLayout` with an empty `items` list.
  3. In a `GridLayout`, the item is the new last object of `items`: the `kind` `GridLayoutItem`, and a `spec`
     with the `x` 0, the `width` `savedPanelWidth`, the `height` `savedPanelHeight`, the `element` and `y`. `y`
     is the largest sum of the `y` and the `height` of an item of that layout. With no item, it is 0.
  4. In an `AutoGridLayout`, the item is the new last object of `items`: the `kind` `AutoGridLayoutItem`, and a
     `spec` with only the `element`. An auto grid gives the size and the place of its items.

## The dashboard

- `save.68` For a dashboard that exists, the Source writes the dashboard in the schema that Grafana stores it
  in: the v1 schema or the v2 schema. The dashboard of the write is the dashboard of the read with the saved
  panel, and in the v2 schema with the item of `save.67`. The Source changes no other part of the dashboard
  (`save.36`), and it writes with the version of the read (`save.37`).
- `save.69` For a new dashboard, the Source writes the schema that the Grafana of the save writes for a new
  dashboard. How the Source reads this is not in this contract. If the Source cannot read it, it writes the v1
  schema, which each Grafana reads. Grafana gives the UID. How the Source asks Grafana for the UID is not in
  this contract. For example, the v2 API makes a dashboard only with a `name` or a `generateName` in its
  `metadata`. The Source sets these fields:
  - In the v1 schema: `title` (the `title` of the arguments), `time` with the `from` and the `to` of
    `save.23`, `schemaVersion` with the value `dashboardSchemaVersion`, and `panels` with the saved panel only.
    A Grafana of `coreVersion` or of a newer version reads a dashboard of that schema version (`save.9`).
  - In the v2 schema: a `spec` with `title`, `timeSettings` with the `from` and the `to` of `save.23`,
    `elements` with the saved panel only, and `layout`: a `GridLayout` with the item of the saved panel only
    (`save.67`). The Source gives each other field that the v2 schema requires a value that Grafana accepts,
    for example the default of that schema. These values are not in this contract, and the Source test does
    not compare them (`fixtures.39`).

  The folder of `folderUid` is not one of these fields. The Source gives it to Grafana with the write
  (`save.30`).

## The notebook

A notebook of Grafana keeps the work of an investigation: text, code and panels. A save can add the chart to a
notebook as a new panel. A panel of a notebook is an element in the form of the v2 schema of a dashboard. Thus
the saved panel of a notebook is the element of `save.64`, with the differences of `save.72`.

The rules of a save apply to a save to a notebook, with the notebook in the place of the dashboard: the checks
(`save.60`), the data source (`save.61`), the parts of the saved panel (`save.62`), the write (`save.35` to
`save.41`) and the App (`save.46` to `save.58`, `save.80`). The rules of this section give the differences.

Shape: the `notebook` definition of `schemas/saved-panel.schema.json` gives the saved panel of a notebook.

- `save.70` The target of a save can be a notebook. The arguments give it in one of two ways:
  - `notebookUid`: a notebook that exists. The UID is the `name` of the `metadata` of the notebook. The URL of
    the notebook in Grafana has it.
  - `notebookTitle`: a new notebook with this title.

  A notebook has no folder. Thus arguments with `folderUid` and a notebook do not validate. Grafana serves a
  notebook with the API version `dashboard.grafana.app/v2beta1` only. The Source reads and writes a notebook
  with that API version.
- `save.71` A save to a notebook makes the checks of `save.60`, with one more check before check 4: the version
  of the Grafana of the save is `notebookVersion` or a newer version. An older Grafana has no notebooks, or it
  cannot lock a panel of a notebook to a time range (`save.74`). For an older version, the Source returns the
  `save-no-notebooks` tool error, and it writes nothing. It returns this tool error also for a version that is
  older than `coreVersion`. Thus the user reads the version that the save needs in one message. `<version>` is
  the version as in `save.60`, and `<notebookVersion>` is the value of `notebookVersion`. The Source compares
  the two versions as in `save.9`. For a version that is not known, the Source returns the
  `save-unknown-grafana` tool error of check 4. A Grafana of `notebookVersion` or of a newer version can have
  notebooks turned off. It then refuses the read and the write of a notebook with the same answer as for a user
  who does not have the permission. Thus the Source returns the `save-forbidden` tool error (`save.39`).
- `save.72` In a notebook, the saved panel is one element of `elements`. It has the form of `save.64`, with
  these differences:
  - The name of the element is `panel-` and then 6 characters. Each character is a lowercase letter of ASCII or
    a digit. The Source picks the characters, and no other element of the notebook has the name. The name does
    not come from the ID. Grafana names a new element from the title of the panel or from its kind, with a
    counter, for example `panel-2`. A notebook that the user has open can have such an element that Grafana
    did not store yet. A name with random characters is not one of those names.
  - `queryOptions` has the time range of the saved panel, if `save.74` gives one. Otherwise it is an empty
    object.

  The ID follows `save.65`, with the elements of the notebook. An element of a notebook that is not a panel has
  no `id`, so it does not count.
- `save.73` The Source adds one item for the saved panel as the new last object of the `cells` of the `layout`
  of the notebook. The item has the `kind` `NotebookLayoutItem`, and a `spec` with the `element` of `save.67`
  and the `source` `assistant`. Thus the saved panel is after the last element of the notebook. `source` tells
  who made the element: `user` or `assistant`. The model made the chart of the conversation, and the Source
  does not know if the App or the model called `save_chart`. Thus the value is `assistant` for each save.
- `save.74` The time range of a save to a notebook is the time range of `save.20`. `save.21` to `save.23` do not
  apply, because a panel of a notebook can keep its own time range, also an absolute one:
  - If the `from` or the `to` of the tool arguments of the save is epoch milliseconds, the saved panel keeps
    the time range. `queryOptions` then has `timeFrom` and `timeTo`. Each is written as `save.23` writes the
    `from` and the `to` of a new dashboard. Grafana shows the panel as locked to that time range, and the time
    picker of the notebook does not change it. An epoch time is a time that the user looked at, for example
    after a zoom.
  - Otherwise the saved panel keeps no time range. It follows the time range of the notebook, as a saved panel
    of a dashboard follows its dashboard (`save.21`). This applies to a relative value, and also to a duration,
    for example `6h`. `save.20` resolves a duration to an absolute time, but a duration is a time before now,
    as a relative value is. A saved panel that keeps it has a start that does not move.

  The form of Grafana that adds a panel to a notebook makes the same choice.
- `save.75` For a notebook that exists, the Source reads the notebook, adds the element and the item, and
  writes the notebook with the version of the read, which is `metadata.resourceVersion` (`save.37`). The Source
  changes no other part of the notebook (`save.36`). It does not change the time range of the notebook, as in
  `save.22`. The tool errors of the write are those of a dashboard:
  - If Grafana refuses the write because the notebook changed after the read, the Source returns the
    `save-conflict` tool error with the `<kind>` `notebook` (`save.38`). The Source knows it by the reason
    `Conflict` of the Kubernetes API.
  - If the notebook of `notebookUid` does not exist, the Source returns the `save-not-found` tool error with the
    `<kind>` `notebook` (`save.40`).

  Grafana stores a notebook with an element that is not correct, and it gives no error. For example, it stores
  two panels with the same `id`. Thus the answer of the write does not show that the saved panel is correct.

  The user can have the notebook open in Grafana at the time of the save. Grafana saves an open notebook by
  itself, with the version that the tab read. After the save of the Source, the next change of the user in that
  tab gets a conflict. Grafana then lets the user write the notebook of the tab over the stored notebook. The
  notebook of the tab does not have the saved panel. Thus the saved panel can be lost, and nothing tells the
  user or the Source. The Source cannot prevent this, because it cannot add the panel through the open tab, as
  Grafana does (`future.md`).
- `save.76` For a new notebook, the Source gives no `name` in the `metadata` of the write. It gives a
  `generateName`, and Grafana makes the UID from it. Grafana refuses a write that has none of the two. The
  Source sets these fields: `title` (the
  `notebookTitle` of the arguments), `timeSettings` with the `from` and the `to` of `save.23`, `elements` with
  the saved panel only, and `layout`: the `kind` `NotebookLayout`, and a `spec` whose `cells` has the item of
  the saved panel only (`save.73`). Each other field has the default of Grafana. The write of a new notebook
  never gives `save-conflict`. With a save note, `elements` and `cells` also have the save note (`save.82`).
- `save.77` The structured content of the result has `notebook` in the place of `dashboard` (`save.42`): the
  `uid` and the `title` of the notebook. If the Source knows a URL of its Grafana that a browser can open
  (`tool.27`), `notebook.url` is that URL, then `/notebooks/`, the UID of the notebook, `?from=`, the `from`
  value of `save.24`, `&to=` and the `to` value of `save.24`. The notebook then opens with the time range of
  the chart. A saved panel that keeps its time range does not use it (`save.74`). In line 1 of the text
  (`save.45`), `the notebook <uid>` is in the place of `the dashboard <uid>`. A notebook has no row, so `panel`
  has no `inCollapsedRow`, and the text has no line 5 (`save.79`).
- `save.78` The form of `save.47` can also offer a notebook as the target: a new notebook with a title, or a
  notebook that exists. An App that shows the Save control can leave the notebook out of the form. After a
  result, the App shows the title of the notebook and a link to `notebook.url`, as in `save.50`. The `save` of
  the tool result does not tell if the user can save to a notebook (`tool.51`, `future.md`).
- `save.81` The arguments of a save to a notebook can have a `note`: the save note. It is text of the model
  about the chart, for example why the chart is in the notebook, or what the chart shows. A notebook has the
  chart and not the conversation, so the save note keeps that text with the saved panel. The save note is
  Markdown, as each text cell of a notebook is. It must have a character that is not white space. The contract
  gives no maximum length for it, because Grafana gives the limit. Grafana limits the size of the write of a
  notebook, and not the length of one cell. If Grafana refuses the write for its size, the Source returns a
  tool error of `save.41`. Arguments with a `note` and with no `notebookUid` or `notebookTitle` do not
  validate (`save.32`), because the save rules give no place for a save note in a dashboard. The form of the
  App has no field for the save note (`save.78`), so only the model gives one (`save.57`).
- `save.82` With a `note`, the Source adds the save note to the notebook in the same write as the saved panel
  (`save.75`, `save.76`). Thus a save never writes one of the two alone, and the result has no field for the
  save note (`save.77`): a result tells that the notebook has the saved panel and the save note.
  - The save note is one element of `elements`, with the `kind` `Cell`. Its `spec` has only `content`: the
    `kind` `Markdown`, and a `spec` that has only `text`. `text` is the `note` of the arguments, with no
    change.
  - The name of the element is `cell-` and then 6 characters, which the Source picks as in `save.72`.
  - The Source adds one item for the save note to the `cells` of the layout, directly before the item of the
    saved panel. The item has the form of `save.73`, also its `source`. Thus the notebook shows the save note
    above the saved panel, and the saved panel is the last cell.

  The save note has no `id`, so it does not count for the ID of the saved panel (`save.72`).

## The result

- `save.42` The structured content of the result has `dashboard` (the `uid` and the `title` of the dashboard),
  `panel` (the `id` and the `type` of the saved panel, and `inCollapsedRow` only as `save.79` gives) and
  `dropped`. The result never has the dashboard JSON or the panel JSON.
- `save.43` If the Source knows a URL of its Grafana that a browser can open (`tool.27`), `dashboard.url` is that
  URL, then `/d/`, the UID of the dashboard, `?from=`, the `from` value of `save.24`, `&to=` and the `to` value
  of `save.24`. Otherwise `dashboard` has no `url`.
- `save.44` `dropped` is the list of the dropped options of the saved panel, in the form and the order of
  `save.5`. A save that writes the panel of the chart drops no option, so the list is empty. The Source saves the
  panel without the dropped options, and it returns no tool error for them (`save.6`).
- `save.45` The result also has one text item, with these lines in this order:
  1. `Saved <chart> as panel <id> (<type>) of the dashboard <uid>.` `<chart>` is the `type` of `chart`.
  2. `Title: <title>` The Source replaces each run of white space in the title with one space.
  3. `URL: <url>`, only if `dashboard` has a `url`.
  4. `Options not saved: <paths>.`, only if `dropped` is not empty. `<paths>` is the paths of `dropped`, joined
     with `, `.
  5. `The panel is in a collapsed row. Open the row to see the panel.`, only if `panel` has `inCollapsedRow`.

  The model reads the text. The App reads the structured content. The two give the same values (`tool.28`).
- `save.79` The saved panel is in a collapsed row in two cases. In the v1 schema, it is in the `panels` of a
  collapsed row (`save.66`). In the v2 schema, a row that the Source went to in step 1 of `save.67` has
  `collapse` set to `true`. The dashboard then does not show the saved panel until the user opens the row. Thus
  the `panel` of the result has `inCollapsedRow` with the value `true`, and the text has line 5 of `save.45`.
  In each other case, `panel` has no `inCollapsedRow`.

## The App

- `save.46` Save is a control of the App, in its shell. The Renderer shows no Save control, and the Renderer API
  has no option for a save. The Renderer gives nothing to a save, and the form of a save needs the dashboards of
  Grafana, which the Renderer cannot read (`renderer.7`). The App can leave the Save control out. An App that
  can show the control shows it only as `save.58` and `save.80` give. The rules `save.47` to `save.56` apply
  only to an App that shows the Save control.
- `save.58` This is a rule for an App that can show the Save control (`save.46`). If the App shows the control
  only with a setting, the rule applies when the setting is on. The App uses the `save` of the last tool result
  that it drew the chart on screen from. It shows the control if the `available` of that `save` is `true`
  (`tool.51`). Otherwise it shows none, and it gives the user no way to save. This applies to an `available` of
  `false` and to a tool result with no `save`. The tool result of an older Source has no `save`. Thus the App
  shows no Save control for an older Source.

  A refresh that gives a tool result draws the chart from the new tool result (`refresh.12`). The Source writes
  `save` to that tool result too (`tool.51`), and the App then uses the new value. Thus the control stays after
  a zoom or a pan when the value is the same, and it appears or goes away when the value changes. A refresh
  that fails keeps the old chart (`refresh.5`), and the App keeps the value of the old tool result.

  A new value can hide the control while the form of a save is open (`save.47`), or while the App waits for the
  answer of a save (`save.49`). For example, a zoom or a pan ends before the user saves. The App then does not
  close the form, and it does not stop the save. The user can complete that save, and `save_chart` checks its
  target as for each save (`tool.51`). When the form closes, the App shows no Save control.

  The value only shows or hides the control. It does not name a target (`tool.51`). Thus a save to one kind of
  target can fail each time for a user, for example a new dashboard for a user who can write one dashboard
  only. A save can also fail for another cause. The App then does as in `save.52` and `save.53`. The App does
  not write `save` to the viz spec, because the Renderer shows no Save control (`save.46`).
- `save.80` This is also a rule for an App that can show the Save control (`save.46`). The App shows the control
  only for a chart that has a core panel. The chart is the chart that the user sees: the `chart` of the tool
  result, or the alternative that the user picked (`tool.23`). The row of that chart in
  `registry/core-panels.json` gives its core panel (`save.1`). If the `panel` of the row is `none`, the App
  shows no Save control, also if the `available` of `save` is `true` (`save.58`). The Source refuses each save
  of such a chart (`save.7`, `save.60`). Thus the App offers no save that the Source then refuses. When the
  user picks a chart that has a core panel, the App shows the control again if `save.58` allows it.

  The user can pick a chart with no core panel while the form of a save is open. The App then does not close
  the form, as in `save.58`. A save of that chart gives the `save-no-core-panel` tool error, and the App shows
  its message (`save.52`). The model can call `save_chart` for each chart. Thus the Source keeps the check of
  `save.60`.
- `save.47` The user picks the target in a form of the App: a new dashboard with a title and an optional folder,
  or a dashboard that exists. How the App finds the dashboards and the folders of the form is not in this
  contract.
- `save.48` The App calls `save_chart` through the Host with the target and `chart`. `chart` is the last tool
  arguments (`refresh.8`), with the chart that the user sees as `type`. `chart` has the `options` and the
  `fieldConfig` of the last tool arguments only if the chart that the user sees is the chart of their `type`
  (`refresh.20`). If the entry of the last tool result for the chart that the user sees, the result or an
  alternative, has `queries` (`tool.86`), `chart` has those `queries`. Thus the save has the chart and the
  options that the user sees, and the time range of the last tool arguments (`save.20`). The chart on screen can
  show another time range: after a refresh that failed (`refresh.5`), and after a zoom or a pan without `onRefresh`
  (`renderer.73`). The save then still has the time range of the last tool arguments. After a refresh that
  failed, that is the time range that the user asked for. After a zoom or a pan without `onRefresh`, the App does
  not know the time range on screen, because the Renderer does not give it to the App. The App makes one call
  for each save. It does not ask the Source first which options a save drops. The result gives them (`save.44`).
- `save.49` While the App waits for the answer of the Host, it shows that it saves, and the user cannot save
  again, because a second call adds a second panel (`save.28`). The wait ends with the answer, or after
  `saveTimeoutMs` (`save.56`).
- `save.50` If the call gives a result, the App shows the title of the dashboard. If `dashboard` has a `url`, the
  App shows a link to it and opens it with `ui/open-link`, as in `spec.7`. If `dropped` is not empty, the App
  shows its paths. If `panel` has `inCollapsedRow`, the App tells the user that the panel is in a collapsed row
  (`save.79`).
- `save.51` If the call gives the `invalid-options` tool error, the App calls `save_chart` one more time, with a
  `chart` that has no `options` and no `fieldConfig`. A later Renderer version can rename or remove an option
  (`version.13`), as for a refresh (`refresh.19`). The App knows the error by its code (`refresh.10`). If the
  second call gives a result, the App also tells the user that the saved panel has the default options. The App
  does not change the last tool arguments. The next refresh handles them (`refresh.19`).
- `save.52` If a call gives another tool error, the App shows the message of the tool error in its shell. The
  form stays open, so the user can save again.
- `save.53` If the Host answers a call with a JSON-RPC error, the App does not know the cause. A tool error is not
  such an error, because it comes from the Source (`save.52`). The Host can refuse the call. The server can also
  have no `save_chart` (`save.26`):
  [MCP](https://modelcontextprotocol.io/specification/2025-11-25/server/tools#error-handling) answers a call of a
  tool that the server does not list with a JSON-RPC error, and the `available` of `save` can be older than the call
  (`tool.51`). The App then shows a short error in its shell. The error tells the user that the App could not
  save the chart, and that the user can ask the model in the chat to save it. If the App can send a text message
  (`state.20`), it also shows a control that sends the save to the chat. The App sends no message until the user
  uses that control, because the user can be the one who refused the call.
- `save.54` When the user uses that control, the App sends one message with `ui/message` of MCP Apps. The message
  has the `role` `user` and one text item, as in `state.21`. The text is the `save-chart` pattern of
  `messages.json`. `<arguments>` is the arguments of the call that got the JSON-RPC error, as one JSON object with
  no white space, as `JSON.stringify` gives it. The order of the keys is free. The model then calls `save_chart`
  with these arguments (`save.57`), and the Host applies its own rules to a tool call of the model. The pattern
  also tells a model that has no `save_chart` tool to tell the user that save is not available, and not to save
  the chart with another tool. Thus the pattern asks a model of a server that does not list `save_chart` not to
  save the chart with another tool, but it cannot make sure of this (`save.53`). The App does not get the result
  of that save. The model reads it (`save.45`). `state.26` and `state.27` apply to the message.
- `save.55` If the text of `save.54` is longer than `maxSaveMessageChars`, the App does not show the control of
  `save.53`, and it sends no message. The length is in Unicode code points. `maxMessageChars` does not apply to
  this message, because the tool arguments of a chart with options or a long query are longer than a message
  about a point. The error of `save.53` still tells the user to ask the model in the chat.
- `save.56` The App waits for the answer of the Host to a call of `save_chart` for `saveTimeoutMs` or less. If the
  Host gives no answer in that time, the App stops the wait, and the user can save again (`save.49`). The App
  then does not know if the chart is saved, because the save can still complete. The App shows this in its
  shell, and it tells the user that a second save can add a second panel. An answer that comes after
  `saveTimeoutMs` is a late answer. A late result is a saved panel. The App shows it as in `save.50`, also if the
  user saved again. A late tool error and a late JSON-RPC error do nothing, because the user already saw that
  the App got no answer. A Host that asks the user before each tool call can take longer than `saveTimeoutMs`.
  The late result then shows the saved panel.

## The model

- `save.57` The model calls `save_chart` with a target and with the tool arguments that it wrote for the chart as
  `chart`. If those arguments have no `type`, the model adds the chart of the chart line (`tool.46`). If the chart
  line has the format sentence of `save.29`, the model sets that `format` on each query of `chart`. After a
  message of `save.54`, the model uses the arguments of the message.
