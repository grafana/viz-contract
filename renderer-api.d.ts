/**
 * The Renderer API. The App imports the Renderer as an ES module. 3-renderer.md, 4-states-and-notices.md and
 * 5-refresh.md give the rules.
 *
 * This file has types only. The package has no JavaScript. Import it with `import type`. The values that it
 * declares, for example render, come from the Renderer.
 *
 * The Renderer takes React and the Grafana packages from the App. The peerDependencies of the Renderer give
 * them.
 */

/** Semver of the Renderer. */
export declare const version: string;

/** The specVersion values that the Renderer supports. */
export declare const specVersions: readonly number[];

/** The name of an optional control (renderer.71). It is also the value of data-viz-control (renderer.72). */
export type OptionalControl = 'reset-with-refresh' | 'reset-without-refresh' | 'picker-zoom-out';

/** The optional controls that the Renderer offers (renderer.71). A Renderer that offers none exports an empty list. */
export declare const optionalControls: readonly OptionalControl[];

/**
 * Draws a viz spec into el, and returns at once. A spec that is not correct gives the error state. It does not
 * throw. render throws only if el is not an HTMLElement.
 */
export declare function render(el: HTMLElement, spec: unknown, options?: RenderOptions): RenderHandle;

export interface RenderOptions {
  /** Called when the Renderer shows a new final state or new notices. */
  onState?: (state: RenderState) => void;
  /**
   * Called when the user clicks Refresh or picks a time range, and for each zoom, zoom out and pan of the chart
   * (renderer.74). Also called for each Reset, if the Renderer offers Reset with onRefresh (renderer.71). The
   * Renderer shows Refresh and the time picker only when the App gives this option.
   */
  onRefresh?: (request: RefreshRequest) => void;
  /**
   * Called when the user clicks the Ask in chat link of the tooltip. The Renderer shows the link only when the App
   * gives this option.
   */
  onMessage?: (request: MessageRequest) => void;
  /** Called when the user activates an absolute HTTPS link from a frame field. */
  onOpenLink?: (url: string) => void;
  /** Dispatches a tooltip link in the App's Grafana instance (renderer.121 to renderer.123). */
  onNavigate?: (request: NavigationRequest) => void;
  /**
   * Called when the user saves a new annotation. The Renderer shows the Add annotation UI only when the App gives
   * this option, and only on a chart with a time axis. The user opens the form with the Add annotation button of
   * the pinned tooltip, or with a Ctrl or Cmd click or drag.
   */
  onAnnotate?: (request: AnnotateRequest) => void;
  /**
   * An element of the App that the Renderer shows at the start of its toolbar, for example a chart picker. The App
   * owns the element and its children, and can change them at any time. With no onRefresh, an element with no child
   * nodes shows no toolbar. null is the same as no element (renderer.79 to renderer.89).
   */
  toolbarStart?: HTMLElement | null;
  /**
   * An element of the App that the Renderer shows at the end of its toolbar, after the time controls, for example a
   * Save button. The rules of toolbarStart apply to it (renderer.113 to renderer.115).
   */
  toolbarEnd?: HTMLElement | null;
  /**
   * Called for each entry of the log whose level is logLevel or higher (renderer.96 to renderer.101). With no
   * onLog, the Renderer makes no entry.
   */
  onLog?: (entry: LogEntry) => void;
  /** The lowest level that onLog gets. With no logLevel, it is warn. */
  logLevel?: LogLevel;
}

/** The level of a log entry, from the lowest to the highest (tool.61). */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/**
 * An entry of the log of the Renderer (renderer.97). The App writes the logfmt line. message and fields have no
 * value of a field of the data (tool.62).
 */
export interface LogEntry {
  /** The time of the entry in epoch milliseconds. */
  time: number;
  level: LogLevel;
  message: string;
  /** More keys of the entry. Can be absent. */
  fields?: Record<string, string | number | boolean>;
}

