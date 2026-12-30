# 4. States and notices

The Renderer tells the App what it shows: a state, an error, and notices. The App tells the model when the chart
is not what the model expects.

Lists: `registry/states.json` gives the states, the error codes and their message patterns.
`registry/notices.json` gives the notice codes and their message patterns. `registry/messages.json` gives the
patterns of the messages that the App sends to the conversation. A name in angle brackets is a
placeholder.

## The state

- `state.1` The Renderer sets the attribute `data-viz-state` on `el`. The value is `rendering` until the first draw
  is complete. Then it is a final state: `ready`, `no-data` or `error`. Tests wait for this attribute. They do not
  look at pixels to know that the draw is complete.
- `state.2` For the `error` state, the Renderer also sets `data-viz-error` to the error code.
- `state.3` The Renderer checks the viz spec in the order of the `errors` list of `states.json`, from
  `invalid-spec` to `all-queries-failed`. The first error that matches gives the state.
- `state.4` If no check of `state.3` matches, and no frame has a row, the state is `no-data`. Otherwise the state is
  `ready`.
- `state.5` `panel-error` and `render-error` occur during the draw. Each one replaces the state that matched
  before it.
- `state.6` The message of an error is made from its pattern. For `render-error`, `<panelName>` is the `name` of the
  panel row in `panel-types.json`. The Renderer does not show the raw message of the error. It writes the raw
  message to `console.error`.
- `state.18` For `all-queries-failed`, the message has one line for each entry of `data.results`, in the order of
  `panel.targets`. The lines are joined with a line break.

## Notices

- `state.7` In the states `ready` and `no-data`, and with `panel-error`, the Renderer shows the notices of
  `notices.json` that have `raisedBy` `renderer` and whose condition is true. Then it shows the notices of the
  `notices` field of the viz spec.
- `state.8` `query-failed`: one notice for each entry of `data.results` that has an `error`, when another entry
  has no error. If every entry has an `error`, the state is `error` (`state.3`) and these notices do not show.
- `state.9` `unit-unknown`: `getValueFormat` of `@grafana/data` does not know `panel.fieldConfig.defaults.unit`.
  The unit is not a key of `getValueFormatterIndex()`, and it does not start with `prefix:`, `suffix:`, `time:`,
  `si:`, `count:`, `currency:` or `bool:`. The values show with the unit as a suffix. For example, the unit `foo`
  shows `5 foo`.
- `state.19` `series-truncated`: the frames have more series than `maxSeries`. The Renderer draws the first
  `maxSeries` series, in the order of the frames and of the fields in each frame. It does not sort the series. The
  query sets the order, for example with `topk` or `sort`. `<omitted>` is the number of series that it does not
  draw. `<maxSeries>` is the value of `maxSeries`.
- `state.54` Decide across all frames. Treat fields with enum values as strings. A complete summary has number fields named min, q1, median,
  q3 and max (case insensitive). Use only complete frames if any exist. Otherwise, if every frame has
  a time or string field, outer join on the first such field and use the result if complete.
  Each resulting summary frame counts as one series for `state.19`, with one box per row.
  Otherwise, if no number field exists or any number field has one of these names in `name` or
  `config.displayNameFromDS` (case insensitive), the chart does not fit. A legend alone cannot
  supply a summary column. For a requested boxplot with rows the Source gives `type-mismatch`.
  If the Renderer receives such a boxplot with rows, show `error` with `panel-error`.
  For raw samples draw one box per number field in frame and field order. Each counts as one series.
  In a frame with a time field, use only rows whose first time field falls within `data.range`,
  including both endpoints. Without a time field use all rows. Ignore null and nonfinite samples. Leave a gap if none remain. Sort ascending and interpolate
  linearly at zero-based position (count minus one) times each quartile probability.
  Extend whiskers from the outer quartiles to the furthest samples within `boxplotFence` times
  the interquartile range. Draw samples outside the fences as separate points.
- `state.11` `geo-map-tiles` and `geo-offline-file`: a map layer of the geo panel needs the network. The Renderer
  draws the layer with no network, or it leaves the layer out.
