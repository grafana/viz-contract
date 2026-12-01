# 8. Versioning

The contract has a semver version, for example `1.0.0`. Each version has a tag `v<version>`, for example `v1.0.0`, and a
[GitHub Release](https://github.com/grafana/viz-contract/releases) with the same name. [CHANGELOG.md](CHANGELOG.md)
lists the versions before 1.2.0. The npm package and the Go module use the same tags. Thus a new major version from 2
on also changes the Go module path, for example to `github.com/grafana/viz-contract/v2`.

## Version rules

- `version.1` A breaking change to a frozen interface makes a new major version. A breaking change is a removed or
  renamed field, a new meaning of a field or a value, or a new required field.
- `version.2` An additive change makes a new minor version. An additive change is a new optional field, a new
  registry row, a new rule, or a new value of a changeable constant.
- `version.3` A change to an interface with the provisional or the internal promise makes a new minor version,
  also if it is breaking. Its release notes are marked `internal`.
- `version.4` A change of text that changes no rule makes a new patch version.
- `version.5` A rule ID never gets a new meaning. A removed rule keeps its ID out of use.
- `version.6` A consumer ignores the fields that it does not know. Thus an additive change does not break it.

## The three promises

- `version.7` Provisional: the shape can change in any minor version, with `internal` release notes and no
  deprecation period.
- `version.8` Frozen: a change can only add. A removal, a rename or a new meaning needs a new major version and a
  deprecation period. In the period, the component accepts the old form and the new form. The schema marks the old
  form with `"deprecated": true`, and the release notes name the version that removes it. The period lasts
  `deprecationDays` or more.
- `version.9` Internal: the shape can change in any minor version, with `internal` release notes and no
  deprecation period. The components of the change ship together, so they are never out of step.

## The promise of each interface

| Interface | Promise |
| --------- | ------- |
| Tool arguments | Provisional until the first tagged mcp-grafana release that contains the Source. Frozen from that release |
| Arguments of `get_chart_options` | The promise of the tool arguments |
| Arguments of `save_chart` | Provisional until the first tagged mcp-grafana release that contains `save_chart`. Frozen from that release |
| Tool result | Internal |
| Result of `save_chart` | Internal |
| `chart-options.json` | Internal |
| Viz spec | Internal. Frozen when the Renderer loads from a CDN |
| Renderer API | Internal. Frozen when the Renderer loads from a CDN |
| Saved panel JSON of a v1 dashboard | Provisional until the first tagged mcp-grafana release that contains `save_chart`. Frozen from that release |
| Saved panel JSON of a v2 dashboard | Internal until one save to each v2 layout is tested against a Grafana that stores the v2 schema |

- `version.10` The tool arguments reach consumers that do not ship with mcp-grafana: models, agent prompts and the
  tool lists that a Host keeps. Thus they become frozen first.
- `version.11` While the Renderer is in the mcp-grafana binary, the Source, the App and the Renderer ship together.
  When the Renderer loads from a CDN, an old App can get a new Renderer. Then `specVersion` and the Renderer
  `version` let the App and the Renderer find a mismatch, and the Renderer supports the current `specVersion` and
  the one before it.
- `version.12` A refresh calls `render_grafana_app` with the tool arguments. Thus a refresh has the promise of the
  tool arguments.
- `version.13` The options of a chart are data of the Renderer. They are not a shape of the contract. A Renderer
  version can add, rename or remove an option, and the contract version does not change. The promise of the tool
  arguments is for the form of `options` and `fieldConfig` only. The model reads the options at run time
  (`tool.43`), so a prompt does not have to name them. A refresh can have an option that the Renderer version does
  not have. The App then calls again with no `options` and no `fieldConfig` (`refresh.19`). Thus a change of the
  options does not break the refresh of `version.12`.
- `version.14` `coreVersion` is a version of Semantic Versioning 2.0.0. A new value makes a new minor version
  (`version.2`). The same pull request makes sure that each preset, each `fieldOptions` and each `fits` of
  `registry/core-panels.json` is correct for Grafana of the new value (`save.1`, `save.10`, `save.8`), and that
  `dashboardSchemaVersion` is the dashboard schema version of that Grafana (`save.69`). A higher
  value makes `save.9` refuse a Grafana that could save before. Thus the title of the pull request names the new
  value, and the release notes have it.
- `version.15` The `chart` of the arguments of `save_chart` holds tool arguments (`save.31`), and the arguments
  reach the same consumers as the tool arguments (`version.10`). Thus the arguments of `save_chart` become frozen
  in the same way, but with their own release: they are provisional until the first tagged mcp-grafana release
  that contains `save_chart`, and frozen from that release. The tool arguments can be frozen before that
  release. The form of `chart` then has the promise of the tool arguments, and the other arguments of
  `save_chart` stay provisional. A save can have an option that the Renderer version does not have
  (`version.13`). The App then saves with no `options` and no `fieldConfig` (`save.51`).
- `version.16` The saved panel JSON is the form of the saved panel in a dashboard: the object of `panels` in
  the v1 schema (`save.63`), and the element of `elements` in the v2 schema (`save.64`).
  `schemas/saved-panel.schema.json` gives it. Grafana opens a saved panel with no Source and no App. Thus a
  saved panel must stay correct after the contract changes. No dashboard has a saved panel before a Source
  that has `save_chart` ships. Thus the form of the v1 schema is provisional until the first tagged mcp-grafana
  release that contains `save_chart`, and frozen from that release, as the arguments of `save_chart`
  (`version.15`). `version.17` gives the promise of the form of the v2 schema. Each of the two
  promises is for the saved panel only. It is not for the other
  parts of the dashboard that a save writes: the place of the saved panel (`save.66`, `save.67`) and the fields
  of a new dashboard (`save.69`). A minor version can change those parts, with `internal` release notes. The
  values of `options`, of `fieldConfig` and of the version of the panel are not in the promise. They come from
  `registry/core-panels.json`, from `chart-options.json` and from `coreVersion` (`version.13`, `version.14`).
- `version.17` The form of the saved panel in the v2 schema (`save.64`) has the internal promise. Its rules
  come from the code of Grafana, and no save to a dashboard of the v2 schema was tested against a Grafana. A
  test can show that a rule is not correct. A minor version then changes the form, with `internal` release
  notes (`version.3`). The form stays internal until one save to each layout of `save.67` is tested against a
  Grafana that stores the v2 schema: a `GridLayout`, a `RowsLayout`, a `TabsLayout` and an `AutoGridLayout`.
  A later change of the contract then makes the form frozen. The rules for the place in the v2 schema
  (`save.67`) and for a new dashboard of the v2 schema (`save.69`) come from the same code, and a minor version
  can change them (`version.16`).
