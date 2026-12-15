// free of i18n and the linea plot, as StationData is also used by the CLI and the build (listing schema)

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
