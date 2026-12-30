# Grafana visualization contract

A model in an MCP client asks Grafana for a chart. The `query_datasource` source of the `render_grafana_app` tool
in `grafana/mcp-grafana` runs the query. The App, an MCP Apps view, gets the result. The Renderer draws the chart.
The `save_chart` tool saves the chart to a Grafana dashboard.

This contract gives the shapes and the rules that pass between these parts. A part that follows the contract
works with the other parts. Its engineers do not have to ask the engineers of the other parts.

## Parts

```mermaid
flowchart TB
  subgraph Host["Host"]
    Model["Model"]
    subgraph App["App: ui://grafana/app.html"]
      Renderer["Renderer"]
    end
  end
  subgraph Server["mcp-grafana"]
    Source["Source: query_datasource, save_chart"]
  end
  Grafana["Grafana"]

  Model -- "1. render_grafana_app" --> Source
  Source -- "2. /api/ds/query" --> Grafana
  Source -- "3. tool result" --> App
  App -- "4. viz spec" --> Renderer
  Renderer -- "5. state, notices, onRefresh" --> App
  App -- "6. model context" --> Model
  App -- "7. render_grafana_app again" --> Source
  Model -- "8. save_chart" --> Source
  App -- "8. save_chart" --> Source
  Source -- "9. new panel" --> Grafana
```

| Interface | From | To | Files |
| --------- | ---- | -- | ----- |
| Tool arguments | Model | Source | [1-tool.md](1-tool.md), `schemas/query-datasource-args.schema.json` |
| Chart options | Renderer build, Model | Source | [1-tool.md](1-tool.md), [7-delivery.md](7-delivery.md), `schemas/chart-options.schema.json`, `schemas/chart-options-args.schema.json`, `schemas/field-config.schema.json` |
| Panel specs | Renderer build | Source | [7-delivery.md](7-delivery.md) |
| Chart image | Model | Source | [1-tool.md](1-tool.md), `schemas/chart-image-args.schema.json` |
| Tool result | Source | App | [1-tool.md](1-tool.md), `schemas/tool-result.schema.json` |
| Viz spec | App | Renderer | [2-viz-spec.md](2-viz-spec.md), `schemas/viz-spec.schema.json` |
| Renderer API | App | Renderer | [3-renderer.md](3-renderer.md), `renderer-api.d.ts` |
| States, notices and model context | Renderer, App | App, Model | [4-states-and-notices.md](4-states-and-notices.md) |
| Debug report | App | User | [4-states-and-notices.md](4-states-and-notices.md), `schemas/debug-report.schema.json` |
| Refresh | Renderer, App | App, Source | [5-refresh.md](5-refresh.md) |
| Save | Model, App | Source | [9-save.md](9-save.md), `schemas/save-chart-args.schema.json`, `schemas/save-chart-result.schema.json` |
| Core panel | Renderer build | Source, App | [9-save.md](9-save.md), [7-delivery.md](7-delivery.md), `registry/core-panels.json`, `schemas/chart-options.schema.json` |
| Saved panel JSON | Source | Grafana | [9-save.md](9-save.md), `schemas/saved-panel.schema.json` |

## Terms

