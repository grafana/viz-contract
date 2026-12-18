# 5. Refresh and the time picker

The user can ask for new data from the chart. The Renderer asks the App, and the App calls the tool again.

Shape: `onRefresh`, `RefreshRequest` and `setRefreshed` in `renderer-api.d.ts`.

## The Renderer

- `refresh.1` The Renderer shows a Refresh button and a time picker only when the App gives `onRefresh`.
- `refresh.2` When the user clicks Refresh, the Renderer calls `onRefresh` with the cause `refresh`.
- `refresh.3` When the user picks a time range, the Renderer calls `onRefresh` with the cause `timeRange` and the
  `from` and `to` of the pick. A relative pick, for example "Last 6 hours", gives a relative `from` and `to`, for
  example `now-6h` and `now`. Thus a later refresh moves with the clock. An absolute pick gives epoch milliseconds.
- `refresh.4` After the call of `onRefresh`, the chart is busy. The old chart stays. Refresh and the time picker are
  disabled.
- `refresh.5` The busy state ends at the first of these events:
  - The App calls `update`. The Renderer draws the new viz spec.
  - The App calls `setRefreshed(id, false, error)`. The old chart stays, and the Renderer shows the
    `refresh-failed` message of `states.json`. With no `error`, it shows `refresh-failed-no-detail`.
  - The App calls `setRefreshed(id, true)`. The chart does not change.
  - `refreshTimeoutMs` passes with no result. The Renderer shows `refresh-timeout`.
- `refresh.6` `setRefreshed` gives the result of the last `onRefresh` call only. A call with an `id` that is not
  the `id` of the last `RefreshRequest` does nothing. A call before the first `onRefresh`, a second call for the
  same refresh, and a call after the timeout also do nothing.
- `refresh.7` If `onRefresh` throws, the Renderer writes the error to `console.error` with the prefix
  `grafana-viz:`. The busy state ends as with `setRefreshed(<id>, false, <error message>)`. `<id>` is the `id` of
  this `RefreshRequest`.
- `refresh.13` The Renderer gives each `RefreshRequest` a new `id`. Two calls of `onRefresh` from the same handle
  never have the same `id`.
- `refresh.15` `update` removes the `refresh-failed`, `refresh-failed-no-detail` and `refresh-timeout` messages.
  Thus a late result after `refreshTimeoutMs` draws the new viz spec and removes `refresh-timeout`. A late
  `setRefreshed` does nothing (`refresh.6`), because the user already sees `refresh-timeout`.

- `refresh.22` A Renderer that offers `preset-picker` shows it outside the toolbar in the ready state
  when it has both `onRefresh` and `presetPicker` (`spec.18`). It shows the names in order and a choice
  for no preset. It shows the selection of the displayed spec. Choosing a different entry calls `onRefresh`
  with a new `id`, cause `preset`, and `preset` equal to the name or null for no preset. The picker is disabled
  while busy. Only an updated spec changes the displayed selection. The chart report describes the resulting
  panel values and omits the preset name. The pick sends no message to the model.

## The App

- `refresh.8` The App keeps the last tool arguments. The first ones come from the tool input that the Host gives to
  the App. A switch to an alternative does not change the last tool arguments, and a refresh for that alternative
  does not change their `type`. Thus, if the last tool arguments have a `type`, it stays the `type` of the model
  (`refresh.20`). A preset pick sets a new type under `refresh.23`. The App also keeps who chose the chart on screen: the model (the arguments have `type`), the
  user (a switch to an alternative), or the pick of the Source.
- `refresh.9` For a refresh, the App calls `render_grafana_app` through the Host with `toolName` `query_datasource`
  and the last tool arguments, with these changes:
  - If the model or the user chose the chart, `type` is the chart that the user sees. Thus that chart does not
    change under the user. If the pick of the Source chose the chart, the arguments have no `type`, and the Source
    picks again.
  - For the cause `timeRange`, `from` and `to` are the values of the `RefreshRequest`. The App keeps this `from`
    and this `to` in the last tool arguments.
  - If the chart that the user sees is not the chart of the `type` of the last tool arguments, the call has no
    `options` and no `fieldConfig` (`refresh.20`).
