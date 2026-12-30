# 7. Delivery

The Renderer is in the mcp-grafana binary. The App resource `ui://grafana/app.html` holds the App and the Renderer.

## The bundle

- `delivery.1` The Renderer is one ES module bundle. The App build adds it to `app.html`.
- `delivery.2` A manifest next to the bundle gives `version` (the Renderer version), `sha256` (of the bundle),
  `contractVersion` (the version of this contract) and `specVersions` (the viz spec versions that the Renderer
  supports).
- `delivery.3` The App does not check `specVersion` before it calls `render`. If the `specVersion` of the viz spec is
  not in `specVersions`, the Renderer shows the `unsupported-spec-version` error (`state.3`).
- `delivery.9` The Renderer build writes `icons.json` next to the manifest. It gives the SVG of each `@grafana/ui`
  icon that the Renderer, or a `@grafana/ui` component that the Renderer uses, can show. It is a JSON object. A key
  is `<dir>/<name>`, for example `unicons/sync`. `<dir>` is the folder that `Icon` of `@grafana/ui` uses for the
  icon: `unicons`, `solid`, `mono` or `custom`. The same name can be in two folders. A value is the SVG content of
  the icon. The SVG comes from the build, because the `@grafana/ui` package does not ship each icon.

- `delivery.16` The Renderer build writes `chart-options.json` next to the manifest. Shape:
  `schemas/chart-options.schema.json`. The file has one entry for each row of `registry/chart-types.json`, and no
  other entry. A registered option is an option that a panel gives to the options builder of Grafana, with
  `setPanelOptions` or `useFieldConfig` of `PanelPlugin`. The `options` list of an entry has each registered panel
  option that the builder shows when the options of the panel are the `options` of the row. The `fieldConfig` list
  has each registered field option of this panel. The order of a list is the order in which a user reads the
  options.
- `delivery.17` The file leaves out these options:
  - An option whose path is in the `options` of the chart row. The `type` argument sets it.
  - An option that only a panel editor reads.
  - The data links option. The App can enable links already present in the viz spec (`renderer.121`).
  - An option that the Renderer does not apply, for example ad-hoc filter buttons (`renderer.120`).
  - An option that a panel reads but does not register. The check of `delivery.19` cannot find it, and the model
    cannot set it (`tool.39`). It becomes a chart option when the panel registers it.

  No path of a list is the start of another path of the same list.
- `delivery.18` The `schema` of an option accepts each value that the Renderer applies, and no other value. The
  `description` says what the option changes in the chart. The Renderer decides the `tier`.
- `delivery.21` The manifest also gives `chartOptionsSha256`: the hash of `chart-options.json`, in the form of
  `sha256`. The mcp-grafana binary has the manifest and the `chart-options.json` of the Renderer that `app.html`
  holds. Thus, with `delivery.6`, the Source can make sure that the file and the bundle come from the same Renderer
  build (`tool.48`).
- `delivery.22` In the `fieldConfig` list, the path of an entry is the id of a registered field option, as it is.
  The file does not list the parts of a field option whose value is an object. Such an option is one entry, with
  a `schema` of the `type` `object`. Grafana finds the option of an override property by its id, and it ignores a
  property whose id is not the id of a registered option. Thus Grafana applies each override property that the
  Source accepts (`tool.37`). In the `options` list, an entry can be a part of a registered panel option, because
  the Source writes each path of `panel.options` as nested objects (`tool.41`).
- `delivery.23` `chart-options.json` also gives `panels`. A key is a panel ID of `registry/panel-types.json`. The
  panel of a chart is the `panel` of its row in `chart-types.json`. `panels` has one entry for the panel of each
  chart of the file, and no other entry. The `pluginVersion` of an entry is the version of the panel:
  `info.version` of the built `plugin.json` of the panel plugin whose registered options the Renderer build read
  (`delivery.16`). It is a version of Semantic Versioning 2.0.0. Grafana reads the same value as the version of an
  installed panel plugin. When the `pluginVersion` of a saved panel is not that value, Grafana calls the
  migrations of the panel, and the panel reads the `pluginVersion` of the saved panel to find the migrations to
  run. Thus, with no error, a version from another source can make Grafana skip a migration, and the placeholder
  of a `plugin.json` that is not built gives the panel a version that it cannot read. The Source checks `panels`
  when the server starts (`tool.49`).