| Term | Meaning |
| ---- | ------- |
| Host | The MCP client that shows the App, for example Claude web and Desktop, Cursor and ChatGPT |
| Source | The Go code in mcp-grafana that runs the query (`query_datasource` in `render_grafana_app`) and that saves a chart to a dashboard (`save_chart`) |
| App | The view in `ui://grafana/app.html` of mcp-grafana that gets the tool result and calls the Renderer |
| Renderer | The browser bundle that draws a viz spec |
| Viz spec | The JSON object that the App gives to the Renderer |
| Icon cache | The `react-inlinesvg` cache of the copy of `@grafana/ui` in the App. `Icon` reads an SVG from it, and makes no request for that SVG |
| Chart option | A panel option or a field option of a chart that the model can set (`tool.36`). `chart-options.json` of the Renderer lists the chart options of each chart (`delivery.16`) |
| Preset | A named group of option values of one chart. The model sets it with the `preset` argument (`tool.81`). `chart-options.json` of the Renderer lists the presets of each chart (`delivery.39`) |
| Panel spec | A JSON Schema of the panel object that a dashboard saves for one panel of `registry/panel-types.json`. `panel-specs.json` of the Renderer has the panel spec of each panel (`delivery.45`). Not a viz spec |
| Core panel | The core Grafana panel that draws the data of a chart in a Grafana that cannot draw the panel of the chart (`save.1`). A chart can have none |
| Dropped option | A chart option that the core panel does not have (`save.5`) |
| Standard field option | A field option that Grafana gives to each panel, for example `unit` or `color`. The core panel gets it at the same path (`save.10`) |
| Note | A text line that the Source gives to `render_grafana_app`, and that the model reads in the same turn (`tool.28`). Not a notice: the Renderer shows a notice in the chart (`state.7`) |
| Chart line | The text line that names the chart of a tool result, and that the model reads in the same turn (`tool.46`). Not a note: `maxAppNotes` does not count it |
| Data line | A text line with numbers of the data of a tool result: the count line, or the line of one number field. The Source gives the data lines only when the tool arguments have `dataLines` `true`, and the model reads them in the same turn (`tool.53`). Not a note: `maxAppNotes` does not count it |
| Chart report | The text that the Renderer gives of the chart on screen: the options, the axes, the series, the legend and the plot area (`renderer.102`). The App adds it to the model context (`state.53`). Not the data lines: the Source gives them with no draw |
| Log entry | One line of text in logfmt that says what a part did. It starts with the time, the level, the part and the message (`tool.61`). It has no value of a field of the data (`tool.62`) |
| Debug line | A log entry of the Source in the text of a tool result. The Source gives the debug lines only when the tool arguments have `debug` `true`, and the model reads them in the same turn (`tool.60`). Not a note: `maxAppNotes` does not count it |
| Debug report | The JSON file with the log entries of the App and of the Renderer, the tool arguments, the state and the viz spec. The App gives it to the user for a report of a problem, and not to the model (`state.47`, `state.52`) |
| Legend overrides | The `fieldConfig` overrides that the user makes with the legend: hide, show and color an item. Only the Renderer keeps them (`renderer.37`) |
| Time axis | An x axis that the panel draws from a field of type `time`. For example, a `timeseries` chart has a time axis. A `barchart` has one only if its categories are a `time` field. A `histogram` has none |
| Saved annotations | The annotations that the user adds from the chart and that the App saves. Only the Renderer keeps them (`renderer.63`) |
| Reset range | The time range that Reset asks for: the `timeRange` of the viz spec of `render`, or the last pick of the time picker (`renderer.76`). Reset is an optional control (`renderer.71`) |
| Toolbar | The row above the title and the chart. It has the element of `toolbarStart` at the start, then the time controls, then the element of `toolbarEnd` (`renderer.81`, `renderer.113`) |
| Time controls | The controls that the Renderer shows in the toolbar only with `onRefresh`: the time picker, Refresh, and Reset with `onRefresh` (`renderer.79`) |
| Target | The dashboard or the notebook that gets the panel of a save: one that exists, or a new one (`save.30`, `save.70`) |
| Notebook | A Grafana resource with text, code and panels. A save can add the chart to it as a new panel (`save.70`) |
| Save note | Markdown text of the model about the chart of a save. A save to a notebook writes it as a text cell above the saved panel (`save.81`). Not a note: a note is a text line of a tool result |
| Saved panel | The panel that a save adds to the dashboard or the notebook: the core panel of the chart with its data source, its queries, an ID and a place (`save.62`) |

The Renderer draws the panels of the package `@plugins/grafana-echarts`.

## How to read

1. Files 1 to 5 give the interfaces in build order. Files 6 to 8 apply to all of them. File 9 gives the save to
   a dashboard: the core panel of a chart, the time range of a saved panel, the `save_chart` tool, the saved panel,
   its place in the dashboard, and the save to a notebook.
2. Read the files of your part only:

   | Part | Files |
   | ---- | ----- |
   | Source | 1, 6, 8, 9, the schemas of the tool arguments, the tool result, the chart options and the save, and `registry/` |
   | App | 1 to 9, and the registries of states, notices and constants |
   | Renderer | 2 to 9, `renderer-api.d.ts`, and the registries of panel types, core panels, states, notices and constants |

