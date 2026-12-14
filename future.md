# Future items

These items are not specified yet. The list is in priority order. An item gets its own rules when it is
specified.

1. Send the chart to the chat. The App sends a message about the chart, or about a series or a range, to the
   conversation with `ui/message` of MCP Apps. A message about a point (`renderer.30`, `state.20`) and a message
   with an image of the chart (`state.35`) are specified. See https://github.com/grafana/viz-contract/issues/17.
2. The saved panel. `save_chart` saves the chart to a Grafana dashboard as its core panel (`save.59`). These
   parts of a save are not specified:
   - A save of the panel of the chart. A saved core panel does not have each option of the chart (`save.5`),
     and a chart with no core panel cannot be saved (`save.7`). A Grafana that has the panel plugin of the chart
     can draw the chart as the App draws it. The Source must then read the installed panel plugins of the
     Grafana of the save and their versions, and it saves the panel of the chart when its plugin is installed.
     Grafana runs the migrations of a panel from the `pluginVersion` of the saved panel. Thus a saved panel of
     the chart needs as its `pluginVersion` the version of the panel that the Source checked the options
     against, and that panel must give its migrations to Grafana. `chart-options.json` gives this version
     (`delivery.23`). The rules must say what the Source does when the installed panel is older than that
     version.
   - The frames of a chart can fit the chart and not its core panel (`save.8`). The Source does not query in a
     save, so it has no frames (`save.35`). The save rules must say how a save finds such frames, and what it
     does then.
   - The saved panel needs the legend overrides, and now only the Renderer has them (`renderer.37`). A legend
     override is an override property, so the core panel gets it or drops it as each other property (`save.4`,
     `save.10`).
   - The `save` of the tool result does not name the targets that the user can write (`tool.51`). Thus the
     form of a save can offer a target that the save then refuses (`save.39`). A later version can give the
     targets in `save`. The `save` also does not tell if the Grafana of the save has notebooks, and if the user
     can write a notebook (`save.78`).
   - The saved panel does not have the `maxDataPoints` of a query (`save.62`). Thus a chart that sets it can
     draw other points in the dashboard than in the App. A Grafana panel has one `maxDataPoints` for all its
     queries. The save rules must say which value the saved panel gets when the queries have different values.
   - A dashboard of the v1 schema that has `rows` and no `panels` is older than the grid of Grafana. The save
     rules do not give the place of the saved panel in it (`save.66`).
   - A save to a notebook that the user has open in Grafana can be lost. The open tab can write its own
     notebook over the stored notebook, and that notebook does not have the saved panel (`save.75`). Grafana
     adds a panel to an open notebook through the open tab. A Source cannot do that, and the save rules do not
     prevent the loss.
3. Open a dashboard panel. The App draws a panel of an existing dashboard from its panel JSON.
4. Visualization suggestions. The core Grafana visualization suggestions replace `pick.json`, and the pick moves to
   the App.
5. Load the Renderer from a CDN. The App loads the Renderer at run time. The viz spec and the Renderer API then
   become frozen. The App then also loads the `icons.json` of that Renderer (`delivery.9`), and fills the icon
   cache from it (`renderer.15`). Thus an older App gets the icons of a newer Renderer. `icons.json` then needs a
   hash, as the bundle has in `delivery.6`, because its SVG goes into the DOM. The Source then also needs the
   manifest and the `chart-options.json` of that Renderer, and it checks them as in `tool.48` and `tool.49`.
6. Annotations. The chart shows the annotations of the query range. Then `data.annotations` can also have a saved
   annotation (`renderer.63`), and the Renderer must not draw it two times. A chart then also shows an annotation
   of `create_annotation` (`tool.79`), and the sentence of `tool.80` changes.
7. Edit the chart. The user changes the options of the chart in the App, for example with an options pane.
8. Transformations. The Renderer runs the Grafana transformations of a panel.
9. Model guidance for queries. The model can read the query rules of each data source when it needs them.
10. A regular expression matcher for overrides. An override finds its fields with a pattern, as `byRegexp` of
    Grafana does. The Source must then make sure that the pattern compiles in the browser, and that it cannot make
    the browser slow (`tool.40`).
11. The chart report on demand. The model gets the chart report (`renderer.102`) only in the model context
    (`state.53`): in a later turn, and not on each Host. It gets no new chart report when the user zooms, pans
    or changes a legend override. Two ways can give it when the model asks. A tool that
    the App gives needs a Host that gives the tools of an App to the model. A tool of the server that returns
    the last chart report needs a server that keeps state between calls. See
    https://github.com/grafana/viz-contract/issues/163.

A gcx path can be a future addition after the MCP path.
