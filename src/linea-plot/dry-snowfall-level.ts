import { i18n } from "../i18n";
import { drySnowfallLevel } from "../data/dry-snowfall-level";

export type TemperatureAxisMode = "dewpoint" | "dry-snowfall-level";

/**
 * The start of the hour of the timestamp, in which its values are collected. Rounding the
 * zoned date-time keeps its UTC offset, so that the hour repeated when the clocks go back
 * (e.g. 02:00 CEST and 02:00 CET) are two buckets.
 */
function getHourlyBucket(timestamp: number, timeZone: string): number {
  return Temporal.Instant.fromEpochMilliseconds(timestamp)
    .toZonedDateTimeISO(timeZone)
    .round({ smallestUnit: "hour", roundingMode: "floor" }).epochMilliseconds;
}

const hourlyBucketsCache = new WeakMap<ArrayLike<number>, number[]>();

/**
 * The start of the hour of each timestamp, in which its values are collected. Computed once per
 * timestamps array (which is not modified after creation), as the bars are positioned with it
 * whenever their paths are rebuilt, e.g. on every zoom.
 */
export function getHourlyBuckets(timestamps: ArrayLike<number>): number[] {
  let buckets = hourlyBucketsCache.get(timestamps);
  if (!buckets) {
    const timeZone = i18n.timezone();
    buckets = Array.from(timestamps, (timestamp) => getHourlyBucket(timestamp, timeZone));
    hourlyBucketsCache.set(timestamps, buckets);
  }
  return buckets;
}

/**
 * Calculates the hourly maximum dry snowfall level from temperature and humidity data.
 * The raw 10 minute series is collapsed to one value per hour and then expanded again so
 * it can still be plotted against the original timestamps.
 */
export function calculateHourlyDrySnowfallLevelSeries(
  timestamps: number[],
  altitude: number,
  temperature: ArrayLike<number | null> | undefined,
  relativeHumidity: ArrayLike<number | null> | undefined,
): (number | null)[] | undefined {
  if (!temperature || !relativeHumidity) {
    return undefined;
  }

  const rawValues: (number | null)[] = timestamps.map((_timestamp, index) => {
    const currentTemperature = temperature[index];
    const currentHumidity = relativeHumidity[index];
    if (
      currentTemperature == null ||
      currentHumidity == null ||
      Number.isNaN(currentTemperature) ||
      Number.isNaN(currentHumidity)
    ) {
      return null;
    }

    // a level below sea level is not meaningful
    return Math.max(0, drySnowfallLevel(currentTemperature, currentHumidity, altitude));
  });

  const buckets = getHourlyBuckets(timestamps);
  const hourlyMaximums = new Map<number, number>();
  rawValues.forEach((value, index) => {
    if (value == null) {
      return;
    }

    const bucket = buckets[index];
    hourlyMaximums.set(
      bucket,
      Math.max(hourlyMaximums.get(bucket) ?? Number.NEGATIVE_INFINITY, value),
    );
  });

  return rawValues.map((value, index) => {
    if (value == null) {
      return null;
    }

    return hourlyMaximums.get(buckets[index]) ?? value;
  });
}

/**
 * Sums up the precipitation per hour, in the same hourly buckets as
 * {@link calculateHourlyDrySnowfallLevelSeries}. The sum of an hour is placed at its first
 * timestamp, the other timestamps of the hour stay `undefined`, so that a bar series draws one bar
 * per hour. Hours without any measurement stay `undefined` as a whole.
 */
export function calculateHourlyPrecipitationSum(
  timestamps: number[],
  precipitation: ArrayLike<number | null>,
): (number | undefined)[] {
  const buckets = getHourlyBuckets(timestamps);
  const sumByHour = new Map<number, number>();
  buckets.forEach((bucket, index) => {
    const value = precipitation[index];
    if (value == null || Number.isNaN(value)) {
      return;
    }
    sumByHour.set(bucket, (sumByHour.get(bucket) ?? 0) + value);
  });
  return buckets.map((bucket, index) => {
    const isFirstOfHour = index === 0 || buckets[index - 1] !== bucket;
    return isFirstOfHour ? sumByHour.get(bucket) : undefined;
  });
}
