import type uPlot from "uplot";
import { time } from "./opts_time_axis";
import { i18n } from "../i18n";
import { LineaOptsHelper } from "./linea-opts-helper";
import { LineaChartParameter } from "./linea-chart-parameter";

// the five possible wind velocity scales, 0…300 km/h at most
const VW_LIMITS = LineaChartParameter.dynamicLimits([
  { min: 0, max: 100, step: 25 },
  { min: 0, max: 120, step: 30 },
  { min: 0, max: 160, step: 40 },
  { min: 0, max: 230, step: 60, splits: [0, 60, 120, 180, 230] },
  { min: 0, max: 300, step: 75 },
]);

export const VW = new LineaChartParameter({
  label: `${i18n.message("linea:parameter:VW")} (km∕h)`,
  labelColor: "#00E2B6",
  scale: { range: VW_LIMITS.range },
  axis: {
    scale: "y",
    side: 3,
    stroke: "#00E2B6",
    grid: { show: true },
    splits: VW_LIMITS.splits,
    values: (_, vals) => vals.map((v) => v.toString()),
  },
  series: {
    label: i18n.message("linea:parameter:VW"),
    stroke: "#00E2B6",
    scale: "y",
    width: 1.5,
    gaps: LineaOptsHelper.spanSamplingIntervalGaps(),
    value: (_u, v) => i18n.number(v, { maximumFractionDigits: 0 }, "km∕h"),
  },
});
VW.forecast = { ...VW.series, label: "Forecast", dash: [8, 6] };
VW.forecastBand = LineaChartParameter.forecastBand(VW.series!, "rgba(0, 226, 182, 0.2)");

export const DW = new LineaChartParameter({
  label: i18n.message("linea:parameter:DW"),
  labelColor: "#084D40",
  scale: { range: [0, 360] },
  axis: {
    splits: [0, 90, 180, 270, 360],
    stroke: "#084D40",
    values: ["N", "E", "S", "W", "N"],
    scale: "y2",
    side: 1,
    grid: { show: false },
  },
  series: {
    label: i18n.message("linea:parameter:DW"),
    stroke: "#084D40",
    paths: () => null,
    points: {
      space: 0,
      fill: "#084D40",
      size: 4,
    },
    scale: "y2",
    value: (_u, v) => i18n.number(v, { maximumFractionDigits: 0 }, "°"),
  },
});
DW.forecast = {
  ...DW.series,
  label: "Forecast",
  stroke: "#084D40",
  points: {
    fill: "#084D40",
    space: 0,
    width: 1,
    size: 4,
    dash: [8, 6],
  },
};

/**
 * uPlot options for Windgeschwindigkeit [km/h] & Windrichtung [˚]
 */
export const opts_VW_VWG_DW: uPlot.Options = {
  ...LineaOptsHelper.getLineaOptions(),
  hooks: {
    drawAxes: [
      (u) => {
        const ctx = u.ctx;
        LineaOptsHelper.UpdateAxisLabelsForParameters(u, VW, DW);
        // Draw reference line at 25 km∕h (working group decision)
        LineaOptsHelper.drawReferenceLine(u, 25);

        ctx.restore();
      },
    ],
    setSelect: [
      (u) => {
        LineaOptsHelper.calculateAxisLimitsInZoom(u, [1, 2]);
      },
    ],
  },
  scales: {
    x: time.scale!,
    [VW.axis.scale]: VW.scale!,
    [DW.axis.scale]: DW.scale!,
  },
  axes: [time.axis!, VW.axis, DW.axis],
  series: [time.series!],
};

export const opts_VW_MAX: uPlot.Series = {
  label: i18n.message("linea:parameter:VW_MAX"),
  stroke: "#00A484",
  scale: "y",
  width: 1.5,
  gaps: LineaOptsHelper.spanSamplingIntervalGaps(),
  value: (_u, v) => i18n.number(v, { maximumFractionDigits: 0 }, "km∕h"),
};

export const opts_VW_MAX_FORECAST: uPlot.Series = {
  ...opts_VW_MAX,
  label: "Forecast",
  dash: [8, 6],
};
