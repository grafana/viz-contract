# Migrating without breaking v1

[Back to the proposal](composable-renderer.md) · [All guides](composable-renderer.md#further-reading)

We want to keep shipping fixes to existing consumers while we learn whether the new API works.
Keep one implementation of each visualization. Give it two entry points during the transition.
Here **v1** means the npm exports already on main. **v2-unstable** names an experimental import
path in the same package. It changes neither the serialized `specVersion` nor the contract major.

## Keep the v1 API stable

Record the existing package exports and pack a reference build before the first refactor. Keep the root, `/standalone`, `/runtime`,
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

## Refactor behind the existing entry points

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

## Make the playground the first consumer

The playground preview already keeps the editor document and query snapshot separate. Today it combines them before calling
`/standalone`. Put a **v1 / v2-unstable** switch at that boundary. Keep v1 as the default initially.

- Both modes read the same editor text, data, theme and dimensions. The v1 path keeps the existing
  call. The v2 path maps the document to a definition and passes the snapshot separately.
- Switching destroys the previous handle, cancels obsolete work and remounts the same input. Keep
  the editor, pasted data and selected scenario intact. Ordinary edits still update the active handle.
- Show the active path. If v2 lacks a family or feature, show what is missing and offer a switch
  back to v1. Never fall back silently. An unsupported case cannot count as a parity pass.

Run the existing Playwright scenarios against the packed package. Run every case in v1 and
each supported case in v2. List unsupported cases. Assert which entry handled each draw so two calls to v1 cannot pass the comparison.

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

## When can we switch consumers?

Make v2 the playground default only after all existing scenarios pass or reviewers accept and
document specific differences. Keep the switch for rollback. A playground pass covers the
playground. It does not establish shared loading across Grafana plugins or offline MCP delivery.

Run four experiments alongside the playground. Keep each consumer on its current path until the
checks below succeed. Record commit hashes, measurements, intentional losses and rollback steps.

| Experiment | Evidence required before switching |
| --- | --- |
| [Dashboard and Assistant](composable-renderer-delivery.md#grafana) | Exercise the same panel in both places, then a separately built app. Prove one Cartesian initialization, independent chart state and [safe inspection](composable-renderer-inspection.md#what-should-the-grafana-integration-test-prove). |
| [Embedded HTML](composable-renderer-delivery.md#embedded-html) | Keep the existing chart element. Compare runtime size, refresh, zoom and exported output. |
| [Consumer extensions](composable-renderer-implementation.md#can-an-application-supply-its-own-family-and-feature) | Build an SVG family and a feature in a separate package. Verify type inference, isolation and cleanup using only public experimental exports. |
| [Full and minimal MCP Apps](composable-renderer-delivery.md#mcp-grafana) | Build two production artifacts from the same package. Exercise both offline and show which modules each includes. |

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
>   or remounts the chart. Verify cleanup on unmount.
> - For a suspected regression, name the call site, workload and expected extra work. Ask for a
>   focused test or measurement. Distinguish an observed regression from a risk.

Before migrating a second family, compare the packed baseline and pilot on small and dense
charts. Count option builds and paints, measure allocations and record cold and warm timings.
Use repeat runs to establish normal variance. A review can spot an extra loop. A benchmark
tells us what it costs.

## Is this a v2 of the contract?

The package API, serialized chart and contract can evolve separately.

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

## Before changing a published rule

Before adopting a rule in this repository, identify the producer, consumer, observable behavior,
failure case and compatibility promise. Add the rule to the relevant chapter with a fresh ID.
Update affected schemas, registries and fixtures together. Keep package implementation choices in
the renderer repository unless another component relies on them for interoperability.

For a future serialized version, bring examples of old producer to new reader, new producer to
old reader, a deployment with mixed versions and a saved visualization reopened after upgrade.
Specify how readers negotiate versions, how to preserve unknown options, how to deprecate a frozen
shape and how to roll back. Add a release and Go import migration plan if a contract major is needed.
