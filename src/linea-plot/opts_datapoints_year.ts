import type uPlot from "uplot";
import { time } from "./opts_time_axis";
import { i18n } from "../i18n";
import { LineaOptsHelper } from "./linea-opts-helper";
import { LineaChartParameter } from "./linea-chart-parameter";

// default 0…50 (ticks every 10), dynamic 0…65 (every 10) and 0…90 (every 15)
const DATAPOINTS_LIMITS = LineaChartParameter.dynamicLimits([
  { min: 0, max: 50, step: 10 },
  { min: 0, max: 65, step: 10 },
  { min: 0, max: 90, step: 15 },
]);

export const DATAPOINTS = new LineaChartParameter({
  label: i18n.message("linea:parameter:DATAPOINTS:amount"),
  labelColor: "#00ff55ff",
  scale: { range: DATAPOINTS_LIMITS.range },
  axis: {
    scale: "y",
    stroke: "#00ff55ff",
    splits: DATAPOINTS_LIMITS.splits,
  },
  series: {
    label: i18n.message("linea:parameter:DATAPOINTS:amount"),
    stroke: "#00ff55ff",
    width: 1.5,
    scale: "y",
    value: (_u, v) =>
      i18n.number(v, {}, i18n.message("linea:unit:DATAPOINTS") as unknown as undefined),
  },
});

/**
 * uPlot options for datapoints/year [cm]
 */
export const opts_DATAPOINTS_year: uPlot.Options = {
  ...LineaOptsHelper.getLineaOptions(),
  padding: [20, 52, 0, -10],
  hooks: {
    drawAxes: [
      (u) => {
        LineaOptsHelper.UpdateAxisLabelsForParameters(u, DATAPOINTS);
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
    [DATAPOINTS.axis.scale]: DATAPOINTS.scale!,
  },

  axes: [time.axis!, DATAPOINTS.axis],

  series: [time.series!],
};
