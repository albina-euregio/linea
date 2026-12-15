import uPlot from "uplot";
import { time } from "./opts_time_axis";
import { i18n } from "../i18n";
import { LineaOptsHelper } from "./linea-opts-helper";
import { LineaChartParameter } from "./linea-chart-parameter";
import { OptsHelper } from "../shared/opts-helper";
import { PSUM } from "./opts_HS_PSUM";
import { getHourlyBuckets } from "./dry-snowfall-level";

/**
 * Scale of the dry snowfall level curves, in m.
 * The analyzer resolves the unit of the series by this scale, as their labels are station names.
 */
export const DSL_SCALE = "dsl";

/**
 * Scale of the hourly precipitation sums, in mm.
 * The analyzer sums up the series on this scale, as they are not accumulated like {@link PSUM}.
 */
export const HOURLY_PSUM_SCALE = "psum-hourly";

/**
 * Line colours of the stations, assigned in this fixed order (validated categorical palette:
 * colour vision deficiency safe for adjacent slots). From the 9th station on, the colours repeat dashed.
 */
const STATION_COLORS = [
  "#257de0",
  "#f47230",
  "#00b894",
  "#f2a600",
  "#ee7fac",
  "#008a17",
  "#6a4ce2",
  "#ec4647",
];

/** the most intervals between the splits of the axes, i.e. horizontal grid lines minus one */
const MAX_INTERVALS = 8;

/** the steps of the dry snowfall level splits, in m; each one divides the next one */
const DSL_STEPS = [250, 500, 1000, 2000, 5000];

/** the smallest step of {@link DSL_STEPS} that divides a scale of `span` m in at most {@link MAX_INTERVALS} */
function dslStep(span: number): number {
  return DSL_STEPS.find((step) => span / step <= MAX_INTERVALS) ?? DSL_STEPS[DSL_STEPS.length - 1];
}

/** the number of intervals between the splits of the dry snowfall level scale */
function dslIntervals(min: number, max: number): number {
  return Math.max(1, Math.round((max - min) / dslStep(max - min)));
}

/** rounds the scale to whole steps (see {@link dslStep}), at least 500 m, but never below 0 m */
function dslRange(_u: uPlot, dataMin: number | null, dataMax: number | null): uPlot.Range.MinMax {
  if (dataMin == null || dataMax == null) {
    return [0, 4000];
  }
  const round = (step: number): uPlot.Range.MinMax => [
    Math.max(0, Math.floor(dataMin / step) * step),
    Math.ceil(dataMax / step) * step || step,
  ];
  const [min, max] = round(500);
  // rounding to the larger step keeps the scale a multiple of it, so the splits fit the scale
  return round(Math.max(500, dslStep(max - min)));
}

/** splits every {@link dslStep} from the bottom to the top of the scale */
function dslSplits(_u: uPlot, _axisIdx: number, min: number, max: number): number[] {
  return evenSplits(min, max, dslIntervals(min, max));
}

/** `intervals + 1` evenly spaced splits from `min` to `max` (rounded against floating point noise) */
function evenSplits(min: number, max: number, intervals: number): number[] {
  return Array.from(
    { length: intervals + 1 },
    (_, i) => Math.round((min + ((max - min) * i) / intervals) * 1000) / 1000,
  );
}

