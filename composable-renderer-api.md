# Using the renderer

[Back to the proposal](composable-renderer.md) · [All guides](composable-renderer.md#further-reading)

Create one renderer for each combination of families and features. Use the handle returned by each call to
`render` for the lifetime of that visualization. The [first example](composable-renderer.md#what-would-a-consumer-write)
shows the proposed imports and a complete update cycle.

## Which entry should I import?

Paths below are relative to `@grafana/viz-contract`. See [pilot imports](composable-renderer-rollout.md#which-imports-change) for the transition.

| Proposed export | Purpose |
| --- | --- |
| `@grafana/viz-contract` | Factory, lifecycle and type utilities. Includes `defineFamily`, `defineFeature` and `defineContribution`. The factory selects nothing by default. |
| `/families` | Named family factories such as `cartesian` and `heatmap` |
| `/features` | Named feature factories such as `introspection` and `validation` |
| `/react` | React lifecycle binding for a configured renderer |
| `/schema` | Build-time composition of selected JSON Schemas and agent descriptions |
| `/runtime` | Coordinate initialization when applications share ECharts |
| `/artifacts/*` | Versioned files for a particular distribution, such as the full MCP build |

## What belongs to a visualization, a draw and a host?

| Input | Examples | When it changes |
| --- | --- | --- |
| Configuration passed to the factory | Families, features, consumer customizations | When the app chooses a different set of capabilities |
| Visualization spec | Family, panel options, field configuration, title, target identities | When the author edits the visualization |
| Data | Frames by query, errors, effective range, capture time | When a query completes or data streams in |
| Host context and callbacks | Theme, time zone, toolbar slots, refresh requests | When the environment or host behavior changes |

Keep the requested range (such as “the last hour”) separate from the exact start and end
times of the returned data. Preserve the ordering of targets and the original
query references even when a query fails. A native Grafana adapter should accept data frames without
a JSON round trip. An MCP adapter decodes frame JSON at its boundary.

The factory returns a reusable configuration. Each `render` returns a distinct handle immediately.
Loading code and drawing can take longer. Each handle owns its selection, active view, pending
requests, listeners and cleanup. A late load for an earlier update cannot commit a stale draw.
Destroying a visualization leaves shared code registered and other instances unchanged.

## Why pass the spec and data separately?

Suppose a user edits the visualization while a query is running. When the results arrive,
`handle.updateData(results)` uses the latest spec. Calling `handle.update(oldSpec, results)`
would undo the edit. Use `update(spec, data)` when the definition itself changes.

**`updateData` replaces the current data snapshot.** It uses the most recently supplied spec,
even if its family code is still loading. It does not append rows or rerun a query. A streaming
host supplies the current window of data and discards responses for superseded queries. Keep
the handle, host callbacks and compatible interaction state. Apply the same state reporting,
refresh completion and stale-draw checks as a full update. Ignore calls after destruction.

## React

Create the renderer outside the component and pass it to `Viz` as a prop. When only data
changes, `Viz` calls `updateData`. When the spec changes, it calls `update` with both inputs.
A renderer change releases the old handle. Test unmount during a pending draw and React Strict Mode remounts.

```tsx
import { Viz } from '@grafana/viz-contract/react';

function Latency({ spec, data }: LatencyProps) {
  return <Viz renderer={renderer} spec={spec} data={data} />;
}
```

## Linking visualizations

**Future example.** A hover in one visualization could highlight the same service in another. This proposed feature
would give the renderer a default interaction scope. The host decides which visualizations to link.

```ts
import { interactions } from '@grafana/viz-contract/features';

const renderer = createRenderer({
  families: [cartesian()],
  features: [interactions()],
});

const requests = renderer.render(el1, requestsSpec, data);
const latency = renderer.render(el2, latencySpec, data);
renderer.link(requests, 'hover', latency, 'highlight', { by: 'service' });
```

Each call to `render()` mounts one visualization. With `interactions()` installed, the renderer
is the default scope. Call `renderer.createScope()` for an independent group of visualizations using the
same configuration. Neither case requires a new top-level factory.

- **Families** translate gestures into events such as hover, selection and range changes. Preserve
  references to the contributing fields and rows, including when one mark represents many rows.
  Expose the effects each family can apply, such as highlighting a series.
- **Core** lets features subscribe to those events on a specific mount. Keep subscriptions valid
  across redraws, discard events from superseded draws and release listeners on disposal.
- **The feature** contributes `link()` and `createScope()`. It owns field matching, interaction
  state and propagation between visualizations, including preventing a received highlight from echoing
  back to its source.

For a harder case, let the host place a table next to a histogram. Match a selected table
field using Grafana's override matcher semantics, read the selected values and compare them
with a label on the target series. Recompute bins from the matching observations. Test a late
mount, a refresh and clearing the selection while retaining the histogram's own filters.
The host owns layout and query changes. Test aligned axes, shared legends and coordinated
capture separately before assuming links cover every composite layout.

Test the same visualizations without `interactions()`. Local hover and tooltips should still work.
The inferred renderer should omit `link` and `createScope`. Verify that the build drops the coordination
code and any matcher dependencies used only for linking.

## What if we wanted to stream data?

A host can pass the latest five minutes of data on every refresh. If it receives only the
new observations, a future feature could maintain the window for it.

```ts
import { streaming } from '@grafana/viz-contract/features';

const live = renderer.injectFeatures(streaming({ window: '5m' }));
const handle = live.render(el, spec, initialData);
const subscription = batches.subscribe(batch => handle.appendData(batch));

// When the panel unmounts:
subscription.unsubscribe();
handle.destroy();
```

The app owns the subscription. The feature buffers new observations, drops expired points
and sends a snapshot through `updateData`. Only handles created by the derived renderer
have `appendData`. A later optimization could update Cartesian incrementally without
changing the consumer code.

Compare both paths when the oldest point was the maximum. The axes, tooltip values and
exported image should agree. Decide how to handle late data, corrections, slow consumers
and a full snapshot arriving while a batch is pending before committing to the API.
