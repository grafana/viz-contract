# Type inference and schemas

[Back to the proposal](composable-renderer.md) · [All guides](composable-renderer.md#further-reading)

The same selection that determines what can draw should determine what authors can type.
For example, a renderer with Cartesian and Geo might support animations only on Cartesian.
TypeScript should reject animation options on Geo even though the renderer includes the feature.

## How does inference work?

Use the family ID as the discriminant in a TypeScript union. For each family, combine its
options with only the contributions addressed to it. Combining all options before building
the union would let a Geo chart use Cartesian options.

Run the example with `tsc --strict --noEmit` and current DOM and ES libraries. It tests
construction and method inference. Attachment needs a separate test.

<details>
<summary>Expand the standalone TypeScript example and compile-time tests</summary>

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

</details>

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

## Where do the types come from?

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

## Three ways to use the same definitions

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

See [inspection and validation](composable-renderer-inspection.md#what-can-an-agent-discover) for the optional runtime API.
