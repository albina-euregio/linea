import "temporal-polyfill/global";
import { describe, expect, test, vi } from "vite-plus/test";
import { calculateHourlyPrecipitationSum } from "./dry-snowfall-level";
import { i18n } from "../i18n";

const t0 = new Date(2026, 11, 10, 12).getTime();
const minutes = (m: number) => t0 + m * 60_000;

describe("calculateHourlyPrecipitationSum", () => {
  test("places the sum of each hour at its first timestamp", () => {
    // 12:10 … 13:00 end within the hour 12:00–13:00, 13:10 starts the next one
    const timestamps = [10, 20, 50, 60, 70, 80].map(minutes);
    expect(calculateHourlyPrecipitationSum(timestamps, [0.2, 0.3, 0.1, 0.4, 0, 0])).toEqual([
      expect.closeTo(1),
      undefined,
      undefined,
      undefined,
      0,
      undefined,
    ]);
  });

  test("skips missing measurements, but keeps hours without any measurement empty", () => {
    const timestamps = [10, 20, 70, 80].map(minutes);
    expect(calculateHourlyPrecipitationSum(timestamps, [NaN, null, 0.5, NaN])).toEqual([
      undefined,
      undefined,
      0.5,
      undefined,
    ]);
  });

  test("keeps the repeated hour separate when the clocks go back", () => {
    vi.spyOn(i18n, "timezone").mockReturnValue("Europe/Vienna");
    // 2026-10-25 02:30 and 03:00 CEST (= 02:00 CET), then 02:30 and 03:00 CET
    const timestamps = [30, 60, 90, 120].map((m) => Date.UTC(2026, 9, 25, 0, m));
    expect(calculateHourlyPrecipitationSum(timestamps, [1, 2, 3, 4])).toEqual([
      3,
      undefined,
      7,
      undefined,
    ]);
    vi.restoreAllMocks();
  });
});