- `state.55` `option-unknown`: the viz spec has an option name that the panel does not have. The Renderer ignores
  the name and draws the chart (`spec.9`). The panel spec of `panel.type` (`delivery.45`) gives the names of the
  panel. The Renderer reads `panel.options` and `panel.fieldConfig.defaults` key by key, from the root object:
  - If the panel spec has `additionalProperties` `false` for an object (`delivery.47`), each key of the object that
    is not in its `properties` is an unknown name. The Renderer does not read the keys inside that key.
  - If the panel spec permits other keys in an object, no key of the object is an unknown name. The Renderer does
    not read the objects in a list.
  - A key with dots gives the same path as nested objects (`tool.37`). If the panel spec has an option at this path,
    the key is not an unknown name, and `state.58` applies. Otherwise the key is an unknown name.
  - A property of an override is an unknown name if its `id` is not the id of a registered field option
    (`delivery.22`) or of a standard field option of the panel (`delivery.47`). The panel spec does not list the
    ids that an override can have.
  - A name that the Renderer reads is not an unknown name, also when the panel spec does not have it. For example,
    the Renderer reads `histogram` of the chart row `histogram`.
- `state.56` `option-not-applied`: the panel has the option, and the Renderer does not apply it. These are the
  options that `delivery.17` leaves out for this reason, for example `filterable` and `actions`. An option that
  only a panel editor reads is not one of them. A saved panel often has the default of an option, and a default
  asks for no change. So the Renderer does not report an option that has its default as the value. The default is
  the `default` of the panel spec. If the panel spec gives none, `false`, `null` and an empty list are the default.
- `state.58` `option-not-nested`: `panel.options` or `panel.fieldConfig.defaults` has a key with dots, and the panel
  reads the option only as nested objects. For example, the panel reads `{"legend": {"placement": "right"}}`, and
  not `{"legend.placement": "right"}`. The panel has the option, so an `option-unknown` notice is not correct: a
  model can then remove the option, and not nest it. The `id` of an override property has dots in its correct
  form, so it gives no such notice.
- `state.57` For each draw, the Renderer gives one notice at most for each of the codes `option-unknown`,
  `option-not-nested` and `option-not-applied`, in the order of `notices.json`. `<paths>` is the list of the paths,
  joined with `, `. A path starts with `options.`, `fieldConfig.defaults.` or `fieldConfig.overrides[<n>].`, as in
  `tool.39`. The paths of `options` come first, then the paths of `fieldConfig.defaults`, each in the code point
  order of the paths. The paths of the overrides come last, in the order of the viz spec. A path is in the list of
  a notice one time only. The names can come from a model or from a dashboard, and a model reads them as text
  (`state.15`). So the Renderer does the four steps of `state.23` on each path, with `maxMessageValueChars`. If
  there are more than `maxNoticePaths` paths, the list has the first `maxNoticePaths` of them, and then
  ` and <n> more`, where `<n>` is the number of the other paths.

## The onState hook

- `state.12` The Renderer calls `onState` after it sets `data-viz-state` to a final state, and each time the state,
  the error or the notices change. It does not call `onState` for `rendering`. A second draw with the same state,
  error and notices, for example after a resize, does not call it.
- `state.13` If `onState` throws, the Renderer writes the error to `console.error` with the prefix `grafana-viz:`.
  The chart, the state and the notices do not change. `render` and `update` can call `onState` before they return.

## Model context

- `state.14` The App sends model context with `updateModelContext` of MCP Apps in each of these cases:
  - The final state is not `ready`.
  - The chart shows one or more notices.
  - A refresh with the cause `timeRange` completes (`refresh.9`).
  - The user switches to an alternative chart (`spec.2`).
  - The first draw has a final state, and `debug` of the tool arguments is `true` (`state.45`).
- `state.15` The model context is one text item. It names the chart, the time range of the tool arguments and the
  absolute range of `data.range`, the state, the error message if there is one, and the message of each notice.
- `state.16` The App does not send model context for a first draw that is `ready` with no notices. The chart is
  then what the model asked for. This rule does not apply with `debug` `true` (`state.45`).
- `state.17` The Host uses the model context in a later turn, not in the turn of the tool call. A new model context
  replaces the one before it.