- `delivery.25` `chart-options.json` also gives the place of each option in the core panel of its chart
  (`save.1`). An entry of a list can have `core`: a `root` and a `path`. With the `root` `options`, the path
  starts at the `options` object of the core panel. With the `root` `fieldConfig`, it starts at
  `fieldConfig.defaults`. The Renderer build writes each `core` for Grafana of `coreVersion`. The file does not
  give a version of its own, so the rows of `registry/core-panels.json` and the `core` of the entries have one
  version. An entry has `core` only when each of these is true in Grafana of `coreVersion`:
  - The core panel has an option at that place.
  - Each value that the `schema` of the entry accepts has the same meaning for that option.
  - If the entry has no `default`, the core panel with no value at that place draws as the Renderer draws with
    no value. If the entry has a `default`, the core panel gets it (`save.3`).

  An entry with no `core` is a dropped option of the core panel (`save.5`). The one exception is an entry of the
  `fieldConfig` list whose `path` is in the `fieldOptions` of the core row. It needs no `core`, because the core
  panel gets it at the same path (`save.10`). The second and the third condition also apply to that entry. Thus
  its `schema` accepts only values that the core panel accepts for that standard field option. If the core panel
  with no value draws in another way than the Renderer draws with no value, the entry has a `default`.
- `delivery.26` The `core` of the entries follows these limits:
  - An entry of a chart with no core panel has no `core`.
  - In the `fieldConfig` list, the `root` is `fieldConfig`, and the `path` is the id of a registered field option
    of the core panel. It becomes the `id` of an override property (`save.4`).
  - A `core` with the `root` `fieldConfig` has a `path` of the `fieldOptions` of the core row only in the entry
    of the `fieldConfig` list that has the same `path`. Thus no other entry writes to the place of a standard
    field option that the core panel gets with no entry (`save.10`).
  - No two entries of a chart have the same `root` and `path`.
  - No `path` is the start of another `path` with the same `root` in the same chart.
  - With the `root` `options`, no `path` goes through a value of the `options` of the core row that is not an
    object. For example, with `reduceOptions.values` in these `options`, the path `reduceOptions.values.limit` is
    not correct.
- `delivery.39` `chart-options.json` can also give the presets of a chart: the `presets` list of its entry. A
  preset is a named group of option values (`tool.81`). The Renderer decides the presets. For example, it can
  give the presets that a panel registers with `setPresetsSupplier` of `PanelPlugin`. A preset has these parts:
  - `name`: the value of the `preset` argument. It is unique in the chart.
  - `description`: what the preset changes in the chart, in one line.
  - `options` and `fieldConfig`: the values. A key is the `path` of an entry of the list of the chart that has
    the same name, and the value validates against the `schema` of that entry.

  Thus a preset sets only chart options, and the core panel gets a value of a preset as it gets the same option
  of the arguments (`save.83`). A preset has no override. An entry with no `presets` is a chart with no preset.
  The presets are data of the Renderer, as the options (`version.18`). A CI check of the Renderer makes sure
  that the presets follow this rule.
- `delivery.45` The Renderer build writes `panel-specs.json` next to the manifest. Its shape is
  `{ "panels": { "<panel ID>": <spec> } }`. `panels` has one entry for each panel of the `panels` of
  `chart-options.json` (`delivery.23`), and no other entry. A spec is a JSON Schema (draft 2020-12) of the panel
  object that a dashboard saves for that panel, with its `options` and its `fieldConfig`. These rules apply:
  - A spec is complete: each `$ref` points to a place in the same spec.
  - A spec requires `type`, and the only value that it accepts for `type` is the panel ID of its entry.
  - A spec can accept a value that `chart-options.json` does not have: an option that the Renderer does not
    apply, or an old value that the panel migrates. Thus the model does not choose options from a spec.
  - The manifest also gives `panelSpecsSha256`: the hash of `panel-specs.json`, in the form of
    `chartOptionsSha256` (`delivery.21`).

  The content of a spec is data of the Renderer, as the options (`version.13`).
- `delivery.47` A panel spec has the name of each option of the panel, and it does not accept a name that the panel
  does not have. Thus the Renderer finds each unknown name, and only those (`state.55`). The options of the panel
  are each registered option that a saved panel can have, and each standard field option (`save.10`) that the panel
  does not turn off. A standard field option that the Renderer removes or does not register is also in the spec,
  for example `actions`. Each of these objects has `properties`, and `additionalProperties` `false`:
  - `options` and `fieldConfig.defaults`.
  - `fieldConfig.defaults.custom`. If the panel has no custom field option, its `properties` is empty.
  - Each object of `options` or of `fieldConfig.defaults` whose path is the start of the path of an option in
    `chart-options.json`, for example `options.legend`.