3. The schemas give the shapes. The prose gives the behavior only, and does not repeat a schema.
   `schemas/bundled/` holds each schema as one file with no reference to another file. Consumers use the bundled
   files.
4. Each rule has a stable ID: a file prefix, a dot and a number, for example `refresh.3`. A test names the ID of
   the rule that it checks. An ID never gets a new meaning. The ID of a removed rule is not used again.
5. "Must" is a requirement. "Can" is a permission.
6. The prose names a fixed value by its constant, for example `maxResultBytes`. The value is in
   `registry/constants.json` and in the table below.

## Use the package

The npm package `@grafana/viz-contract` holds the bundled schemas, the registries, the fixtures and the types of
the Renderer API. Each package version is a contract version.

```sh
npm install --save-dev @grafana/viz-contract
```

```ts
import panelTypes from '@grafana/viz-contract/registry/panel-types.json' with { type: 'json' };
import vizSpecSchema from '@grafana/viz-contract/schemas/viz-spec.schema.json' with { type: 'json' };
import type { RenderOptions } from '@grafana/viz-contract/renderer-api';
```

`renderer-api` has types only. Import it with `import type`. The functions that it declares come from the Renderer.

A test that reads all fixtures finds the folder like this:

```ts
import { createRequire } from 'node:module';
import path from 'node:path';

const pkg = createRequire(import.meta.url).resolve('@grafana/viz-contract/package.json');
const fixturesDir = path.join(path.dirname(pkg), 'fixtures');
```

## Use the Go module

The Go module `github.com/grafana/viz-contract` holds the bundled schemas, the registries and the fixtures. It has
the same tags as the npm package. A function gives each folder as its own `fs.FS`: `Registry()` (`registry/`),
`Schemas()` (`schemas/bundled/`) and `Fixtures()` (`fixtures/`). A binary that calls only `Registry()` does not
carry the fixtures. A path does not start with the folder name. It is the path after the folder in the npm package.

```sh
go get github.com/grafana/viz-contract@latest
```

```go
import (
	"io/fs"

	vizcontract "github.com/grafana/viz-contract"
)

chartTypes, err := fs.ReadFile(vizcontract.Registry(), "chart-types.json")
vizSpec, err := fs.ReadFile(vizcontract.Schemas(), "viz-spec.schema.json")
args, err := fs.ReadFile(vizcontract.Fixtures(), "prometheus-line/args.json")
```

## Promises

The interfaces do not have the same promise of stability. [8-versioning.md](8-versioning.md) gives the three
promises and the promise of each interface.

The tool result, the result of `save_chart`, the viz spec and the Renderer API have the internal promise. They can
change in any minor version, with no deprecation period. If you build on them outside mcp-grafana and the
Renderer, pin a tagged version.

## Constants

