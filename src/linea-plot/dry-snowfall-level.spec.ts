import "temporal-polyfill/global";
import { describe, expect, test, vi } from "vite-plus/test";
import { calculateHourlyPrecipitationSum } from "./dry-snowfall-level";
import { i18n } from "../i18n";

const t0 = new Date(2026, 11, 10, 12).getTime();
const minutes = (m: number) => t0 + m * 60_000;

describe("calculateHourlyPrecipitationSum", () => {
  test("places the sum of each hour at its first timestamp", () => {
    const timestamps = [0, 10, 20, 50, 60, 70].map(minutes);
    expect(calculateHourlyPrecipitationSum(timestamps, [0, 0.2, 0.3, 0.1, 0, 0])).toEqual([
      expect.closeTo(0.6),
      undefined,
      undefined,
      undefined,
      0,
      undefined,
    ]);
  });

  test("skips missing measurements, but keeps hours without any measurement empty", () => {
    const timestamps = [0, 10, 60, 70].map(minutes);
    expect(calculateHourlyPrecipitationSum(timestamps, [NaN, null, 0.5, NaN])).toEqual([
      undefined,
      undefined,
      0.5,
      undefined,
    ]);
  });

  test("keeps the repeated hour separate when the clocks go back", () => {
    vi.spyOn(i18n, "timezone").mockReturnValue("Europe/Vienna");
    // 2026-10-25 02:00 and 02:30 CEST, then 02:00 and 02:30 CET
    const timestamps = [0, 30, 60, 90].map((m) => Date.UTC(2026, 9, 25, 0, m));
    expect(calculateHourlyPrecipitationSum(timestamps, [1, 2, 3, 4])).toEqual([
      3,
      undefined,
      7,
      undefined,
    ]);
    vi.restoreAllMocks();
  });
});
