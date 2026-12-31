# A composable visualization renderer

## Problem

How do we make it easy for agents to build high-quality, portable visualizations?
And how do we make it easy for teams to build new visualizations and extend existing
ones for reuse across Grafana?

An agent needs a clear specification of what it can draw. What belongs in that
specification depends on where the visualization will run.

Consider a time series panel on a dashboard and a view of service latency in App Observability.
Both use the Cartesian family. App Observability might also want to
draw custom marks where latency changed. If an agent is helping me edit the dashboard
panel, how does it know whether it can suggest those same marks?

We’d like to try a feature in one app before offering it everywhere. Today, even a
small change can mean copying the implementation we’d like to extend. Logs Table, for
example, [copies the default Table cell renderer](https://github.com/grafana/grafana/blob/d8c2b3cffa2/public/app/plugins/panel/logstable/cells/LogsTableCustomCellRenderer.tsx#L55)
to add log-specific actions.

How we package those visualizations is a separate question. Each consumer should
include only what it uses. When the panel and App Observability run in the same
Grafana frame, we’d like to load Cartesian once. An offline MCP App needs all the
code it uses up front, whether it draws one family or a dozen.

## Proposal

Let each consumer import the families and features it uses and pass them to
`createRenderer()`. That one choice tells the renderer what to draw, the editor
which options to suggest and, on request, an agent what it can change.

### What would a consumer write?

A **family** draws related visualizations. Cartesian, for example, draws lines and bars. A **feature**
adds optional behavior. No features are enabled by default.

A dashboard already has a time picker. An embedded visualization may need its own. Both
should be able to refresh data when someone zooms. Today, supplying `onRefresh`
also brings in the picker. Here’s how an embedded visualization could ask for both.

Create the renderer once. Each call to `render` draws one visualization and immediately
returns a **handle** for updating or removing it.

```ts
import { createRenderer, specVersion, type SpecOf } from '@grafana/viz-contract';
import { cartesian } from '@grafana/viz-contract/families';
import { timeRangeSelector } from '@grafana/viz-contract/features';

const renderer = createRenderer({
  families: [cartesian()],
  features: [timeRangeSelector()], // Omit this if the host has a picker.
});

const spec = {
  specVersion,
  type: 'cartesian',
  panelOptions: { seriesType: 'line' },
} satisfies SpecOf<typeof renderer>;

const handle = renderer.render(el, spec, data, { onRefresh });
```

The **spec** describes what to draw. **Data** holds the current query results. A refresh
callback can deliver new data without keeping a copy of the spec or undoing a user's edits.

```ts
handle.updateData(nextData);         // A query finishes.
handle.update(editedSpec, nextData); // The user changes the line to bars.
handle.updateData(latestData);       // The next refresh keeps the bars.
```

Call `handle.destroy()` when the visualization leaves the page.

These examples show the proposed API after migration. See the
[rollout plan](composable-renderer-rollout.md#which-imports-change) for the pilot imports.

TypeScript infers the options and methods from the choices passed to `createRenderer`.
Here it would reject a heatmap spec. Adding `heatmap()` would make that spec valid.
Adding `imageExport()` would give the handle a `toImage()` method.

### Prior art

This proposal stands on the shoulders of the [Grafana Panel API](https://grafana.com/developers/plugin-tools/tutorials/build-a-panel-plugin)
and [Grafana Scenes](https://grafana.com/developers/scenes/). The Panel API gives us a way to
build a visualization once and reuse it across dashboards. Scenes lets us compose panels,
queries and controls into an app.

For emerging products like Pages, we’d like to give authors much finer control over what
happens inside a visualization and a way to interact with it directly. A Page could add
custom marks to a time series, use its own time picker and ask the visualization which edits it
supports while the reader is zoomed in.

[ECharts core](https://echarts.apache.org/handbook/en/basics/import/) lets us register selected
visualization types and components and describe their options with `ComposeOption`. We want one choice to
drive both registration and types. [Prisma Client](https://www.prisma.io/docs/orm/v6/prisma-client/client-extensions)
lets us extend a client while sharing the underlying engine. We'd like the same independence
when adding features to a renderer.

## How do families and features relate?

The time range selector contributes a toolbar item. The family handles zoom. The host decides
how to fetch data. Removing the picker leaves zoom and refresh intact.

An **extension point** is a place where a feature can participate, such as building the toolbar
or preparing options. The **contribution** is what the feature supplies there. For
example, animations can supply different option processors for Cartesian and Relations.
Neither family needs to ask whether animations are enabled.

## Principles

**Extensibility should be resolved as early as possible, and its cost should be proportional
to the functionality a consumer selects.** Treat `createRenderer()` like a compiler. Decide
which contributions run for each family once, then reuse that [execution plan](composable-renderer-implementation.md#how-do-we-assemble-a-renderer)
on every refresh. Keep feature lookup out of loops over individual points.

**Prefer a feature over a new core export.** If the feature needs a new hook,
add the smallest reusable one. Applications should be able to write their own families and
features with the same helpers we use.

**Keep visualizations independent.** Each has its own state. The host controls layout and can
[link their interactions](composable-renderer-api.md#linking-visualizations). For example, a selection
in a table could filter the observations that feed a histogram.

## Which parts of the renderer should we share?

The panel and App Observability can each call `createRenderer()` with different
features. They should share the Cartesian implementation while keeping their own
configuration and instance state. Identical imports in separately built plugins don’t
guarantee reuse. [Test Grafana’s loader](composable-renderer-delivery.md#grafana)
by mounting both and counting how often Cartesian initializes.

An [offline MCP App](composable-renderer-delivery.md#mcp-grafana) can use the same
imports and have its bundler inline the selected modules. A consumer that draws only
Cartesian visualizations should never have to ship the Geo basemap.

## How can Assistant inspect a mounted visualization?

A user zooms in on a jump in latency and asks which edits the visualization supports. The panel can
load inspection tools on demand and check the current configuration without losing that zoom.

```ts
import { introspection, validation } from '@grafana/viz-contract/features';

const inspector = renderer.injectFeatures(introspection(), validation());
const view = inspector.attach(handle);
try {
  const available = await view.capabilities();
  const issues = await view.validate();
} finally {
  view.detach();
}
```

`injectFeatures` returns a new renderer. `attach` returns a read-only view of a visualization created
by the original renderer. Neither call redraws the visualization or runs a query.
[The panel controls access](composable-renderer-inspection.md#how-does-assistant-find-the-right-grafana-panel).

## What would we ratify?

Make `createRenderer()` the main entry point. Give every consumer the same way to
select families and features, pass data separately and update a visualization in place.
Each consumer decides how to bundle the result.

| Question | Evidence we need |
| --- | --- |
| Can we migrate gradually? | [Switch the playground](composable-renderer-rollout.md#make-the-playground-the-first-consumer) between v1 and v2 with the same data. Compare rendering, state, errors and refresh. |
| What does a feature cost? | [Measure the first extraction](composable-renderer-implementation.md#how-often-does-an-extension-point-run). Omitted features should add no per-point work. Hovering should leave the rendering options alone. |
| Can teams work independently? | Build an [SVG family and feature](composable-renderer-implementation.md#can-an-application-supply-its-own-family-and-feature) outside the package. Test features separately and together. |
| Can each host ship what it needs? | Verify one shared implementation across plugins and compare [two offline builds](composable-renderer-delivery.md#mcp-grafana) with different selections. |

We can [start with Cartesian and the time range selector](composable-renderer-rollout.md#refactor-behind-the-existing-entry-points)
while the renderer is still pre-1.0. Work with each consumer to
[retire the old API and standalone build](composable-renderer-rollout.md#retire-v1-before-10).
Saved visualizations keep their current `specVersion`.

## Further reading

<a id="appendix-a-api-and-lifecycle"></a>
<a id="appendix-b-feature-implementation"></a>
<a id="appendix-c-type-inference"></a>
<a id="appendix-d-schemas-and-agent-tools"></a>
<a id="appendix-e-delivery-and-compatibility"></a>

| If you want to… | Start here |
| --- | --- |
| Use the API | [Imports, updates, React, interactions and streaming](composable-renderer-api.md) |
| Implement a family or feature | [Extension points, execution plans and performance](composable-renderer-implementation.md) |
| Check what TypeScript can infer | [Types, schemas and the compiler example](composable-renderer-types.md) |
| Inspect a live visualization | [Attachment, validation and accessible descriptions](composable-renderer-inspection.md) |
| Migrate dataviz | [How to extract families and features while keeping standalone working](composable-renderer-rollout.md) |
| Verify a host integration | [Delivery, bundle sizes and compatibility](composable-renderer-delivery.md) |