/** the smallest "nice" step (1, 2, 2.5 or 5 times a power of ten) of at least `raw` */
function niceStep(raw: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  return (
    [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((step) => step >= raw - 1e-9) ??
    10 * magnitude
  );
}

export const DSL = new LineaChartParameter({
  label: `${i18n.message("linea:parameter:DSL")} (m)`,
  scale: { range: dslRange },
  axis: {
    scale: DSL_SCALE,
    side: 3,
    // the station curves carry their own colours, the axis stays neutral
    stroke: OptsHelper.textColor,
    grid: { show: true },
    splits: dslSplits,
    values: (_u, vals) => vals.map((v) => i18n.number(v, { maximumFractionDigits: 0 })),
  },
});

/**
 * The dry snowfall level curve of the station with the given index (and name, as legend label).
 */
export function stationDslSeries(stationIdx: number, label: string): uPlot.Series {
  return {
    label,
    stroke: STATION_COLORS[stationIdx % STATION_COLORS.length],
    dash: stationIdx >= STATION_COLORS.length ? [8, 6] : undefined,
    scale: DSL_SCALE,
    width: 1.5,
    spanGaps: false,
    gaps: LineaOptsHelper.spanSamplingIntervalGaps(),
    value: (_u, v) =>
      v == null || Number.isNaN(v) ? "-" : i18n.number(v, { maximumFractionDigits: 0 }, "m"),
  };
}

/** the largest value of the visible series of the scale `key` in the visible time range */
function precipitationMax(u: uPlot, key: string): number {
  let max = 0;
  u.series.forEach((series, i) => {
    if (i === 0 || series.scale !== key || !series.show) {
      return;
    }
    const [i0, i1] = series.idxs ?? [0, u.data[i].length - 1];
    for (let j = i0; j <= i1; j++) {
      const v = u.data[i][j];
      if (v != null && v > max) {
        max = v;
      }
    }
  });
  return max;
}

/** width of the bar of an hour, in ms: a little narrower than the hour, to separate the bars */
const HOURLY_BAR_WIDTH = 0.9 * 3_600_000;

/**
 * The hourly precipitation sum of the selected station (see `calculateHourlyPrecipitationSum`),
 * styled like {@link PSUM} in the station view, as bars that span their hour.
 * Its scale has as many intervals as the dry snowfall level scale, so that the splits of both axes
 * lie on the same grid lines: it depends on the dry snowfall level scale (`from`), which uPlot
 * ranges after it, and fits the hourly sums with a nice step per interval.
 */
export const Precipitation = new LineaChartParameter({
  label: PSUM.label,
  labelColor: PSUM.labelColor,
  scale: {
    from: DSL_SCALE,
    range: (u, dslMin, dslMax, key) => {
      const intervals = dslIntervals(dslMin ?? 0, dslMax ?? 0);
      // at least 1 mm for the whole scale, also if it did not precipitate
      return [0, intervals * niceStep(Math.max(1, precipitationMax(u, key)) / intervals)];
    },
  },
  axis: {
    ...PSUM.axis,
    scale: HOURLY_PSUM_SCALE,
    // the splits of PSUM are made for the accumulated sum
    splits: (u, _axisIdx, min, max) => {
      const dsl = u.scales[DSL_SCALE];
      return evenSplits(min, max, dslIntervals(dsl.min ?? 0, dsl.max ?? 0));
    },
  },
  series: {
    ...PSUM.series,
    scale: HOURLY_PSUM_SCALE,
    paths: uPlot.paths.bars!({
      disp: {
        // each bar starts at the start of its hour (align 1) and is almost an hour wide
        x0: { unit: 1, values: (u) => getHourlyBuckets(u.data[0]) },
        size: { unit: 1, values: () => [HOURLY_BAR_WIDTH] },
      },
    }),
    points: { show: false },
    // bars are drawn per value, the gaps of the line series do not apply
    gaps: undefined,
    // the sum is stored at the first timestep of the hour only, but holds for the whole hour
    value: (u, v, seriesIdx, idx) => {
      if (v == null && idx != null) {
        const buckets = getHourlyBuckets(u.data[0]);
        for (let i = idx - 1; i >= 0 && buckets[i] === buckets[idx]; i--) {
          v = u.data[seriesIdx][i] ?? null;
        }
      }
      return v == null || Number.isNaN(v) ? "-" : i18n.number(v, {}, "mm");
    },
  },
});

/**
 * uPlot options for the dry snowfall level of several stations in one plot
 */
export const opts_DSL: uPlot.Options = {
  ...LineaOptsHelper.getLineaOptions(),
  height: 300,
  padding: [20, 3, 0, -5],
  hooks: {
    drawAxes: [
      (u) => {
        LineaOptsHelper.UpdateAxisLabelsForParameters(u, DSL, Precipitation);
      },
    ],
  },
  scales: {
    x: time.scale!,
    [DSL.axis.scale]: DSL.scale!,
    [Precipitation.axis.scale]: Precipitation.scale!,
  },
  axes: [time.axis!, DSL.axis, Precipitation.axis],
  series: [time.series!],
};