## Checks

- `delivery.4` A CI check makes sure that `app.html` has one copy of React.
- `delivery.5` A CI check makes sure that the gzip size of the Renderer bundle is not larger than
  `maxBundleGzipBytes`. While the constant has no value, the check reports the size and does not fail.
- `delivery.6` A CI check makes sure that the `sha256` of the manifest is the hash of the bundle.
- `delivery.7` A CI check makes sure that the App fills the icon cache with each icon of `icons.json`
  (`renderer.15`). Then the check draws the fixtures in `app.html`, in the states of `delivery.8`. It fails on each
  icon request.
- `delivery.8` A CI check of the Renderer defines the `localStorage` property of `renderer.112` and fills the icon
  cache from `icons.json`, as the App does. Then it draws each fixture in the iframe of `renderer.6` in these
  states. It fails on each icon request.
  - With `onRefresh` and with no `onRefresh`.
  - With `toolbarStart` that has a child node, with `onRefresh` and with no `onRefresh`.
  - At a width where the toolbar of `@grafana/ui` shows only icons.
  - With a tooltip open, and with a tooltip pinned.
  - With `onMessage` and a tooltip pinned, so that the Ask in chat link shows (`renderer.30`).
  - With the time picker open.
  - With a legend menu open, and with the zoom controls shown.
  - With `onAnnotate`: with a tooltip pinned, and with the Add annotation form open with a message.

  The check finds only the icons of these states. An icon of a state that the check does not draw can still make a
  request.
- `delivery.40` A CI check makes sure that the App defines the `localStorage` property of `renderer.112` before a
  package of `renderer.9` loads. The check uses a test build of `app.html`. The test build has the entry of
  `app.html`, and it adds one test module. The test module loads before each package of `renderer.9`, and it reads
  `window.localStorage` when it loads, as a package of `renderer.9` can. The check loads the test build in the
  iframe of `renderer.6`, where a read of `localStorage` throws. After the App loads, the check reads a key that no
  script wrote, and then it writes the key. It fails in these cases:
  - The read of the test module throws.
  - The script of the App stops with an error.
  - After the App loads, a read of `window.localStorage` throws.
  - A read of the key does not give `undefined` as a property, or does not give `null` from `getItem`.
  - A write of the key throws, as a property or with `setItem`.

  Thus an App that defines the property after the test module loads fails the check, also when no package of
  `renderer.9` reads `localStorage` when its module loads.
- `delivery.10` A CI check makes sure that `app.html` has one copy of `react-inlinesvg`. With two copies, the App can
  fill a cache that `Icon` does not read.
- `delivery.11` A CI check reports the gzip size of `icons.json`, and does not fail. `icons.json` adds to the size
  of `app.html`, but `maxBundleGzipBytes` (`delivery.5`) is for the Renderer bundle only, and does not include
  `icons.json`.
- `delivery.29` A CI check of the Renderer makes sure that `optionalControls` and the chart agree (`renderer.71`,
  `renderer.72`). It draws the `prometheus-line` fixture with `onRefresh` and with no `onRefresh`. In each draw,
  it does one zoom. With `onRefresh`, it ends the busy state with `setRefreshed(<id>, true)`. Then it reads the
  `data-viz-control` of each element. It fails in these cases:
  - `optionalControls` has a value that is not a name of `renderer.71`, or it has a name two times.
  - With `onRefresh`, `optionalControls` has `reset-with-refresh` or `picker-zoom-out`, and no element has that
    name.
  - With no `onRefresh`, `optionalControls` has `reset-without-refresh`, and no element has that name.
  - An element has a name that `optionalControls` does not have.
  - An element has the name of a control of the other draw. For example, with no `onRefresh`, an element has
    `picker-zoom-out`.

  Thus a change that removes a control by mistake fails the check. A change that omits a control on purpose also
  removes its name from `optionalControls`.