- `state.53` When the App sends model context in the state `ready` (`state.14`), it first calls `toReport` of the
  handle (`renderer.102`), after the final state of the draw. The text item then has the chart report after the
  text of `state.15`, from a new line, and before the log entries of `state.45`. If the promise rejects, the
  App sends the model context with no chart report. The model gets the chart report in this way only. Thus it
  gets no chart report in the turn of the tool call (`state.17`). With no `debug` `true`, it also gets none for
  a first draw that is `ready` with no notices (`state.16`). With `debug` `true`, the App sends model context
  for that draw (`state.45`), so that model context has the chart report. A zoom or
  a pan with no `onRefresh`, and a change of a legend override, are not cases of `state.14`, so the App sends no
  model context for them. Thus the model gets the zoom and the legend overrides of the chart report only if the
  App sends model context after them, for a case of `state.14`.

## Messages to the chat

The user can send a point of the chart to the conversation with the Ask in chat link of the tooltip
(`renderer.30`). `registry/messages.json` gives the message patterns.

- `state.20` The App gives `onMessage` to the Renderer, unless the `hostCapabilities` of the Host have `message`
  with no `text`. A Host with no `message` capability can still support `ui/message`, so the App does not wait for
  the capability.
- `state.21` When the Renderer calls `onMessage`, the App sends one message with `ui/message` of MCP Apps. The
  message has the `role` `user` and one text item. The App sends no model context for it, because a new model
  context replaces the one of `state.14` (`state.17`). The text has the values of the point only, not the data of
  the series. The model can query again with the tool arguments.
- `state.22` The text is the pattern of `messages.json` with the code `point-<xType>`, where `<xType>` is the
  `xType` of the point. The placeholders are:
  - `<series>`, `<x>` and `<y>`: `series.name`, `point.x` and `point.y`.
  - `<refId>`: `series.refId`. With no `refId`, it is `null`, with no quotes.
  - `<labels>`: `series.labels`, as one JSON object with no spaces. With no labels, it is `{}`.
  - `<chart>`: `panel.title` of the viz spec. With no title, it is `panel.type`.
  - `<xIso>`: `point.xIso`, with no quotes.
  - `<from>` and `<to>`: `data.range` of the viz spec in ISO 8601 in UTC, in the form `YYYY-MM-DDTHH:mm:ss.sssZ`,
    with no quotes.
- `state.23` The series name, the labels, the title, and sometimes x and y, come from the data source. The model
  reads them as text from the user. So the App changes each of these values before it goes into the text: the
  series name, x, y, the `refId`, the title or the panel type, each label key and each label value. It does these
  steps in order:
  1. It removes the characters that do not show, and the control characters. These are:
     - Each character of the Unicode general categories Cc, Cf, Zl and Zp, except U+200C and U+200D. For example,
       a line break, a zero-width space, a character that changes the text direction, and the tag characters.
     - The variation selectors U+FE00 to U+FE0F and U+E0100 to U+E01EF. They can carry hidden bytes. Thus an
       emoji can show in its text form.
     - The blank letters U+115F, U+1160, U+2800, U+3164 and U+FFA0.
  2. It removes each U+200C (zero-width non-joiner) and U+200D (zero-width joiner) that is the first or the last
     character, or that is next to another U+200C or U+200D. A single joiner between two characters stays, because
     emoji sequences and some scripts, for example Persian and the Indic scripts, need it.
  3. If the value is then longer than `maxMessageValueChars`, the App cuts it to one character less than
     `maxMessageValueChars` and adds `…`.
  4. It writes the value as a JSON string, as `JSON.stringify` does. Thus a quote cannot end the value.

  For the labels, the App first leaves out each label whose key, after steps 1 to 3, equals the key of a label
  before it in `series.labels`. Then it uses only the first `maxMessageLabels` of the labels that are left, in the
  order of `series.labels`. All lengths of this section are in Unicode
  code points. These steps lower the risk that a value reads as an instruction. They do not remove it.
- `state.24` The App uses the `point-time` pattern only if `point.xIso` has the form of `renderer.32`. If `xType`
  is `time` and `xIso` is absent or has another form, the App uses the `point-string` pattern.
- `state.25` If the text is longer than `maxMessageChars`, the App removes labels from the end of `<labels>`, one
  at a time, until the text is not longer. If the text with no labels is still longer, the App sends no message.
  It shows a short error in its shell, with no text box.
- `state.26` A message waits for the answer of the Host for `messageTimeoutMs` or less. While it waits, the App
  shows in its shell that it sends the message, and it ignores each new call of `onMessage`.
