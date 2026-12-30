# 2. The viz spec

The App makes the viz spec from the tool result and the tool arguments, and gives it to the Renderer.

Shape: `schemas/viz-spec.schema.json`.

## What the App writes

- `spec.1` `specVersion` is the value of the constant `specVersion`.
- `spec.2` `panel.type`, `panel.options` and `panel.fieldConfig` are a copy of the `panel` of the tool result, or of
  the alternative that the user picked.
- `spec.3` `panel.datasource` has the `uid` `datasourceUid` of the tool arguments. `panel.targets` is a copy of the
  `queries` of the entry of the tool result for the chart that the user sees, the result or an alternative, when
  that entry has them (`tool.86`). Else it is a copy of the `queries` of the tool arguments.
- `spec.4` `data` is a copy of the `data` of the tool result, with no change.
- `spec.5` `theme` is the theme of the MCP Apps host context. When the Host changes the theme, the App calls
  `update` with a new viz spec that has the new `theme`.
- `spec.6` `timeZone` is the `timeZone` of the MCP Apps host context. If the host context has none, the App omits
  `timeZone`, and the Renderer uses the time zone of the browser. If `ui/notifications/host-context-changed` sends a
  new `timeZone`, the App calls `update` with a new viz spec that has the new `timeZone`.
- `spec.7` `grafanaUrl` is a copy of the `grafanaUrl` of the tool result. The Renderer does not open it. The App
  can show a link to it and open it with `ui/open-link`.
- `spec.8` `notices` holds the notices of the App, for example `chart-changed` (`refresh.10`). Each entry has a
  `code` and a `message` from `registry/notices.json`.
- `spec.15` `panel.title` is a copy of the `title` of the panel of the tool result, or of the alternative that the
  user picked. If that panel has no `title`, the viz spec has no `panel.title`.
- `spec.17` `timeRange` is a copy of the `from` and `to` of the tool arguments, with no change. A relative value,
  for example `now-6h`, stays relative. If the tool arguments have no `from` or no `to`, the App writes `defaultFrom`
  or `defaultTo`. A Renderer that offers Reset with `onRefresh` (`renderer.71`) uses the `timeRange` of the viz
  spec of `render` for Reset (`renderer.76`).
  `data.range` is the absolute form of the same range at the time of the query (`tool.14`).

## What the Renderer reads

- `spec.9` The Renderer ignores the fields that it does not know. Thus a new optional field does not break the
  Renderer.
- `spec.10` The Renderer draws the panel of `panel.type` with `panel.options` and `panel.fieldConfig`, as Grafana
  does with a panel JSON.
- `spec.11` The Renderer gives the frames of all entries of `data.results` to the panel, in the order of
  `panel.targets`. Each frame keeps its `refId`. For a matching heatmap target, the Renderer supplies the rows of
  `renderer.116` and `renderer.117` in place of its input frames.
- `spec.12` A frame with `schema.meta.dataTopic` `annotations` is an annotation, not a series. The Renderer gives it
  to the panel in `data.annotations`, as Grafana does.
- `spec.13` The frames follow the [dataplane contract](https://grafana.com/developers/dataplane/).
- `spec.14` With no `theme`, the Renderer uses the dark theme.

## Existing Grafana annotations

- `spec.21` Each entry of optional `data.annotations` contains the built-in annotation query of
  `tool.92` and one Grafana JSON frame. The frame name is the query name. Set
  `schema.meta.dataTopic` to `annotations`. Each row is one event. The named `time` field holds the
  start in epoch milliseconds. For a region, `timeEnd` holds the end in the same unit and `isRegion`
  is true. For a point, `isRegion` is false and `timeEnd` may be absent, null or equal to the start.
  From an API item, set `isRegion` when the end is present and differs from the start. Copy its
  `text`, `title`, `id` and string-array `tags` when present. Set `color` to the query's `iconColor`
  or `annotationQueryColor`. Keep the first row for each Grafana event ID within a query. Keep every
  row without an ID. As in other Grafana frames, each field has one column in `data.values`.
- `spec.22` Append these frames after the annotation frames from `data.results` in panel
  `data.annotations`. On a time series, draw a point at its start and a region from start to end.
  Hover shows the event text. This works without `onAnnotate`. At each `update`, replace the previous
  query frames, including when the new list is empty or absent. A saved annotation of this handle
  (`renderer.63`) draws only once when a query row has the same time, end, text and tags. Compare
  points by start alone for the time bounds and compare tags independent of order. Match rows to
  saves one to one, so distinct events with identical content keep their multiplicity.
- `spec.23` When matching a query row to a saved annotation, treat a missing `tags` field or a null
  value in its column as an empty list. This comparison does not change the frame.
