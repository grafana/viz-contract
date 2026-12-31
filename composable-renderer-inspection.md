# Inspecting a live visualization

[Back to the proposal](composable-renderer.md) · [All guides](composable-renderer.md#further-reading)

The panel owns the mounted visualization. When someone asks Assistant for help, the panel can load
inspection tools and attach them to the current handle. A second render could lose the user’s
zoom or reproduce a different error.

## Add inspection on demand

The panel registers two small factories. Calling an inspection method for the first time
loads its implementation.

```ts
import { introspection, validation } from '@grafana/viz-contract/features';

const assistantRenderer = renderer.injectFeatures(introspection(), validation());
const inspection = assistantRenderer.attach(handle);

try {
  const capabilities = await inspection.capabilities();
  const schema = await inspection.schema();
  const current = await inspection.validate();
  // Assistant proposes an edit. Check it before offering it to the user.
  const proposed = await inspection.validate(proposedSpec);
} finally {
  inspection.detach();
}
```

`injectFeatures` returns a new renderer with the same conflict checks as passing those
features to `createRenderer` in order. The original renderer and its handles keep their APIs.
Use the derived renderer to draw new visualizations or pass a handle from the original
renderer to `attach`. Detaching releases the inspector and leaves the visualization running.

## What does the attached view describe?

Always describe the **original visualization**. If Assistant knows how to draw custom marks and the panel
does not, suggesting a custom mark gives the user a configuration they cannot apply. Derive the
schema and allowed edits from the panel's configuration. Report which of its operations are
available given the current data, host callbacks and draw state. Keep the inspector's own methods
out of that inventory.

For a failed draw, validate the original input before defaults or migrations hide the mistake.
If the family cannot be resolved, return the source renderer's authoring schema and the diagnostic
for the invalid selection. Never guess a family. Validation returns issues with paths so the host can identify which fields to correct.
The host decides which inputs and diagnostics Assistant may read. An attachment grants no permission to export data or apply an edit.

## Which features can attach?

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

Check the **added** features for attachment support. Existing features already run on the visualization.
When the added feature tuple is known, expose `attach` only if all additions support it. Check
again at runtime for dynamically chosen features. If a hook fails, release earlier hooks in
reverse order and leave the original handle usable.

To test isolation, attach two inspectors to the same handle. Detach one, update the
visualization and destroy it during validation. The remaining inspector should see the update, reject
the stale result and release its listeners. Verify that only the update triggered a draw.

## How does Assistant find the right Grafana panel?

**The panel owns the handle and injects the features.** Assistant asks Grafana to open an
inspection session for the selected panel. Only the panel knows which renderer created the
handle, which features it enabled and which visualization the user zoomed.

The native panel and renderer adapter already share React drawing code. The native panel needs
a handle for the visualization it already displays.
Extract the lifecycle behind `renderer.render()` into a session that both adapters use.

```text
Grafana PanelPlugin → native React adapter ─┐
                                           ├→ session → family + features
renderer.render()   → DOM adapter ──────────┘
```

Each mount gets one session. In Grafana, render the visualization in the existing React tree.
Calling `renderer.render()` inside the panel would create a second root. Keep Grafana's theme,
data links, refresh callbacks and panel context. Pass prepared frames through directly and apply
field overrides once. Retain the original options separately so validation can explain an invalid
edit even if normalization or drawing fails.

Here is the proposed wiring. The hooks and Scene methods are pseudocode. They belong to the
Grafana integration and don't require new public exports from the renderer.

```tsx
import { introspection, validation } from '@grafana/viz-contract/features';

const renderer = createRenderer({
  families: [cartesian()],
  features: [customMarks()],
});

function Panel(props: PanelProps) {
  const session = useVisualizationSession(renderer, props);

  usePanelInspectionProvider(session, () => {
    const inspector = renderer.injectFeatures(introspection(), validation());
    return inspector.attach(session.handle);
  });

  return <VisualizationSurface session={session} />;
}
```

1. **Register on mount.** After React commits the mount, register the callback on the panel's
   Scene object. Give each registration a unique token. Keep it stable across data and option
   updates. Register before the first successful draw so the inspector can explain a failed draw.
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

### What should the Grafana integration test prove?

| Scenario | Expected result |
| --- | --- |
| Zoom one of two repeated panels, then inspect it | Only the selected instance answers. Zoom survives. Query, draw and mount counts stay unchanged. |
| Open Assistant on a failed first draw | Validation identifies the original invalid field. Repairing it updates the same session. |
| Refresh data while validation is pending | Reject the stale result. A new call sees the latest draw. Field overrides still apply once. |
| Switch panels, revoke access or remount with the same panel ID during inspection | No late result reaches Assistant. Old cleanup leaves the new provider usable, including under React Strict Mode. |
| Open a dashboard without inspecting anything | No inspection implementation or schema downloads. Opening an inspector leaves the panel's feature set unchanged. |

## What can an agent discover?

An agent choosing a visualization needs to know what it can author. Once the visualization
is on screen, the agent might ask whether it can export an image right now. The renderer
answers the first question. The handle answers the second. Use JSON Schema Draft 2020-12, the dialect of the [visualization spec](schemas/viz-spec.schema.json).
These result types are proposals.

```ts
interface IntrospectionContributions extends FeatureContributions {
  renderer: {
    /** Returns the JSON Schema for all specifications supported by this renderer. */
    schema(): Promise<JSONSchema>;

    /** Describes the families, features and operations supported by this renderer. */
    capabilities(): Promise<RendererCapabilities>;
  };

  handle: {
    /** Describes the current visualization or one option at a JSON Pointer in its spec. */
    schema(scope?: { path: string }): Promise<JSONSchema>;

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
it can animate a Cartesian visualization. On a Geo handle it finds no animation options. While that visualization
is drawing, the handle can report `toImage` as unavailable and explain that it needs a completed draw.
Once ready, the operation becomes available without a change of schema. With image export omitted,
the operation is absent. Describing an operation does not authorize the agent to call it.

All four methods return promises so implementations can defer loading descriptions and schemas.
Cache renderer metadata by configuration and supported spec version. Associate handle results with
a draw. Discard stale results if an update or destroy overtakes a request. Read availability from
current state, including host callbacks. Do not include raw query results in capability descriptions.

## What if the agent runs somewhere else?

“Can I animate this visualization?” can often be answered from the saved spec and the app’s
renderer configuration. “Why isn’t it animating right now?” may depend on a setting
the user changed after the visualization mounted. We want the first question to work offline
and the second to reach the right visualization when it’s available.

**Support discovery without a browser.** A build script or worker should be able to
[generate the authoring schema](composable-renderer-types.md#three-ways-to-use-the-same-definitions)
and list supported capabilities from the selected descriptors without a DOM or drawing
engine. Match that metadata to the deployed configuration and spec version. If the visualization
is unreachable, report live availability as unknown.

**Keep the handle where the visualization runs.** A host can forward an inspection request from
a worker or another frame. The host checks access, resolves the selected mount and calls
the inspector there. It discards the reply if the mount, draw or permissions changed.
The host chooses the transport. The renderer needs no messaging API.

**Return plain JSON.** Schemas, capability descriptions and validation issues should
survive a JSON round trip. Return operation names and availability. Keep callbacks,
handles, DOM nodes and raw data local.

**Let callers ask about one option.** For example, a host could answer a request about
animation settings with a scoped schema.

```ts
const settings = await inspector.schema({ path: '/panelOptions/animations' });
```

The path points into the spec. Resolve it against the active family and return the
option’s schema with the definitions it references. Report an unsupported path explicitly.
An empty argument list still returns the visualization’s full authoring schema. Validate a proposed
edit against the complete spec so constraints on related fields still apply.

Test this with the same configuration in a headless process and a browser. Compare the
supported families, then request the animation schema across a message channel. Verify
that its references resolve after serialization and that switching visualizations mid-request
discards the old reply.

## What if we only want validation?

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
argument shapes and the rules for discovering options until a contract change is approved.
Defer data compatibility queries and capability change notifications until a consumer needs them.

## What did the renderer actually draw?

Consider a user who zoomed in on a jump in latency and hid two services. The schema lists possible
options. The spec alone cannot tell us which three minutes the user can see or which series
remain. Try a read-only `resolved()` method on the introspection handle. Keep it off the
renderer, which has no current draw. Try this separately from schema discovery and validation.

Have the family report the effective range, units, scales, bounds, stacking, visibility and data
gaps from the decisions that produced the visualization. Derive requested summaries such as a peak and
its time from the visible observations. Identify the draw and view state, including zoom and
legend changes that happen without a data update. Report unavailable facts explicitly. Test a
failed draw and a superseded read so neither describes an earlier visualization as current.

Two independent consumers can use this information. A diagnostic can compare expected categories
with the labels that fit. A host can offer an optional **Describe visualization** action. On activation,
attach an inspector, capture permitted facts, detach and pass the snapshot to a configured
description provider. Keep authorization with the host. No model call on mount, focus or refresh.

Keep an accessible name, a short summary, keyboard operation and equivalent access to the data
available without generation. Use a pre-existing [status region](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA22)
for brief progress and completion messages. Keep focus in place and put the
[long description](https://www.w3.org/WAI/tutorials/images/complex/) outside that region.
Label it with its range and capture time. Let the reader request an update or retry. Test with
screen reader users while the visualization refreshes and while two requests finish out of order.
