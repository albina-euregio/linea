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

/** the start of the hour of the timestamp, in which its values are collected */
export function getHourlyBucket(timestamp: number): number {
  const date = new Date(timestamp);
  date.setMinutes(0, 0, 0);
  return date.getTime();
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

  const hourlyMaximums = new Map<number, number>();
  rawValues.forEach((value, index) => {
    if (value == null) {
      return;
    }

    const bucket = getHourlyBucket(timestamps[index]);
    hourlyMaximums.set(
      bucket,
      Math.max(hourlyMaximums.get(bucket) ?? Number.NEGATIVE_INFINITY, value),
    );
  });

  return timestamps.map((timestamp, index) => {
    const value = rawValues[index];
    if (value == null) {
      return null;
    }

    return hourlyMaximums.get(getHourlyBucket(timestamp)) ?? value;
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
  const sumByHour = new Map<number, number>();
  timestamps.forEach((timestamp, index) => {
    const value = precipitation[index];
    if (value == null || Number.isNaN(value)) {
      return;
    }
    const bucket = getHourlyBucket(timestamp);
    sumByHour.set(bucket, (sumByHour.get(bucket) ?? 0) + value);
  });
  return timestamps.map((timestamp, index) => {
    const bucket = getHourlyBucket(timestamp);
    const isFirstOfHour = index === 0 || getHourlyBucket(timestamps[index - 1]) !== bucket;
    return isFirstOfHour ? sumByHour.get(bucket) : undefined;
  });
}
