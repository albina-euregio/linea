import type uPlot from "uplot";
import { OptsHelper } from "../shared/opts-helper";

/** One possible layout of a y axis: its scale limits and its ticks. */
export type LineaAxisLimits = {
  min: number;
  max: number;
  /** distance between two ticks, starting at `min` */
  step: number;
  /** explicit ticks, instead of the ones derived from `step` */
  splits?: number[];
};

/** labels of the edge series of a {@link LineaForecastBand}, shown in the legend while hovering the forecast */
export const FORECAST_BAND_LABELS = { upper: "90 %", lower: "10 %" } as const;

/** whether `label` is the label of an edge series of a {@link LineaForecastBand} */
export function isForecastBandLabel(label: uPlot.Series["label"]): boolean {
  return label === FORECAST_BAND_LABELS.upper || label === FORECAST_BAND_LABELS.lower;
}

/** a shaded band between two series, drawn with uPlot's `bands` */
export type LineaForecastBand = {
  /** edge series of the 90th percentile */
  upper: uPlot.Series;
  /** edge series of the 10th percentile */
  lower: uPlot.Series;
  fill: string;
};

/**
 * Collects the uPlot options that define one plotted parameter: its scale,
 * its axis (incl. tick `values` formatting) and its series (incl. point
 * `value` formatting). Reuses uPlot's own types verbatim — no new vocabulary.
 *
 * The scale name is taken from `axis.scale` (which must equal `series?.scale`).
 * The adaptive {@link splits} helper lives here so the `opts_*` modules no
 * longer reach into `LineaOptsHelper` for it. Chart-level helpers
 * (getLineaOptions, the drawAxes labels/forecast/reference-line, setSelect
 * zoom) stay in `LineaOptsHelper`. The exotic 10% can still tweak the
 * resulting objects.
 */
export class LineaChartParameter {
  /** the shared y-scale definition (`range`, …); keyed by `axis.scale`. */
  scale?: uPlot.Scale;
  /** the y-axis: `stroke`, `side`, `grid`, `splits`, tick `values`. */
  axis!: uPlot.Axis;
  /**
   * the primary data series: `label`, `stroke`, `width`, `fill`, point `value`.
   * Optional: a mirror axis or a multi-series scale may carry no single series.
   */
  series?: uPlot.Series;
  /** optional dashed forecast twin of `series`. */
  forecast?: uPlot.Series;
  /** optional shaded band between the 10th and 90th percentile of the {@link forecast}. */
  forecastBand?: LineaForecastBand;
  /** axis label drawn at the top of the chart, incl. unit, e.g. `"HS (cm)"`. */
  label?: string;
  /** fill colour for {@link label} (typically the same as `axis.stroke`). */
  labelColor?: string;

  constructor(
    p: Pick<
      LineaChartParameter,
      "scale" | "axis" | "series" | "forecast" | "forecastBand" | "label" | "labelColor"
    >,
  ) {
    Object.assign(this, p);
    const stroke = this.axis.stroke;
    if (typeof stroke === "string") {
      this.axis.stroke = (u) => OptsHelper.legibleColor(u, stroke);
    }
    this.axis.grid = { stroke: OptsHelper.gridColor, ...this.axis.grid };
    this.axis.ticks = { stroke: OptsHelper.gridColor, ...this.axis.ticks };
  }

  /**
   * The shaded forecast percentile band of `series`: its edges are invisible series in the colour
   * of `series` (so they follow its visibility, see `AbstractLineaChart`), the band is filled with `fill`.
   */
  static forecastBand(series: uPlot.Series, fill: string): LineaForecastBand {
    const edge = (label: string): uPlot.Series => ({
      ...series,
      label,
      width: 0,
      fill: undefined,
      dash: undefined,
      points: { show: false },
    });
    return {
      upper: edge(FORECAST_BAND_LABELS.upper),
      lower: edge(FORECAST_BAND_LABELS.lower),
      fill,
    };
  }

  /**
   * Scale `range` and axis `splits` that adapt to the data: the scale gets the first of
   * `limits` (the default first, then the dynamic ones) that fits the data's maximum, at most
   * the last one; data above it is clipped, data below it extends the scale downwards in `step`s. Only the zoom (`calculateAxisLimitsInZoom`) can
   * show it: uPlot does not pass a scale set explicitly by `setScale` through `range`, and
   * `splits` then derives the ticks from the `step` of the limits fitting that scale.
   *
   * Ticks outside the scale are never returned, as uPlot would draw them outside the plot area.
   */
  static dynamicLimits(limits: [LineaAxisLimits, ...LineaAxisLimits[]]): {
    range: uPlot.Range.Function;
    splits: (u: uPlot, axisIdx: number, min: number, max: number) => number[];
  } {
    const last = limits[limits.length - 1];
    const range: uPlot.Range.Function = (_u, dataMin, dataMax) => {
      const { min, max, step } = limits.find((l) => (dataMax ?? l.max) <= l.max) ?? last;
      // extend the scale downwards to data below it (e.g. extremely cold temperatures)
      return [dataMin != null && dataMin < min ? Math.floor(dataMin / step) * step : min, max];
    };
    const splits = (_u: uPlot, _axisIdx: number, min: number, max: number) => {
      const l =
        limits.find((l) => l.min === min && l.max === max) ??
        limits.find((l) => max <= l.max) ??
        last;
      let ticks = l.splits;
      if (!ticks || l.min !== min || l.max !== max) {
        // a narrow (zoomed) scale gets a finer step, so that at least 3 ticks are drawn
        const step = (max - min) / l.step < 3 ? niceStep((max - min) / 5) : l.step;
        ticks = [];
        for (let v = Math.ceil(min / step) * step; v <= max; v += step) ticks.push(v);
      }
      return ticks.filter((v) => min <= v && v <= max);
    };
    return { range, splits };
  }
}

/** the smallest of 1, 2, 5 × 10ⁿ that is at least `raw` */
function niceStep(raw: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 5, 10].find((f) => f * magnitude >= raw) ?? 10) * magnitude;
}