- `refresh.10` If the call gives the `type-mismatch` tool error, the App calls `render_grafana_app` again with no
  `type`. It draws the chart of the result. If that chart is not the old chart, the App adds the `chart-changed`
  notice to the viz spec of this refresh only. The App knows the error by the code at the start of the text
  (`tool.25`).
- `refresh.19` If the call gives the `invalid-options` tool error, the App removes `options` and `fieldConfig` from
  the last tool arguments, and calls `render_grafana_app` again with those arguments. A later Renderer version can
  rename or remove an option (`version.13`), and then the options that the App keeps do not validate. Thus the chart
  loses its options, but the refresh does not fail. The App knows the error by its code, as in `refresh.10`.
  `refresh.10` to `refresh.12` apply to the second call. If the refresh gives a tool result, the App adds the
  `options-dropped` notice to the viz spec of this refresh only.
- `refresh.11` If the call gives another tool error, the App calls `setRefreshed(<id>, false, <message>)`. `<id>`
  is the `id` of the `RefreshRequest` of the call. `<message>` comes from the first text item of the tool error
  only. With `debug` `true`, the tool error has a second text item with the debug lines (`tool.64`), and the App
  does not give that text to `setRefreshed`.
- `refresh.12` If the call gives a tool result, the App makes a new viz spec (`spec.1` to `spec.8`, `spec.15`,
  `spec.17`) and calls `update`.
- `refresh.20` `options` and `fieldConfig` belong to the chart of `type` (`tool.36`). When the user switches to an
  alternative, the App keeps them in the last tool arguments. For a refresh (`refresh.9`) and for a save
  (`save.48`), the App leaves them out of the call if the chart that the user sees is not the chart of the `type`
  of the last tool arguments. The second call of `refresh.10` has no `type`, so it also has no `options` and no
  `fieldConfig`. Thus a chart never gets the options of another chart. If the user switches back to the chart of
  the model, that chart shows its options again (`spec.2`), and a refresh or a save has them. If the App calls
  `update` for the tool result of a refresh call that had no `options` and no `fieldConfig` (`refresh.12`), no
  panel of that result has options of the arguments (`tool.41`). The App then removes them from the last tool
  arguments. The App does not remove them for a tool result that it does not draw, for example the result of an
  older `RefreshRequest` (`refresh.14`), because the chart on screen can still show them. Thus a refresh and a
  save have the options that the user sees.
- `refresh.21` A `preset` belongs to the chart of `type`, as `options` and `fieldConfig` (`tool.81`). Thus the App
  does with `preset` as it does with `options` and `fieldConfig` in `refresh.9`, `refresh.19` and `refresh.20`.
  It leaves `preset` out of a call for another chart. It removes `preset` for the second call of `refresh.19`:
  a later Renderer version can rename or remove a preset (`version.18`), and the call then gives the
  `invalid-options` tool error (`tool.82`). It removes `preset` from the last tool arguments where it removes
  `options` and `fieldConfig`.
- `refresh.14` The App answers the last `RefreshRequest` only. If the call of an older `RefreshRequest` ends, the
  App does not call `update` for it. `update` has no `id`, so the Renderer cannot ignore an old result. A result of
  the last `RefreshRequest` after `refreshTimeoutMs` is not old. The App calls `update` for it (`refresh.15`).
- `refresh.23` For cause `preset`, the App copies the last arguments and sets `type` to the displayed chart,
  including a Source pick or an alternative. For a named pick, the resulting options and field configuration
  must match applying that preset to the displayed settings in the Grafana panel editor. Use the preset
  definition for that chart (`delivery.39`). Each subsequent pick applies to the current settings.

  The App sends the picked name in `preset`. It sends the settings that must survive the pick in `options`,
  `fieldConfig` and `unit`, so applying the normal tool precedence (`tool.83`) reproduces the edit. Only
  settings of the displayed chart carry over. Chart-row and Renderer defaults stay out of the arguments.
  For a pick of no preset, omit `preset` and keep the explicit settings of the displayed chart.
  Clearing removes values supplied solely by the active preset. It does not undo earlier edits.

  The App calls the same tool as in `refresh.9`.
  Apply `refresh.10` and `refresh.19` to this copy, dropping the preset on either retry. Only when the App
  draws the result of the latest request does it keep the arguments of the successful call for refresh and save.
  A successful call with a type makes that chart a user choice. A retry without a type leaves the Source
  to choose. A failed or superseded pick leaves the previous arguments in place.
