# 3. The Renderer

The App imports the Renderer and calls it to draw a viz spec into an element.

Shape: `renderer-api.d.ts`.

## The API

- `renderer.1` The Renderer is an ES module. It exports `version`, `specVersions` and `render`.
- `renderer.2` `render(el, spec, options)` returns a handle at once. The draw continues after the return. The App
  waits for `onState`, or for `data-viz-state` to leave `rendering` (`state.1`).
- `renderer.3` `render` throws only if `el` is not an `HTMLElement`. If the spec is not correct, `render` shows the
  error state (`state.3`). It also writes the error to `console.error` with the prefix `grafana-viz:`.
- `renderer.4` `update(spec)` draws a new viz spec into the same element.
- `renderer.5` `destroy()` removes the chart and its listeners. After `destroy`, a call of `update` or
  `setRefreshed` does nothing.

## The page

- `renderer.6` The Renderer works in an iframe with `sandbox="allow-scripts"` and no `allow-same-origin`, under the
  default content security policy of MCP Apps. The App adds nothing for it.
- `renderer.7` The Renderer makes no network request. It loads no script, font, map tile or file from the network.
- `renderer.8` If the browser blocks `localStorage`, the Renderer still works. A package that the Renderer
  takes from the App (`renderer.9`) can read `localStorage` when its module loads, before the code of the Renderer
  runs. `renderer.112` is the rule for that read.
- `renderer.9` The Renderer takes React, `@grafana/ui`, `@grafana/data` and `@emotion/*` from the App. The
  `peerDependencies` in the `package.json` of the Renderer list them. The Renderer bundle has no copy of them.
- `renderer.15` This is a rule for the App. Before the App calls `render`, it fills the icon cache with each icon
  of `icons.json` (`delivery.9`). Thus the `Icon` of `@grafana/ui` makes no network request (`renderer.7`). The
  Renderer cannot fill the icon cache, because the icon cache is in the copy of `@grafana/ui` of the App
  (`renderer.9`). The fill of the icon cache does not change the sandbox or the content security policy of
  `renderer.6`.
- `renderer.16` This is a rule for the App. The key of each icon cache entry is the URL that `Icon` of the
  `@grafana/ui` of the App requests for the icon. If a key is not correct, `Icon` does not find the entry and makes
  a request. The check of `delivery.7` finds this request.
- `renderer.112` This is a rule for the App. If a read of `window.localStorage` throws, the App defines a
  `localStorage` property on `window` before a package of `renderer.9` loads. The property is an object in memory
  that starts with no keys. It has `length` and the methods of the `Storage` interface of the browser, and a call
  of a method does not throw. A package can also read and write a key as a property of the object, for example
  `localStorage[key]`. A read of a key that the object does not have gives `undefined` as a property, and `null`
  from `getItem`. A write of a key does not throw, as a property or with `setItem`. The object can keep a written
  value in memory, or drop it. Thus a package that reads or writes `localStorage` does not stop the script of the
  App (`renderer.8`). The Renderer cannot define the property, because the packages of `renderer.9` load before
  the code of the Renderer runs. The property does not change the sandbox or the content security policy of
  `renderer.6`.

## The chart

- `renderer.10` The chart fills the width and the height of `el`. If the height of `el` is 0, the Renderer sets it
  to `defaultHeightPx`.
- `renderer.11` The Renderer uses the Grafana theme of `theme`.
- `renderer.120` The chart has no ad-hoc filter buttons. Its tooltip can show Ask in chat (`renderer.30`)
  and Grafana navigation links (`renderer.121`). Other links require a separate rule and hook.
- `renderer.13` The Renderer shows no panel editor.
- `renderer.88` If the viz spec has `panel.title`, the Renderer shows it above the chart, as the panel header of
  Grafana does. It shows the title as text, not as HTML. If the title is wider than `el`, the Renderer cuts it with
  `…` and shows the full title on hover. The title and the chart together fill the part of `el` below the toolbar
  (`renderer.79`, `renderer.10`). With no `panel.title`, the Renderer shows no title.
- `renderer.68` The Renderer applies each option of `panel.options` and `panel.fieldConfig` that
  `chart-options.json` lists (`delivery.16`), of each `tier`. A setting of a panel editor, for example an editor
  mode, does not turn off an `advanced` option.

## Add an annotation

The user can add an annotation to a chart with a time axis. The App saves it. The annotation query and the annotation
frames are in `2-viz-spec.md` (`spec.12`).

Shape: `onAnnotate`, `AnnotateRequest` and `setAnnotated` in `renderer-api.d.ts`.

### Open the form

- `renderer.49` The Renderer shows the Add annotation UI only if the App gives `onAnnotate` and the chart has a time
  axis. The Add annotation UI is the Add annotation button of the pinned tooltip (`renderer.66`), the Ctrl or Cmd
  gestures (`renderer.50`) and the form. Without `onAnnotate`, the Renderer shows no Add annotation UI. The App
  gives the same `onAnnotate` for each chart. It does not need to know which charts have a time axis.
- `renderer.66` A pinned tooltip has an Add annotation button, as the pinned tooltip of Grafana has. A click on the
  button closes the tooltip and opens the form at the time of the tooltip. Thus the user can see that the chart
  can add an annotation, and a user with no keyboard can add a point annotation. A range needs the drag of
  `renderer.50`.
