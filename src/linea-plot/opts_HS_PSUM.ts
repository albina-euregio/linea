import type uPlot from "uplot";
import { time } from "./opts_time_axis";
import { i18n } from "../i18n";
import { LineaOptsHelper } from "./linea-opts-helper";
import { LineaChartParameter } from "./linea-chart-parameter";

// default 0…250 cm (ticks every 50 cm), dynamic 0…500 cm (every 100 cm)
const HS_LIMITS = LineaChartParameter.dynamicLimits([
  { min: 0, max: 250, step: 50 },
  { min: 0, max: 500, step: 100 },
]);

// default 0…60 mm (ticks every 15 mm), dynamic 0…120 mm (every 30 mm)
const PSUM_LIMITS = LineaChartParameter.dynamicLimits([
  { min: 0, max: 60, step: 15 },
  { min: 0, max: 120, step: 30 },
]);

export const HS = new LineaChartParameter({
  label: `${i18n.message("linea:parameter:HS")} (cm)`,
  labelColor: "#08519C",
  scale: { range: HS_LIMITS.range },
  axis: {
    scale: "y",
    stroke: "#08519C",
    splits: HS_LIMITS.splits,
  },
  series: {
    label: i18n.message("linea:parameter:HS"),
    stroke: "#08519C",
    scale: "y",
    width: 1.5,
    gaps: LineaOptsHelper.spanSamplingIntervalGaps(),
    value: (_u, v) => i18n.number(v, {}, "cm"),
  },
});
HS.forecast = { ...HS.series, label: "Forecast", dash: [8, 6] };
HS.forecastBand = LineaChartParameter.forecastBand(HS.series!, "rgba(8, 81, 156, 0.15)");

export const PSUM = new LineaChartParameter({
  label: `${i18n.message("linea:parameter:PSUM")} (mm)`,
  labelColor: "#6aafd5",
  scale: { range: PSUM_LIMITS.range },
  axis: {
    scale: "y2",
    stroke: "#6aafd5",
    side: 1,
    grid: { show: false },
    splits: PSUM_LIMITS.splits,
  },
  series: {
    label: i18n.message("linea:parameter:PSUM"),
    stroke: "#6aafd5",
    fill: "rgba(106, 175, 213, 0.3)",
    scale: "y2",
    width: 1.5,
    gaps: LineaOptsHelper.spanSamplingIntervalGaps(),
    value: (_u, v) => i18n.number(v, {}, "mm"),
  },
});
PSUM.forecast = { ...PSUM.series, label: "Forecast", fill: undefined, dash: [8, 6] };

/**
 * uPlot options for Schneehöhe [cm] & Niederschlag 24h [mm]
 */
export const opts_HS_PSUM: uPlot.Options = {
  ...LineaOptsHelper.getLineaOptions(),
  hooks: {
    drawAxes: [
      (u) => {
        LineaOptsHelper.UpdateAxisLabelsForParameters(u, HS, PSUM);
      },
    ],
    setSelect: [
      (u) => {
        LineaOptsHelper.calculateAxisLimitsInZoom(u, [1]);
      },
    ],
  },

  scales: {
    x: time.scale!,
    [HS.axis.scale]: HS.scale!,
    [PSUM.axis.scale]: PSUM.scale!,
  },
  axes: [time.axis!, HS.axis, PSUM.axis],

  series: [time.series!],
};
