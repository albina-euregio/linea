export type TemperatureAxisMode = "dewpoint" | "dry-snowfall-level";

const WET_BULB_TEMPERATURE_COEFF = {
  constant: -5.806,
  temperatureLinear: 0.672,
  temperatureQuadratic: -0.006,
  humidityLinear: 0.061,
  humidityTemperatureLinear: 0.004,
  humidityTemperatureQuadratic: 0.000099,
  humidityQuadratic: -0.000033,
  humidityQuadraticTemperatureLinear: -0.000005,
  humidityQuadraticTemperatureQuadratic: -0.0000001,
} as const;

function calculateWetBulbTemperature(temperatureC: number, relativeHumidity: number): number {
  const temperatureSquared = temperatureC * temperatureC;
  const humiditySquared = relativeHumidity * relativeHumidity;

  return (
    WET_BULB_TEMPERATURE_COEFF.constant +
    WET_BULB_TEMPERATURE_COEFF.temperatureLinear * temperatureC +
    WET_BULB_TEMPERATURE_COEFF.temperatureQuadratic * temperatureSquared +
    (WET_BULB_TEMPERATURE_COEFF.humidityLinear +
      WET_BULB_TEMPERATURE_COEFF.humidityTemperatureLinear * temperatureC +
      WET_BULB_TEMPERATURE_COEFF.humidityTemperatureQuadratic * temperatureSquared) *
      relativeHumidity +
    (WET_BULB_TEMPERATURE_COEFF.humidityQuadratic +
      WET_BULB_TEMPERATURE_COEFF.humidityQuadraticTemperatureLinear * temperatureC +
      WET_BULB_TEMPERATURE_COEFF.humidityQuadraticTemperatureQuadratic * temperatureSquared) *
      humiditySquared
  );
}

function calculateDrySnowfallLevel(
  temperatureC: number,
  relativeHumidity: number,
  altitude: number,
) {
  const wetBulbTemperature = calculateWetBulbTemperature(temperatureC, relativeHumidity);
  const val = altitude + (wetBulbTemperature - 0.3) / 0.006;
  return val < 0 ? 0 : val;
}

function getHourlyBucket(timestamp: number): number {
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

    return calculateDrySnowfallLevel(currentTemperature, currentHumidity, altitude);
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
