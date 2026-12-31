# A composable visualization renderer

**Draft for discussion.** This proposal changes no contract rule, registry, fixture or published API.
The examples describe a possible API. The numbered chapters still define conformance.

**Decision requested.** Can we agree on how consumers select families and features, and test that design
with Cartesian and the time range selector? We can make this decision before we decide whether to
publish a second version of the viz spec. See [the rollout plan](#how-do-we-rebuild-the-plane-in-flight)
for how we can try this in the playground while keeping existing consumers on v1.

## Which parts of the renderer should we share?

A dashboard panel and an App Observability plugin both draw a time series. The plugin also draws
change points on the series. We want to share the implementation of Cartesian in the same frame.
We want each consumer to decide independently whether it supports custom marks. Mounting the plugin
first should have no effect on what the dashboard accepts. We need to demonstrate this with
two independently built plugins in Grafana. A shared chunk in the playground only proves that
one bundler can see both consumers.

MCP Grafana has a separate packaging constraint. The App must work offline with all the JavaScript
and CSS it needs. Whether we select one family or all of them, the sandbox cannot fetch another
chunk. A web application may prefer to fetch a family on first use.

Another consumer may arrive after the chart has rendered. Assistant needs to understand what
the panel supports and diagnose bad input without making every panel load an inspector.

## Principles

**Extensibility should be resolved as early as possible, and its cost should be proportional
to the functionality a consumer selects.** Treat `createRenderer()` like a compiler. Decide
which contributions run for each family once. A data refresh should reuse that
[execution plan](#how-do-we-assemble-a-renderer).

**Prefer a feature over a new core export.** When we want to add a method to the renderer,
first ask whether a feature could contribute it. If the feature needs something core doesn't
expose yet, add the smallest reusable extension point that lets us build it. Reserve new core
exports for operations consumers need independently of any feature.

**Keep each chart independent.** Share code and immutable plans. Give each mount its own
state and lifetime. The host arranges the charts and chooses which interactions connect them.

## What would a consumer write?

```ts
import { createRenderer, specVersion, type SpecOf } from '@grafana/viz-renderer/v2-unstable';
import { cartesian, heatmap } from '@grafana/viz-renderer/v2-unstable/families';
import { imageExport } from '@grafana/viz-renderer/v2-unstable/features';

const renderer = createRenderer({
  families: [cartesian(), heatmap()],
  features: [imageExport()],
});

const spec = {
  specVersion,
  type: 'cartesian',
  panelOptions: { seriesType: 'line' },
} satisfies SpecOf<typeof renderer>;

const chart = renderer.render(el, spec, data, { onState });
chart.updateData(nextData);
// After the current draw reports ready:
const image = await chart.toImage();
chart.destroy();
```

Here `type` selects a family locally. The adapter still uses the registered panel ID and the current
spec version when it reads the existing [viz spec](2-viz-spec.md).

TypeScript can infer the options and methods from the selected imports. For example, the
handle above has `toImage()`, and the spec cannot select Geo.

### Prior art

[ECharts core](https://echarts.apache.org/handbook/en/basics/import/) lets us register just the
charts and components we use with `echarts.use()`. We can describe those choices again in
TypeScript with `ComposeOption`. We'd like to make the choice once, per renderer. In the example
above, adding `heatmap()` to `createRenderer` also makes heatmap options available in `SpecOf`.

[Prisma Client](https://www.prisma.io/docs/orm/v6/prisma-client/client-extensions) lets us call
`$extends()` to get a client with additional typed methods. The two clients share the underlying
engine and the original client's API stays the same. We'd like [`injectFeatures()`](#how-can-assistant-inspect-an-existing-chart)
to work the same way. Assistant could derive a renderer with inspection methods while the panel
keeps using its original renderer.

### Why pass the spec and data separately?

When a dashboard refreshes, the query results change and the chart definition usually stays
the same. When we change a line chart to a bar chart, we can reuse the results we already have.
In both cases, the caller should be able to pass the unchanged input back as is.

Pass the spec and data separately on the first render. After that, a query callback only needs
the handle and its new results. It never has to capture a copy of the spec that could go stale
while the author edits the chart.

```ts
const chart = renderer.render(el, spec, data, { onRefresh });
chart.updateData(nextData);           // Refresh the existing chart.
chart.update(editedSpec, nextData);   // Apply an edit and its data together.
chart.updateData(latestData);         // Keep the edited spec.
```

**`updateData` replaces the current data snapshot.** It uses the most recently supplied spec,
even if its chart code is still loading. It does not append rows or rerun a query. A streaming
host supplies the current window of data and discards responses for superseded queries. Keep
the handle, host callbacks and compatible interaction state. Apply the same state reporting,
refresh completion and stale-draw checks as a full update. Ignore calls after destruction.

React exposes the same distinction through `spec` and `data` props. Neither path requires callers
to merge frames into the spec. With a stable spec and new data, the React binding calls
`updateData`. With a changed spec, it calls `update` once with both current values.

This is a public API decision for the renderer package. The existing
[contract entry](renderer-api.d.ts) still accepts `render(el, spec, options)` and `update(spec)`.
Its adapter separates the [serialized envelope](2-viz-spec.md) into the inputs above, preserving
query identity, notices and host context. No producer needs to emit a new format. This change
alone requires neither a new `specVersion` nor a major release of viz-contract.

## How do families and features relate?

A family should be implementable without knowledge of the optional features that extend it.
A feature should be implementable without modifying the families it extends,
provided the necessary extension points already exist. A consumer should be able to write either
one with the same APIs we use, without changing the renderer package. Test this with an
[independently built SVG family](#can-an-application-supply-its-own-family-and-feature).

A **family** knows how to interpret its options and draw its data. An **extension point** is a
specific opportunity to participate in that work. A **contribution** is the implementation a
feature supplies for that opportunity. The **capabilities** of a renderer are the result of matching
its contributions to its families.

```mermaid
flowchart TD
  C[Consumer imports] --> R[createRenderer]
  R --> K[Core lifecycle]
  R --> F[Families]
  R --> X[Features]
  F --> A[Cartesian]
  F --> H[Heatmap]
  F --> G[Geo]
  F --> L[Relations]
  X --> M[Custom marks]
  X --> N[Animations]
  X --> T[Time range selector]
  X --> I[Image export]
```

Consider animations. A feature can supply the same option processor for Cartesian and Heatmap
and a different processor for Relations. When a consumer selects Cartesian and Geo, the renderer
matches only the Cartesian contribution. The same keys tell TypeScript which branch of the spec
accepts animation options. Neither family needs to check for an animations feature.

The time range selector works at a different level. It contributes an item to the toolbar.
A dashboard panel can still request new data when the user zooms without displaying its own
time picker.

### What can we build in parallel?

Could one team recommend charts from a set of frames while another adds a prediction band
to Cartesian? A third team should be able to evaluate both on the same tasks. The pilot should
tell us where the proposed API already gives each team a place to start and where they need a
shared hook. We can test that before we finish any of the three features.

| Work | Start independently | Shared work needed to integrate |
| --- | --- | --- |
| Data semantics and recommendations | Contribute a renderer method that ranks the selected families using frames, metric metadata and a question. Test without mounting a chart. | Agree on how a family describes required inputs and how to report missing evidence. |
| Layers and custom marks | Prototype a band on a single Cartesian plot. | Let the family expose scales, drawing order and hit testing. Define a fallback for hosts that cannot draw the mark. |
| Statistics and linked selections | Compute bins from a fixture and test a selection against the original observations. | Specify when filters run, how derived data retains source fields and rows, and how to rebind after a refresh. |
| Diagnostics and accessible descriptions | Exercise both against a fixture describing a completed draw. | Let both read [the same resolved facts](#what-did-the-chart-actually-draw) from a live handle. |
| Evaluation | Compare structured charts and hand-written or generated drawings on fresh tasks using the same data and viewport. | Add checks against resolved facts as they become available. Keep scoring outside the renderer. |

Build the recommendation and band examples separately, then together. Verify the first works
without loading a drawing engine, the second ships without recommendation code, and combining
them preserves the same chart lifecycle. If a new hook is necessary, document its inputs,
ordering, failure behavior and cleanup against a real consumer. Avoid designing all hooks up front.

### What if a feature needs changes throughout the renderer?

Suppose hovering a series in a request chart should highlight the same service in a latency
chart. We might need to change every family to make its interactions subscribable. That
doesn't mean every consumer needs an interaction scope.

```ts
const renderer = createRenderer({
  families: [cartesian()],
  features: [interactions()],
});

const requests = renderer.render(el1, requestsSpec, data);
const latency = renderer.render(el2, latencySpec, data);
renderer.link(requests, 'hover', latency, 'highlight', { by: 'service' });
```

Each call to `render()` mounts one visualization. With `interactions()` installed, the renderer
is the default scope. Call `renderer.createScope()` for an independent group of charts using the
same configuration. Neither case requires a new top-level factory.

- **Families** translate gestures into events such as hover, selection and range changes. Preserve
  references to the contributing fields and rows, including when one mark represents many rows.
  Expose the effects each family can apply, such as highlighting a series.
- **Core** lets features subscribe to those events on a specific mount. Keep subscriptions valid
  across redraws, discard events from superseded draws and release listeners on disposal.
- **The feature** contributes `link()` and `createScope()`. It owns field matching, interaction
  state and propagation between charts, including preventing a received highlight from echoing
  back to its source.

For a harder case, let the host place a table next to a histogram. Match a selected table
field using Grafana's override matcher semantics, read the selected values and compare them
with a label on the target series. Recompute bins from the matching observations. Test a late
mount, a refresh and clearing the selection while retaining the histogram's own filters.
The host owns layout and query changes. Test aligned axes, shared legends and coordinated
capture separately before assuming links cover every composite layout.

Test the same charts without `interactions()`. Local hover and tooltips should still work.
The inferred renderer should omit both methods. Verify that the build drops the coordination
code and any matcher dependencies used only for linking.

### What if we wanted to stream data?

Suppose we’re plotting the last five minutes of requests to a service. Grafana Live sends us
ten more observations. Should every consumer have to maintain a rolling window just to call
`chart.updateData(data)`?

Here’s a possible future feature. The pilot only needs snapshot updates.

```ts
import { streaming } from '@grafana/viz-renderer/v2-unstable/features';

const live = renderer.injectFeatures(streaming({ window: '5m' }));
const chart = live.render(el, spec, initialData);
const subscription = batches.subscribe(batch => chart.appendData(batch));

// When the panel unmounts:
subscription.unsubscribe();
chart.destroy();
```

The app supplies the subscription. Only the derived renderer gives its handles an
`appendData` method. The feature buffers incoming observations, evicts expired points and
batches changes between draws. The original renderer knows nothing about Grafana Live.

**How many families would we have to change to try this?** Potentially none. Start with ordered
batches for a single time series. The feature can send each resulting snapshot through the existing
data update path. That saves consumers the work of maintaining a window. It still redraws the chart.

If profiling justifies it, Cartesian could later apply the additions and evictions incrementally.
Compare its results with the snapshot path as points leave the window, especially when the oldest
point was the maximum. The axes, tooltip values and exported image should agree. The consumer
keeps the same code either way.

Before committing to a streaming API, decide how to handle late observations, corrections, slow
consumers and a full snapshot arriving while a batch is pending.

## How can Assistant inspect an existing chart?

Suppose a user zooms in on a jump in latency, opens Assistant and asks, “How can I make this change
easier to see?” Or the chart fails to draw and the user asks, “What’s wrong with my config?”

We want Assistant to see the chart the user is looking at, including its current state or the
input that failed. Rendering a second chart can lose the zoom, repeat an expensive draw or
produce a different error. Loading inspection tools in every dashboard would make every user
pay for a feature they might never open.

Assume the host has a configured `renderer` and a live `chart` it mounted. The host imports
two small factories. When the user opens Assistant, the host attaches their contributions.
The first calls to the inspection methods load the implementations.

```ts
import { introspection, validation } from '@grafana/viz-renderer/v2-unstable/features';

const assistantRenderer = renderer.injectFeatures(introspection(), validation());
const assistantChart = assistantRenderer.attach(chart);

try {
  const capabilities = await assistantChart.capabilities();
  const schema = await assistantChart.schema();
  const current = await assistantChart.validate();
  // Assistant proposes an edit. Check it before offering it to the user.
  const proposed = await assistantChart.validate(proposedSpec);
} finally {
  assistantChart.detach();
}
```

**Why two calls?** `injectFeatures` answers “What else can I do?” It returns a new renderer.
It uses the same registration and conflict checks as passing those features to `createRenderer`
in the same order. It leaves the original renderer and its handles alone. The derived renderer
can render a new chart, but it has no way to know which existing chart the user meant.

`attach` answers “Which chart am I working with?” It returns a view of that live handle with
the additional inspection methods. Nothing mounts, redraws, reruns a query or changes the
chart's configuration. A host can reuse the derived renderer to inspect another handle from
the same source renderer.

### What does the attached view describe?

Always describe the **original chart**. If Assistant knows how to draw custom marks and the panel
does not, suggesting a custom mark gives the user a configuration they cannot apply. Derive the
schema and allowed edits from the panel's configuration. Report which of its operations are
available given the current data, host callbacks and draw state. Keep the inspector's own methods
out of that inventory.

For a failed draw, validate the original input before defaults or migrations hide the mistake.
If the family cannot be resolved, return the source renderer's authoring schema and the diagnostic
for the invalid selection. Never guess a family. Validation returns issues with paths so the host can identify which fields to correct.
The host decides which input and diagnostics
Assistant may read. An attachment grants no permission to export data or apply an edit.

### Which features can attach?

Use one feature definition. A feature that can extend a live handle supplies an optional attachment
hook alongside its normal installer. The hook receives a read-only view of the current inputs,
diagnostics and state allowed by the host. It returns methods and cleanup for this attachment.
The installer and the hook share the implementation of those methods.

| Operation | Proposed behavior |
| --- | --- |
| Derive with a new drawing feature | New mounts can use it. Existing mounts do not change. |
| Attach introspection or validation | Expose only the added read-only methods and `detach()`. The source handle retains `updateData()`, `update()` and `destroy()`. |
| Attach a feature that needs a new draw, such as custom marks | Reject the entire attachment before installing anything. Never silently skip a feature. |
| Attach to an unrelated or destroyed handle | Reject it. For the pilot, require the exact source renderer from which the inspector was derived. |
| Update the source while attached | Subsequent calls see the latest draw. Reject pending results from a superseded draw. |
| Detach or destroy the source | Release attachment listeners and pending work once. Detach is idempotent. Destroy invalidates every attached view. |

Check the **added** features for attachment support. Existing features already run on the chart.
When the added feature tuple is known, expose `attach` only if all additions support it. Check
again at runtime for dynamically chosen features. If a hook fails, release earlier hooks in
reverse order and leave the source chart usable.

A useful isolation test is to attach two inspectors to a chart, detach one, update the chart
and destroy it during a pending validation. The remaining inspector should see the update, reject
the stale result and release its listeners. Verify that the original chart drew only for the update.

### How does Assistant find the right Grafana panel?

**The panel owns the chart and performs the injection.** Assistant asks Grafana to open an
inspection session for the selected panel. Only the panel knows which renderer created the
handle, which features it enabled and which chart the user zoomed.

Today the native panel and the renderer adapter already share React drawing code. The native path needs a handle for that existing mount.
Extract the lifecycle behind `renderer.render()` into a chart session that both adapters use.

```text
Grafana PanelPlugin → native React adapter ─┐
                                           ├→ chart session → family + features
renderer.render()   → DOM adapter ──────────┘
```

Each mount gets one session. In Grafana, render the chart surface in the existing React tree.
Calling `renderer.render()` inside the panel would create a second root. Keep Grafana's theme,
data links, refresh callbacks and panel context. Pass prepared frames through directly and apply
field overrides once. Retain the original options separately so validation can explain an invalid
edit even if normalization or drawing fails.

Here is the proposed wiring. The hooks and Scene methods are pseudocode. They belong to the
Grafana integration and don't require new public exports from the renderer.

```tsx
import { introspection, validation } from '@grafana/viz-renderer/v2-unstable/features';

const renderer = createRenderer({
  families: [cartesian()],
  features: [customMarks()],
});

function Panel(props: PanelProps) {
  const session = useChartSession(renderer, props);

  usePanelInspectionProvider(session, () => {
    const inspector = renderer.injectFeatures(introspection(), validation());
    return inspector.attach(session.handle);
  });

  return <ChartSurface session={session} />;
}
```

1. **Register on mount.** After React commits the mount, register the callback on the panel's
   Scene object. Give each registration a unique token. Keep it stable across data and option
   updates. Register before the first successful draw so a failed chart can still explain itself.
   Registration alone loads no schemas or validation engine.
2. **Resolve the selection.** Use the host’s panel context lookup
   to resolve the selected Scene instance and its current registration. Dashboard UID and panel
   ID alone can select the wrong repeat or a replacement mount. If the selection is ambiguous,
   the panel is unmounted or the plugin has no provider, report live inspection as unavailable.
   Assistant can still explain any saved configuration it has permission to read.
3. **Open on demand.** Grafana checks access and invokes the registered callback in the panel's
   runtime. Wrap the returned view in a scoped interface exposing only `schema`, `capabilities`,
   `validate` and `detach`. Keep the renderer, handle and frames private. Check access and the
   registration token again before returning asynchronous results. Discard stale results and
   release any attachment created while the selection changed. Denied access stops inspection.
   Only an unavailable provider returns `undefined` for the fallback below.
4. **Release on close.** Assistant detaches when the user changes selection or closes the session.
   On unmount or renderer replacement, the panel unregisters its own token, revokes outstanding
   views and destroys its handle. Cleanup from an earlier mount must leave a newer registration intact.

```ts
// Assistant has a reference to the selected panel through Grafana's Scene context.
const inspection = await panel.openInspection();
if (!inspection) {
  return explainSavedConfiguration(panel);
}

try {
  const schema = await inspection.schema();
  const capabilities = await inspection.capabilities();
  const proposedSpec = await suggestEdit(schema, capabilities);
  return await inspection.validate(proposedSpec);
} finally {
  inspection.detach();
}
```

Here `proposedSpec` uses the renderer's authoring format. The native adapter owns the mapping
between panel options and that format, including mapping issue paths back to editable fields.
Applying an edit still goes through Grafana's normal editing and permission checks. A separate
iframe would need a scoped messaging bridge. This pilot covers panels in the Grafana runtime.

#### What should the Grafana integration test prove?

| Scenario | Expected result |
| --- | --- |
| Zoom one of two repeated panels, then inspect it | Only the selected instance answers. Zoom survives. Query, draw and mount counts stay unchanged. |
| Open Assistant on a failed first draw | Validation identifies the original invalid field. Repairing it updates the same session. |
| Refresh data while validation is pending | Reject the stale result. A new call sees the latest draw. Field overrides still apply once. |
| Switch panels, revoke access or remount with the same panel ID during inspection | No late result reaches Assistant. Old cleanup leaves the new provider usable, including under React Strict Mode. |
| Open a dashboard without inspecting anything | No inspection implementation or schema downloads. Opening an inspector leaves the panel's feature set unchanged. |

## Is this a v2 of the contract?

There are three decisions here. Giving them all the same version number would hide which consumers
need to change.

| Decision | What changes? | Proposed first step |
| --- | --- | --- |
| Renderer package API | How an application constructs a renderer and calls it | Add a factory in `@grafana/viz-renderer/v2-unstable`. Keep the existing entry points during migration. |
| Viz spec version | What a producer writes and a reader must understand | Keep the current [serialized spec](2-viz-spec.md). Split the inputs at the application boundary. |
| Contract release | Compatibility promises between the Source, App, Renderer and other consumers | Keep existing rules in force. Review each proposed change under [Versioning](8-versioning.md). |

The repository supports major releases. A breaking change to a frozen interface requires a major
release and a deprecation period. A major release also changes the Go module path to
`github.com/grafana/viz-contract/v2`. See the [version label check](.github/workflows/version-label.yml)
and [release workflow](.github/workflows/release.yml). The cost reaches Go consumers even if the
motivation is a TypeScript API.

The viz spec and Renderer API have the internal promise until the CDN transition described in
`version.11`. Changing an internal interface calls for a minor release with internal release notes
under `version.3`. That assumes the parties ship together. Independently released panels and plugins
give us a reason to revisit that assumption before promising this interface to them. Tool arguments
and saved panels have their own promises. A new renderer option alone need not change the contract
version (`version.13`).

**When would we want a second spec?** If an embedded page, MCP and Grafana need to exchange a durable chart
definition independently of any query result, we should specify that object, how to associate data
with it, and how an older reader behaves. Removing required `data` from today's envelope would
change its meaning. We can test separate runtime inputs without doing that. A new serialized form
deserves its own proposal and migration fixtures. Decide its contract release label from the
interfaces it actually changes.

**Could a future `specVersion` change the authoring model?** Yes. Defer the grammar while we
try layers, marks and field bindings with the current options. Record what authors have to repeat,
what gets lost on save and what still requires custom code. Use those cases to evaluate a future
grammar. A family could adapt two input versions to the same drawing implementation while the
host keeps its renderer, data updates and interaction bindings. Reading both versions does not
guarantee a lossless conversion between them.

## How do we rebuild the plane in flight?

We want to keep shipping fixes to existing consumers while we learn whether the new API works.
Keep one implementation of each visualization. Give it two entry points during the transition.
Here **v1** means the npm exports already on main. **v2-unstable** names an experimental import
path in the same package. It changes neither the serialized `specVersion` nor the contract major.

### Keep the v1 API stable

Record the existing package exports and pack a reference build before the first refactor. Keep the root, `/standalone`, `/runtime`,
`/echarts`, `/echarts/defaults` and existing artifact paths intact. Preserve their declarations,
peer requirements, loading behavior and observable results. Compare the packed package with the
reference in CI. Exercise real imports and type-check existing consumer examples. Generated filenames
and hashes can change when the implementation changes.

For example, we should close the pending v1 React proposal without merging it.
Carry its lifecycle work, Strict Mode tests and useful timing experiments into the experimental
API. Adding `VizStandalone` now would give us another public entry to migrate before we know
whether consumers need it.

We should add the following guidance to the renderer package's `AGENTS.md`.

> Keep existing v1 exports, types and behavior compatible. Fix regressions and maintain the current
> contract through the shared implementation. Put new renderer APIs and opt-in behavior under
> `@grafana/viz-renderer/v2-unstable` or its subpaths. Do not add new v1 entry points, options or
> methods. Test the packed v1 package and run playground parity tests for every migrated path.

### How should agents review extension points?

When the first hook lands in dataviz, put the following checklist in one shared guide.
Have the package’s `AGENTS.md` and the automated review instructions both load it for changes
to the renderer, family adapters, converters and shared panel drawing code. Check that the
reviewer applies it on a test PR that changes only a converter. Introduce a registry lookup
inside the point loop. The review should flag the lookup and suggest selecting the converter
before the loop. Move it out and verify that the finding clears.

> - Identify the [execution frequency](#how-often-does-an-extension-point-run) of the new work.
>   Trace the caller into the loop or event handler. Which decisions can move to construction,
>   mount or binding time?
> - Trace the path with the feature omitted. Flag retained dependencies, listeners, frame scans
>   and allocations introduced solely for that feature.
> - Check whether a hover, inspection or unstable callback now rebuilds options, repaints twice
>   or remounts the chart. Verify cleanup on unmount.
> - For a suspected regression, name the call site, workload and expected extra work. Ask for a
>   focused test or measurement. Distinguish an observed regression from a risk.

Before migrating a second family, compare the packed baseline and pilot on small and dense
charts. Count option builds and paints, measure allocations and record cold and warm timings.
Use repeat runs to establish normal variance. A review can spot an extra loop. A benchmark
tells us what it costs.

### Refactor behind the existing entry points

1. **Capture current behavior.** Pin the package, fixtures, peers, browser, theme and viewport used
   for the baseline. Record a failing input and its recovery as well as successful draws.
2. **Extract one family in place.** Start with Cartesian. The v1 adapter decodes the combined spec,
   delegates to the extracted family and exposes the same handle. Unmigrated families continue
   through their existing handlers. Ship this change without a new public export.
3. **Extract one feature.** Move the time range selector behind the toolbar extension point. The
   v1 adapter still supplies the controls that the refresh contract requires. Verify refresh,
   zoom and host callbacks before exposing a configuration that can omit the picker.
4. **Publish each usable piece.** Add the factory, Cartesian and the picker under
   `/v2-unstable` as they become usable. Export each factory from the appropriate index.
   Importing Cartesian from v2 must never pull in the v1 adapter or its full registry. Repeat for
   the remaining families and features as consumers need them.

```mermaid
flowchart LR
  V1["Existing v1 exports"] --> A["Compatibility adapter"]
  A --> F["Full configuration"]
  V2["v2-unstable"] --> S["Selected configuration"]
  F --> I["Shared families and features"]
  S --> I
```

Preserve a v1 regression test for each extraction. The public v1 adapter can call newer internals.
It must not depend on the spelling or stability of the experimental public API.

### Make the playground the first consumer

The playground preview already keeps the editor document and query snapshot separate. Today it combines them before calling
`/standalone`. Put a **v1 / v2-unstable** switch at that boundary. Keep v1 as the default initially.

- Both modes read the same editor text, data, theme and dimensions. The v1 path keeps the existing
  call. The v2 path maps the document to a definition and passes the snapshot separately.
- Switching destroys the previous handle, cancels obsolete work and remounts the same input. Keep
  the editor, pasted data and selected scenario intact. Ordinary edits still update the active handle.
- Show the active path. If v2 lacks a family or feature, show what is missing and offer a switch
  back to v1. Never fall back silently. An unsupported case cannot count as a parity pass.

Run the existing Playwright scenarios against the packed package. Run every v1 case and each supported case in v2. Track gaps explicitly
by scenario. Assert which entry handled each draw so two calls to v1 cannot pass the comparison.

| Exercise | What to compare |
| --- | --- |
| Open the same chart in both modes | Final state, notices, visible series, axes, units and a deterministic rendering comparison |
| Refresh after a spec edit, then deliver two snapshots during a pending draw | Latest data and edited options win. No remount, stale completion or input mutation. Compare v2 `updateData` with a combined v1 update. |
| Change options, size and theme | Updates on the same handle, correct values and preserved interactions |
| Enter invalid JSON, then an invalid chart, then repair it | Editor errors, last valid preview, renderer diagnostics and recovery |
| Zoom, refresh and interact with controls | Visible controls and outgoing requests, including range and query identity |
| Toggle repeatedly during a pending draw | One live handle, no stale completion, duplicate listeners or lost editor input |
| Reload a shared link and reset | Same scenario, data privacy and restoration behavior |

Compare current v1 with the pinned reference as well as comparing v2 with current v1. A bug in
shared code can make both modes agree on the wrong result. Run the two modes in fresh browser
contexts for parity, then exercise the switch in one page for lifecycle coverage. Record cold and
warm timings separately. Do not require identical timings or internal DOM structure.

### When can we switch consumers?

Make v2 the playground default only after all existing scenarios pass or reviewers accept and
document specific differences. Keep the switch for rollback. A playground pass covers the
playground. It does not establish shared loading across Grafana plugins or offline MCP delivery.

Run four experiments alongside the playground. Keep each consumer on its current path until the
checks below succeed. Record commit hashes, measurements, intentional losses and rollback steps.

| Experiment | Evidence required before switching |
| --- | --- |
| [Dashboard and Assistant](#grafana) | Exercise the same panel in both places, then a separately built app. Prove one Cartesian initialization, independent chart state and [safe inspection](#what-should-the-grafana-integration-test-prove). |
| [Embedded HTML](#embedded-html) | Keep the existing chart element. Compare runtime size, refresh, zoom and exported output. |
| [Consumer extensions](#can-an-application-supply-its-own-family-and-feature) | Build an SVG family and a feature in a separate package. Verify type inference, isolation and cleanup using only public experimental exports. |
| [Full and minimal MCP Apps](#mcp-grafana) | Build two production artifacts from the same package. Exercise both offline and show which modules each includes. |

For agent tooling, compare the generated schema with the options that actually draw.

Measure Cartesian alone, Cartesian with the picker and the full configuration in isolated builds.
The toggle build includes both paths and cannot tell us what a v2-only consumer ships. Compare
initial and total compressed bytes, loaded modules, requests, first ready time and update time
with the same peers and fixtures. Check that the minimal build excludes unrelated families and
the schema compiler, even when the consumer inlines dynamic imports.

If an extraction breaks shared behavior, revert that extraction. Switching the playground back
to v1 alone cannot fix a regression shared by both paths. Decide separately when to stabilize
the new exports or retire standalone. Require a migration guide, tested replacements and a
compatibility review before changing any existing import.

## What would we ratify?

| Decision | Proposed disposition | What would change the decision? |
| --- | --- | --- |
| Preserve v1 and pilot `/v2-unstable` in the playground. | Start with in-place refactoring and a v1 baseline. | A consumer needs a change to the existing API to participate. |
| Application selects families and features. Host selects delivery. | Accept for the pilot. | A real consumer cannot package or share the selected code. |
| Share one compatible Cartesian implementation per Grafana frame across independent plugin builds. | Require proof in the Grafana pilot. Defer the choice of loader. | Two compatible consumers load or evaluate separate copies, or one changes the other’s capabilities. |
| Features own family-specific contributions. Core runs generic extension points. | Accept for the pilot. | A second family cannot use the extension point without a feature-specific branch. |
| Allow independent work on authoring, drawing and evaluation. | [Build two features separately and together](#what-can-we-build-in-parallel). | Combining them requires another factory, private imports or a new lifecycle. |

| Resolve contributions before the draw loop. | [Review each hook by execution frequency](#how-often-does-an-extension-point-run) and benchmark the first extraction. | A disabled feature adds work per observation or a transient highlight forces a full redraw. |

| Separate spec and data at mount and support data-only updates. | Accept for the new JS API. Preserve the combined contract entry. | A current envelope cannot be decoded without losing behavior. |
| Derive a renderer and attach read-only features to existing handles. | Prototype with Assistant. | The host cannot expose the original state safely or preserve the mounted chart. |
| Generated types and optional runtime schemas share an authoring source. | Prototype on one family. | Generated schemas diverge from options applied by the panel. |
| Publish a new durable spec or a contract major. | Defer. | An identified interoperability requirement cannot be met by the current format and adapters. |
| Let consumers implement families and features using the same helpers as built-in modules. | Test under `/v2-unstable`. | An independent implementation needs a private import or a change to the core registry. |
| Publish third-party registries, remove standalone or choose a host loader. | Defer each decision. | Pilot results and a concrete consumer establish the requirement. |

Before adopting a rule in this repository, identify the producer, consumer, observable behavior,
failure case and compatibility promise. Add the rule to the relevant chapter with a fresh ID.
Update affected schemas, registries and fixtures together. Keep package implementation choices in
the renderer repository unless another component relies on them for interoperability.

For a future serialized version, bring examples of old producer to new reader, new producer to
old reader, a deployment with mixed versions and a saved visualization reopened after upgrade.
Specify how readers negotiate versions, how to preserve unknown options, how to deprecate a frozen
shape and how to roll back. Add a release and Go import migration plan if a contract major is needed.

### Further reading

- [API and lifecycle](#appendix-a-api-and-lifecycle) covers exports, data updates and React.
- [Feature implementation](#appendix-b-feature-implementation) covers registration and ECharts.
- [Type inference](#appendix-c-type-inference) includes a standalone compiler experiment.
- [Schemas and agent tools](#appendix-d-schemas-and-agent-tools) covers introspection and validation.
- [Delivery and compatibility](#appendix-e-delivery-and-compatibility) maps the proposal to current rules.

## Appendix A. API and lifecycle

| Proposed export | Purpose |
| --- | --- |
| `/v2-unstable` | Factory, lifecycle and type utilities. Includes `defineFamily`, `defineFeature` and `defineContribution`. The factory selects nothing by default. |
| `/v2-unstable/families` | Named family factories such as `cartesian` and `heatmap` |
| `/v2-unstable/features` | Named feature factories such as `introspection` and `validation` |
| `/v2-unstable/react` | React lifecycle binding for a configured renderer |
| `/v2-unstable/schema` | Build-time composition of selected JSON Schemas and agent descriptions |
| `/runtime` | Coordinate initialization when applications share ECharts |
| `/artifacts/*` | Versioned files for a particular distribution, such as the full MCP build |

### How do we add a feature without adding a package export?

Keep one public entry for features and one for families. Adding a feature changes the named
exports of `features/index.ts`. It does not require another path in `package.json`. Keep the
existing v1 entries unchanged.

```ts
// features/index.ts
export const introspection = () => ({
  id: 'introspection' as const,
  load: async () => (await import('./introspection')).default,
});

export const validation = () => ({
  id: 'validation' as const,
  load: async () => (await import('./validation')).default,
});
```

This sketch shows the loading boundary. A complete descriptor also registers its contributions
synchronously. For example, the introspection installer registers `schema` and `capabilities` as
async methods that share the loader. Registration, including whether a feature can attach, must
be available before we load the implementation. If the exported factory itself were async,
`introspection()` would return a promise and callers would need to await it before composition.
Inlining a chunk does not change that return type.

Use named ESM imports and keep module initialization free of side effects. Avoid eagerly calling
all the factories or looking them up by arbitrary strings on a namespace object. The bundler needs
to see which exports are unused. A full preset can call every factory it needs inside its own
function. The same pattern applies to `families/index.ts`.

Test the packed package with a consumer that imports only `introspection`. With code splitting,
verify that its implementation loads on first use. With splitting disabled, expect one script
and no extra request. In both builds, check that validation and its exclusive dependencies are
absent. A single output file alone tells us nothing about which modules survived tree shaking.

### What belongs to a chart, a draw and a host?

| Input | Examples | When it changes |
| --- | --- | --- |
| Configuration passed to the factory | Families, features, consumer customizations | When the app chooses a different set of capabilities |
| Chart definition | Family, panel options, field configuration, title, target identities | When the author edits the chart |
| Data | Frames by query, errors, effective range, capture time | When a query completes or data streams in |
| Host context and callbacks | Theme, time zone, toolbar slots, refresh requests | When the environment or host behavior changes |

Keep the requested relative range separate
from the absolute range that produced the frames. Preserve the ordering of targets and the original
query references even when a query fails. A native Grafana adapter should accept data frames without
a JSON round trip. An MCP adapter decodes frame JSON at its boundary.

The factory returns a reusable configuration. Each `render` returns a distinct handle immediately.
Loading code and drawing can take longer. Each handle owns its selection, active view, pending
requests, listeners and cleanup. A late load for an earlier update cannot commit a stale draw.
Destroying one chart does not unregister shared code or change another chart's state.

### React

A React binding can take a configured renderer as a prop. Construct it outside the component so updates
do not replace the renderer. Data-only changes call `updateData`. A spec change calls `update` with both inputs.
A renderer change releases the old handle. Test unmount during a pending draw and React Strict Mode remounts.

```tsx
import { Viz } from '@grafana/viz-renderer/v2-unstable/react';

function Latency({ spec, data }: LatencyProps) {
  return <Viz renderer={renderer} spec={spec} data={data} />;
}
```

## Appendix B. Feature implementation

### A family owns the drawing path

```ts
import type { CartesianOptions } from './types.gen';
import { migrations } from './migrations';

export function cartesian() {
  return defineFamily<CartesianOptions>()({
    id: 'cartesian',
    panelTypes: ['grafana-echartscartesian-panel'],
    migrations,
    load: () => import('./adapter'),
  });
}
```

The descriptor is small enough to inspect synchronously. Its loader imports the plugin metadata,
option builder and series installers it needs. It must not call through a map that imports every
other family. A family may support multiple panel IDs. Resolve those IDs explicitly and reject
ambiguous mappings when constructing the renderer.

### Can an application supply its own family and feature?

Suppose an application already draws a calendar with SVG. It wants to reuse the drawing in two
places, with a different query in each. The calendar and an optional weekend highlight can live
in the application. The renderer only needs the descriptors the application passes in.

```ts
import { createRenderer } from '@grafana/viz-renderer/v2-unstable';
import { calendar } from './calendar';
import { highlightWeekends } from './highlightWeekends';

const renderer = createRenderer({
  families: [calendar()],
  features: [highlightWeekends()],
});
```

Use the same authoring helpers as Cartesian. Give the family a namespaced literal ID such as
`example/calendar`. A local family needs no panel mapping. It owns its options, handwritten
migrations, input requirements and optional schema. The reusable definition describes how to
draw each date and value. The host binds fields and supplies fresh data for each mount.

Have the family declare a typed cell decoration hook. For each cell, pass the date in the
chart's time zone and the resolved style. Apply returned style changes in feature order before
drawing the cell. The feature owns the weekend rule. A failed hook fails that draw. Neither the
core nor the calendar needs to know the feature's ID.

**Test the package boundary.** Build the example outside the renderer using only the proposed
exports. Check that the SVG build brings in no React, Grafana UI or ECharts. Then add Cartesian
in a second build. TypeScript should accept the highlight option only on a calendar with the
feature enabled. Reject duplicate IDs at construction. Keep family-specific operations scoped
to a compatible handle or require an explicit capability check. The type sketch in Appendix C
currently combines handle methods across the renderer, so it only proves option scoping here.

**Test an asynchronous adapter.** Deliver two snapshots before the first paint finishes. Only
the latest draw can report ready. Destroy the chart during a pending draw and verify cleanup.
If the adapter uses an isolated frame, the host validates messages, controls access and owns
teardown. Features cannot grant permissions. A saved spec selects an installed family. It cannot
supply executable code or a module URL.

This pilot covers trusted imports chosen by the application. It leaves package discovery, a stable
third-party API and interchange of new chart types for separate decisions.

### A feature owns its applicability

Suppose we support animation on Cartesian and Heatmap. Relations needs a different implementation.
Geo does not participate in this example. These are illustrative choices, not a claim about current
panel support.

```ts
const standard = defineContribution<{ animations?: AnimationOptions }>()({
  processOptions: applyAnimations,
});

export function animations(defaults: AnimationOptions = {}) {
  return defineFeature({
    id: 'animations',
    defaults,
    families: {
      cartesian: standard,
      heatmap: standard,
      relations: defineContribution<{ animations?: RelationsAnimationOptions }>()({
        processOptions: applyRelationsAnimations,
      }),
    },
  });
}
```

This sketch shows only the family processors. [Appendix C](#appendix-c-type-inference)
shows the methods contributed to the renderer and handle.

The keys are the compatibility declaration. Use type-only imports for family interfaces. A feature
does not import a family adapter. If a variant pulls in a large dependency, expose that variant as
a separate import. A runtime lookup by family ID does not guarantee the bundler can drop the other
entries of the same feature.

The [execution plan](#how-do-we-assemble-a-renderer) selects these processors once.
The family applies the result in its existing draw path.

Build a fresh option per draw. Processors must leave input frames and the caller's spec intact.
Apply hard limits last so a feature cannot turn animation back on for a preview or a series that
cannot afford it. ECharts may include animation machinery in its core. Measure the effect of
removing our feature before claiming a byte saving.

### A feature can also extend the renderer itself

A toolbar item has no reason to know which library draws the chart.

```ts
export function timeRangeSelector() {
  return defineFeature({
    id: 'timeRangeSelector',
    install(registry) {
      registry.registerToolbarItem({
        id: 'timeRangeSelector',
        visible: ({ onRefresh, timeRange }) => Boolean(onRefresh && timeRange),
        load: () => import('./TimeRangeSelector'),
      });
    },
  });
}
```

The toolbar iterates over items, evaluates their visibility and renders the visible controls.
No item means no space reserved for that item. The host can supply a refresh callback for zoom
without importing the picker. A host that imports the picker but supplies no callback gets no
picker. Availability at build time and visibility for the current draw answer different questions.

| Contribution | Feature | Where a consumer sees it |
| --- | --- | --- |
| Family option processor | Animations | Options of compatible family branches |
| Drawing instructions | Custom marks | Mark options for compatible families |
| Toolbar item | Time range selector | UI when the host supports range changes |
| Request and acknowledgement | Annotations | Callback on render and method on the mounted handle |
| Image export | Image feature | Method on a mounted handle |
| Schema or validation | Optional tooling | Build output or method on a configured renderer |

Keep the internal registry small. Installing a renderer method does not require extending the
registry's own type with that method. Start with the extension points required by the pilot. A new
one should name its inputs, output, lifetime, ordering and failure behavior. A third-party plugin
API would require a separate compatibility decision.

### How do we assemble a renderer?

Think of `createRenderer()` as a compiler. Its inputs are the selected descriptors. Its output
is an immutable execution plan per family plus the methods available on this renderer.
Compilation here means resolving and composing functions. It requires no code generation and
should load no drawing engine.

1. Read literal IDs and descriptors synchronously. Reject duplicate family IDs, panel mappings,
   feature IDs and competing registrations for a public method or option path. Name both contributors.
2. For each selected family, look up that key in each selected feature. Keep matching contributions
   in declaration order. A feature can support more families than the consumer imports. An
   unmatched entry adds no options. Report a family-only feature with no matches during development.
3. Collect renderer-wide contributions once. Keep the resulting registration plan private to this
   renderer. If introspection is present, derive its public description from the plan.
4. Resolve each chart to its family before loading code. Load the selected implementation on first
   use. Share concurrent loads for the same module and clear a rejected load so a later draw can retry.
5. For every draw, apply the plan to the current inputs. A failed plugin must not leave a partially
   updated chart claiming to be ready. Propagate failures through the relevant state and notice rules.
6. Dispose per-handle resources on destroy. Cancel or ignore pending work owned by that handle.
   A failed or destroyed handle cannot cancel another handle's load.

A configuration error is a programming error at construction. A bad external spec is an input
error at draw time. In particular, preserve the error order in [States and notices](4-states-and-notices.md)
and the throw behavior of `renderer.3` for the contract entry.

For example, the ECharts adapter could use this plan. Leave an empty phase undefined, use a
single processor directly and compose multiple processors in declaration order. Keep any
per-chart state in the session passed to the functions. For a lazy implementation, the plan
can hold a loader and resolve the selected functions once on first use.

```ts
interface FamilyPlan {
  prepareData?: PrepareData;
  configure?: ConfigureOptions;
  initializeChart?: InitializeChart;
  subscribe?: Subscribe;
  dispose?: Dispose;
}

function draw(plan: FamilyPlan, input: DrawInput, session: ChartSession) {
  const { adapter, chart, context } = session;
  const data = plan.prepareData?.(input.data, context) ?? input.data;
  const option = adapter.buildOptions(input.spec, data);
  plan.configure?.(option, context);
  adapter.applyRenderingLimits(option, context);
  chart.setOption(option);
}
```

Only the family commits the option. The sketch omits its existing scheduling and state
preservation logic. An ordinary draw never searches a feature registry. A data-dependent
decision still belongs at draw time. For example, a new snapshot may cross an animation limit.

### How often does an extension point run?

For each new hook, document what triggers it, how often it runs and what invalidates cached work.
With 500 series of 1,000 points, ten processors called once per draw make ten calls. Put the
same loop inside point conversion and it makes five million.

| Extension point | Frequency | Performance expectation |
| --- | --- | --- |
| Feature installation | Once per renderer | Resolve conflicts, order and applicability. Reuse the plan across mounts and scopes. |
| Family loading | First use of a compatible implementation | Share pending loads. Keep chart state out of shared modules. |
| Chart initialization | Once per mount | Install only selected listeners. Release them on disposal. |
| Data preparation | Per relevant input change | Reuse unchanged frames. Avoid extra scans, copies and repeated field overrides. |
| Option processing | Per required draw | Run only selected processors on the same fresh option. Preserve a single coordinated commit. |
| Series configuration | Per series | Resolve field bindings when their inputs change. Measure work on wide frames. |
| Point conversion | Per observation | Select a specialized converter before the loop. Avoid generic feature dispatch and extra objects per point. |
| Hover and pointer events | Potentially many times per frame | Route directly to subscribers. Coalesce transient updates when safe. Avoid full option rebuilds for highlights. |
| Inspection and diagnostics | On demand | Read the completed draw without redrawing. Defer summaries and schema loading until requested. |

For example, an unchanged series can use its row index directly. If a selected interaction
needs to trace a histogram bin back to its observations, keep a compact mapping for that
case. Measure its memory cost separately from the ordinary series path.

### Where should a consumer configure animations?

A dashboard may want to turn off animations for every chart it created. A panel author may also
want to animate a single chart. We can express both without adding an animation option to every
call to `createRenderer`.

```ts
const renderer = createRenderer({
  families: [cartesian(), geo()],
  features: [animations({ enabled: true, duration: 300 })],
});

const chart = renderer.render(el, line, data);
chart.setAnimationsEnabled(false);
renderer.setAnimationsEnabled(false);
```

Pass defaults to the feature factory. A top-level `config` contribution would give us a second
place to configure the same feature, and two unrelated features could claim the same key.
Keep `renderOptions` for inputs specific to a mount, such as a host callback.

For a draw that supports animation, resolve each setting in the following order.

1. Start with the feature defaults. Apply any explicit settings from the chart definition.
2. A handle override wins over the definition for that mount. Clear the override when the
   handle starts drawing a different family.
3. Disabling animation on the renderer suppresses it on all its current and future mounts.
   Re-enabling it lifts that restriction and preserves individual preferences.
4. Respect reduced motion and the adapter's rendering limits regardless of those preferences.

The proposed setters affect subsequent draws. They do not rewrite the spec or promise to stop a
transition in progress. The handle can change family on update, so its method set stays stable.
On a family without an animation contribution the setter has no effect. A second renderer sharing
the same Cartesian module has independent settings. Omitting the feature removes both setters.

### Which work belongs in ECharts?

Use native series installers and lifecycle hooks for work that needs ECharts' layout or rendering
phases. For example, label placement can use a layout hook. A host toolbar item has no reason to
use one. Prefer a renderer-local processor for a per-consumer option such as animation.

ECharts extension registration is shared by users of the same ECharts runtime. Install compatible
extensions once per runtime. Respect initialization order where an extension must precede a native
installer. Avoid global hooks that close over a particular renderer's configuration. If a global
hook is unavoidable, dispatch on chart-local state and remove that state on disposal. A lazy feature
cannot retroactively install an early hook. Require it during host initialization or reject that
combination with an actionable error.

For [portable custom marks](https://github.com/grafana/viz-contract/issues/201), a feature could supply
a renderer for bounded drawing instructions. Resolving an unsupported mark and its declared fallback
must still work when the feature is absent. The representation, allowed primitives, limits and notice
rules remain open in that issue. This proposal grants no ability to run code supplied in a spec.

## Appendix C. Type inference

Use a discriminated union over the selected families. Within each branch, intersect the family's
options with the contributions addressed to that family. Taking the intersection first and applying
it to every branch would incorrectly allow Geo to use Cartesian options.

This compile-time experiment covers construction and method inference. It omits attachment. Run it with `tsc --strict --noEmit`
and a current DOM and ES library. The declarations stand in for the implementation. The fields
on the descriptors represent inferred types. They need no values in a shipping bundle. In production
we can use a type-only marker for generated options and infer method types from their implementations.

```ts
declare const specVersion: number; // Supplied by the contract constants registry.

type Family = { id: string; options: object };
interface FeatureContributions {
  families?: Record<string, object>;
  renderer?: object;
  renderOptions?: object;
  handle?: object;
}

interface Feature<C extends FeatureContributions = FeatureContributions> {
  id: string;
  install(registry: Registry): void;
  readonly __contributions?: C;
}

interface Registry {
  registerToolbarItem(item: { id: string }): void;
}

type Intersect<U> =
  (U extends unknown ? (value: U) => void : never) extends
    (value: infer I) => void ? I : never;

type Collect<X, K extends keyof FeatureContributions> =
  X extends Feature<infer C> ? C extends Record<K, infer Value> ? Value : never : never;

type ForFamily<Map, Id> =
  Map extends unknown ? Id extends keyof Map ? Map[Id] : never : never;

type SpecFor<F extends Family, X extends Feature> =
  F extends unknown ? {
    specVersion: typeof specVersion;
    type: F['id'];
    panelOptions: F['options'] & Intersect<ForFamily<Collect<X, 'families'>, F['id']>>;
  } : never;

type Handle<S, X extends Feature> = {
  /** Replace the data while keeping the current spec and mounted chart. */
  updateData(data: unknown): void;
  update(spec: S, data: unknown): void;
  destroy(): void;
} & Intersect<Collect<X, 'handle'>>;

type RenderOptions<X extends Feature> = {
  onRefresh?: () => void;
} & Intersect<Collect<X, 'renderOptions'>>;

declare function createRenderer<
  const F extends readonly [Family, ...Family[]],
  const X extends readonly Feature[] = [],
>(config: { families: F; features?: X }): {
  render(
    el: HTMLElement,
    spec: SpecFor<F[number], X[number]>,
    data: unknown,
    options?: RenderOptions<X[number]>,
  ): Handle<SpecFor<F[number], X[number]>, X[number]>;
} & Intersect<Collect<X[number], 'renderer'>>;

declare const cartesian: () => {
  id: 'cartesian'; options: { seriesType: 'line' | 'bar' };
};
declare const geo: () => { id: 'geo'; options: { projection: string } };

interface AnimationOptions {
  enabled?: boolean;
  duration?: number;
}

interface AnimationContributions extends FeatureContributions {
  families: {
    cartesian: {
      /** Animate transitions between successive draws. */
      animations?: AnimationOptions;
    };
    heatmap: {
      /** Animate changes to the heatmap. */
      animations?: AnimationOptions;
    };
    relations: {
      /** Animate the initial placement of nodes and edges. */
      animations?: { initialLayout?: boolean };
    };
  };
  renderer: {
    /** Allow or suppress animations across this renderer's charts. */
    setAnimationsEnabled(enabled: boolean): void;
  };
  handle: {
    /** Override animation settings for this chart when its family supports them. */
    setAnimationsEnabled(enabled: boolean): void;
  };
}

declare function animations(defaults?: AnimationOptions): Feature<AnimationContributions>;
declare function imageExport(): Feature<{
  handle: { toImage(): Promise<Blob> };
}>;
declare function annotations(): Feature<{
  renderOptions: { onAnnotate?: (message: string) => void };
}>;

const el = document.createElement('div');
const data: unknown = [];
const full = createRenderer({
  families: [cartesian(), geo()],
  features: [animations(), imageExport(), annotations()],
});
type Spec = Parameters<typeof full.render>[1];
const line = { specVersion, type: 'cartesian',
  panelOptions: { seriesType: 'line', animations: { enabled: true } },
} satisfies Spec;
const mounted = full.render(el, line, data, { onAnnotate: message => console.log(message) });
mounted.updateData(data);
mounted.toImage();
mounted.setAnimationsEnabled(false);
full.setAnimationsEnabled(false);
// @ts-expect-error Introspection was not installed.
full.schema();
full.render(el, { specVersion, type: 'geo', panelOptions: { projection: 'world' } }, data);

// @ts-expect-error Heatmap was not imported.
full.render(el, { specVersion, type: 'heatmap', panelOptions: {} }, data);
// @ts-expect-error This version of animations has no Geo contribution.
full.render(el, { specVersion, type: 'geo', panelOptions: { projection: 'world', animations: { enabled: true } } }, data);

const minimal = createRenderer({ families: [cartesian()] });
// @ts-expect-error No renderer-wide toggle without the animations feature.
minimal.setAnimationsEnabled(false);
// @ts-expect-error No annotation callback without the annotations feature.
minimal.render(el, { specVersion, type: 'cartesian', panelOptions: { seriesType: 'bar' } }, data, { onAnnotate: () => {} });
// @ts-expect-error The minimal renderer has no animations feature.
minimal.render(el, { specVersion, type: 'cartesian', panelOptions: { seriesType: 'line', animations: { enabled: true } } }, data);
// @ts-expect-error The minimal handle has no image export method.
minimal.render(el, { specVersion, type: 'cartesian', panelOptions: { seriesType: 'line' } }, data).toImage();

// A consumer supplies both descriptors without extending a central list.
declare function calendar(): { id: 'example/calendar'; options: { dateField: string } };
declare function highlightWeekends(): Feature<{
  families: { 'example/calendar': { weekendColor?: string } };
}>;
const schedules = createRenderer({
  families: [calendar(), cartesian()],
  features: [highlightWeekends()],
});
schedules.render(el, { specVersion, type: 'example/calendar',
  panelOptions: { dateField: 'day', weekendColor: 'blue' },
}, data);
// @ts-expect-error The feature contributes only to the calendar.
schedules.render(el, { specVersion, type: 'cartesian', panelOptions: { seriesType: 'bar', weekendColor: 'blue' } }, data);
const plain = createRenderer({ families: [calendar()] });
// @ts-expect-error No weekend color without the feature.
plain.render(el, { specVersion, type: 'example/calendar', panelOptions: { dateField: 'day', weekendColor: 'blue' } }, data);
```

The optional `__contributions` marker carries type information only. The feature installer still
has to provide each method at runtime. The example spells out the inferred shape so we can test
it in isolation. Derive the family keys from the contribution map and method signatures from the
implementations where possible. Avoid a second hand-maintained list of supported families.
`Collect` selects only required contribution groups. Inheriting an optional group from
`FeatureContributions` does not install anything.

Generate JSDoc directly above each property from the corresponding JSON Schema description.
Use `/** ... */` so completion and hover can show the description for the selected family.
Check the published declarations in a TypeScript language service test. Ask for completions on
Cartesian and Geo, inspect the documentation for Cartesian and verify that Geo omits the option.

The same technique applies to React props. Keep literal IDs through the factory.
Widening a family array to a general list of strings loses the useful information. A runtime choice
between configurations needs a corresponding narrowing step. A TypeScript type cannot tell us which
plugin a server will choose tomorrow.

Excess property checking is strongest on fresh literals. Use `satisfies` at the authoring site.
A previously assigned object can carry extra fields. Generated negative properties such as
`animations?: never` can exclude known incompatible keys more strictly. None of these checks
validate an untrusted JSON document.

## Appendix D. Schemas and agent tools

The goal is to write down the shape of a family option once. JSON Schema describes the option.
Generate the TypeScript declaration and test the generated type against examples. Keep the migration
handwritten. Start with a family whose option schema can be compared with existing renderer output.

```text
families/cartesian/
  index.ts             descriptor, loader and migration references
  adapter.ts           rendering implementation
  migrations.ts        handwritten conversions
  types.gen.ts         generated declarations, imported as types
  schemas/
    index.ts           generated loaders by supported version
    v1.json            option schema
features/animations/
  index.ts             family contributions
  migrations.ts        conversions of feature-owned options, if needed
  types.gen.ts         generated declarations
  schemas/
    index.ts           generated lookup by family and version
    cartesian.v1.json  schema of the contribution
```

This is a proposed layout for the implementation repository. The contract repository continues
to own cross-component shapes, rules, registries and conformance examples. Avoid a second hand-edited
copy of each panel's options here. Today the Renderer build reports registered panel options under
[Delivery](7-delivery.md). Before changing their source, compare paths, defaults, applicable series,
field overrides, presets, labels and descriptions against the panel builders. Preserve those checks
even when a schema generates the TypeScript side.

### Three ways to use the same definitions

| Consumer | What it imports | What it pays for |
| --- | --- | --- |
| Typed application | Family and feature factories | Rendering, necessary guards and selected migrations |
| Agent tooling or build script | Separate schema entry and selected descriptors | Schema composition while building or querying metadata |
| Application receiving untrusted JSON | Explicit validation integration at its trust boundary | Selected schemas and validator, or a precompiled validator |

No default family entry imports JSON Schema, even through `import()`. A consumer that inlines
dynamic imports would otherwise pull those files into its script. The generated schema index lives
behind a separate entry. A build tool can look up IDs in the entire index. An offline validator that
needs precise selection imports individual schema modules or uses a build-generated subset index.
A flag that turns off validation after the import is too late.

```ts
// build-schema.ts runs outside the browser build.
import { generateSchema } from '@grafana/viz-renderer/v2-unstable/schema';
import { config } from './renderer.config';

const schema = await generateSchema(config);
```

Keep descriptors safe to inspect without a DOM. Build one schema branch per selected family and
version. Each branch fixes the discriminator and includes only matching contributions. Resolve
references against stable IDs. Preserve constraints, defaults and descriptions. For closed objects,
compose known properties before closing the object, or use a compatible dialect's
`unevaluatedProperties` at the combined boundary. Simply intersecting two schemas that independently
reject additional properties can reject every extension.

Keep strict authoring schemas distinct from permissive readers. An agent should see only options it
can use. A reader of a saved panel may need to accept unknown fields and report a notice under
`state.55`. Do not silently change that behavior by running the strict authoring schema on a read.
Keep required bounds, input checks, state transitions and unknown-option diagnostics in the full
contract path. If those require metadata, measure it separately. Type erasure cannot replace them.

### What can an agent discover?

An agent choosing a chart needs to know what it can author. An agent editing a mounted chart may
instead want to know whether it can export an image right now. Give the same two queries different
scopes. Use JSON Schema Draft 2020-12, the dialect of the [viz spec](schemas/viz-spec.schema.json).
The type names below describe proposed public results.

```ts
interface IntrospectionContributions extends FeatureContributions {
  renderer: {
    /** Returns the JSON Schema for all specifications supported by this renderer. */
    schema(): Promise<JSONSchema>;

    /** Describes the families, features and operations supported by this renderer. */
    capabilities(): Promise<RendererCapabilities>;
  };

  handle: {
    /** Returns the JSON Schema applicable to the current visualization. */
    schema(): Promise<JSONSchema>;

    /** Describes the features and operations available given the current spec, data and host. */
    capabilities(): Promise<VisualizationCapabilities>;
  };
}

interface RendererCapabilities {
  specVersions: readonly number[];
  families: readonly {
    id: string;
    description: string;
    seriesTypes: readonly string[];
    features: readonly string[];
  }[];
  features: readonly FeatureCapabilities[];
  operations: readonly OperationCapabilities[];
}

interface VisualizationCapabilities {
  family: string;
  features: readonly FeatureCapabilities[];
  operations: readonly OperationCapabilities[];
}

interface FeatureCapabilities {
  id: string;
  description: string;
}

interface OperationCapabilities {
  name: string;
  description: string;
  available: boolean;
  unavailableReason?: string;
}
```

The renderer schema describes the authorable spec separately from query data. Each family lists
only its applicable features. The handle schema narrows the available options to the current
family and, where relevant, series type. It should still let an agent change an option. It should
not freeze every current value into the schema.

Consider a renderer with Cartesian, Geo, animations and image export. An agent can discover that
it can animate a Cartesian chart. On a Geo handle it finds no animation options. While that chart
is drawing, the handle can report `toImage` as unavailable and explain that it needs a ready chart.
Once ready, the operation becomes available without a change of schema. With image export omitted,
the operation is absent. Describing an operation does not authorize the agent to call it.

All four methods return promises so implementations can defer loading descriptions and schemas.
Cache renderer metadata by configuration and supported spec version. Associate handle results with
a draw. Discard stale results if an update or destroy overtakes a request. Read availability from
current state, including host callbacks. Do not include raw query results in capability descriptions.

### What did the chart actually draw?

Consider a user who zoomed in on a jump in latency and hid two services. The schema lists possible
options. The spec alone cannot tell us which three minutes the user can see or which series
remain. Try a read-only `resolved()` method on the introspection handle. Keep it off the
renderer, which has no current draw. Treat this as an experiment beyond the four methods above.

Have the family report the effective range, units, scales, bounds, stacking, visibility and data
gaps from the decisions that produced the chart. Derive requested summaries such as a peak and
its time from the visible observations. Identify the draw and view state, including zoom and
legend changes that happen without a data update. Report unavailable facts explicitly. Test a
failed draw and a superseded read so neither describes an earlier chart as current.

Two independent consumers can use this information. A diagnostic can compare expected categories
with the labels that fit. A host can offer an optional **Describe chart** action. On activation,
attach an inspector, capture permitted facts, detach and pass the snapshot to a configured
description provider. Keep authorization with the host. No model call on mount, focus or refresh.

Keep an accessible name, a short summary, keyboard operation and equivalent access to the data
available without generation. Use a pre-existing [status region](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA22)
for brief progress and completion messages. Keep focus in place and put the
[long description](https://www.w3.org/WAI/tutorials/images/complex/) outside that region.
Label it with its range and capture time. Let the reader request an update or retry. Test with
screen reader users while the chart refreshes and while two requests finish out of order.

### What if we only want validation?

```ts
interface ValidationContributions extends FeatureContributions {
  renderer: {
    /** Checks an input against this renderer's authoring schema without drawing it. */
    validate(input: unknown): Promise<ValidationResult>;
  };
  handle: {
    /** Checks the original input of the current draw. */
    validate(): Promise<ValidationResult>;

    /** Checks a proposed edit against the original renderer without applying it. */
    validate(input: unknown): Promise<ValidationResult>;
  };
}
```

Validation can cache compiled validators by configuration and version. Return path-specific issues
for invalid input. Distinguish a failure to load the validator from a failed validation. Neither
feature requires the other. With both omitted, no public discovery methods, descriptive catalog
or schema compiler should be reachable through the default rendering imports.

A development build can import validation through a development-only entry. Inspect the production
module graph to verify exclusion. In particular, check single-file builds where a dynamic import
can still ship the validator. An application that accepts external input still needs a trusted
validation boundary in production.

The MCP Source can use build output without shipping the compiler to the App. Keep existing tool
argument shapes and the rules for discovering chart options until a contract change is approved.
Defer data compatibility queries and capability change notifications until a consumer needs them.

## Appendix E. Delivery and compatibility

### Grafana

**Drawing the same panel twice.** Open a dashboard with a Cartesian panel. Use Scenes to
mount the same plugin ID in the sidebar. Grafana's plugin loader should
reuse the loaded plugin. Expect two handles. Zooming or destroying one must leave the other alone.
Attach inspection to one and check that the other gains no methods. Record the resolved plugin IDs.
A built-in time series panel and a Cartesian plugin can draw similar charts using different code.

**Drawing Cartesian from two builds.** Now give a separately built app plugin its own
`createRenderer` with custom marks enabled. Leave marks disabled on the dashboard. Identical
imports can resolve to private copies in each build, even when both share React and ECharts.
Have Grafana resolve both requests to the same compatible family module and lazy loader.
Try a host-provided module mapping or a host service. Report an incompatible version explicitly.
A private fallback copy counts as a failed sharing test.

Run both cases through Grafana's production plugin loader. Try both mount orders, then mount both
concurrently in a fresh frame. Unmount and remount. Inspect emitted modules, fetched
resources, implementation identity and an initialization counter. A warm HTTP cache can hide
duplicate evaluation. Require one Cartesian initialization per compatible version in the frame.
Only the app should accept custom marks, regardless of mount order. Separate sandboxed frames
have their own module registries.

### Embedded HTML

Keep the host’s chart element responsible for subscriptions, attributes, automatic chart selection and
time range events. Start with its time series path. Create one renderer per page and keep one
handle per connected element. Recompute the chart model on each result because a change in frame
shape can change the selected visualization.

```ts
// Inside the element, after mapping the result to a spec and data.
if (!this.chart) {
  this.chart = renderer.render(this.container, spec, data);
} else if (this.specChanged(spec)) {
  this.chart.update(spec, data);
} else {
  this.chart.updateData(data);
}
```

Compare the effective spec with the last one applied. If the model selects an unsupported chart,
destroy the handle and use the existing drawing path. Exercise a switch to a sortable table and
back. On disconnect, unsubscribe, destroy the handle and clear the reference.

For a sandboxed page with a self-contained runtime, measure the cost
even on a page with no charts. Test a page with two time series, a public link and a PDF export.
Verify styles inside the shadow root, hover and legend behavior, a canceled zoom, an accepted
zoom that updates the host range once, and capture after the chart is ready. Block external
asset requests throughout.

### MCP Grafana

Give each App a separate build entry. Inline reachable dynamic imports in each production build.
For example, a single-entry Rolldown build can set
[output.codeSplitting](https://www.rolldown.rs/reference/Interface.OutputOptions#codesplitting)
to `false`. A promise remains a promise. Inlining can change evaluation order, so keep registration
explicit. A runtime switch between two configurations in one entry can ship the union of both.

**Full MCP App.** Build the full compatibility entry. The App reads a separate renderer resource through
the MCP host and evaluates the script in its iframe. Exercise the host resource read with browser
network access disabled. Verify the URI, hash, manifest, icons, styles, peer identities and chart
options against the same build. Check the error when the host lacks resource support. Exercise
toolbar slots, refresh, save and export after first draw under `renderer.6` and `renderer.7`.

**Open contract question.** [Chapter 7](7-delivery.md) describes an ES module bundled into
`app.html` under `delivery.1`. The App's separate resource and classic script differ from that
description. Resolve the discrepancy through a delivery contract review or a packaging change
before claiming conformance. This proposal leaves the current rule intact.

**Cost analysis App.** As a second entry, prototype a cost trend and a monthly spend stat.
The App owns billing queries, permissions, aggregation and comparison periods.

```ts
import { createRenderer } from '@grafana/viz-renderer/v2-unstable';
import { cartesian, stat } from '@grafana/viz-renderer/v2-unstable/families';

export const renderer = createRenderer({
  families: [cartesian(), stat()],
  features: [],
});
```

Route the new tool to its own App and authorized resources. Verify it can start without the
full App’s tool or bundle. Advertise only supported charts in the App's own metadata. Inspect the
build graph for unused families, the picker and validation code. Test a range change and a failed
query offline with fixture results.

### What fits in each build?

These are pilot measurements and proposed budgets. Record raw and compressed bytes for each
resource, including separately supplied dependencies. Compare like production builds. Check
resource limits against raw bytes, even if transport compression makes a download smaller.

| Consumer | Baseline | Proposed check |
| --- | --- | --- |
| Embedded HTML | Measure the existing embedded runtime before adding the renderer. | Keep chart-free pages at or below baseline. Measure the incremental cost of the first chart and require an agreed chart-page budget before rollout. |
| Full MCP App | Renderer at `bcf087c` measured 4,192,251 bytes, just 2,053 bytes below the limit. | Keep the renderer strictly below 4 MiB and `app.html` below 1.5 MiB. Run the existing resource tests on the packaged output. |
| Cost analysis App | Establish a baseline with the two-family build and pinned peers. | Require a smaller renderer than the full App under the same packaging conditions. Record the measured size as the regression budget before adding features. |

If the embedded build exceeds its budget, try including the chart implementation only on pages
that need it. Verify dynamically created elements still work before relying on that optimization.

### Which configuration implements the existing contract?

Call the explicit selection that satisfies all current rules the **full configuration**. Its
compatibility entry continues to implement [renderer-api.d.ts](renderer-api.d.ts). A smaller
configuration is useful to a panel but does not automatically conform to the MCP Renderer API.

| Existing surface | Responsibility of the compatibility entry | Evidence before switching |
| --- | --- | --- |
| Serialized spec and `update(spec)` | Decode the complete input on first draw and each update. Preserve theme, zone, notices, requested range and results. | The same valid and invalid inputs yield the same ordered states and notices. |
| `render(el, spec, options)` | Keep the current signature separate from the factory result. Return a handle synchronously. | Old callers work unchanged. Bad input reaches the documented error state. |
| Refresh and annotations | Install contract controls and preserve request IDs, busy state, completion, failure and timeout behavior. | Exercise host callbacks with and without host support. |
| Images and reports | Install both methods and preserve their ready-state and cancellation rules. | Compare outputs before and after update and destroy. |
| Options, presets and saving | Pair the selected renderer with the correct metadata. Preserve chart-to-panel mapping and fallback behavior. | Check model discovery, refresh and save against the same artifacts. |
| Delivery | Keep existing peers, sandbox behavior, manifests and resource hashes. | Run in a network-disabled iframe, including icons and interactions. |

For a concrete end-to-end fixture, start with [data-lines](fixtures/data-lines/result.json).
The tool chart is `timeseries`. Its panel ID is `grafana-echartscartesian-panel`. Its series type
is `line`. The family is Cartesian. Those four values answer different questions. Assemble the
envelope with [the tool arguments](fixtures/data-lines/args.json) under [the spec rules](2-viz-spec.md).
Pass it through both entry points. Compare field units, target identity, frame values, range,
notices and final state. Repeat after a data update. Verify that the alternative bar chart still
maps to Cartesian and retains its own options.

### How do old inputs continue to work?

1. Identify the input format and version before applying current defaults. Preserve the original
   envelope for diagnostics. A version outside the supported range follows the existing error path.
2. Decode the envelope, keeping panel ID, field configuration, query references, time ranges and notices.
   Map to a family using the registered panel map. Preserve unknown fields until the appropriate
   reader has handled them.
3. Run handwritten conversions in version order. Migrate common structure first, then family-owned
   paths, then selected feature-owned paths. Assign each path to one module. Moving a path requires
   an explicit conversion at the boundary. Never mutate the caller's object.
4. Check the normalized input against the active configuration. Missing support is distinct from an
   obsolete spelling. Never migrate an unsupported visualization to a different chart to make it draw.
5. For every supported old input, test the converted value, a second pass through the current reader,
   and the observable draw. Include omitted features, partial failures and unknown future fields.

A change to an individual panel option need not increment the global spec version. Keep panel
plugin versions and spec versions separate. Historical types are useful when writing migrations.
Historical JSON Schemas belong in fixture tests unless an application opts into reading them at runtime.
