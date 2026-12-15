import { i18n } from "../i18n";

export type TemperatureAxisMode = "dewpoint" | "dry-snowfall-level";

/**
 * Calculates the wet-bulb temperature from air temperature and relative
 * humidity using an empirical second-order polynomial fit.
 *
 * @param ta Air temperature in °C
 * @param rh Relative humidity in %
 * @returns Wet-bulb temperature in °C
 *
 * @see Hofmann, Lehnert, Mitterer (2024), Proceedings ISSW 2024, Tromsø.
 * https://arc.lib.montana.edu/snow-science/objects/ISSW2024_P1.7.pdf
 * Compare the arctan-based approximation in Stull (2011), J. Appl. Meteor.
 * Climatol. 50, https://doi.org/10.1175/JAMC-D-11-0143.1
 */
function calculateWetBulb(ta: number, rh: number): number {
  return (
    -5.806 +
    0.672 * ta -
    0.006 * ta ** 2 +
    (0.061 + 0.004 * ta + 0.000099 * ta ** 2) * rh +
    (-0.000033 - 0.000005 * ta - 0.0000001 * ta ** 2) * rh ** 2
  );
}

/**
 * Calculates the dry snowfall level (in m): the altitude at which the wet-bulb temperature,
 * derived from air temperature and relative humidity, crosses the rain/snow threshold,
 * anchored at the station altitude (Steinacker, 1983).
 *
 * @param ta Air temperature in °C
 * @param rh Relative humidity in %
 * @param altitude Station altitude in m
 * @param tpsyThreshold The wet-bulb temperature threshold (°C) separating rain from snow
 * (precipitation is assumed to be snow below it). Default: 0.3
 *
 * @see Hofmann, Lehnert, Mitterer (2024): Automated dry-snowfall level
 * calculation for improved assessment of melt-freeze crusts and associated
 * faceted weak layers. Proceedings ISSW 2024, Tromsø.
 * https://arc.lib.montana.edu/snow-science/objects/ISSW2024_P1.7.pdf
 * @see Threshold wet-bulb temperature ~0.3 °C for the rain/snow transition:
 * Nature Communications 9, 1148 (2018), https://doi.org/10.1038/s41467-018-03629-7
 */
export function drySnowfallLevel(
  ta: number,
  rh: number,
  altitude: number,
  tpsyThreshold = 0.3,
): number {
  return altitude + (calculateWetBulb(ta, rh) - tpsyThreshold) / 0.006;
}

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
