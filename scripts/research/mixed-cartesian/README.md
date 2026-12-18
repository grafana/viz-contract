# Mixed Cartesian discovery, refresh and save

Research for [viz-contract#208](https://github.com/grafana/viz-contract/issues/208). The first failure occurs in the renderer. A producer can discover and request field-level marks, units and axis placement, but the candlestick converter emits only the grouped price series.

## Price, volume and moving average

[spec.json](spec.json) uses one frame. The third timestamp breaks the regular cadence. The moving average starts on that third row, with two leading nulls preserving alignment. The volume bars use the right axis. Candles and the moving average share a price unit. The time value identifies an observation within this frame.

| Probe | Observed result |
| --- | --- |
| Discovery | Calling the Source's get_chart_options handler with type candlestick and advanced true returned the four required OHLC names, custom.seriesType including bar and line, and custom.axisPlacement including left and right. Discovery exposes the controls without explaining that the candle converter ignores marks on extra fields. |
| Conversion | Passed the frame and resolved field configurations to multiValueCartesianToEChartsOption. The result contained exactly one candlestick series. All five rows matched the original open, close, low and high values in ECharts order. The converter uses ISO timestamp categories, so row positions alone cannot represent elapsed time. Neither extra field had a rendered point to hover. |
| Refresh | Exercised createAppHostState.refreshViz with a mocked tool response changing the last moving average to 12.75. The host resent the original type and fieldConfig. Its updated snapshot matched the complete refreshed data, including all timestamps, OHLC fields and leading nulls. |
| Core dashboard save | Passed the same type and fieldConfig to coreSavePanel. It produced a core candlestick panel with the price unit default. Both byName matchers, unit overrides and axis placements survived. The dropped list contained fieldConfig.overrides[0].custom.seriesType and fieldConfig.overrides[1].custom.seriesType. A dashboard persists the query and panel configuration. Row identity after reopening also depends on the datasource returning those rows again. |

The renderer probe used [dataviz 7356e4d](https://github.com/grafana/dataviz/tree/7356e4d2e9069228a3c96ab4c5ef059e0cab9029). Discovery, host refresh and core-panel conversion used [mcp-grafana fecfc56](https://github.com/grafana/mcp-grafana/tree/fecfc56a8e3528c9d31e5ea35f51f30aea96154f). These probes exercised the handlers and converters. Native and embedded hover, pixel spacing, legend toggles and dashboard write/reopen against a live datasource remain unverified.

## Connected scatterplot

[connected-scatter.json](connected-scatter.json) gives the renderer follow-up a separate counterexample. Its path should visit a, b, c, d in observation order. Sorting by numeric X changes the path. Grouping by X merges b and d, which need distinct hover identities. The chart registry describes bubble as values over time. The scatter mark alone specifies neither a numeric X field nor a path through the observations. This case has no verified producer-to-dashboard mapping.

## Contract decision

Keep option ownership with the renderer under version.13. Adding chart names or a portable series structure would still leave the tested converter and core save mapping unable to carry the requested combination. In [dataviz#1038](https://github.com/grafana/dataviz/issues/1038), exercise grouped OHLC alongside ordinary field overrides and publish the combinations the renderer supports. Recheck the core panel's available mappings independently before promising dashboard parity.