- `state.27` The Host decides what it does with the message. It can send it, ask the user first, or put the text
  into the chat box. The App handles the answer of the Host in one of these ways:
  - The Host answers with no error. The App shows nothing. This does not mean that the model read the message.
  - The Host answers with `isError` `true`, or with a JSON-RPC error, for example because it does not know
    `ui/message`. The App shows a short error in its shell. Under the error, it shows the text of the message in a
    text box that the user cannot edit, with the text selected. Thus the user can copy the text into the chat. The
    App does not write to the clipboard. The text box closes when the user clicks Close, and on the next call of
    `onMessage`. The App does not send the message again, and it tells the model nothing.
  - The Host gives no answer in `messageTimeoutMs`. The App stops the wait and shows no error, because the Host
    can still have the message. `onMessage` works again. The App ignores a late answer.

  In each of these cases, the App stops showing that it sends the message.

## The image of the chart

The user can download a PNG image of the chart, or send it to the conversation. The Renderer makes the image
(`renderer.90`). `registry/messages.json` gives the text of the message.

- `state.28` Download image and Send image to chat are controls of the App, in its shell, as Save is (`save.46`).
  The App can leave each one out. The rules `state.29` to `state.37` apply only to an App that shows the control.
  The App shows the controls only while the state is `ready`, because `toImage` works only in that state
  (`renderer.94`). The App and the Renderer ship together (`version.9`, `version.11`), so the handle always has
  `toImage`, and the App does not check for it.
- `state.29` Each click of a control calls `toImage` one time. While the App waits for the image and for the
  answer of the Host, the control is busy, and a second click does nothing. If the promise rejects, the App shows
  a short error in its shell, and it sends nothing to the Host.
- `state.30` The App shows Download image only if the `hostCapabilities` of the Host have `downloadFile`.
- `state.31` For a click of Download image, the App sends one `ui/download-file` of MCP Apps with one embedded
  resource. The resource has the `mimeType` `image/png`, the `data` of the image as `blob`, and the `uri`
  `file:///<name>.png`. The Host takes the name of the file from the `uri`.
- `state.32` `<name>` is `panel.title` of the viz spec. With no title, it is `panel.type`. The App does these
  steps in order:
  1. It removes each surrogate that has no pair, because `encodeURIComponent` throws for it. Then it removes the
     characters of steps 1 and 2 of `state.23`.
  2. It replaces each run of white space with one `-`, and each of `/ \ : * ? " < > |` with one `-`. White space
     is each character of the Unicode general category Zs. Step 1 already removed the other white space, for
     example a line break.
  3. If the name is then longer than `maxImageNameChars`, it cuts the name to `maxImageNameChars`. The length is
     in Unicode code points. Thus the name of the file fits the limit of most file systems, also when each
     character has four bytes in UTF-8.
  4. If the name is then empty, it is `chart`.

  The App writes `<name>` to the `uri` with percent-encoding, as `encodeURIComponent` gives it. Thus a `#` or a
  `%` of the title does not change the `uri`.
- `state.33` The App handles the answer of the Host to `ui/download-file` in one of these ways:
  - The Host answers with no error. The App shows nothing.
  - The Host answers with `isError` `true`, or with a JSON-RPC error. The App shows a short error in its shell.
  - The Host gives no answer in `imageTimeoutMs`. The App stops the wait and shows no error, because the Host can
    still have the file. The App ignores a late answer.
- `state.34` The App shows Send image to chat, unless the `hostCapabilities` of the Host have `message` with no
  `image` or with no `text`. As in `state.20`, the App does not wait for the capability.
- `state.35` For a click of Send image to chat, the App sends one message with `ui/message` of MCP Apps. The
  message has the `role` `user`, one text item, and one image item with the `mimeType` `image/png` and the `data`
  of the image. The text is the `chart-image` pattern of `messages.json`. `<chart>`, `<from>` and `<to>` are the
  placeholders of `state.22`. For `<chart>`, the App first removes each surrogate that has no pair, as in step 1
  of `state.32`, because a language can write it in more than one way. Then `state.23` applies. `<from>` and
  `<to>` are the `data.range` of the viz spec that the App gave last to `render` or to `update`. A refresh that
  gives a tool result gives a new viz spec to `update` (`refresh.12`), and the image shows that viz spec
  (`renderer.94`). Thus the text and the image have the same `data.range`. After a zoom or a pan with no
  `onRefresh`, the image shows a part of that range, and the App does not know which part (`renderer.73`). Thus
  the text has the second sentence. The App sends no model context for the message (`state.21`).
