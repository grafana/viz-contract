# Delivery and compatibility

[Back to the proposal](composable-renderer.md) · [All guides](composable-renderer.md#further-reading)

Run these checks in the consuming application. A playground pass cannot prove that independent
plugins share code or that an offline app includes every asset it needs. For each host, record
the builds, inputs, expected behavior and fallback before switching.

## Grafana

**Drawing the same panel twice.** Open a dashboard with a Cartesian panel. Use Scenes to
mount the same plugin ID in the sidebar. Grafana's plugin loader should
reuse the loaded plugin. Expect two handles. Zooming or destroying one must leave the other alone.
Attach inspection to one and check that the other gains no methods. Record the resolved plugin IDs.
A built-in time series panel and a Cartesian plugin can draw similar visualizations using different code.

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

## Embedded HTML

Keep the host’s custom element responsible for subscriptions, attributes, automatic visualization selection and
time range events. Start with its time series path. Create one renderer per page and keep one
handle per connected element. Recompute the model on each result because a change in frame
shape can change the selected visualization.

```ts
// Inside the element, after mapping the result to a spec and data.
if (!this.handle) {
  this.handle = renderer.render(this.container, spec, data);
} else if (this.specChanged(spec)) {
  this.handle.update(spec, data);
} else {
  this.handle.updateData(data);
}
```

Compare the effective spec with the last one applied. If the model selects an unsupported visualization,
destroy the handle and use the existing drawing path. Exercise a switch to a sortable table and
back. On disconnect, unsubscribe, destroy the handle and clear the reference.

For a sandboxed page with a self-contained runtime, measure the cost
even on a page with no visualizations. Test a page with two time series, a public link and a PDF export.
Verify styles inside the shadow root, hover and legend behavior, a canceled zoom, an accepted
zoom that updates the host range once, and capture after the visualization is ready. Block external
asset requests throughout.

## MCP Grafana

Give each App a separate build entry. Inline reachable dynamic imports in each production build.
For example, a single-entry Rolldown build can set
[output.codeSplitting](https://www.rolldown.rs/reference/Interface.OutputOptions#codesplitting)
to `false`. A promise remains a promise. Inlining can change evaluation order, so keep registration
explicit. A runtime switch between two configurations in one entry can ship the union of both.

**Full MCP App.** Build the full compatibility entry. The App reads a separate renderer resource through
the MCP host and evaluates the script in its iframe. Exercise the host resource read with browser
network access disabled. Verify the URI, hash, manifest, icons, styles, peer identities and visualization
options against the same build. Check the error when the host lacks resource support. Exercise
toolbar slots, refresh, save and export after first draw under `renderer.6` and `renderer.7`.

**Open contract question.** [Chapter 7](7-delivery.md) describes an ES module bundled into
`app.html` under `delivery.1`. The App's separate resource and classic script differ from that
description. Resolve the discrepancy through a delivery contract review or a packaging change
before claiming conformance. This proposal leaves the current rule intact.

**Cost analysis App.** As a second entry, prototype a cost trend and a monthly spend stat.
The App owns billing queries, permissions, aggregation and comparison periods.

```ts
import { createRenderer } from '@grafana/viz-contract';
import { cartesian, stat } from '@grafana/viz-contract/families';

export const renderer = createRenderer({
  families: [cartesian(), stat()],
  features: [],
});
```

Route the new tool to its own App and authorized resources. Verify it can start without the
full App’s tool or bundle. Advertise only supported visualizations in the App's own metadata. Inspect the
build graph for unused families, the picker and validation code. Test a range change and a failed
query offline with fixture results.

## What fits in each build?

These are pilot measurements and proposed budgets. Record raw and compressed bytes for each
resource, including separately supplied dependencies. Compare like production builds. Check
resource limits against raw bytes, even if transport compression makes a download smaller.

| Consumer | Baseline | Proposed check |
| --- | --- | --- |
| Embedded HTML | Measure the existing embedded runtime before adding the renderer. | Keep pages without visualizations at or below baseline. Measure the cost of the first visualization against an agreed budget before rollout. |
| Full MCP App | Renderer at `bcf087c` measured 4,192,251 bytes, just 2,053 bytes below the limit. | Keep the renderer strictly below 4 MiB and `app.html` below 1.5 MiB. Run the existing resource tests on the packaged output. |
| Cost analysis App | Establish a baseline with the two-family build and pinned peers. | Require a smaller renderer than the full App under the same packaging conditions. Record the measured size as the regression budget before adding features. |

If the embedded build exceeds its budget, try including the renderer only on pages
that need it. Verify dynamically created elements still work before relying on that optimization.

## Which configuration implements the existing contract?

Call the explicit selection that satisfies all current rules the **full configuration**. Its
compatibility entry continues to implement [renderer-api.d.ts](renderer-api.d.ts). A smaller
configuration is useful to a panel but does not automatically conform to the MCP Renderer API.

| Existing surface | Responsibility of the compatibility entry | Evidence before switching |
| --- | --- | --- |
| Serialized spec and `update(spec)` | Decode the complete input on first draw and each update. Preserve theme, zone, notices, requested range and results. | The same valid and invalid inputs yield the same ordered states and notices. |
| `render(el, spec, options)` | Keep the current signature separate from the factory result. Return a handle synchronously. | Old callers work unchanged. Bad input reaches the documented error state. |
| Refresh and annotations | Install contract controls and preserve request IDs, busy state, completion, failure and timeout behavior. | Exercise host callbacks with and without host support. |
| Images and reports | Install both methods and preserve their ready-state and cancellation rules. | Compare outputs before and after update and destroy. |
| Options, presets and saving | Pair the selected renderer with the correct metadata. Preserve the mapping from `chart` to panel ID and fallback behavior. | Check model discovery, refresh and save against the same artifacts. |
| Delivery | Keep existing peers, sandbox behavior, manifests and resource hashes. | Run in a network-disabled iframe, including icons and interactions. |

For a concrete end-to-end fixture, start with [data-lines](fixtures/data-lines/result.json).
The tool result sets `chart` to `timeseries`. Its panel ID is `grafana-echartscartesian-panel`. Its series type
is `line`. The family is Cartesian. Those four values answer different questions. Assemble the
envelope with [the tool arguments](fixtures/data-lines/args.json) under [the spec rules](2-viz-spec.md).
Pass it through both entry points. Compare field units, target identity, frame values, range,
notices and final state. Repeat after a data update. Verify that the alternative bar chart still
maps to Cartesian and retains its own options.

## How do old inputs continue to work?

1. Identify the input format and version before applying current defaults. Preserve the original
   envelope for diagnostics. A version outside the supported range follows the existing error path.
2. Decode the envelope, keeping panel ID, field configuration, query references, time ranges and notices.
   Map to a family using the registered panel map. Preserve unknown fields until the appropriate
   reader has handled them.
3. Run handwritten conversions in version order. Migrate common structure first, then family-owned
   paths, then selected feature-owned paths. Assign each path to one module. Moving a path requires
   an explicit conversion at the boundary. Never mutate the caller's object.
4. Check the normalized input against the active configuration. Missing support is distinct from an
   obsolete spelling. Never silently substitute another visualization type.
5. For every supported old input, test the converted value, a second pass through the current reader,
   and the observable draw. Include omitted features, partial failures and unknown future fields.

A change to an individual panel option need not increment the global spec version. Keep panel
plugin versions and spec versions separate. Historical types are useful when writing migrations.
Historical JSON Schemas belong in fixture tests unless an application opts into reading them at runtime.