- `delivery.30` A CI check of the Renderer draws the `prometheus-line` fixture. It does each zoom, zoom out by a
  double click on the plot area, and pan, with `onRefresh` and with no `onRefresh`. It also does each control of
  `optionalControls` (`renderer.71`). It finds the element of the control by its `data-viz-control`
  (`renderer.72`). The check skips the cases of a control that `optionalControls` does not have. With
  `onRefresh`, the check acts as the App. It ends each busy state with `setRefreshed(<id>, true)`, unless a case
  below gives another answer. It fails in these cases:
  - With `onRefresh`, an action does not call `onRefresh` one time with the cause `timeRange`, or the chart is not
    busy after the call (`renderer.74`).
  - With `onRefresh`, a zoom out after `render` does not give a range that is wider than `data.range` and has the
    same center (`renderer.75`).
  - With `onRefresh`, a pan calls `onRefresh` before the end of the drag, or more than one time (`renderer.46`).
  - While the chart is busy, an action calls `onRefresh` (`renderer.78`).
  - With no `onRefresh`, an action makes a network request, or the time range on screen leaves `data.range`
    (`renderer.73`).

  If `optionalControls` has `reset-with-refresh`, the check also fails in these cases:
  - Reset after a zoom does not give the `from` and `to` of the `timeRange` of the fixture, for example `now-15m`
    and `now` (`renderer.76`).
  - After a pick of the time picker and a zoom, Reset does not give the `from` and `to` of the pick
    (`renderer.76`).
  - Reset with no zoom, zoom out or pan before it calls `onRefresh` (`renderer.77`).
  - After a zoom and a Reset that the check answers with `setRefreshed(<id>, false)`, a second Reset does not
    call `onRefresh` (`renderer.77`).
- `delivery.31` A CI check of the Renderer draws the `prometheus-line`, `no-data`, `error-invalid-spec` and
  `error-all-queries-failed` fixtures with `toolbarStart`, with `onRefresh` and with no `onRefresh`. The check acts
  as the App. The element of `toolbarStart` starts with one child node. The check reads the final states only:
  `ready`, `no-data` and `error`. It fails in these cases:
  - The toolbar does not show the element, in a final state (`renderer.80`).
  - With `onRefresh`, Refresh does not show, in a final state (`renderer.80`).
  - With `onRefresh`, the time picker shows with `error-invalid-spec`, or does not show with
    `error-all-queries-failed` (`renderer.80`).
  - With no `onRefresh`, the check removes the child node, and the toolbar still has a height. The check then adds
    a child node, and the toolbar does not show (`renderer.82`).
  - The check adds a child node that makes the toolbar higher, and the height of the chart does not change by the
    same amount (`renderer.83`).
  - After `update`, the element is not in the toolbar (`renderer.84`).
  - After `destroy`, the element is still in `el`, or its attributes or its children changed (`renderer.86`).
  - The check gives the element to two handles and destroys the first handle. Then the element is not in the
    toolbar of the second handle (`renderer.86`, `renderer.87`).
  - A `toolbarStart` that is `null` writes an error, or a `toolbarStart` that is a string or that contains `el`
    makes `render` throw (`renderer.85`).
- `delivery.41` A CI check of the Renderer runs the check of `delivery.31` with `toolbarEnd` in place of
  `toolbarStart`. It also draws the `prometheus-line` fixture with `onRefresh`, `toolbarStart` and `toolbarEnd`. It
  fails in these cases:
  - The element of `toolbarEnd` is not after each time control, also Reset if the Renderer offers it, or the
    element of `toolbarStart` is not before the time picker (`renderer.113`).
  - With `onRefresh` and a `toolbarEnd` element that is wider than `el`, the toolbar is not one row, or a time
    control does not show in full (`renderer.113`).
  - With no `onRefresh`, the toolbar has a height when neither element has a child node, or shows no toolbar when
    only the element of `toolbarEnd` has one (`renderer.114`).
  - The same element as `toolbarStart` and `toolbarEnd` is not in the toolbar once, at the start, or writes no
    error, or makes `render` throw (`renderer.115`).
  - A `toolbarEnd` element that is a child of the element of `toolbarStart`, or the reverse, is moved, writes no
    error, or makes `render` throw (`renderer.115`).