- `state.36` `state.26` and `state.27` apply to the message, with a click of the control in place of a call of
  `onMessage`. Thus a click also closes the text box of an earlier message. `state.27` applies with one change:
  for this message, the App shows no text box, because the user cannot copy an image as text. If the App shows
  Download image, the error tells the user to download the image.
- `state.37` The image shows text of the data source, for example series names, and the model reads it as text
  from the user. The App sends the image only on a click of the user. This lowers the risk that the text reads as
  an instruction. It does not remove it (`state.23`).

## The log of the App

The App keeps a log of the chart. The model gets the log only when it asks with `debug` (`tool.59`). The user
gets it in the debug report (`state.46`).

- `state.42` The App always gives `onLog` to `render`. `logLevel` is `debug` when `debug` of the last tool
  arguments is `true`. Otherwise it is `warn`.
- `state.43` The App keeps a list of log entries (`tool.61`) in memory, in the order in which the entries come.
  It does not use `localStorage` (`renderer.8`). The list has the entries of the Renderer and the entries of the
  App:
  - For each `LogEntry` of `onLog`, the App writes one log entry with the `part` `renderer`. `<time>` is `time`,
    `<level>` is `level`, and `<text>` is `message`. Each entry of `fields` follows as one key and its value.
    The App does steps 1 and 2 of `state.23` on `message`, and steps 1 to 3 on each value of `fields` that is a
    string. It writes each of them as a quoted value (`tool.62`).
  - The entries of the App have the `part` `app`. `tool.62` applies to them.

  If an entry is longer than `maxLogEntryChars`, the App cuts it to `maxLogEntryChars`, with `…` as its last
  character. A character is a Unicode code point. If the list has `maxLogEntries` entries, the App removes the
  oldest entry before it adds a new one. The list does not have the debug lines of the Source (`tool.63`): the
  App does not read them from the text of the tool result.
- `state.44` With no `debug`, or with `debug` `false`, the App adds its own entries only with the level `warn` or
  `error`, and the Renderer gives only such entries (`state.42`). Thus a chart with no problem makes no entry,
  and a report of a problem needs no second call. With `debug` `true`, the App also adds an entry for each of
  these: the `hostCapabilities` of the Host, each call that it makes to the Host, with the answer if the answer
  is an error, and each final state.
- `state.45` With `debug` `true`, the App sends model context also for a first draw that is `ready` with no
  notices (`state.14`). Each model context then has the entries of the list after the text of `state.15`, one
  entry on each line, in the same text item. If the entries are longer than `maxDebugContextChars`, the App
  leaves out the oldest entries first, until the entries that are left are not longer. The length is in Unicode
  code points, and it counts the line breaks between the entries. The App does not remove these entries from
  the list. With no `debug`, or with `debug` `false`, the model context has no entry.

## The debug report

The user can download one file to attach to a report of a problem. Shape: `schemas/debug-report.schema.json`.

- `state.46` Download debug report is a control of the App, in its shell, as Download image is (`state.28`). The
  App can leave it out. The rules `state.47` to `state.52` apply only to an App that shows the control. The App
  shows the control in each final state, also with no `debug`.
- `state.47` For a click of the control, the App makes the debug report. It is one JSON object with these
  fields:
  - `renderer`: the `version`, the `sha256` and the `contractVersion` of the manifest (`delivery.2`).
  - `hostInfo` and `hostCapabilities`: the values that the Host gave to the App.
  - `args`: the last tool arguments.
  - `state`: the last value that `onState` got, or `null` if there is none.
  - `spec`: the viz spec that the App gave last to `render` or to `update`, with the change of `state.48`. It is
    `null` if there is none.
  - `dataValues`: `true` if the report has the values of the fields (`state.49`). Otherwise it is `false`.
  - `entries`: the list of `state.43`.
