import uPlot from "uplot";
import { time } from "./opts_time_axis";
import { i18n, type MessageKeySuffix } from "../i18n";
import { LineaOptsHelper } from "./linea-opts-helper";
import { LineaChartParameter } from "./linea-chart-parameter";

// default 0…500 cm (ticks every 100 cm), dynamic 0…1000 cm (every 200 cm)
const HS_LIMITS = LineaChartParameter.dynamicLimits([
  { min: 0, max: 500, step: 100 },
  { min: 0, max: 1000, step: 200 },
]);

// default 0…100 mm (ticks every 20 mm), dynamic 0…150 mm (every 30 mm)
const PSUM_LIMITS = LineaChartParameter.dynamicLimits([
  { min: 0, max: 100, step: 20 },
  { min: 0, max: 150, step: 30 },
]);

const HS = new LineaChartParameter({
  label: `${i18n.message("linea:parameter:HS")} (cm)`,
  labelColor: "#08519C",
  scale: { range: HS_LIMITS.range },
  axis: {
    scale: "y",
    stroke: "#08519C",
    splits: HS_LIMITS.splits,
  },
});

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
    paths: uPlot.paths.bars(),
    points: { show: false },
    stroke: "#6aafd5",
    fill: "#6aafd5",
    scale: "y2",
    value: (_u, v) =>
      v == null || Number.isNaN(v) ? "-" : i18n.number(Math.round(v * 10) / 10, {}, "mm"),
  },
});

/**
 * uPlot options for snow-height/year [cm]
 */
export const opts_HS_year: uPlot.Options = {
  ...LineaOptsHelper.getLineaOptions(),
  hooks: {
    drawAxes: [
      (u) => {
        LineaOptsHelper.UpdateAxisLabelsForParameters(u, HS, PSUM);
      },
    ],
    setSelect: [
      (u) => {
        LineaOptsHelper.calculateAxisLimitsInZoom(u, [1, 2, 3, 4]);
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

  bands: [
    {
      series: [2, 3],
      fill: "#d9dcdc",
    },
    {
      series: [3, 1],
      fill: "#d9dcdc",
    },
    {
      series: [2, 1],
      fill: "#d9dcdc",
    },
  ],
};
type ParameterKey = MessageKeySuffix<"linea:parameter:">;

const baseHsSeries = (key: ParameterKey, color: string): uPlot.Series => ({
  label: i18n.message(`linea:parameter:${key}`),
  stroke: color,
  width: 1.5,
  scale: "y",
  value: (_u, v) => i18n.number(v, {}, "cm"),
});

export const opts_HS_year_min = baseHsSeries("HS_min", "#d9dcdc");
export const opts_HS_year_max = baseHsSeries("HS_max", "#d9dcdc");
export const opts_HS_year_median = baseHsSeries("HS_median", "#878787");
export const opts_HS_year_current = baseHsSeries("HS", "#08519C");