- `delivery.13` A CI check of the App runs the test of `fixtures.15` for each set that has `message.json`. It also
  checks each answer of `state.27` with a Host that the test makes:
  - With `isError` `true`, and with a JSON-RPC error, the text box has exactly the text that the App sent.
  - With no error, the App shows no error and no text box.
  - With no answer in `messageTimeoutMs`, the App shows no error and no text box, and a new call of `onMessage`
    sends a message. The test uses a fake clock, so it does not wait.
  - While the Host has not answered, the App shows that it sends the message, and a second call of `onMessage`
    sends no message.
- `delivery.14` A CI check of the Renderer draws the `prometheus-line` fixture with `onAnnotate`. The check acts as
  the App. It makes `annotateTimeoutMs` pass with a clock of the test. It fails in these cases:
  - The pinned tooltip has no Add annotation button, or a click on the button does not open the form
    (`renderer.66`).
  - A Ctrl or Cmd click or drag does not open the form, or a click or a drag with no Ctrl and no Cmd opens it
    (`renderer.50`, `renderer.51`).
  - A save does not call `onAnnotate` one time with the `time`, the `timeEnd`, the `text` and the `tags` of the
    form, or a save with a `text` of white space only calls it (`renderer.54`).
  - While the form is busy, a save, Cancel or the Escape key changes the form or calls `onAnnotate`
    (`renderer.53`, `renderer.55`).
  - After `setAnnotated(<id>, true)`, the form is open, or the chart does not show the annotation
    (`renderer.56`).
  - After `setAnnotated(<id>, false, <error>)`, `setAnnotated(<id>, false)` and the timeout, the form does not
    show the message of `states.json` for that case, or it loses its text or its tags (`renderer.56`).
  - After the timeout and a change of the text, a late `setAnnotated(<id>, true)` closes the form, or the chart
    does not show the annotation (`renderer.58`).
  - After the timeout and a second save, `setAnnotated(<id>, true)` with the `id` of the first save changes the
    form, or the chart does not show the first annotation (`renderer.57`, `renderer.58`).
  - After an `update`, the chart does not show a saved annotation, or the open form loses its text
    (`renderer.61`, `renderer.63`).
  - While the chart is busy with a refresh, the user cannot open and save the form (`renderer.67`).
  - With no `onAnnotate`, or with the `smoke-histogram` fixture and `onAnnotate`, the pinned tooltip has an Add
    annotation button, or a Ctrl or Cmd click opens the form (`renderer.49`).
- `delivery.15` A CI check of the Renderer runs the test of `fixtures.16` for each set that has `message.json`.
- `delivery.19` A CI check of the Renderer makes sure that `chart-options.json` is complete. The check reads the
  registered options of each panel from the options builder (`delivery.16`). For the options that only a panel
  editor reads and the options that the Renderer does not apply (`delivery.17`), the Renderer keeps a list with
  the reason for each. The check fails in these cases:
  - A registered option that the builder shows for the `options` of the row is not in the file, and `delivery.17`
    does not leave it out. A panel option whose value is an object is in the file when its path is a path of the
    `options` list or the start of one.
  - A path of the `options` list is not the path of a registered panel option of the panel, and is not inside
    one.
  - A path of the `fieldConfig` list is not the id of a registered field option of the panel (`delivery.22`).

  Thus each new registered option needs a `schema` before it ships, also an option with a custom editor. The check
  does not know the parts of a panel option whose value is an object, so the Renderer lists those parts by hand.
- `delivery.20` A CI check of the Renderer makes sure that `chart-options.json` validates against its schema, that
  each `default` validates against the `schema` of its option, and that the file follows `delivery.17`. It also
  makes sure that the file has one entry for each row of `chart-types.json` and no other entry (`delivery.16`), and
  that `chartOptionsSha256` of the manifest is the hash of the file (`delivery.21`).
- `delivery.24` A CI check of the Renderer makes sure that `panels` follows `delivery.23`. The check reads
  `info.version` from the built `plugin.json` of each panel. It fails when `panels` does not have exactly the
  panels of the charts of the file, or when a `pluginVersion` is not the version of the panel.
- `delivery.46` A CI check of the Renderer makes sure that `panel-specs.json` follows `delivery.45`. It fails in
  these cases:
  - `panels` does not have exactly the panels of the `panels` of `chart-options.json`.
  - A spec is not a valid JSON Schema (draft 2020-12), or a `$ref` points to a place that is not in the spec.
  - A spec accepts a panel with no `type`, or with a `type` that is not the panel ID of its entry.
  - The spec of the panel of a chart does not accept a value that the `schema` of an option of that chart in
    `chart-options.json` accepts. An option of the `options` list is at its `path` in `options`. An option of the
    `fieldConfig` list is at its `path` in `fieldConfig.defaults`.
  - `panelSpecsSha256` of the manifest is not the hash of the file.
