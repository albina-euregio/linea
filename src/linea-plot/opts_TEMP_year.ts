import { time } from "./opts_time_axis";
import { i18n, type MessageKeySuffix } from "../i18n";
import { LineaOptsHelper } from "./linea-opts-helper";
import { LineaChartParameter } from "./linea-chart-parameter";

// default -30…20 ℃ (ticks every 5 ℃), dynamic -30…30 ℃ (every 10 ℃)
const TEMP_LIMITS = LineaChartParameter.dynamicLimits([
  { min: -30, max: 20, step: 10 },
  { min: -30, max: 30, step: 10 },
]);

const TA = new LineaChartParameter({
  label: `${i18n.message("linea:parameter:TA")} (℃)`,
  labelColor: "#DE2D26",
  scale: { range: TEMP_LIMITS.range },
  axis: {
    scale: "y",
    stroke: "#DE2D26",
    splits: TEMP_LIMITS.splits,
  },
});

const TSS = new LineaChartParameter({
  label: `${i18n.message("linea:parameter:TSS")} (℃)`,
  labelColor: "#FC9272",
  // all temperature series are drawn on "y": "y2" only mirrors it for the right axis;
  // uPlot passes the min/max of "y" through this range, so it must not alter them (e.g. when zoomed)
  scale: { from: "y", range: (_u, min, max) => [min, max] },
  axis: {
    scale: "y2",
    stroke: "#FC9272",
    side: 1,
    splits: TEMP_LIMITS.splits,
    grid: { show: false },
  },
});

/**
 * uPlot options for temperature/year [cm]
 */
export const opts_TEMP_year: uPlot.Options = {
  ...LineaOptsHelper.getLineaOptions(),
  hooks: {
    drawAxes: [
      (u) => {
        LineaOptsHelper.UpdateAxisLabelsForParameters(u, TA, TSS);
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
    [TA.axis.scale]: TA.scale!,
    [TSS.axis.scale]: TSS.scale!,
  },

  axes: [time.axis!, TA.axis, TSS.axis],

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

const baseTempSeries = (key: ParameterKey, color: string): uPlot.Series => ({
  label: i18n.message(`linea:parameter:${key}`),
  stroke: color,
  width: 1.5,
  scale: "y",
  value: (_u, v) => i18n.number(v, {}, "℃"),
});

export const opts_TEMP_year_min = baseTempSeries("TEMP_min", "#d9dcdc");
export const opts_TEMP_year_max = baseTempSeries("TEMP_max", "#d9dcdc");
export const opts_TEMP_year_median = baseTempSeries("TEMP_median", "#878787");
export const opts_TEMP_year_current = baseTempSeries("TEMP", "#DE2D26");
export const opts_DEW_year_current = baseTempSeries("TSS", "#FC9272");