<!-- constants:start. A script makes this table from registry/constants.json. Do not edit it. -->
| Name | Value | Unit | Changeable | Meaning |
| ---- | ----- | ---- | ---------- | ------- |
| `maxResultBytes` | 1048576 | bytes | yes | Largest structuredContent of the tool result |
| `refreshTimeoutMs` | 60000 | ms | no | Time before a refresh with no result fails |
| `annotateTimeoutMs` | 60000 | ms | no | Time before an annotation save with no result stops being busy |
| `defaultHeightPx` | 400 | px | no | Chart height when the element height is 0 |
| `defaultFrom` | now-1h | time | no | from when the tool arguments have none |
| `defaultTo` | now | time | no | to when the tool arguments have none |
| `defaultMaxDataPoints` | 1000 | points | no | maxDataPoints of a query that has none. intervalMs is the range divided by it |
| `boxplotFence` | 1.5 | IQR | no | Distance from each outer quartile to the outlier fence |
| `maxSeries` | 50 | series | yes | Most series that the Renderer draws |
| `maxBundleGzipBytes` | not set | bytes | yes | Largest gzip size of the Renderer bundle. Not set until the host size research is done |
| `maxAppNotes` | 5 | notes | yes | Most notes of the Source that render_grafana_app adds to its text line |
| `maxAppNoteChars` | 200 | characters | yes | Longest note in the text line of render_grafana_app |
| `maxDataLines` | 10 | lines | yes | Most field lines in the data lines of a tool result |
| `maxDataLineChars` | 300 | characters | yes | Longest field line in the data lines of a tool result |
| `maxDebugLines` | 20 | lines | yes | Most debug lines of a tool result |
| `maxDebugLineChars` | 300 | characters | yes | Longest debug line of a tool result |
| `maxLogEntries` | 200 | entries | yes | Most log entries that the App keeps |
| `maxLogEntryChars` | 500 | characters | yes | Longest log entry that the App keeps |
| `maxDebugContextChars` | 2000 | characters | yes | Most characters of the log entries in a model context |
| `maxTitleChars` | 100 | characters | yes | Longest title of the tool arguments |
| `maxMessageChars` | 1000 | characters | yes | Longest text of a message about a point that the App sends to the conversation |
| `maxMessageLabels` | 10 | labels | yes | Most labels of the series in a message, and of the field in a data line |
| `maxMessageValueChars` | 100 | characters | yes | Longest value or label key in a message or in a data line, for example a series name or a label value, and longest option path in a notice |
| `messageTimeoutMs` | 60000 | ms | yes | Time that the App waits for the answer of the Host to a message |
| `maxSaveMessageChars` | 4000 | characters | yes | Longest text of the message that sends a save to the conversation |
| `maxQueryMessageChars` | 4000 | characters | yes | Longest text of the message that asks about the queries of the chart |
| `saveTimeoutMs` | 60000 | ms | yes | Time that the App waits for the answer of the Host to a call of save_chart |
| `imageScale` | 2 | ratio | yes | Pixels of the image of the chart for each CSS pixel of the chart on screen |
| `maxImageSidePx` | 2000 | px | yes | Longest side of the image of the chart |
| `imageTimeoutMs` | 60000 | ms | yes | Time that the App waits for the answer of the Host to a download of the image of the chart |
| `maxImageNameChars` | 60 | characters | yes | Longest name of the file of the image of the chart, without .png |
| `chartImageLowWidthPx` | 448 | px | yes | Width of the image of get_chart_image with the detail low |
| `chartImageLowHeightPx` | 280 | px | yes | Height of the image of get_chart_image with the detail low |
| `chartImageHighWidthPx` | 672 | px | yes | Width of the image of get_chart_image with the detail high |
| `chartImageHighHeightPx` | 420 | px | yes | Height of the image of get_chart_image with the detail high |
| `chartImageTimeoutMs` | 30000 | ms | yes | Time that the Source waits for the draw of the image of get_chart_image |
| `maxReportSeries` | 10 | series | yes | Most items that have a line in the chart report |
| `maxNoticePaths` | 10 | paths | yes | Most option paths in the message of a notice |
| `deprecationDays` | 30 | days | yes | Shortest deprecation period of a change to a frozen interface |
| `specVersion` | 1 | version | no | The viz spec version that this contract gives |
| `coreVersion` | 12.3.0 | version | yes | The version of Grafana whose core panels the core panel map is written for. It is the pluginVersion of a core panel |
| `dashboardSchemaVersion` | 42 | schema version | yes | The schemaVersion of a new dashboard of the v1 schema. It is the dashboard schema version of Grafana of coreVersion |
| `savedPanelWidth` | 24 | columns | no | Width of a saved panel in a grid layout. It is the full width of the grid of a dashboard |
| `savedPanelHeight` | 8 | grid rows | yes | Height of a saved panel in a grid layout |
| `notebookVersion` | 13.3.0 | version | no | The oldest version of Grafana for a save to a notebook. From this version, a panel of a notebook can keep its own time range |
<!-- constants:end -->

## Not in this contract

1. Behavior inside one part that no rule of the contract gives.
2. Size changes and display modes between the App and the Host. The
   [MCP Apps specification](https://github.com/modelcontextprotocol/ext-apps) gives them.
3. Items that are not specified yet. [future.md](future.md) lists them in priority order.

## Changes

The [GitHub Releases](https://github.com/grafana/viz-contract/releases) list the versions. [CHANGELOG.md](CHANGELOG.md)
lists the versions before 1.2.0. [CONTRIBUTING.md](CONTRIBUTING.md) gives the steps to change the contract.