- `delivery.48` A CI check of the Renderer makes sure that each spec of `panel-specs.json` follows `delivery.47`. It
  reads the standard field options from Grafana, for example from `FieldConfigProperty` of `@grafana/data`, because
  the Renderer can have a list that is not complete. It fails in these cases:
  - An option of the panel is not in the spec.
  - An object of `delivery.47` has no `properties`, or has no `additionalProperties` `false`.
- `delivery.27` A CI check of the Renderer makes sure that the `core` of the entries follows `delivery.25` and
  `delivery.26`. It reads the core panel of each chart from `registry/core-panels.json`, and the options of each
  core panel from Grafana of `coreVersion`, for example from the types of the `@grafana/schema` package of that
  version. The check reads an entry that needs no `core` (`delivery.25`) as an entry with the `core` of
  `save.10`. It fails in these cases:
  - A `core` does not follow a limit of `delivery.26`.
  - The core panel has no option at the place of a `core`.
  - The option at the place of a `core` does not accept a value that the `schema` of the entry accepts.
  - A path of the `options` of a row of `core-panels.json` is not an option of the core panel of that row.
  - The `fieldOptions` of a row of `core-panels.json` are not the standard field options that the core panel of
    that row registers, without the three options that `save.10` leaves out.
  - The `panel` of a row of `core-panels.json` is not a core panel of Grafana of `coreVersion`.

  The check cannot prove that a value has the same meaning in the core panel, or that the core panel draws as the
  Renderer does with no value. A review of the file makes sure of these.
- `delivery.28` This is a check for an App that can show the Save control (`save.46`). If the App shows the
  control only with a setting, the check turns the setting on. An App that cannot show the control skips the
  check. A CI check of the App runs the tests of `fixtures.33` and `fixtures.34` for each set that has
  `save-args.json`. It also checks these cases with a Host that the test makes:
  - The Host answers the call of `save_chart` with a JSON-RPC error, and the test makes a `chart` at run time
    whose text of `save.54` is longer than `maxSaveMessageChars`. The App must show no control that sends the
    save to the chat, and its error must tell the user to ask the model in the chat (`save.55`).
  - The `hostCapabilities` of the Host have `message` with no `text`, and the Host answers the call with a
    JSON-RPC error. The App must show no such control, and its error must tell the user to ask the model in the
    chat (`save.53`).
  - After the App sends the message, the Host answers as in each case of `state.27`. The App must do as
    `delivery.13` gives for that case.
  - The Host gives no answer to the call in `saveTimeoutMs`. The test uses a fake clock, so it does not wait.
    The App must stop showing that it saves, it must show that it does not know if the chart is saved, and the
    user must be able to save again (`save.56`).
  - After that time, the Host answers the call with the result of the set `save-result`. The App must show the
    title of the dashboard (`save.56`). A tool error after that time must change nothing.
- `delivery.32` A CI check of the Renderer draws the `prometheus-line` fixture with no `onRefresh` and no
  `toolbarStart`, in an `el` whose width and height are whole CSS pixels. Thus the title and the chart have the
  size of `el` (`renderer.93`). The check calls `toImage` in the state `ready`. It fails in these cases:
  - `data` is not a PNG as base64 with no data URL prefix, or `width` and `height` are not the size of that PNG
    (`renderer.90`).
  - `width` and `height` are not the width and the height of `el` times `imageScale` (`renderer.93`).
  - With an `el` whose longer side times `imageScale` is longer than `maxImageSidePx`, the longer side of the
    image is longer than `maxImageSidePx`, or it is shorter by more than one pixel (`renderer.93`).
  - The promise does not reject with the `no-data` fixture, with the `error-all-queries-failed` fixture, or after
    `destroy` (`renderer.94`).
  - The check calls `update` or `destroy` in the same task as `toImage`, and the promise does not reject
    (`renderer.94`).
