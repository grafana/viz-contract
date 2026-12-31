# How we’ll refactor dataviz and keep standalone working

[Back to the proposal](composable-renderer.md) · [All guides](composable-renderer.md#further-reading)

We want to keep shipping fixes to existing consumers while we learn whether the new API works.
Start by moving Cartesian and the time range selector behind the existing exports.
Then expose those same pieces to the playground through the new API. Keep shipping
`/standalone` from the full configuration until consumers have a tested replacement.

[Builds](#what-has-to-keep-working) · [PR sequence](#refactor-behind-the-existing-entry-points) · [Playground](#make-the-playground-the-first-consumer) · [Rollout](#when-can-we-switch-consumers) · [Versioning](#is-this-a-v2-of-the-contract)

Here **v1** means the npm exports already on main. **v2-unstable** names an experimental import
path in the same package. It changes neither the serialized `specVersion` nor the contract major.

## Which imports change?

The [API guide](composable-renderer-api.md#which-entry-should-i-import) shows the proposed
destination. Use these paths in dataviz while both APIs ship together.

| Import | During the pilot | After migration |
| --- | --- | --- |
| `createRenderer` | `@grafana/viz-renderer/v2-unstable` | `@grafana/viz-contract` |
| `cartesian` | `@grafana/viz-renderer/v2-unstable/families` | `@grafana/viz-contract/families` |
| `timeRangeSelector` | `@grafana/viz-renderer/v2-unstable/features` | `@grafana/viz-contract/features` |

Use the same prefix change for `/react` and `/schema`.

## Keep the v1 API stable

Keep the root, `/standalone`, `/runtime`,
`/echarts`, `/echarts/defaults` and existing artifact paths intact. Preserve their declarations,
peer requirements, loading behavior and observable results. Compare the packed package with the
reference in CI. Exercise real imports and type-check existing consumer examples. Generated filenames
and hashes can change when the implementation changes.

Keep the proposed React binding under the experimental path. Close the v1 proposal.
Carry its lifecycle work, Strict Mode tests and useful timing experiments into the experimental
API. Adding `VizStandalone` now would give us another public entry to migrate before we know
whether consumers need it.

We should add the following guidance to the renderer package's `AGENTS.md`.

> Keep existing v1 exports, types and behavior compatible. Fix regressions and maintain the current
> contract through the shared implementation. Put new renderer APIs and opt-in behavior under
> `@grafana/viz-renderer/v2-unstable` or its subpaths. Do not add new v1 entry points, options or
> methods. Test the packed v1 package and run playground parity tests for every migrated path.

## What has to keep working?

There are two ways to ship the same v1 renderer. A change can pass the sandbox tests
and still break the file an offline app loads. Follow both paths from `src/renderer/index.ts`
in `plugins/packages/@plugins/grafana-echarts` in dataviz.

```mermaid
flowchart TD
  A["v1 render"] --> B["webpack.renderer.config.ts"]
  B --> C["dist-renderer/renderer.js with external peers"]
  C --> D["renderer-standalone.mjs adds dependencies and seeds the icon cache"]
  D --> E["webpack.renderer-npm.config.ts"]
  E --> F["/standalone · one self-contained module"]
  A --> G["renderer-npm.mjs builds the source again with esbuild"]
  G --> H["npm root · shared peers and lazy chunks"]
```

The root build substitutes `adapters/echarts/sharedRegistry.ts` for the usual ECharts
registration and loading code. Standalone has to include everything it will use, including
icons. Keep both builds intact while we change the code behind `render`. Asking existing
standalone consumers to change bundlers would defeat the purpose of a gradual migration.

## Refactor behind the existing entry points

Start with a series of small PRs. Each should leave v1 releasable. Stop after the first
family and feature to decide whether the API, bundle sizes and update costs justify moving
the rest. Paths below are relative to the ECharts package unless indicated otherwise.

### 1. Test what we ship

Pin a known good npm tarball, browser, theme, viewport, fixtures and peer versions.
Build a candidate tarball from the same commit to check the comparison itself.
Include a broken input followed by a valid update.

- **Standalone.** In a clean page with no Grafana globals or peer packages, load the packed
  `/standalone` file and block further network access. Fail on attempted requests as well as
  missing UI. Draw a visualization, open the time controls and table view, check icons, refresh,
  resize, export an image, destroy and mount again. Exercise each family cold so earlier
  ECharts registrations cannot mask a missing import.
- **Root.** Install the packed package with its supported peers in a separate fixture.
  Load Cartesian, then a different family. Check which chunks load and that another
  Cartesian visualization reuses the registration. Compare the same visualization and callback results
  with the reference build.
- **Both.** Check the export map, declarations, versions, optional controls and generated
  artifacts. Run the reference and candidate in separate browser contexts. Keep these
  tests running on every extraction, including changes confined to shared panel code.

Run the existing checks from `plugins/` in dataviz.

```sh
pnpm --filter @plugins/grafana-echarts run build:renderer-npm
pnpm --filter @plugins/grafana-echarts run check:renderer
pnpm --filter @plugins/grafana-echarts run test:ci
pnpm --filter @plugins/grafana-echarts run test:renderer-sandbox
```

The npm build already runs `scripts/check-renderer-npm.mjs`, which checks for imports
left in standalone. The sandbox exercises the intermediate contract build. Add the packed
browser tests above to CI so we also exercise the final bundling step.

### 2. Separate renderer setup from mounting a visualization

Today the private `createRenderer` in `src/renderer/handle.tsx` mounts one visualization.
Rename it to `mountVisualization` first. Move the choice of adapters and table view out of the
mount function into a reusable v1 configuration assembled by `src/renderer/index.ts`.
Keep the public `render(el, spec, options)` and `handle.update(spec)` signatures intact.

Split the combined input inside the v1 adapter. Trace parsing in `prepare.ts`, panel
defaults and frame conversion in `toPanelProps.ts`, family preparation and field
overrides. Preserve the order of errors, migrations, transformations and notices.
Apply overrides once. A native panel can already supply prepared frames.

**Check** that two visualizations share configuration but have independent ranges, legend
selections, table state and pending requests. Mounting again on the same element must
clean up the old observer, callbacks and pending exports.

### 3. Move Cartesian first, still behind v1

Two registries list the available families. Moving only one leaves a minimal consumer
with a dependency on every family.

1. In `src/renderer/adapters/echarts/index.tsx`, separate the Cartesian panel mapping,
   defaults, migrations and preparation from the list of plugins. Preserve the setup
   import that initializes registries before plugin modules read them.
2. Follow `src/lib/echarts/charts/moduleFamily.ts`, `src/lib/echarts/loadFamily.ts`
   and the root build's shared registry. Give Cartesian a direct path to its option
   builder and ECharts modules. Keep the complete list on the v1 side.
3. Point the v1 mapping at the extracted implementation. Leave every other mapping
   in place. Keep metadata needed for synchronous v1 preparation available immediately.
   The [family descriptor](composable-renderer-implementation.md#a-family-owns-the-drawing-path)
   can defer drawing code without changing when v1 reports invalid input.

**Check** line and bar charts, overrides, limits, notices and legend changes through both
builds. Compare option builds, paints and allocations on small and dense inputs. Keep
the coordinated `setOption` call in `src/lib/components/hooks/useChartOption.ts`.
A hover should never trigger another option build.

### 4. Extract the time range selector

In `src/renderer/RendererView.tsx` and `RendererToolbar.tsx`, give the selector a place
to mount. Move the picker UI from `timeRangeSelector/` behind that contribution. Leave
range changes and request handling in `refresh.ts` available to zoom and host controls.
Have the v1 configuration install the controls under exactly the same conditions as today.

**Check** the same zoom gesture with and without the picker. Both must send the same
range and query identity to the host. Exercise busy state, acknowledgement, timeout
and a late response after destroy. With the picker omitted, its UI and listeners should
be absent. Add the [review guidance](#how-should-agents-review-extension-points) with this hook.

### 5. Expose the pilot under `/v2-unstable`

Add the factory and the `/families` and `/features` indexes under the experimental path
in `scripts/renderer-npm.mjs`. Ship declarations with each working export. Give each
named factory its own literal dynamic import. Keep the descriptor synchronous.
The v1 adapter and v2 factory both use the same private implementation. Neither
public API should call through the other.

Treat `createRenderer()` like a compiler. Resolve the selected contributions once
per family and reuse the [execution plan](composable-renderer-implementation.md#how-do-we-assemble-a-renderer).
Return a handle immediately. Share a pending module load, allow retry after failure
and draw only the latest input if data arrives while loading. Ignore completion after destroy.

**Check** a separate Cartesian-only build with no picker. Inspect its full module graph,
including lazy chunks. It should contain neither the v1 plugin list nor unrelated families.
Repeat with dynamic imports inlined. Type-check that unselected options fail. Then
[try the pilot in the playground](#make-the-playground-the-first-consumer).

### 6. Expand one behavior at a time

Once the pilot passes, family and feature work can proceed in parallel. Each PR moves
one responsibility, wires v1 to it and adds a parity case before enabling it in v2.
Use the next real variation to decide which hooks we need.

| Next extraction | What could break? | Test before moving on |
| --- | --- | --- |
| Heatmap, then histogram and boxplot | Input conversion, migrated options and limits | Compare classic histogram inputs, saved options, truncation and notices. |
| Timeline and status history | Two panel IDs share drawing code | Load both in either order. Check independent defaults and one registration. |
| Relations and Geo | Transformations and map setup | Run relation transformations before overrides. Check map loading, missing assets and notices offline. |
| Table view and image export | Switching views or exporting during an update | Preserve the active view across refresh. Reject stale exports and compare icons and output. |
| Annotations, point messages and reports | Callbacks fire twice or inspect stale data | Replay each action after an update and after cleanup. Build reports on demand. |
| Native panels | A second mount or a second pass over prepared frames | Share the drawing component between `src/lib/components/LazyPanel.tsx` and `src/renderer/adapters/echarts/EChartsPanel.tsx`. Verify a single React tree and one update per refresh. |

Track every remaining panel ID and optional control against the v1 inventory from step 1.
Keep uncovered cases on v1. A new SVG family can test the public extension API independently
of this migration. Streaming and a future visualization grammar can wait.

## Make the playground the first consumer

In `plugins/packages/@tooling/renderer-playground`, `src/hooks/usePreview.ts` combines
the editor document and query snapshot before calling `/standalone`. Put a **v1 / v2-unstable**
switch there. Keep v1 as the default initially. Preserve the separate copy of `standalone.js`
in `src/build.ts` and resolve the experimental imports from the same unpacked tarball.
Extend `e2e/playground.spec.ts` and run `pnpm --filter @tooling/renderer-playground run e2e` from `plugins/`.

- Both modes read the same editor text, data, theme and dimensions. The v1 path keeps the existing
  call. The v2 path maps the document to a definition and passes the snapshot separately.
- Switching destroys the previous handle, cancels obsolete work and remounts the same input. Keep
  the editor, pasted data and selected scenario intact. Ordinary edits still update the active handle.
- Show the active path. If v2 lacks a family or feature, show what is missing and offer a switch
  back to v1. Never fall back silently. An unsupported case cannot count as a parity pass.

### Configure features in v2

Add a **Features** panel beside the preview in v2 mode. Start with a checkbox for
`timeRangeSelector()`. With the same visualization and `onRefresh` callback, we should be able to
turn off the picker, zoom in and see exactly the same refresh request.

- Start with no features selected. Offer a **Match v1** preset that explicitly selects the
  features needed for the current scenario. Show any gaps in coverage.
- Show settings for each selected feature that accepts options. For example, once
  [animations](composable-renderer-implementation.md#where-should-a-consumer-configure-animations)
  land, let the user set the default duration. Show the resulting `createRenderer(...)`
  call so they can copy the configuration into an app.
- Keep these choices separate from the spec JSON. Applying a new selection or changing
  factory defaults creates a new renderer and remounts the preview with the same spec and
  data. Remember the selection across mode switches. If disabling a feature leaves an
  unsupported option in the editor, flag it and let the user fix it or re-enable the feature.

### Check parity and feature selection

Run the existing Playwright scenarios against the packed package. Run every case in v1 and
each supported case in v2 with **Match v1**. Test custom selections separately.
List unsupported cases. Assert which entry handled each draw so two calls to v1 cannot pass the comparison.

| Exercise | What to compare |
| --- | --- |
| Open the same visualization in both modes | Final state, notices, visible series, axes, units and a deterministic rendering comparison |
| Refresh after a spec edit, then deliver two snapshots during a pending draw | Latest data and edited options win. No remount, stale completion or input mutation. Compare v2 `updateData` with a combined v1 update. |
| Change options, size and theme | Updates on the same handle, correct values and preserved interactions |
| Enter invalid JSON, then an invalid spec, then repair it | Editor errors, last valid preview, renderer diagnostics and recovery |
| Zoom, refresh and interact with controls | Visible controls and outgoing requests, including range and query identity |
| Disable the picker, zoom, then re-enable it | The picker disappears and returns. Each zoom sends one request with the expected range. |
| Change a feature default, switch to v1 and back | The v2 settings and generated call agree. The spec JSON and data stay unchanged. |
| Toggle repeatedly during a pending draw | One live handle, no stale completion, duplicate listeners or lost editor input |
| Reload a shared link and reset | Same scenario, data privacy and restoration behavior |

Compare current v1 with the pinned reference as well as comparing v2 with current v1. A bug in
shared code can make both modes agree on the wrong result. Run the two modes in fresh browser
contexts for parity, then exercise the switch in one page for lifecycle coverage. Record cold and
warm timings separately. Do not require identical timings or internal DOM structure.

## When can we switch consumers?

Make v2 the playground default only after all existing scenarios pass or reviewers accept and
document specific differences. Keep the switch for rollback. A playground pass covers the
playground. It does not establish shared loading across Grafana plugins or offline MCP delivery.

Run four experiments alongside the playground. Keep each consumer on its current path until the
checks below succeed. Record commit hashes, measurements, intentional losses and rollback steps.

| Experiment | Evidence required before switching |
| --- | --- |
| [Dashboard and Assistant](composable-renderer-delivery.md#grafana) | Exercise the same panel in both places, then a separately built app. Prove one Cartesian initialization, independent instance state and [safe inspection](composable-renderer-inspection.md#what-should-the-grafana-integration-test-prove). |
| [Embedded HTML](composable-renderer-delivery.md#embedded-html) | Keep the existing custom element. Compare runtime size, refresh, zoom and exported output. |
| [Consumer extensions](composable-renderer-implementation.md#can-an-application-supply-its-own-family-and-feature) | Build an SVG family and a feature in a separate package. Verify type inference, isolation and cleanup using only public experimental exports. |
| [Full and minimal MCP Apps](composable-renderer-delivery.md#mcp-grafana) | Build two production artifacts from the same package. Exercise both offline and show which modules each includes. |

For agent tooling, compare the generated schema with the options that actually draw.

Measure Cartesian alone, Cartesian with the picker and the full configuration in isolated builds.
The toggle build includes both paths and cannot tell us what a v2-only consumer ships. Compare
initial and total compressed bytes, loaded modules, requests, first ready time and update time
with the same peers and fixtures. Check that the minimal build excludes unrelated families and
the schema compiler, even when the consumer inlines dynamic imports.

If an extraction breaks shared behavior, revert that extraction. Switching the playground back
to v1 alone cannot fix a regression shared by both paths.

## Retire v1 before 1.0

Plan a coordinated breaking change while the renderer is still pre-1.0. Work through
the migration with each consumer team. Keep the last compatible package available
for rollback.

1. Publish the factory at the root of `@grafana/viz-contract` and the named exports at
   the paths above. Today that package ships declarations and contract assets. Adding
   runtime code requires a publishing change. Keep the implementation in dataviz and
   test that existing schema and type imports still work without renderer peers.
2. Move each consumer to the final imports. For consumers of `/standalone`, verify their
   own offline builds before switching. Repeat the bundle and parity checks against
   the final package.
3. Once consumers have switched, remove the old v1 entry points, including
   `/standalone`, and the temporary `/v2-unstable` paths. Remove the playground switch
   and retain the feature configurator. Document the breaking changes and rollback
   versions in the release notes.

Review the [contract promises](#is-this-a-v2-of-the-contract) separately before
removing any interface covered by them.

## How should agents review extension points?

When the first hook lands in dataviz, put the following checklist in one shared guide.
Have the package’s `AGENTS.md` and the automated review instructions both load it for changes
to the renderer, family adapters, converters and shared panel drawing code. Check that the
reviewer applies it on a test PR that changes only a converter. Introduce a registry lookup
inside the point loop. The review should flag the lookup and suggest selecting the converter
before the loop. Move it out and verify that the finding clears.

> - Identify the [execution frequency](composable-renderer-implementation.md#how-often-does-an-extension-point-run) of the new work.
>   Trace the caller into the loop or event handler. Which decisions can move to construction,
>   mount or binding time?
> - Trace the path with the feature omitted. Flag retained dependencies, listeners, frame scans
>   and allocations introduced solely for that feature.
> - Check whether a hover, inspection or unstable callback now rebuilds options, repaints twice
>   or remounts the visualization. Verify cleanup on unmount.
> - For a suspected regression, name the call site, workload and expected extra work. Ask for a
>   focused test or measurement. Distinguish an observed regression from a risk.

Before migrating a second family, compare the packed baseline and pilot on small and dense
visualizations. Count option builds and paints, measure allocations and record cold and warm timings.
Use repeat runs to establish normal variance. A review can spot an extra loop. A benchmark
tells us what it costs.

## Is this a v2 of the contract?

The package API, serialized spec and contract can evolve separately.

| Decision | What changes? | Proposed first step |
| --- | --- | --- |
| Renderer package API | How an application constructs a renderer and calls it | Add a factory in `@grafana/viz-renderer/v2-unstable`. Keep the existing entry points during migration. |
| Viz spec version | What a producer writes and a reader must understand | Keep the current [serialized spec](2-viz-spec.md). Split the inputs at the application boundary. |
| Contract release | Compatibility promises between the Source, App, Renderer and other consumers | Keep existing rules in force. Review each proposed change under [Versioning](8-versioning.md). |

This is a public API decision for the renderer package. The existing
[contract entry](renderer-api.d.ts) still accepts `render(el, spec, options)` and `update(spec)`.
Its adapter splits the [serialized envelope](2-viz-spec.md) into spec and data, preserving
query identity, notices and host context. No producer needs to emit a new format. This change
alone requires neither a new `specVersion` nor a major release of viz-contract.

A breaking change to a frozen interface requires a major
release and a deprecation period. A major release also changes the Go module path to
`github.com/grafana/viz-contract/v2`. See the [version label check](.github/workflows/version-label.yml)
and [release workflow](.github/workflows/release.yml). The cost reaches Go consumers even if the
motivation is a TypeScript API.

The visualization spec and Renderer API have the internal promise until the CDN transition described in
`version.11`. Changing an internal interface calls for a minor release with internal release notes
under `version.3`. That assumes the parties ship together. Independently released panels and plugins
give us a reason to revisit that assumption before promising this interface to them. Tool arguments
and saved panels have their own promises. A new renderer option alone need not change the contract
version (`version.13`).

**When would we want a second spec?** If an embedded page, MCP and Grafana need to exchange a durable visualization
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

## Before changing a published rule

Before adopting a rule in this repository, identify the producer, consumer, observable behavior,
failure case and compatibility promise. Add the rule to the relevant chapter with a fresh ID.
Update affected schemas, registries and fixtures together. Keep package implementation choices in
the renderer repository unless another component relies on them for interoperability.

For a future serialized version, bring examples of old producer to new reader, new producer to
old reader, a deployment with mixed versions and a saved visualization reopened after upgrade.
Specify how readers negotiate versions, how to preserve unknown options, how to deprecate a frozen
shape and how to roll back. Add a release and Go import migration plan if a contract major is needed.