- `renderer.50` The user also opens the form with Ctrl or Cmd held down: a click on the plot area opens it at the
  time of the click, and a drag across the plot area opens it for the time range of the drag. The form has a text
  field, a tags field, a Save button and a Cancel button.
- `renderer.51` A click or a drag with no Ctrl and no Cmd does not open the form. It keeps its other meaning, for
  example the pinned tooltip or a zoom. Thus a gesture has one meaning when the App gives both `onRefresh` and
  `onAnnotate`. Grafana uses the same keys (the `click` handler and `maybeZoomAction` in
  [TooltipPlugin2.tsx](https://github.com/grafana/grafana/blob/main/packages/grafana-ui/src/components/uPlot/plugins/TooltipPlugin2.tsx)).
- `renderer.52` The Renderer shows one form at most. If the form is open and not busy, a new Ctrl or Cmd click or
  drag, or a click on the Add annotation button, moves the form to the new point or range. The form keeps its
  text, its tags and its message. If the form is busy, these actions do not change the form.
- `renderer.53` The user closes the form with Cancel or the Escape key. The Renderer does not call `onAnnotate`. If
  the form is busy, Cancel and the Escape key do nothing. The busy state ends after `annotateTimeoutMs` at the
  latest (`renderer.56`).

### Save the form

- `renderer.54` When the user saves the form, the Renderer calls `onAnnotate` with a new `id`, the `time` of the
  point or the start of the range, the `timeEnd` of the end of a range, the `text` and the `tags`. `time` and
  `timeEnd` are epoch milliseconds. A point has no `timeEnd`. The Renderer removes the white space at the start
  and the end of `text` and of each tag, and it leaves out each tag that is then empty. The Renderer does not call
  `onAnnotate` if `text` is then empty. This contract gives no length limit for `text` and `tags`. If the App
  cannot save them, it answers with `setAnnotated(id, false, error)`.
- `renderer.55` After the call of `onAnnotate`, the form is busy and the user cannot save it again. The chart stays.
- `renderer.56` The busy state ends at the first of these events:
  - The App calls `setAnnotated(id, true)`. The Renderer closes the form and shows the annotation on the chart.
  - The App calls `setAnnotated(id, false, error)`. The form stays open with its text and its tags. The Renderer
    shows the `annotate-failed` message of `states.json`. With no `error`, it shows `annotate-failed-no-detail`.
  - `annotateTimeoutMs` passes with no result. The form stays open with its text and its tags. The Renderer shows
    `annotate-timeout`. The App can still save the annotation after this time (`renderer.58`), so the message
    tells the user that a second save can make a second annotation.
- `renderer.57` Only the result of the last `onAnnotate` call changes the form. A call of `setAnnotated` with an
  `id` that is not the `id` of the last `AnnotateRequest` does not change the form, its busy state or its message.
  A call before the first `onAnnotate` and a second call for the same `AnnotateRequest` do nothing.
- `renderer.58` A late result is a result that comes after `annotateTimeoutMs`, or a result of an
  `AnnotateRequest` that is not the last one. The Renderer handles a late result in one of these ways:
  - A late `setAnnotated(id, true)` shows the annotation of that `AnnotateRequest` on the chart, with the `time`,
    the `timeEnd`, the `text` and the `tags` of the request. Thus the chart shows each annotation that the App
    saved, also if the user saved the form two times.
  - A late `setAnnotated(id, true)` closes the form only if all of these conditions are true: the `id` is the
    `id` of the last `AnnotateRequest`, the form is open, and its point or range, its text and its tags are those
    of the request. If the user changed the form or opened a new form after the timeout, the form stays open with
    its text and its tags, and the `annotate-timeout` message goes away. With no form open, the Renderer only
    shows the annotation.
  - A late `setAnnotated(id, false, error)` does nothing, because the user already saw `annotate-timeout`.
- `renderer.59` If `onAnnotate` throws, the Renderer writes the error to `console.error` with the prefix
  `grafana-viz:`. The busy state ends as with `setAnnotated(<id>, false, <error message>)`.
- `renderer.60` The Renderer shows the `annotate-failed`, `annotate-failed-no-detail` and `annotate-timeout`
  messages in the form. A message goes away when the form closes, and when the user saves the form again.

### Update and destroy

- `renderer.61` `update` does not close the form. The form keeps its point or range, its text, its tags, its busy
  state and its message. A later `setAnnotated` applies as before the `update`. If the point or the range of the
  form is not in the time range of the new chart, the form stays open at the nearest edge of the plot area, and a
  save still gives the `time` and the `timeEnd` of the form. If the chart of the new viz spec has no time axis,
  the Renderer closes the form.
- `renderer.67` The busy state of the form and the busy state of a refresh (`refresh.4`) are independent. While
  the chart is busy with a refresh, the user can open, move, save and close the form. While the form is busy,
  Refresh, the time picker, zoom and pan work as before.
- `renderer.62` After `destroy`, a call of `setAnnotated` does nothing.

### The saved annotations

- `renderer.63` The saved annotations are the annotations of the `setAnnotated(<id>, true)` calls of a handle. The
  Renderer keeps them until `destroy`. At each `update`, it draws them with the annotations of `data.annotations`.
  Thus a refresh or a new time range does not remove a saved annotation from the chart. The Renderer keeps them in
  memory only, not in `localStorage` (`renderer.8`). A new `render` starts with no saved annotations.
- `renderer.64` This is a rule for the App. The App does not add a saved annotation to `data.annotations`, because
  `data` is a copy of the tool result (`spec.4`). The Renderer already draws it (`renderer.63`).
- `renderer.65` This is a rule for the App. The App gives `onAnnotate` only if it can save an annotation. If it has
  no way to save, it does not give `onAnnotate`, and `renderer.49` applies. How the App saves is not in this
  contract.

## The legend

The user can hide, show and color the items of the legend, as in a Grafana panel. The panel decides what each
action does on its chart. These rules give only what the App and the user see after an `update`.

- `renderer.34` A legend action changes the legend overrides: the `fieldConfig` overrides that the user makes with
  the legend. The Renderer draws with them. A legend action does not change the viz spec of the App. The state and
  the notices do not change, so the Renderer does not call `onState` (`state.12`).
- `renderer.35` The Renderer keeps the legend overrides until `destroy`. At each `update`, it draws the new viz
  spec with the legend overrides. A legend override wins over an override of the viz spec. Thus the legend
  overrides stay after each `update`, for example after a refresh (`refresh.12`), a new theme (`spec.5`) or a new
  time zone (`spec.6`).
- `renderer.69` The overrides of the viz spec can come from the model (`tool.41`). The Renderer applies the legend
  overrides after them. A legend override wins for each property of each field, as a later override does in
  Grafana. Thus a legend override replaces only the property that it sets. The other properties that an override
  of the viz spec gives to the field stay. For example, an override of the viz spec gives a series a color and a
  line style, and the user picks another color in the legend. The series then has the color of the user and the
  line style of the viz spec. After the user shows a series with the legend, the Renderer draws it, also when an
  override of the viz spec hides it.
- `renderer.70` If an option of `panel.options` hides the legend, the Renderer shows no legend, and the user cannot
  make a legend override. The model chose this, and a Grafana panel with no legend does the same. The legend
  overrides that the Renderer keeps still apply (`renderer.35`).
- `renderer.36` A legend override finds an item by the name that the legend shows for it. For example, for a chart
  whose items are fields, the name is the display name that `getFieldDisplayName` of `@grafana/data` gives. If an
  item gets a new name in the new data, the legend overrides take it as a new item. For example, a refresh that
  adds a label to each series can change each display name, as in Grafana. The Renderer keeps the change for a
  name that is not in the new data. If that item comes back in a later `update`, the change applies to it again.
  Thus the chart can be empty, as in a Grafana panel. For example, the user shows only A, and a refresh gives no
  A. Then the chart shows no series until A comes back or the user changes the legend.
- `renderer.37` Only the Renderer has the legend overrides. It does not give them to the App, so the model does
  not get them. They are not in the tool arguments, so a refresh does not send them to the Source (`refresh.9`).
  The Renderer keeps them in memory only, not in `localStorage` (`renderer.8`). A new `render` starts with no
  legend overrides.

## Zoom and pan

A zoom is a drag across the plot area that selects a part of the time range. A zoom out shows a wider time
range. A pan is a drag that moves the time range. Reset is an optional control (`renderer.71`). It goes back to
the reset range of `renderer.76`.

- `renderer.71` The Renderer has three optional controls. Each one has a fixed name:
  - `reset-with-refresh`: Reset with `onRefresh`.
  - `reset-without-refresh`: Reset with no `onRefresh`.
  - `picker-zoom-out`: the Zoom out button of the time picker.

  Reset with `onRefresh` and Reset with no `onRefresh` are two separate optional controls. The Renderer can
  offer or omit each optional control. The Renderer exports `optionalControls`: the names of the optional
  controls that it offers. A rule about an optional control applies only to a Renderer that offers that control.
  Zoom, the zoom out of a double click on the plot area, and pan are not optional.
- `renderer.72` The element of each optional control has the attribute `data-viz-control`. The value is the name
  of the control (`renderer.71`). No other element has this attribute. Thus a test finds an optional control
  without its text or its place.
- `renderer.73` Without `onRefresh`, the chart shows only the data of the viz spec, and the Renderer does not
  query again. Zoom, zoom out and pan work in the Renderer only, on that data. They stay inside `data.range`. If
  the Renderer offers Reset with no `onRefresh` (`renderer.71`), Reset also works in the Renderer only, and it
  shows all of `data.range`.
- `renderer.74` With `onRefresh`, each zoom, zoom out and pan calls `onRefresh` one time with the cause
  `timeRange` and the `from` and `to` of the new time range. If the Renderer offers Reset with `onRefresh`
  (`renderer.71`), each Reset does the same. Thus each of them changes the time range as a pick of the time
  picker does (`refresh.3`). After the call, the chart is busy, as for each refresh (`refresh.4`, `refresh.5`).
  For zoom, zoom out and pan, `from` and `to` are epoch milliseconds as decimal strings, for example
  `"1790352577294"`.
- `renderer.75` A double click on the plot area does one zoom out. If the Renderer offers the Zoom out button of
  the time picker (`renderer.71`), a click on that button also does one zoom out. A zoom out keeps the center of
  the time range and makes it wider, as Grafana does. Without `onRefresh`, it stays inside `data.range`
  (`renderer.73`).
- `renderer.76` This is a rule for a Renderer that offers Reset with `onRefresh` (`renderer.71`). The Renderer
  keeps a reset range. At `render`, the reset range is the `timeRange` of the viz spec (`spec.17`). If the viz
  spec has no `timeRange`, the reset range is its `data.range`. Each pick of the time picker sets the reset range
  to the pick. A zoom, a zoom out, a pan, a Reset and a call of `update` do not change it. For example, after a
  pick A, a zoom, a pick B and a zoom, the reset range is B. Reset calls `onRefresh` with the `from` and `to` of
  the reset range. A relative range stays relative. Thus later refreshes move with the clock (`refresh.3`). The
  Renderer sends an integer as its decimal string, as the Source does (`tool.6`). For example, `1790352577294`
  becomes `"1790352577294"`.
- `renderer.77` This is a rule for a Renderer that offers Reset with `onRefresh` (`renderer.71`). Reset does
  nothing while the chart shows the reset range. The chart shows the reset range after `render`. It also shows it
  after an `update` that ends the busy state of a pick of the time picker or of a Reset (`refresh.5`), or that
  comes after the timeout of that pick or Reset (`refresh.15`). The chart stops showing the reset range when a
  zoom, a zoom out or a pan calls `onRefresh`. This is also true if that refresh fails, because the App keeps the
  new range (`refresh.9`). A pick or a Reset whose refresh fails or times out does not show the reset range. Thus
  the user can try Reset again.
- `renderer.46` A pan calls `onRefresh` only at the end of the drag. It does not call `onRefresh` while the drag
  continues, because data source requests can be slow or expensive.
- `renderer.78` While the chart is busy, zoom, zoom out and pan do nothing. If the Renderer offers Reset with
  `onRefresh` (`renderer.71`), Reset also does nothing.

## The Ask in chat link

The App sends the message to the conversation. `4-states-and-notices.md` gives its rules, from `state.20`.

- `renderer.30` With `onMessage`, the Renderer adds one data link, Ask in chat, to each field for which the tooltip
  of the panel shows data links. In a tooltip with more than one series, the tooltip of Grafana shows the links of
  one series only. The Ask in chat link follows it, so it does not show on each row. The link shows as Grafana
  shows data links, for example in a pinned tooltip. It does not navigate, and it does not use `oneClick`. Thus a
  click on the chart still pins the tooltip. A panel type whose tooltip shows no data links gets no link. Without
  `onMessage`, the chart has no Ask in chat link.
- `renderer.31` A click on the link calls `onMessage` with a `MessageRequest`. `target` is `point`. `series` is the
  field of the link: its display name as the tooltip shows it, its labels, and the `refId` of its frame, if the
  frame has one. `point` is the point of that field at the x of the tooltip.
- `renderer.32` `x` and `y` of the point are the text that the tooltip shows. They use the unit and the decimals of
  the field and the `timeZone` of the viz spec (`spec.6`). `xRaw` and `yRaw` are the same values as numbers. A
  value that is not a number has none. `xType` is `time` if the x field is a time field, `number` if it is a number
  field, and `string` for each other type, for example a category. With `time`, `xIso` is x in ISO 8601 in UTC, in
  the form `YYYY-MM-DDTHH:mm:ss.sssZ`. With `number` and `string`, the point has no `xIso`.
- `renderer.33` If `onMessage` throws, the Renderer writes the error to `console.error` with the prefix
  `grafana-viz:`, as for `onState` (`state.13`). The chart and the tooltip do not change.

## The toolbar

The toolbar is a row of controls above the chart. The Renderer puts the time controls in it (`refresh.1`). The App
can put its own controls in it, for example a chart picker, with `toolbarStart`, and after the time controls with
`toolbarEnd`. Thus the controls of the App and the time controls of the Renderer are on one row.

- `renderer.79` The toolbar is a row above the title of `renderer.88` and above the chart. The toolbar, the title and
  the chart together fill `el` (`renderer.10`). The time controls are the controls that the Renderer shows in the
  toolbar only with `onRefresh`: the time picker and Refresh (`refresh.1`), and Reset with `onRefresh` if the
  Renderer offers it (`renderer.71`). No other control of the Renderer is in the toolbar. For example, Reset with no
  `onRefresh` is not in the toolbar. The Renderer shows the toolbar when the App gives `onRefresh`, or gives a
  `toolbarStart` element that has a child node (`renderer.82`), or a `toolbarEnd` element that has a child node
  (`renderer.114`). Otherwise, it shows no toolbar.
- `renderer.80` When the Renderer shows the toolbar (`renderer.79`), it shows it in each state: `rendering`, `ready`,
  `no-data` and `error`. The element of `toolbarStart` shows in each state. With `onRefresh`, Refresh shows in each
  state. The time picker shows only when the Renderer can read the time range of the viz spec. Thus it does not
  show with `invalid-spec` and `unsupported-spec-version`. It shows with each other error. A toolbar with
  `onRefresh` always has Refresh, so it is never empty. Thus the user can use the controls of the App after a chart fails, for example to pick another
  chart.
- `renderer.81` The element of `toolbarStart` is at the start of the toolbar. The time controls are at the end, or
  before the element of `toolbarEnd` if the App gives one (`renderer.113`). The toolbar is one row. If the row is too narrow, the element gets less width first, and the time controls keep their
  width. The toolbar cuts the part of the element that does not fit.
- `renderer.89` This is a rule for the App. The App makes its controls fit the width that the element gets
  (`renderer.81`), so that the toolbar does not cut them.
- `renderer.82` With no `onRefresh`, the Renderer shows no toolbar when the element has no child nodes. Each child
  node counts, also a text node of white space or a comment. Thus the App removes each child node to empty the
  element. When the App adds the first child node or removes the last one, the toolbar shows or goes, with no call
  of `update`. Thus the App can give the element at each `render`, also when it has no controls to show yet.
- `renderer.83` The toolbar is as high as its content. When the height of the toolbar changes, for example because
  the App changed the children of the element, the chart gets the new remaining height with no call of `update`.
- `renderer.84` The Renderer puts the element into the toolbar. If the element is in the document, the Renderer
  moves it. The Renderer does not change the attributes or the children of the element. The App can change the
  children at any time, with no call of `update`. The element stays in the toolbar after each `update`, until
  `destroy` (`renderer.86`).
- `renderer.85` A `toolbarStart` that is `undefined` or `null` is the same as no `toolbarStart`, and the Renderer
  writes no error. Thus the App can give a ref that is not set yet. If the App gives a `toolbarStart` that is not an
  `HTMLElement`, or that is `el` or contains `el`, the Renderer does not use it. It writes the error to
  `console.error` with the prefix `grafana-viz:`. `render` does not throw for it (`renderer.3`).
- `renderer.86` `destroy` takes the element out of the toolbar of the handle, if the element is still in it. If the
  element is in the toolbar of another handle (`renderer.87`), `destroy` does not move it. `destroy` does not change
  the element. The App can use the element again.
- `renderer.87` This is a rule for the App. The App gives an element to one handle at a time. To give it to another
  handle, the App first destroys the handle that has it. If two handles have the element, the handle that put it
  into its toolbar last shows it (`renderer.84`), and the other handle shows its toolbar without it.
- `renderer.113` The App can give a second element, `toolbarEnd`. The element of `toolbarEnd` is at the end of the
  toolbar, after each time control, also after Reset. With no `onRefresh`, it is at the end of the toolbar. If the
  row is too narrow, the element of `toolbarStart` gets less width first, then the element of `toolbarEnd`. The time
  controls keep their width (`renderer.81`). The toolbar cuts the part of each element that does not fit. Thus with
  `onRefresh`, the time controls show in full also when the element of `toolbarEnd` is wider than `el`.
- `renderer.114` `renderer.80`, `renderer.82` to `renderer.87` and `renderer.89` apply to the element of `toolbarEnd`
  as they apply to the element of `toolbarStart`. The Renderer shows the toolbar also when the App gives a
  `toolbarEnd` element that has a child node. With no `onRefresh`, the Renderer shows no toolbar when neither element
  has a child node.
- `renderer.115` If the App gives the same element as `toolbarStart` and `toolbarEnd`, or one of the two elements
  contains the other, the Renderer uses the element of `toolbarStart` only. It does not use the element of
  `toolbarEnd`, so it does not change the children of the element of `toolbarStart` (`renderer.84`). It writes the error to `console.error` with the prefix `grafana-viz:`. `render` does not
  throw for it (`renderer.3`).

## The image

The App can get a PNG image of the chart from the Renderer, for example to download it or to send it to the
conversation. `4-states-and-notices.md` gives the rules for the App, from `state.28`.

Shape: `toImage` and `ChartImage` in `renderer-api.d.ts`.

- `renderer.90` `toImage()` of the handle returns a promise of the image. `data` is a PNG as base64, with no data
  URL prefix. `width` and `height` are the size of the PNG in pixels. Only the Renderer can make the image, because
  only the Renderer has the legend overrides and the zoom of the user (`renderer.37`, `renderer.73`). How the
  Renderer makes the PNG is not in this contract.
- `renderer.91` The image shows what the user sees: the title (`renderer.88`), the chart with its zoom, its legend
  overrides and its saved annotations (`renderer.63`), the legend, and the notices (`state.7`). After a refresh
  that fails, it also shows the `refresh-failed`, `refresh-failed-no-detail` or `refresh-timeout` message that
  the chart shows (`refresh.5`). An image with no notice or no such message would say more than the chart does.
  The image does not show the toolbar (`renderer.79`), a tooltip, the Add annotation form (`renderer.50`) or the
  busy state of a refresh (`refresh.4`).
- `renderer.92` The image has the theme of the viz spec (`renderer.11`). Its background is not transparent.
- `renderer.93` The size of the image is the size on screen of the title and the chart in CSS pixels, times
  `imageScale`. The title and the chart are the part of `el` below the toolbar (`renderer.88`). If a side is then
  longer than `maxImageSidePx`, the Renderer uses the largest scale that fits. The size does not use the pixel
  ratio of the device. Thus a test gets the same size on each machine.
- `renderer.94` `toImage` works only in the state `ready`. In the states `rendering`, `no-data` and `error`, and
  after `destroy`, the promise rejects. If `update` or `destroy` comes before the promise settles, the promise
  rejects. Thus the image shows the viz spec that the App gave last, and the promise always settles. `toImage`
  does not throw.
- `renderer.95` `toImage` does not change the chart on screen. It makes no network request (`renderer.7`), and it
  works in the sandbox of `renderer.6`.

## The chart report

The chart report is a text of the chart on screen, for the model. The App gets it from the Renderer.
`4-states-and-notices.md` gives the rule for the App (`state.53`).

Shape: `toReport` in `renderer-api.d.ts`.

- `renderer.102` `toReport()` of the handle returns a promise of the chart report. The chart report is one string.
  Its lines are joined with a line break, and it has no line break at the end. Only the Renderer can make it,
  because only the Renderer has the options after the defaults, the axes, the legend overrides and the zoom of
  the user (`renderer.37`, `renderer.73`). The chart report tells what the chart shows at the time of the call.
- `renderer.103` The chart report has these lines, in this order, and no other line:
  1. The options line (`renderer.104`).
  2. One axis line for each axis of the chart (`renderer.105`).
  3. The series lines (`renderer.106`).
  4. The legend line and the plot line (`renderer.107`).
  5. The pixels line, if the Renderer gives it (`renderer.108`).
- `renderer.104` The options line is `Options: <options>`. `<options>` is one JSON object with no white space. It
  has the keys `options` and `fieldConfig`, and each one is an object. A key of that object is the path of a chart
  option of the chart, as the list of the same name in `chart-options.json` gives it (`delivery.16`). Its value
  is the value that the Renderer draws the chart with: the value of `panel.options` or of
  `panel.fieldConfig.defaults`, after the defaults of the panel. The object leaves out each option whose value is
  equal to the `default` of the option in `chart-options.json`. It has an option with no `default` only if the
  viz spec sets it. The keys are in the order of the list. For example:
  `Options: {"options":{"legend.placement":"right"},"fieldConfig":{"unit":"reqps"}}`. The overrides of the viz
  spec and the legend overrides are not in this line. The series lines show their effect.
- `renderer.105` An axis line has one of these forms:
  - `Axis <axis>: time, <from> to <to>` for a time axis. `<from>` and `<to>` are the first and the last time that
    the axis shows, in ISO 8601 in UTC, in the form `YYYY-MM-DDTHH:mm:ss.sssZ`.
  - `Axis <axis>: category, <count> categories` for an axis of categories. `<count>` is the number of categories
    that the axis shows.
  - `Axis <axis>: <scale>, <low> to <high>, unit <unit>` for each other axis. `<scale>` is `log` for a
    logarithmic axis, and `linear` for each other axis. `<low>` and `<high>` are the lowest and the highest
    value that the axis shows, in the form of the numbers of `tool.56`. `<unit>` is the unit of the values of
    the axis, as `fieldConfig` gives it, for example `"reqps"`. With no unit, it is `null`, with no quotes.

  `<axis>` is `x` or `y`. The lines of the x axes come first. A chart with two y axes has two lines with `y`, in
  the order of the first item of the series lines that uses each axis. A chart with no axis, for example a pie
  chart or a gauge chart, has no axis line. After a zoom or a pan with no `onRefresh`, the line of the time axis
  has the range that the chart shows, which is a part of `data.range` (`renderer.73`). Thus the chart report has
  the zoom of the user.
- `renderer.106` The series lines are one count line, and then one line for each item. An item is an item of the
  legend (`renderer.36`), for example a field of a time series chart or a slice of a pie chart. A chart that
  shows no legend has the items that its legend would show (`renderer.70`). The items that are fields are in
  the order of the frames and of the fields in each frame, as in `state.19`.
  - The count line is `Series: <shown> shown, <hidden> hidden`. It counts each item, also an item that has no
    line.
  - The line of an item is `<visible> <color> <points> points: <name>`. For example:
    `shown #F2495C 15 points: "/api/health"`. The name comes last, so that it cannot change how the model reads
    the other parts.
  - `<visible>` is `hidden` if the chart does not draw the item, because a legend override or an override of the
    viz spec hides it (`renderer.69`). Otherwise it is `shown`.
  - `<color>` is the color that the chart draws the item with, in the form `#RRGGBB` with capital letters and
    with no opacity. For a hidden item, it is the color that the chart would draw it with. Thus it is the color
    of a legend override, if the item has one. For an item that the chart draws with more than one color, for
    example with thresholds, it is `mixed`.
  - `<points>` is the number of values of the item that are not `null`. For an item that is a field, it counts
    as `<points>` of `tool.55` does. It counts each value of the viz spec, also a value outside a zoom.
  - `<name>` is the name that the legend shows for the item (`renderer.36`).
  - Only the first `maxReportSeries` items have a line. If the chart has more items, one more line follows: `…`,
    a space, the number of the items with no line and ` more not shown`, as in `tool.58`.
- `renderer.107` The legend line is `Legend: shown` if the chart shows a legend. Otherwise it is
  `Legend: not shown`. The plot line is `Plot: <width>x<height>`. `<width>` and `<height>` are the size of the
  plot area in CSS pixels, each one rounded to a whole number. The plot area is the part of the chart where the
  Renderer draws the data. For a chart with axes, it is the part between the axes. It does not have the title,
  the axis labels or the legend.
- `renderer.108` The Renderer can add the pixels line as the last line. It answers two questions of the model:
  is the chart blank, and did the last `update` change the picture. The line is `Pixels: <percent>% not
  background`. The background is the picture that the plot area has when the chart draws no item: the
  background color of the chart and, for example, the grid lines. `<percent>` is a whole number from 0 to 100:
  the part of the pixels of the plot area whose color is not the color of the background at the same place. The
  Renderer rounds it up to the next whole number. Thus `<percent>` is 0 only if no pixel is different, and one
  thin line does not give 0. A chart whose items are all hidden gives 0. After one or more calls of `update`, the line ends with `, changed`
  if the picture of the plot area is not the picture before the last `update`, and with `, not changed` if it
  is. How the Renderer reads the pixels is not in this contract, as in `renderer.90`. A Renderer that cannot
  read the pixels gives no pixels line, and the promise does not reject for this reason. For example, a Renderer
  that draws SVG has no canvas. The Renderer loads no map tile from the network (`renderer.7`), so its canvas
  has no picture of another origin. A browser refuses the read of a canvas that has such a picture. A Renderer
  that draws one gives no pixels line.
- `renderer.109` `<name>` and `<unit>` can come from the data source, and the model reads them as text. So the
  Renderer does the four steps of `state.23` on each of them, with `maxMessageValueChars`, as the Source does
  for a data line (`tool.57`). The Renderer also does step 1 of `state.23` on the text of `<options>`, as
  `JSON.stringify` gives it. Thus the chart report has no character that does not show. These steps lower the
  risk that a value reads as an instruction. They do not remove it (`state.23`).
- `renderer.110` `toReport` works only in the state `ready`. The promise rejects in each case in which the
  promise of `toImage` rejects (`renderer.94`): in the states `rendering`, `no-data` and `error`, after
  `destroy`, and if `update` or `destroy` comes before the promise settles. `toReport` does not throw. The
  promise always settles. It does not wait for a frame of the browser, because a view that is hidden gets no
  frame, and the App sends the model context only after the promise settles (`state.53`). A Renderer that
  cannot read the pixels with no such wait gives no pixels line (`renderer.108`). `toReport` does
  not change the chart on screen. It makes no network request (`renderer.7`), and it works in the sandbox of
  `renderer.6`.

## The log

The Renderer can give its log to the App. The App keeps the log for the model and for the debug report.
`4-states-and-notices.md` gives the rules for the App, from `state.42`.

Shape: `onLog`, `logLevel` and `LogEntry` in `renderer-api.d.ts`.

- `renderer.96` `RenderOptions` has `onLog` and `logLevel`. `logLevel` is one of the four levels of `tool.61`.
  With no `logLevel`, or with a value that is not one of the four levels, it is `warn`.
- `renderer.97` The Renderer calls `onLog` with one `LogEntry` for each entry whose level is `logLevel` or
  higher (`tool.61`). A `LogEntry` has `time` in epoch milliseconds, `level`, `message`, and optional `fields`.
  The App writes the log entry from it (`state.43`). `render` and `update` can call `onLog` before they return.
- `renderer.98` With no `onLog`, the Renderer makes no entry. The Renderer does not make the text of an entry
  whose level is lower than `logLevel`. Thus a chart with no `debug` does not pay for the log. The Renderer does
  not read `localStorage` for the level (`renderer.8`).
- `renderer.99` Each error that the Renderer writes to `console.error` is also an entry with the level `error`.
  The rules for `console.error` do not change, for example `renderer.3`, `state.13` and `refresh.7`:
  `console.error` still gets the whole error. `tool.62` applies to the entry first. If other code made the
  error, for example a panel or a library that throws, the `message` of the entry has the name of the error and
  not its text, because that text can have a value of the data.
- `renderer.100` If `onLog` throws, the Renderer writes the error to `console.error` with the prefix
  `grafana-viz:`, as for `onState` (`state.13`). It makes no entry for this error. The chart, the state and the
  notices do not change.
- `renderer.101` `tool.62` applies to `message` and to each value of `fields`: they have no value of a field of
  the data, and no token, header or password. The Renderer does not do the steps of `state.23`, and it does not
  write logfmt. The App does both (`state.43`). The text of `message` and the keys of `fields` are not a part of
  this contract (`tool.61`).

## Cumulative heatmap buckets

- `renderer.116` For a heatmap panel, the Renderer checks each target with format `heatmap` separately.
  It converts a result when its series form one classic histogram: each series has one time field and one
  number field in a `timeseries-multi` frame. The number fields have the same labels except for `le`.
  The upper bounds in `le` are distinct, with at least one finite bound and a final `+Inf` bound.
  If a target does not match these conditions, the panel receives its original frames (`spec.11`).
- `renderer.117` The Renderer sorts the buckets by upper bound and aligns their samples by timestamp.
  The first row keeps its count. Each later row gets its count minus the count at the next lower bound.
  If either count needed for a cell is missing or not finite, the cell is null.
- `renderer.118` For converted buckets, the Renderer hides nonpositive values by default. An explicit lower
  filter of values in the chart options of the Renderer takes precedence (`version.13`). The y axis shows the
  upper bounds of the buckets, and the cells show the counts. An explicit y-axis unit in the chart options of
  the Renderer sets the unit of the y axis. `panel.fieldConfig.defaults.unit` is the unit of the cells
  (`tool.22`), and it does not set the y axis, as in the heatmap of Grafana (`spec.10`). With no explicit
  y-axis unit, the Renderer infers it from the converted targets. For each converted target, read the metric
  name from the first number field's `__name__` label. If absent, read the bucket metric name from the first
  line of that frame's `schema.meta.executedQueryString`. A metric ending in `_seconds_bucket` gives unit ID
  `s`. A metric ending in `_bytes_bucket` gives `bytes`. Infer a unit only if every converted target
  identifies one unambiguous unit and all agree.
- `renderer.119` For a heatmap panel, the Renderer also converts the result of a target with no format, when the
  result of each target with frames matches the conditions of `renderer.116`. This is the condition of the
  format `heatmap` of `tool.86`, so the Source then gives the format `heatmap` to each target, and the saved
  panel converts the same targets. When the result of one target is not one classic histogram, the Renderer
  converts no target with no format, and the panel receives their original frames (`spec.11`), as in Grafana.
  The Renderer does not convert the result of a target with a format that is not `heatmap`.

## Grafana navigation links

- `renderer.121` An App that can dispatch both destinations in its Grafana instance may supply `onNavigate`.
  Start with frame field links followed by panel defaults. Prepend each matching links override
  in application order, even when the supplied Grafana library would replace the list. Ignore `oneClick`. Use buttons without an href, including for modified clicks. Show
  supported links by title as text in the same tooltip and for the same series as in `renderer.30`. Clicking a
  link calls the hook once. Pinning the tooltip does not call it. Without the hook the Renderer hides these links.
  The iframe never follows the URL. Ask in chat depends only on `onMessage`.
- `renderer.122` A link with URL `/explore` gives `{ target: 'explore' }`. A dashboard URL has the form
  `/d/<uid>` or `/d/<uid>/<slug>`, optionally followed by a query of distinct `var-<name>=<value>` pairs joined by `&`.
  The uid, slug and names each contain one or more ASCII letters, digits, underscores or hyphens. Each value
  is a literal URL query value or a whole field reference of the form `${__data.fields["Service"]}`, where
  the quoted name is a JSON string. Also accept `${__data.fields.Service}` for a field and
  `${__field.labels.handler}` for a label of the clicked field. These dot forms take one name
  of ASCII letters, digits, underscores or hyphens. Use the exact label key and its raw string
  value. Hide the link if the label is missing. Parse references before decoding literal values. Decode literals once
  using URL query parameter rules. Exclude from navigation links with other templates, malformed escapes, fragments, an
  `internal` payload or any other URL form.
- `renderer.123` Resolve a field reference by exact field name in the frame of the clicked point. Read the
  raw value at its source row. Hide the link if the frame, row or field is ambiguous or missing, or if the
  value is not a string, finite number or boolean. Convert numbers and booleans to their JSON text.
  On update, discard old link actions and bind new points to the new frames. For a dashboard, pass
  `target: 'dashboard'`, the uid, the slug if present and the resolved values keyed by variable name without `var-`.
  The App supplies the hook only if its integration provides a trusted Grafana instance URL
  including any subpath and a way to dispatch with the user's permissions. Otherwise omit it.
  The browser link `grafanaUrl` alone does not establish the trusted instance root.
  Append the route to that subpath regardless of the iframe location.
  The App encodes each raw value as one query parameter value.
- `renderer.124` If `onNavigate` throws, the Renderer writes the error to `console.error` with the prefix
  `grafana-viz:` as for `onMessage` (`renderer.33`). The chart and the tooltip do not change.

## HTTPS frame links

- `renderer.126` With `onOpenLink`, the Renderer shows eligible links from the frame field's `config.links`
  in the pinned tooltip of `renderer.30`. It skips entries with an `internal` target. Read links before applying panel defaults
  or overrides. Never use HTTPS links supplied by the panel.
  Without `onOpenLink`, the Renderer shows no HTTPS frame links.
- `renderer.127` The Renderer shows the link title as text. Activating the link calls `onOpenLink(url)`
  once with the resolved URL. The App asks the host to open that URL with `ui/open-link`, as for its
  Open in Grafana link (`spec.7`). The Renderer does not navigate or open a window. It ignores `oneClick`
  so clicking a point can still pin the tooltip. Use a button without an href even for modified clicks.
  On update discard pinned actions. Resolve a new click against the updated range and frames together.

- `renderer.128` Accept only absolute HTTPS URLs with a literal host. Scan before URL decoding. Treat `${...}`, `[[...]]` and `$name`
  as variables, where a bare name starts with an ASCII letter or underscore and continues with
  ASCII letters, digits or underscores. Leave parameter names such as `$top` literal when the whole
  key is a bare name other than a Grafana `$__` name. Reject variables before the
  first query delimiter, in parameter names or in fragments. In query values replace only `${__from}`
  and `${__to}` (also `$__from`, `$__to`, `[[__from]]` and `[[__to]]`) from the current `data.range` and `${__value.raw}` from the selected source row.
  Keep paths literal so a selected value cannot change the route.
  Use the scalar types and conversion of `renderer.123`. Hide the link for missing, ambiguous or null
  inputs, unsupported variables or encoding errors. Apply `encodeURIComponent` to each replacement
  once without expanding its contents again. Check that the result parses without a base as HTTPS
  with the same host.
- `renderer.129` If `onOpenLink` throws, apply `renderer.124` to that hook.
- `renderer.130` The App supplies `onOpenLink` only when the host advertises `openLinks`.
  On denial, error response or rejection, show a visible failure message and keep the chart usable.
  Do not retry or open a window.