- `state.48` By default, the `spec` of the report has no values of the fields. In place of each frame, it has an
  object with the `refId` of the frame, if the frame has one, and with `fields`. For each field of the frame,
  `fields` gives the `name`, the `type`, the `labels`, if the field has them, and `valueCount`: the number of the
  values of the field. The label values stay, because a reader of the report needs them to tell the fields
  apart. They come from the response, and the query does not always name them. Thus the App tells the user
  about them before the download (`state.50`). If the App cannot read the frames of the viz spec, for example
  because the viz spec is not correct, the `spec` of the report has no `data`.
- `state.49` The App shows an Include data values control with Download debug report. It is off for each new
  report. Only an action of the user in the App turns it on. No tool argument, no tool result and no message of
  the Host turns it on. With the control on, the `spec` of the report is the viz spec with no change.
- `state.50` Before the download, the App tells the user that the file has the query, and names and labels of
  the data source, with the label values. A label value can name a host, a namespace or a customer. Thus the
  user can decide if the file can go into a public issue. With Include data values on, the App also tells the
  user that the file has the values of the data.
- `state.51` If the `hostCapabilities` of the Host have `downloadFile`, the App sends one `ui/download-file` of
  MCP Apps with one embedded resource. The resource has the `mimeType` `application/json`, the report as `text`,
  and the `uri` `file:///grafana-chart-debug-report.json`. If the Host has no `downloadFile`, or if it answers
  with `isError` `true` or with a JSON-RPC error, the App shows the report in a text box that the user cannot
  edit, with the text selected, as in `state.27`. The App does not write to the clipboard.
- `state.52` The App gives the debug report only to the user, as the file or in the text box. It does not send
  the report to the model: not as model context, and not as a message. This is so with the values and with no
  values.

## Ask about the queries

The user can ask the model about the queries of the chart and their result.

- `state.38` Explain query is a control of the App, next to the queries of the chart. The App can leave it out.
  The rules `state.39` to `state.41` apply only to an App that shows the control. The App shows the control only
  while the state is `ready` or `no-data`, because a query with no result is a good case to ask about. In the
  state `error`, the viz spec can have no `data`, so the App shows no control. The schema does not require
  `panel.targets` or `panel.datasource`, so the App also shows no control if the viz spec has no array
  `panel.targets` or no string `panel.datasource.uid`. A viz spec that the App writes as `spec.3` gives has both.
  The App also shows no control if the `hostCapabilities` of the Host have `message` with no `text`. As in `state.20`, the App does not wait for the capability.
- `state.39` For a click of the control, the App sends one message with `ui/message` of MCP Apps, as in
  `state.21`. The text is the `query` pattern of `messages.json`. The placeholders are:
  - `<queries>`: `panel.targets` of the viz spec, as one JSON array with no white space, as `JSON.stringify`
    gives it.
  - `<datasource>`: `panel.datasource.uid` of the viz spec, as a JSON string.
  - `<chart>`, `<from>` and `<to>`: as in `state.35`.

  The App fills the placeholders in one pass over the pattern. It does not look for placeholders in a value, so a
  value that has the text `<chart>` stays as it is.

  The viz spec is the one that the App gave last to `render` or to `update`. The model wrote the targets and the
  `uid` in the tool arguments (`spec.3`), so the App does not change them as in `state.23`. The model can copy a
  query from text of a third party, so `<queries>` and `<datasource>` can have characters that do not show. The App
  tests each key and each string of the targets, and the `uid`. Step 1 of `state.23` applies to the JSON text of
  the string, as `JSON.stringify` gives it and as the message has it. Step 2 applies to the string. If one of them
  removes a character, the App does not show the control. Step 2 matters because a run of joiners can carry hidden
  bytes. Thus the text box of `state.27` shows the user the same text that the model gets. `JSON.stringify` writes
  each character from U+0000 to U+001F as an escape, for example a line break as `\n` and a tab as `\t`, so a
  query with such characters keeps the control. U+007F has no escape, so it hides the control. The text has no data
  of the result. The model can query again with the tool arguments.
- `state.40` If the text of `state.39` is longer than `maxQueryMessageChars`, the App does not show the control.
  The length is in Unicode code points. `maxMessageChars` does not apply to this message, because the targets of
  a long query are longer than a message about a point.
- `state.41` `state.26` and `state.27` apply to the message, with a click of the control in place of a call of
  `onMessage`. Thus a click also closes the text box of an earlier message.
