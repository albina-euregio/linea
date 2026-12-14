import type uPlot from "uplot";
import { describe, expect, test } from "vite-plus/test";
import { LineaChartParameter } from "./linea-chart-parameter";

const u = {} as uPlot;

/** the scale limits uPlot auto-ranges to for the data, and the ticks drawn on them */
function axis(
  limits: ReturnType<typeof LineaChartParameter.dynamicLimits>,
  dataMin: number,
  dataMax: number,
) {
  const [min, max] = limits.range(u, dataMin, dataMax, "y") as [number, number];
  return { min, max, splits: limits.splits(u, 1, min, max) };
}

describe("LineaChartParameter.dynamicLimits", () => {
  const temperature = LineaChartParameter.dynamicLimits([
    { min: -30, max: 10, step: 10 },
    { min: -30, max: 20, step: 10 },
    { min: -30, max: 30, step: 10 },
  ]);

  test("uses the default limits while the data fits", () => {
    expect(axis(temperature, -21, 3)).toEqual({
      min: -30,
      max: 10,
      splits: [-30, -20, -10, 0, 10],
    });
  });

  test("enlarges to the dynamic limits", () => {
    expect(axis(temperature, -21, 17)).toEqual({
      min: -30,
      max: 20,
      splits: [-30, -20, -10, 0, 10, 20],
    });
  });

  test("extends the limits downwards to data below them", () => {
    expect(axis(temperature, -35, 5)).toEqual({
      min: -40,
      max: 10,
      splits: [-40, -30, -20, -10, 0, 10],
    });
  });

  test("clips data above the limits", () => {
    expect(axis(temperature, -10, 35)).toEqual({
      min: -30,
      max: 30,
      splits: [-30, -20, -10, 0, 10, 20, 30],
    });
  });

  test("ticks a scale beyond the limits, as set by the zoom", () => {
    expect(temperature.splits(u, 1, -40, 10)).toEqual([-40, -30, -20, -10, 0, 10]);
    const hs = LineaChartParameter.dynamicLimits([
      { min: 0, max: 250, step: 50 },
      { min: 0, max: 500, step: 100 },
    ]);
    expect(hs.splits(u, 1, 0, 600)).toEqual([0, 100, 200, 300, 400, 500, 600]);
  });

  test("uses explicit splits of the limits", () => {
    const vw = LineaChartParameter.dynamicLimits([
      { min: 0, max: 160, step: 40 },
      { min: 0, max: 230, step: 60, splits: [0, 60, 120, 180, 230] },
    ]);
    expect(axis(vw, 0, 200)).toEqual({ min: 0, max: 230, splits: [0, 60, 120, 180, 230] });
    expect(axis(vw, 0, 400)).toEqual({ min: 0, max: 230, splits: [0, 60, 120, 180, 230] });
  });

  test("uses a finer step on a narrow scale, as set by the zoom", () => {
    const hs = LineaChartParameter.dynamicLimits([
      { min: 0, max: 250, step: 50 },
      { min: 0, max: 500, step: 100 },
    ]);
    expect(hs.splits(u, 1, 120, 160)).toEqual([120, 130, 140, 150, 160]);
    expect(hs.splits(u, 1, 0, 10)).toEqual([0, 2, 4, 6, 8, 10]);
  });

  test("never returns splits outside a narrower scale", () => {
    expect(temperature.splits(u, 1, -16.7, 10.3)).toEqual([-10, 0, 10]);
  });
});
