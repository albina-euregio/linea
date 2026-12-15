import type uPlot from "uplot";
import { time } from "./opts_time_axis";
import { i18n } from "../i18n";
import { LineaOptsHelper } from "./linea-opts-helper";
import { LineaChartParameter } from "./linea-chart-parameter";

const TD_COLOR = "#6aafd5";
const DSL_COLOR = "#5a7f45";

// default -30…10 ℃, dynamic up to -30…30 ℃
const TEMP_LIMITS = LineaChartParameter.dynamicLimits([
  { min: -30, max: 10, step: 10 },
  { min: -30, max: 20, step: 10 },
  { min: -30, max: 30, step: 10 },
]);

const isDrySnowfallLevelMode = (u: uPlot): boolean =>
  u.root.closest("linea-chart")?.getAttribute("data-temperature-axis-mode") ===
  "dry-snowfall-level";

export const TA = new LineaChartParameter({
  label: `${i18n.message("linea:unit:temperature")} (℃)`,
  labelColor: "#DE2D26",
  scale: {
    range: (u, dataMin, dataMax, scaleKey) => {
      if (!isDrySnowfallLevelMode(u)) return TEMP_LIMITS.range(u, dataMin, dataMax, scaleKey);
      // the dry snowfall level splits only line up with the fixed temperature range
      return dataMax <= 10 ? [-30, 10] : [-30, 30];
    },
  },
  axis: {
    scale: "y",
    side: 3,
    stroke: "#DE2D26",
    grid: { show: true },
    splits: TEMP_LIMITS.splits,
    values: (_u, vals) => vals.map((v) => v.toString()),
  },
  series: {
    label: i18n.message("linea:parameter:TA"),
    stroke: "#DE2D26",
    scale: "y",
    width: 1.5,
    spanGaps: false,
    gaps: LineaOptsHelper.spanSamplingIntervalGaps(),
    value: (_u, v) => (v === null || Number.isNaN(v) ? "-" : i18n.number(v, {}, "℃")),
  },
});
TA.forecast = { ...TA.series, label: "Forecast", dash: [8, 6] };
TA.forecastBand = LineaChartParameter.forecastBand(TA.series!, "rgba(222, 45, 38, 0.15)");

export const TD = new LineaChartParameter({
  label: `${i18n.message("linea:parameter:TD")} (℃)`,
  labelColor: TD_COLOR,
  axis: {
    scale: "y",
    side: 1,
    stroke: TD_COLOR,
    grid: { show: false },
    splits: TEMP_LIMITS.splits,
    values: (_u, vals) => vals.map((v) => v.toString()),
  },
  series: {
    label: i18n.message("linea:parameter:TD"),
    stroke: TD_COLOR,
    scale: "y",
    width: 1.5,
    spanGaps: false,
    gaps: LineaOptsHelper.spanSamplingIntervalGaps(),
    value: (_u, v) => (v === null || Number.isNaN(v) ? "-" : i18n.number(v, {}, "℃")),
  },
});
TD.forecast = { ...TD.series, label: "Forecast", dash: [8, 6] };

/**
 * Owns the right axis: it shows the dry snowfall level in metres, or, in dew point
 * mode, mirrors the temperature scale "y" of {@link TA} (the scale is derived via `from`).
 */
export const DSL = new LineaChartParameter({
  label: `${i18n.message("linea:parameter:DSL")} (m)`,
  labelColor: DSL_COLOR,
  scale: {
    from: "y",
    range: (u, min, max) => {
      if (!isDrySnowfallLevelMode(u)) return [min, max];
      return max > 10 ? [0, 4500] : [0, 4000];
    },
  },
  axis: {
    scale: "y2",
    side: 1,
    stroke: (u) =>
      LineaOptsHelper.legibleColor(u, isDrySnowfallLevelMode(u) ? DSL_COLOR : TD_COLOR),
    grid: { show: false },
    splits: (u, axisIdx, min, max) => {
      if (!isDrySnowfallLevelMode(u)) return TEMP_LIMITS.splits(u, axisIdx, min, max);
      // account for the changing range in the temperature so lines and splits are lined up
      return u.scales.y.max > 10
        ? [0, 750, 1500, 2250, 3000, 3750, 4500]
        : [0, 1000, 2000, 3000, 4000];
    },
    values: (_u, vals) => vals.map((v) => v.toString()),
  },
  series: {
    label: i18n.message("linea:parameter:DSL"),
    stroke: DSL_COLOR,
    scale: "y2",
    width: 1.5,
    spanGaps: false,
    gaps: LineaOptsHelper.spanSamplingIntervalGaps(),
    value: (_u, v) => (v === null || Number.isNaN(v) ? "-" : i18n.number(v, {}, "m")),
  },
});
DSL.forecast = { ...DSL.series, label: "Forecast", dash: [8, 6] };

export const TSS: { series: uPlot.Series } = {
  series: {
    label: i18n.message("linea:parameter:TSS"),
    stroke: "#FC9272",
    scale: "y",
    width: 1.5,
    spanGaps: false,
    gaps: LineaOptsHelper.spanSamplingIntervalGaps(),
    value: (_u, v) => (v === null || Number.isNaN(v) ? "-" : i18n.number(v, {}, "℃")),
  },
};

export const SurfaceHoar = new LineaChartParameter({
  scale: { range: [0, 1] },
  axis: { scale: "yhidden", show: false },
  series: {
    label: i18n.message("linea:parameter:SH:potential"),
    width: 0,
    scale: "yhidden",
    spanGaps: false,
    fill: "rgba(1, 0, 0, 0.1)",
    stroke: "rgba(0, 0, 0, 0.1)",
    value: (_u, v) =>
      v == null
        ? "-"
        : v > 0
          ? i18n.message("linea:parameter:SH:present")
          : i18n.message("linea:parameter:SH:present:not"),
  },
});

/**
 * uPlot options for Temperature, Dew Point, Dry Snowfall Level & Snow Surface Temperature
 */
export const opts_TA_TD_TSS: uPlot.Options = {
  ...LineaOptsHelper.getLineaOptions(),
  hooks: {
    drawAxes: [
      (u) => {
        const ctx = u.ctx;
        LineaOptsHelper.UpdateAxisLabelsForParameters(u, TA, isDrySnowfallLevelMode(u) ? DSL : TD);

        // Draw reference line at 0℃
        LineaOptsHelper.drawReferenceLine(u, 0);
        ctx.restore();
      },
    ],
    setSelect: [
      (u) => {
        const temperatureSeriesIndices: number[] = [];

        u.series.forEach((series, index) => {
          if (index > 0 && series.scale === "y" && series.show) {
            temperatureSeriesIndices.push(index);
          }
        });

        LineaOptsHelper.calculateAxisLimitsInZoom(u, temperatureSeriesIndices);
      },
    ],
  },

  scales: {
    x: time.scale!,
    [TA.axis.scale]: TA.scale!,
    [DSL.axis.scale]: DSL.scale!,
    [SurfaceHoar.axis.scale]: SurfaceHoar.scale!,
  },

  axes: [time.axis!, TA.axis, DSL.axis, SurfaceHoar.axis],

  series: [time.series!],
};