- `delivery.38` A CI check of the Renderer runs the test of `fixtures.48`. It also calls `toReport` for other
  charts. It fails in these cases:
  - A line of a chart report does not have a form of `renderer.104` to `renderer.108`, or the lines are not in
    the order of `renderer.103`.
  - A key of `<options>` is not a path of the chart in the `chart-options.json` of the Renderer, or its value
    does not validate against the `schema` of the option, or its value is equal to the `default` of the option
    (`renderer.104`).
  - With the `prometheus-line` fixture, the chart report does not have `maxReportSeries` item lines and then
    the `more not shown` line (`renderer.106`).
  - The check hides one item with the legend, and it gives another item a color with the legend. The line of
    the first item does not have `hidden`, the line of the second item does not have that color, or the count
    line does not count one hidden item (`renderer.106`).
  - With no `onRefresh`, the check zooms. The line of the time axis does not have the range of the zoom
    (`renderer.105`).
  - `<width>` or `<height>` of the plot line is 0, or it is more than the width or the height of `el`
    (`renderer.107`).
  - The promise does not reject with the `no-data` fixture, with the `error-all-queries-failed` fixture, or after
    `destroy`. The check calls `update` or `destroy` in the same task as `toReport`, and the promise does not
    reject (`renderer.110`).
  - The check stops the frames of the page, so that no callback of `requestAnimationFrame` runs. The promise
    does not settle (`renderer.110`).
  - These cases are only for a Renderer that gives the pixels line (`renderer.108`). With the `report` set,
    `<percent>` is 0, or the line has `changed` or `not changed` before the first `update`. After an `update`
    with the same viz spec, the line does not end with `, not changed`. After an `update` with the viz spec of
    `prometheus-line`, it does not end with `, changed`. The check hides each item with the legend, and
    `<percent>` is not 0.
- `delivery.33` This is a check for an App that can show Download image or Send image to chat (`state.28`). If
  the App shows a control only with a setting, the check turns the setting on. The check covers only the controls
  that the App can show. An App that can show none skips the check. A CI check of the App runs the test of
  `fixtures.41` for each set that has `image.json`. It also checks these cases with a Host that the test makes:
  - The `hostCapabilities` have no `downloadFile`. The App must show no Download image (`state.30`).
  - The `hostCapabilities` have `message` with no `image`, or `message` with no `text`. In each case, the App
    must show no Send image to chat. With no `message` capability, the App must show the control (`state.34`).
  - The user clicks each control. The `ui/download-file` must have the shape of `state.31`, and the `ui/message`
    must have the shape of `state.35`. The `blob` of the resource and the `data` of the image item must equal
    the `data` of the image that `toImage` gave.
  - The test makes a `panel.title` at run time: the letter `a` and a surrogate with no pair. The `uri` must be
    `file:///a.png` (`state.32`), and the `<chart>` of the text must be `"a"` (`state.35`).
- `delivery.34` This is a check for an App that can show Download debug report (`state.46`). If the App shows the
  control only with a setting, the check turns the setting on. An App that cannot show the control skips the
  check. A CI check of the App runs the test of `fixtures.44` for each set that has `debug-report.json`. It also
  checks these cases with a Host that the test makes:
  - The user does not click Include data values. The `spec` of the report must have no values of the fields
    (`state.48`). The tool arguments of the test have `debug` `true`. Thus no tool argument turns the control on
    (`state.49`).
  - The user clicks Include data values and downloads the report. The `spec` of the report must equal the viz
    spec. After the download, the control must be off again. The test then completes a refresh, and the next
    report must have no values of the fields (`state.49`). Thus no tool result turns the control on.
  - The `hostCapabilities` have no `downloadFile`. The App must send no `ui/download-file`, and it must show
    the report in the text box (`state.51`).
  - In each of these cases, no model context and no `ui/message` of the App has the report (`state.52`).
  - The test calls the `onLog` that the App gave to `render` one time more than `maxLogEntries`, each time with
    an entry of the level `error`. The `entries` of the report must have `maxLogEntries` entries, and they must
    not have the first entry of the test (`state.43`).
- `delivery.35` A CI check of the Renderer covers the log (`renderer.96` to `renderer.101`). A check cannot see
  that the Renderer makes no entry with no `onLog`, so no case covers this part of `renderer.98`. The cases are:
  - The check draws the `debug` fixture with `onLog` and the `logLevel` `debug`. No `message` and no value of
    `fields` has the text of a value of the number field of `spec.json` (`renderer.101`, `fixtures.43`).
  - It draws the `debug` fixture with `onLog` and no `logLevel`. Each entry that `onLog` gets must have the
    level `warn` or `error`. With the `logLevel` `error`, each entry must have the level `error`
    (`renderer.96`, `renderer.98`).
  - It draws the `error-invalid-spec` fixture with `onLog`. `onLog` must get an entry with the level `error`
    (`renderer.99`).
  - It draws the `error-invalid-spec` fixture with an `onLog` that throws. The state must equal `state.json`,
    and `console.error` must get a text with the prefix `grafana-viz:` (`renderer.100`).
