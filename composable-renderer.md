# A composable visualization renderer

**Draft for discussion.** Should we try an opt-in renderer API in the playground, starting
with Cartesian charts and a time range selector? Existing imports, saved charts and the
[contract](README.md) would stay unchanged.

A dashboard already has a time picker. An embedded chart may need its own. Today, giving
the renderer a callback to refresh data on zoom also brings in the picker. We'd like each
app to choose those two behaviors independently.

## What would a consumer write?

A **family** draws related charts. Cartesian, for example, draws lines and bars. A **feature**
adds optional behavior. No features are enabled by default.
Create the renderer once. Each call to `render` draws one visualization and immediately
returns a **handle** for updating or removing it.

```ts
import { createRenderer, specVersion, type SpecOf } from '@grafana/viz-renderer/v2-unstable';
import { cartesian } from '@grafana/viz-renderer/v2-unstable/families';
import { timeRangeSelector } from '@grafana/viz-renderer/v2-unstable/features';

const renderer = createRenderer({
  families: [cartesian()],
  features: [timeRangeSelector()], // Omit this if the host has a picker.
});

const spec = {
  specVersion,
  type: 'cartesian',
  panelOptions: { seriesType: 'line' },
} satisfies SpecOf<typeof renderer>;

const chart = renderer.render(el, spec, data, { onRefresh });
```

The **spec** describes what to draw. **Data** holds the current query results. A refresh
callback can deliver new data without keeping a copy of the spec or undoing a user's edits.

```ts
chart.updateData(nextData);         // A query finishes.
chart.update(editedSpec, nextData); // The user changes the line to bars.
chart.updateData(latestData);       // The next refresh keeps the bars.
```

Call `chart.destroy()` when the chart leaves the page.

TypeScript infers the options and methods from the choices passed to `createRenderer`.
Here it would reject a heatmap spec. Adding `heatmap()` would make that spec valid.
Adding `imageExport()` would give the handle a `toImage()` method.

### Prior art

[ECharts core](https://echarts.apache.org/handbook/en/basics/import/) lets us register selected
charts and components and describe their options with `ComposeOption`. We want one choice to
drive both registration and types. [Prisma Client](https://www.prisma.io/docs/orm/v6/prisma-client/client-extensions)
lets us extend a client while sharing the underlying engine. We'd like the same independence
when adding features to a renderer.

## How do families and features relate?

The time range selector contributes a toolbar item. The family handles zoom. The host decides
how to fetch data. Removing the picker leaves zoom and refresh intact.

An **extension point** is a place where a feature can participate, such as building the toolbar
or preparing chart options. The **contribution** is what the feature supplies there. For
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

**Keep charts independent.** Each chart owns its state. The host lays charts out and can
[link their interactions](composable-renderer-api.md#linking-charts). For example, a selection
in a table could filter the observations that feed a histogram.

## Which parts of the renderer should we share?

Share the drawing code. A panel and an app plugin in one Grafana frame should load Cartesian
once, even if only the plugin uses custom marks. Identical imports in separate builds don't
guarantee that. We need to [test Grafana's loader](composable-renderer-delivery.md#grafana).

The consumer controls packaging. A browser can load a family on first use. An offline MCP App
needs to bundle all selected code up front. Both use the same imports.

## How can Assistant inspect an existing chart?

A user zooms in on a jump in latency and asks which edits the chart supports. The panel can
load inspection tools on demand and check the current configuration without losing that zoom.

```ts
import { introspection, validation } from '@grafana/viz-renderer/v2-unstable/features';

const inspector = renderer.injectFeatures(introspection(), validation());
const view = inspector.attach(chart);
try {
  const available = await view.capabilities();
  const issues = await view.validate();
} finally {
  view.detach();
}
```

`injectFeatures` returns a new renderer. `attach` returns a read-only view of a chart created
by the original renderer. Neither call redraws the chart or runs a query.
[The panel controls access](composable-renderer-inspection.md#how-does-assistant-find-the-right-grafana-panel).

## What would we ratify?

Start with the factory, separate spec and data, and opt-in features under `/v2-unstable`.
[Refactor dataviz in small PRs](composable-renderer-rollout.md#refactor-behind-the-existing-entry-points).
Test the packed `/standalone` file before moving any code. Keep v1 as the default while we
compare both APIs against the same reference build.

| Question | Evidence we need |
| --- | --- |
| Can we migrate gradually? | [Switch the playground](composable-renderer-rollout.md#make-the-playground-the-first-consumer) between v1 and v2 with the same data. Compare rendering, state, errors and refresh. |
| What does a feature cost? | [Measure the first extraction](composable-renderer-implementation.md#how-often-does-an-extension-point-run). Omitted features should add no per-point work. Hovering should leave the chart options alone. |
| Can teams work independently? | Build an [SVG family and feature](composable-renderer-implementation.md#can-an-application-supply-its-own-family-and-feature) outside the package. Test features separately and together. |
| Can each host ship what it needs? | Verify one shared implementation across plugins and compare [two offline builds](composable-renderer-delivery.md#mcp-grafana) with different selections. |

Start now while the package API is experimental. Every new v1 option adds another behavior
to preserve during migration. We can extract Cartesian in place and keep shipping v1 fixes.

**Defer** the choice of a shared loader, a stable third-party API, retirement of standalone
and a new visualization grammar. The experimental package path does not change `specVersion`
or require a major release of viz-contract.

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
| Inspect a live chart | [Attachment, validation and accessible descriptions](composable-renderer-inspection.md) |
| Migrate dataviz | [How to extract families and features while keeping standalone working](composable-renderer-rollout.md) |
| Verify a host integration | [Delivery, bundle sizes and compatibility](composable-renderer-delivery.md) |
