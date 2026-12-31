# Implementing families and features

[Back to the proposal](composable-renderer.md) · [All guides](composable-renderer.md#further-reading)

A family defines how to draw related visualizations. A feature adds behavior at a hook the family or core exposes.
The renderer matches the two when the application calls `createRenderer()`. These are
examples of what an app could import. Features are off by default.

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

## A family owns the drawing path

A descriptor tells the renderer how to identify a family and where to load its drawing code.
The drawing code can stay out of the initial download.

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

## A feature owns its applicability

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

This sketch shows only the family processors. [The type example](composable-renderer-types.md)
shows the methods contributed to the renderer and handle.

The family IDs tell the renderer where the feature applies. Use type-only imports for family interfaces. A feature
does not import a family adapter. If a variant pulls in a large dependency, expose that variant as
a separate import. A runtime lookup by family ID does not guarantee the bundler can drop the other
entries of the same feature.

The [execution plan](#how-do-we-assemble-a-renderer) selects these processors once.
The family applies the result in its existing draw path.

Build a fresh option per draw. Processors must leave input frames and the caller's spec intact.
Apply hard limits last so a feature cannot turn animation back on for a preview or a series that
cannot afford it. ECharts may include animation machinery in its core. Measure the effect of
removing our feature before claiming a byte saving.

## A feature can also extend the renderer itself

A toolbar item has no reason to know which library draws the visualization.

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

## How do we assemble a renderer?

Treat `createRenderer()` like a compiler. It turns the selected descriptors into an immutable
plan for each family and a set of methods for this renderer. It combines functions without
generating code or loading a drawing engine.

1. Read literal IDs and descriptors synchronously. Reject duplicate family IDs, panel mappings,
   feature IDs and competing registrations for a public method or option path. Name both contributors.
2. For each selected family, look up that key in each selected feature. Keep matching contributions
   in declaration order. A feature can support more families than the consumer imports. An
   unmatched entry adds no options. Report a family-only feature with no matches during development.
3. Collect renderer-wide contributions once. Keep the resulting registration plan private to this
   renderer. If introspection is present, derive its public description from the plan.
4. Resolve each visualization to its family before loading code. Load the selected implementation on first
   use. Share concurrent loads for the same module and clear a rejected load so a later draw can retry.
5. For every draw, apply the plan to the current inputs. A failed plugin must not leave a partially
   updated visualization claiming to be ready. Propagate failures through the relevant state and notice rules.
6. Dispose per-handle resources on destroy. Cancel or ignore pending work owned by that handle.
   A failed or destroyed handle cannot cancel another handle's load.

A configuration error is a programming error at construction. A bad external spec is an input
error at draw time. In particular, preserve the error order in [States and notices](4-states-and-notices.md)
and the throw behavior of `renderer.3` for the contract entry.

For example, the ECharts adapter could use this plan. Leave an empty phase undefined, use a
single processor directly and compose multiple processors in declaration order. Keep any
per-instance state in the session passed to the functions. For a lazy implementation, the plan
can hold a loader and resolve the selected functions once on first use.

```ts
interface FamilyPlan {
  prepareData?: PrepareData;
  configure?: ConfigureOptions;
  initializeInstance?: InitializeInstance;
  subscribe?: Subscribe;
  dispose?: Dispose;
}

function draw(plan: FamilyPlan, input: DrawInput, session: VisualizationSession) {
  const { adapter, instance, context } = session;
  const data = plan.prepareData?.(input.data, context) ?? input.data;
  const option = adapter.buildOptions(input.spec, data);
  plan.configure?.(option, context);
  adapter.applyRenderingLimits(option, context);
  instance.setOption(option);
}
```

Only the family commits the option. The sketch omits its existing scheduling and state
preservation logic. An ordinary draw never searches a feature registry. A data-dependent
decision still belongs at draw time. For example, a new snapshot may cross an animation limit.

## How often does an extension point run?

For each new hook, document what triggers it, how often it runs and what invalidates cached work.
With 500 series of 1,000 points, ten processors called once per draw make ten calls. Put the
same loop inside point conversion and it makes five million.

| Extension point | Frequency | Performance expectation |
| --- | --- | --- |
| Feature installation | Once per renderer | Resolve conflicts, order and applicability. Reuse the plan across mounts and scopes. |
| Family loading | First use of a compatible implementation | Share pending loads. Keep instance state out of shared modules. |
| Initialization | Once per mount | Install only selected listeners. Release them on disposal. |
| Data preparation | Per relevant input change | Reuse unchanged frames. Avoid extra scans, copies and repeated field overrides. |
| Option processing | Per required draw | Run only selected processors on the same fresh option. Preserve a single coordinated commit. |
| Series configuration | Per series | Resolve field bindings when their inputs change. Measure work on wide frames. |
| Point conversion | Per observation | Select a specialized converter before the loop. Avoid generic feature dispatch and extra objects per point. |
| Hover and pointer events | Potentially many times per frame | Route directly to subscribers. Coalesce transient updates when safe. Avoid full option rebuilds for highlights. |
| Inspection and diagnostics | On demand | Read the completed draw without redrawing. Defer summaries and schema loading until requested. |

For example, an unchanged series can use its row index directly. If a selected interaction
needs to trace a histogram bin back to its observations, keep a compact mapping for that
case. Measure its memory cost separately from the ordinary series path.

## Where should a consumer configure animations?

A dashboard may want to turn off animations for every visualization it created. A panel author may also
want to animate a single visualization. We can express both without adding an animation option to every
call to `createRenderer`.

```ts
const renderer = createRenderer({
  families: [cartesian(), geo()],
  features: [animations({ enabled: true, duration: 300 })],
});

const handle = renderer.render(el, line, data);
handle.setAnimationsEnabled(false);
renderer.setAnimationsEnabled(false);
```

Pass defaults to the feature factory. A top-level `config` contribution would give us a second
place to configure the same feature, and two unrelated features could claim the same key.
Keep `renderOptions` for inputs specific to a mount, such as a host callback.

For a draw that supports animation, resolve each setting in the following order.

1. Start with the feature defaults. Apply any explicit settings from the spec.
2. A handle override wins over the definition for that mount. Clear the override when the
   handle starts drawing a different family.
3. Disabling animation on the renderer suppresses it on all its current and future mounts.
   Re-enabling it lifts that restriction and preserves individual preferences.
4. Respect reduced motion and the adapter's rendering limits regardless of those preferences.

The proposed setters affect subsequent draws. They do not rewrite the spec or promise to stop a
transition in progress. The handle can change family on update, so its method set stays stable.
On a family without an animation contribution the setter has no effect. A second renderer sharing
the same Cartesian module has independent settings. Omitting the feature removes both setters.

## Which work belongs in ECharts?

Use native series installers and lifecycle hooks for work that needs ECharts' layout or rendering
phases. For example, label placement can use a layout hook. A host toolbar item has no reason to
use one. Prefer a renderer-local processor for a per-consumer option such as animation.

ECharts extension registration is shared by users of the same ECharts runtime. Install compatible
extensions once per runtime. Respect initialization order where an extension must precede a native
installer. Avoid global hooks that close over a particular renderer's configuration. If a global
hook is unavoidable, dispatch on state local to the instance and remove that state on disposal. A lazy feature
cannot retroactively install an early hook. Require it during host initialization or reject that
combination with an actionable error.

For [portable custom marks](https://github.com/grafana/viz-contract/issues/201), a feature could supply
a renderer for bounded drawing instructions. Resolving an unsupported mark and its declared fallback
must still work when the feature is absent. The representation, allowed primitives, limits and notice
rules remain open in that issue. This proposal grants no ability to run code supplied in a spec.

## Can an application supply its own family and feature?

Suppose an application already draws a calendar with SVG. It wants to reuse the drawing in two
places, with a different query in each. The calendar and an optional weekend highlight can live
in the application. The renderer only needs the descriptors the application passes in.

```ts
import { createRenderer } from '@grafana/viz-contract';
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
visualization's time zone and the resolved style. Apply returned style changes in feature order before
drawing the cell. The feature owns the weekend rule. A failed hook fails that draw. Neither the
core nor the calendar needs to know the feature's ID.

**Test the package boundary.** Build the example outside the renderer using only the proposed
exports. Check that the SVG build brings in no React, Grafana UI or ECharts. Then add Cartesian
in a second build. TypeScript should accept the highlight option only on a calendar with the
feature enabled. Reject duplicate IDs at construction. Keep family-specific operations scoped
to a compatible handle or require an explicit capability check. The [type sketch](composable-renderer-types.md)
currently combines handle methods across the renderer, so it only proves option scoping here.

**Test an asynchronous adapter.** Deliver two snapshots before the first paint finishes. Only
the latest draw can report ready. Destroy the visualization during a pending draw and verify cleanup.
If the adapter uses an isolated frame, the host validates messages, controls access and owns
teardown. Features cannot grant permissions. A saved spec selects an installed family. It cannot
supply executable code or a module URL.

This pilot covers trusted imports chosen by the application. It leaves package discovery, a stable
third-party API and interchange of new visualization types for separate decisions.

## How do we add a feature without adding a package export?

Keep one public entry for features and one for families. Adding a feature changes the named
exports of `features/index.ts`. It does not require another path in `package.json`.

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

## What can we build in parallel?

Could one team recommend visualizations from a set of frames while another adds a prediction band
to Cartesian? A third team should be able to evaluate both on the same tasks. The pilot should
tell us where the proposed API already gives each team a place to start and where they need a
shared hook. We can test that before we finish any of the three features.

| Work | Start independently | Shared work needed to integrate |
| --- | --- | --- |
| Data semantics and recommendations | Contribute a renderer method that ranks the selected families using frames, metric metadata and a question. Test without mounting a visualization. | Agree on how a family describes required inputs and how to report missing evidence. |
| Layers and custom marks | Prototype a band on a single Cartesian plot. | Let the family expose scales, drawing order and hit testing. Define a fallback for hosts that cannot draw the mark. |
| Statistics and linked selections | Compute bins from a fixture and test a selection against the original observations. | Specify when filters run, how derived data retains source fields and rows, and how to rebind after a refresh. |
| Diagnostics and accessible descriptions | Exercise both against a fixture describing a completed draw. | Let both read [the same resolved facts](composable-renderer-inspection.md#what-did-the-renderer-actually-draw) from a live handle. |
| Evaluation | Compare structured visualizations and hand-written or generated drawings on fresh tasks using the same data and viewport. | Add checks against resolved facts as they become available. Keep scoring outside the renderer. |

Build the recommendation and band examples separately, then together. Verify the first works
without loading a drawing engine, the second ships without recommendation code, and combining
them preserves the same visualization lifecycle. If a new hook is necessary, document its inputs,
ordering, failure behavior and cleanup against a real consumer. Avoid designing all hooks up front.