export interface RenderHandle {
  /** Draws a new viz spec in the same element. It keeps the legend overrides of the user (renderer.35). */
  update(spec: unknown): void;
  /**
   * Gives the result of the refresh with this id. id is the id of the RefreshRequest. With ok false, error is the
   * text that the Renderer shows.
   */
  setRefreshed(id: string, ok: boolean, error?: string): void;
  /**
   * Gives the result of the annotation with this id. id is the id of the AnnotateRequest. With ok false, error is
   * the text that the Renderer shows. With ok true, the Renderer keeps the annotation on the chart until destroy.
   */
  setAnnotated(id: string, ok: boolean, error?: string): void;
  /**
   * Gives a PNG image of the title, the chart, the legend and the notices, as the user sees them (renderer.90 to
   * renderer.95). The promise rejects when the state is not ready, after destroy, and when update or destroy
   * comes before it settles. toImage does not throw.
   */
  toImage(): Promise<ChartImage>;
  /**
   * Gives the chart report: a text of the chart on screen, for the model (renderer.102 to renderer.110). It has
   * the options, the axes, the series, the legend and the plot area, with the legend overrides and the zoom of
   * the user. The promise rejects in each case in which the promise of toImage rejects. toReport does not throw.
   */
  toReport(): Promise<string>;
  /** Removes the chart and its listeners. */
  destroy(): void;
}

/** An image of the chart (renderer.90). */
export interface ChartImage {
  /** The PNG as base64, with no data URL prefix. */
  data: string;
  /** The width of the PNG in pixels. */
  width: number;
  /** The height of the PNG in pixels. */
  height: number;
}

/** A final state. The value is the same as the data-viz-state attribute of el. */
export interface RenderState {
  state: 'ready' | 'no-data' | 'error';
  /** Present only when state is error. */
  error?: RenderError;
  /** The notices that the chart shows, in the same order. Can be empty. */
  notices: Notice[];
}

export interface RenderError {
  /** A code of errors in registry/states.json. */
  code: string;
  /** The message, made from the pattern of the code. */
  message: string;
}

export interface Notice {
  /** A code of registry/notices.json. */
  code: string;
  /** The message, made from the pattern of the code. */
  message: string;
}

/**
 * A refresh. id is a new value for each call of onRefresh. The App gives it to setRefreshed. For timeRange, from
 * and to are the range that the user picked, or the new range of a zoom, zoom out, pan or Reset. Reset is an
 * optional control (renderer.71). A relative range, for example now-6h to now, stays relative. An absolute range
 * is in epoch milliseconds.
 */
export type RefreshRequest = { id: string } & (
  | { cause: 'refresh' }
  | { cause: 'timeRange'; from: string; to: string }
);

/**
 * An annotation that the user saves. id is a new value for each call of onAnnotate. The App gives it to
 * setAnnotated. time is in epoch milliseconds. timeEnd is present only for a range, and is not less than time.
 * text is not empty. tags can be empty. text and each tag have no white space at the start or the end.
 */
export interface AnnotateRequest {
  id: string;
  time: number;
  timeEnd?: number;
  text: string;
  tags: string[];
}

/**
 * A message about a part of the chart, for the conversation. The App makes the text. A later version can add a
 * target, for example a range.
 */
export interface MessageRequest {
  target: 'point';
  series: SeriesRef;
  point: PointRef;
}

/** Dashboard variable values are raw strings. The App encodes them when building the URL. */
export type NavigationRequest =
  | { target: 'explore' }
  | { target: 'dashboard'; uid: string; slug?: string; variables: Record<string, string> };

export interface SeriesRef {
  /** The display name, as the tooltip shows it. */
  name: string;
  /** The labels of the field. Can be empty. */
  labels: Record<string, string>;
  /** The refId of the frame. Absent when the frame has none. */
  refId?: string;
}

export interface PointRef {
  /** x as the tooltip shows it, for example a time in timeZone. */
  x: string;
  /** y as the tooltip shows it, with the unit. */
  y: string;
  /** The type of the x field. string is each type that is not a time or a number, for example a category. */
  xType: 'time' | 'number' | 'string';
  /** x in ISO 8601 UTC, for example 2026-11-13T10:00:00.000Z. Present only when xType is time. */
  xIso?: string;
  /** x as a number, for example epoch milliseconds. Absent when x is not a number. */
  xRaw?: number;
  /** y as a number. Absent when y is not a number. */
  yRaw?: number;
}