- `delivery.36` A CI check of the App covers the log of the App (`state.42` to `state.45`). The check calls the
  `onLog` that the App gave to `render`, as the test of `fixtures.15` calls `onMessage`. The cases are:
  - The tool arguments have no `debug`. The check calls `onLog` with one entry of the level `warn`, and then it
    completes a refresh with the cause `timeRange`. The model context of the refresh must be the text of
    `state.15` only: no line of it starts with `ts=` (`state.45`).
  - The check shows the chart of the `debug` fixture. The first draw is `ready` with no notices, and the App
    must send model context. Each line after the text of `state.15` must start with the four keys of
    `tool.61`, with the `part` `app` or `renderer`. No line has the text of a value of the number field of
    `spec.json` (`tool.62`, `fixtures.43`).
  - With the same chart, the check calls `onLog` with entries of the level `error` whose lines together are
    longer than `maxDebugContextChars`. Then it completes a refresh with the cause `timeRange`. The entries of
    the model context must not be longer than `maxDebugContextChars`. They must have the last entry of the
    check, and they must not have the first (`state.45`).
  - With the same chart, the Renderer asks for a refresh with the cause `refresh`. The check answers with a
    tool error that has two text items: a text of `tool.25` and one debug line. The `error` that
    `setRefreshed` gets must not have the debug line (`refresh.11`, `tool.64`).
- `delivery.37` This is a check for an App that can show Explain query (`state.38`). If the App shows the control
  only with a setting, the check turns the setting on. An App that cannot show it skips the check. A CI check of
  the App runs the test of `fixtures.45` for each set that has `query-message.json`. It also checks these cases
  with a Host that the test makes:
  - The `hostCapabilities` have `message` with no `text`. The App must show no Explain query. With no `message`
    capability, the App must show the control (`state.38`).
  - The App draws each error set of `fixtures.12`. The App must show no Explain query (`state.38`).
  - The App draws the sets `no-data`, `gauge-no-data` and `stat-no-data`. The App must show Explain query, and
    the text of a click must equal the text of `state.39` (`state.38`).
  - The test draws the `spec.json` of `message-no-title` with an `expr` that it makes at run time, so that the
    text of `state.39` has a given length. With the letter `a`, a text of `maxQueryMessageChars` code points must
    show Explain query, and a text of one more must show no control. With U+1F600, a text of fewer than
    `maxQueryMessageChars` code points but more UTF-16 units must show the control (`state.40`).
  - The test removes `panel.datasource`, then only `panel.targets`, from the `spec.json` of `message-no-title`.
    The App must show no Explain query (`state.38`).
  - The test makes targets at run time. Each `expr` has one of these characters: U+202E and U+200B (category
    Cf), U+007F (category Cc), U+FE0F and U+E0100 (variation selectors), and U+115F and U+3164 (blank letters).
    In each case, the App must show no Explain query (`state.39`). With U+200D between two letters, and with a line
    break, a tab, U+000D or U+0001, the App must show the control (step 1 applies to the JSON text). With U+200D first, U+200D last, or U+200C and U+200D next to each other, in an `expr`, a key
    of a target or the `uid`, the App must show no control (step 2 of `state.23`).
  - The user clicks the control, and the Host answers as in each case of `state.27`. The App must do as
    `delivery.13` gives for that case (`state.41`).

## Grafana navigation links

- `delivery.42` A CI check of the Renderer runs `fixtures.74`, `fixtures.60` through `fixtures.62`, `fixtures.68` and
  `fixtures.69` with test hooks.
  It checks the tooltip and the calls to the hooks, including after the update.
- `delivery.43` Only for Apps implementing navigation, run `fixtures.74`, `fixtures.61` and `fixtures.69`
  with the trusted Grafana URL `https://example.org/grafana` and a separate iframe origin. Check the destinations, including the path and the decoded query parameters, and
  check that the iframe stays on its page. With only `grafanaUrl` and no trusted root, check that the App omits the hook.
