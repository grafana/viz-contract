# Who keeps a visualization control's selection?

Both showcase workflows can keep their controls in the App. On each pick or data refresh, the App compiles its current selections against the latest frames and calls `handle.update(spec)`. Neither workflow needs a parameter event. The showcase keeps picks keyed by the authored spec and supplies them to the compiler again when new frames arrive. A new spec or reload starts from defaults. [Showcase panels 37 and 38](https://github.com/grafana/grafana-viz-spec/blob/f36307e6/plugins/grafana-vizspec-panel/provisioning/dashboards/showcase.json#L2430) · [Panel state and compiler inputs](https://github.com/grafana/grafana-viz-spec/blob/f36307e6/plugins/grafana-vizspec-panel/src/components/VizSpecChart.tsx#L286-L346)

| Control | What to keep across refresh | What to rebuild |
| --- | --- | --- |
| Requests per service (38) | Selected form, look, stacking, point visibility and bar corners | Draw the selected form. Apply the line look only for line and the corner setting only for bar. |
| Service latency (37) | Top count, scale, SLO value and selected service identity | Rank fresh series by their new maxima, apply scale and threshold, then highlight the selected service if present. A series index can refer to a different service after refresh. |
| Renderer legend | The Renderer keeps visibility and color overrides on the live handle. | The App supplies fresh data. The Renderer reapplies matching overrides under `renderer.35`. The App has nothing to replay for this control. |

A showcase look can compile directly to panel settings. When using a Source preset, the App needs the chart and preset name to reproduce the look. The result contains resolved values and loses the name. Explicit options and field defaults take precedence over the preset. A refresh for another chart omits the old chart's preset. [Preset resolution](../1-tool.md) · [Refresh arguments](../5-refresh.md)

## Renderer experiment

Used dataViz Renderer commit `7356e4d2` with contract `69ae219` and the existing Jest/jsdom integration harness. The host probe inspected ECharts options after each update reached ready.

1. Draw the two-series `smoke-timeseries` fixture. Set field default `custom.lineInterpolation` to `smooth` and update. The first series had smoothing enabled. Switch the series type to bar and interpolation to linear, then update the same handle. The resulting series type was `bar`.
2. Select top one by maximum, log scale and an SLO of 80. On each pass start with both frames, raise the first sample of one service to 900, rank the frames and pass the winner to the Renderer with a log scale and visible threshold line. Repeat with the other service as winner. The drawn series changed from `api-0` to `api-1`. Both draws had a log value axis and a mark line at 80.
3. For the Renderer-owned comparison, run the legend integration suite. Isolate one route by clicking its legend label, click Refresh and update the same handle. The route stayed isolated. The refresh callback carried no legend override. The suite also covers a selected series disappearing and returning. [Legend integration tests](https://github.com/grafana/dataViz/blob/7356e4d2/plugins/packages/%40plugins/grafana-echarts/src/renderer/legend.integration.test.tsx)

The host probe exercised resolved settings and synthetic refresh data. Live Source preset lookup and the full showcase widget UI were outside the probe. The legend comparison exercised visibility, which differs from the showcase highlight.

A Renderer-owned preset picker that changes a later Source call or save would cross a different boundary. Only the Renderer would see the pick, while the App owns the arguments. A refresh request today carries a refresh cause or a time range. Keeping the picker in the App avoids that handoff for these workflows. The separate Renderer-picker proposal tracks that requirement. [Issue #183](https://github.com/grafana/viz-contract/issues/183)
