import { i18n } from "../i18n";
import { LineaChart } from "./linea-chart";
import { LineaView } from "../linea-view";
import type { LineaPlot } from "../linea-plot";
import type { AirDatepickerOptions } from "air-datepicker";
import { fetchGeosphereForecast } from "../data/geosphere-forecast";
import { parseForecast, parseForecastLatLon, type ForecastOption } from "./forecast-option";
import {
  EmptySrcError,
  type ParameterType,
  seriesOf,
  type Series,
  type Values,
  type ValuesInput,
} from "../data/station-data";
import { profileAsync } from "../shared/profiler";
import { isDataAvailable } from "../data/data-availability";

/**
 * Station View - displays non-winter station data with interactive filtering
 */
export class StationView extends LineaView {
  private savedStartDate: Temporal.ZonedDateTime | undefined;
  private savedEndDate: Temporal.ZonedDateTime | undefined;
  private savedDateFormat: string = "";
  private showSurfaceHoarSeries: boolean = false;
  protected activateDrySnowfallLevel: boolean = false;
  protected measuredMaxTime: number = -Infinity;
  private forecastMaxTime: number = -Infinity;
  private forecastLoaded: boolean = false;
  private forecastLoadPromise: Promise<void> | undefined;
  protected forecastOptions: (ForecastOption | undefined)[] = [];

  /**
   * @param featuresAttribute the attribute of the `linea-plot` with the features (stations) of this view
   */
  constructor(backgroundColors: string[] = [], lineaplot: LineaPlot, featuresAttribute?: string) {
    super(backgroundColors, lineaplot, featuresAttribute);
    this.showSurfaceHoarSeries = this.lineaplot.hasAttribute("showsurfacehoarseries");
    this.activateDrySnowfallLevel = this.lineaplot.hasAttribute("activatedrysnowfalllevel");
    this.forecastOptions = this.lineaplot.hasAttribute("forecast")
      ? parseForecast(this.lineaplot.getAttribute("forecast"))
      : parseForecastLatLon(this.lineaplot.getAttribute("forecast-latlon"));
    this.onKeyDown((e) => {
      if (e.key == "t" && this.activateDrySnowfallLevel) {
        for (const chart of this.charts) (chart as LineaChart).toggleTemperatureAxisMode?.();
        return true;
      }
    });
  }

  /**
   * Initialize the station view with data from src and lazysrc
   */
  async initialize() {
    if (this.lineaplot.hasAttribute("data")) {
      this.loadFromDataAttribute();
    } else {
      await profileAsync("fetchSrc", () => this.fetchData("src"));
    }

    this.measuredMaxTime = this.maxTime;

    for (const i in this.results) {
      const result = this.results[i];
      let lc = new LineaChart(
        result,
        this.showTitle,
        this.showSurfaceHoarSeries,
        this.results.length > 1 ? (this.backgroundColors[i] ?? "#00000000") : "#00000000",
        this.#getForecastOptionForStation(Number(i)),
        this.measurementSelection,
        this.activateDrySnowfallLevel,
      );
      this.charts.push(lc);
    }
    this.syncAxisLimits();
  }

  /**
   * Get the forecast option for a specific station index
   * Handles:
   * - Array format: returns value at index, or undefined if not available
   * - Empty array: returns undefined for all
   */
  #getForecastOptionForStation(stationIndex: number): ForecastOption | undefined {
    if (this.forecastOptions.length === 0) {
      return undefined;
    }
    if (this.forecastOptions.length === 1) {
      return this.forecastOptions[0];
    }
    return this.forecastOptions[stationIndex];
  }

  public show() {
    if (this.lineaplot.hasAttribute("backgroundcolors")) {
      this.backgroundColors = JSON.parse(this.lineaplot.getAttribute("backgroundcolors") ?? "");
    }

    for (const chart of this.charts) {
      this.lineaplot.appendChild(chart);
    }

    this.maxTime = this.measuredMaxTime;
    this.lineaplot.setStartEndDateTo(this.minTime, this.measuredMaxTime);
    this.filterAndUpdateData();
  }

  private hasForecastRange(): boolean {
    return this.forecastOptions.length > 0 && this.forecastMaxTime > this.measuredMaxTime;
  }

  private async ensureForecastLoaded(): Promise<void> {
    if (this.forecastOptions.length === 0) {
      return;
    }
    if (this.forecastLoaded) {
      return;
    }
    if (this.forecastLoadPromise) {
      await this.forecastLoadPromise;
      return;
    }

    this.forecastLoadPromise = (async () => {
      try {
        // Determine which forecast lat/lon to use for each station
        const forecastsToLoad: [number, string][] = [];
        for (let i = 0; i < this.results.length; i++) {
          const latLon = this.#getForecastOptionForStation(i)?.latlong;
          if (latLon) {
            forecastsToLoad.push([i, latLon]);
          }
        }

        if (forecastsToLoad.length === 0) {
          return;
        }

        const forecasts = await Promise.all(
          forecastsToLoad.map(async ([, latLon]) => {
            try {
              return await fetchGeosphereForecast(latLon);
            } catch (error) {
              console.warn(`Failed to fetch forecast for ${latLon}:`, error);
              return undefined;
            }
          }),
        );

        for (let i = 0; i < forecastsToLoad.length; i++) {
          const [stationIndex] = forecastsToLoad[i];
          const forecast = forecasts[i];
          if (!forecast) {
            continue;
          }

          this.forecastMaxTime = Math.max(
            this.forecastMaxTime,
            forecast.timestamps.at(-1) ?? -Infinity,
          );
          const result = this.results[stationIndex];
          const mergedTimestamps = [
            ...new Set([...result.timestamps, ...forecast.timestamps]),
          ].sort((a, b) => a - b);

          result.values = this.alignValuesToTimeline(
            result.timestamps,
            result.values,
            mergedTimestamps,
          );
          const align = (values: ValuesInput) =>
            this.alignValuesToTimeline(forecast.timestamps, values, mergedTimestamps);
          const values = align(forecast.values);
          const p10 = align(forecast.p10);
          const p90 = align(forecast.p90);
          // snow height forecast (and its percentiles) from the accumulated new snow
          for (const v of [values, p10, p90]) {
            const forecastHs = this.createForecastSnowHeight(result.values.HS, v.NS);
            if (forecastHs) {
              v.HS = forecastHs;
            }
          }
          result.forecast = { timestamps: mergedTimestamps, values, p10, p90 };
          result.timestamps = mergedTimestamps;
        }
        this.forecastLoaded = true;

        // Add forecast series to all charts and refresh data
        for (const chart of this.charts) {
          (chart as any).addForecastSeries();
        }
        this.enableForecastRange();
        this.filterAndUpdateData();
      } catch (error) {
        console.warn("Failed to fetch Geosphere forecast data", error);
      } finally {
        this.forecastLoadPromise = undefined;
      }
    })();

    await this.forecastLoadPromise;
  }

  private alignValuesToTimeline(
    sourceTimestamps: number[],
    sourceValues: ValuesInput,
    targetTimestamps: number[],
  ): Values {
    const aligned: Values = {};
    const indexByTimestamp = new Map(sourceTimestamps.map((t, i) => [t, i]));

    for (const key of Object.keys(sourceValues) as ParameterType[]) {
      const sourceSeries = sourceValues[key];
      if (!sourceSeries) continue;
      aligned[key] = seriesOf(targetTimestamps.length, (j) => {
        const i = indexByTimestamp.get(targetTimestamps[j]);
        return i === undefined ? NaN : (sourceSeries[i] ?? NaN);
      });
    }

    return aligned;
  }

  private createForecastSnowHeight(
    measuredHs: Series | undefined,
    accumulatedSnow: Series | undefined,
  ): Series | undefined {
    if (!measuredHs || !accumulatedSnow) {
      return undefined;
    }

    const firstForecastIdx = accumulatedSnow.findIndex((v) => !Number.isNaN(v));
    if (firstForecastIdx < 0) {
      return undefined;
    }

    let hsBaseline: number | undefined = undefined;
    for (let i = firstForecastIdx; i >= 0; i--) {
      const hs = measuredHs[i];
      if (!Number.isNaN(hs)) {
        hsBaseline = hs;
        break;
      }
    }
    if (hsBaseline === undefined) {
      return undefined;
    }

    return accumulatedSnow.map((snow) => hsBaseline + snow);
  }

  private enableForecastRange(): void {
    if (!this.hasForecastRange()) {
      return;
    }
    this.maxTime = this.forecastMaxTime;
    this.lineaplot.updateValidDateInputs();
  }

  /**
   * Called when switching to this view
   */
  onSwitchTo(): void {
    if (this.dp) {
      const options: Partial<AirDatepickerOptions> = {
        onShow: () => {},
        onSelect: () => {
          this.filterAndUpdateData();
        },
      };
      if (this.savedDateFormat) {
        options.dateFormat = this.savedDateFormat;
      }
      this.dp.update(options);
      (this.dp as any).disabled = false;
      if (this.savedStartDate && this.savedEndDate) {
        this.updateDatepickerStartEndDate(
          this.savedStartDate,
          this.savedEndDate.subtract({ days: 1 }),
        );
      }
    }
  }

  /**
   * Called when switching away from this view
   */
  onSwitchFrom(): void {
    if (this.dp) {
      this.savedDateFormat = (this.dp as any).locale.dateFormat;
      this.savedStartDate = this.getDatePickerStartDate();
      this.savedEndDate = this.getDatePickerEndDate();
    }
  }

  select(startDate: Temporal.ZonedDateTime, endDate: Temporal.ZonedDateTime) {
    this.updateDatepickerStartEndDate(startDate, endDate);
    this.filterAndUpdateData(startDate, endDate);
  }

  /**
   * Whether every station of this view has older data (lazysrc), see {@link fetchLazySrc}.
   */
  async hasLazySrcs(): Promise<boolean> {
    const urls = this.getDataURLs("lazysrc");
    if (!urls.length) {
      return false;
    }
    const available = await Promise.all(urls.map((url) => isDataAvailable(url)));
    return available.every(Boolean);
  }

  private lazySrcLoaded = false;
  async fetchLazySrc() {
    if (this.lazySrcLoaded) return;
    if (!(await this.hasLazySrcs())) return;
    try {
      await profileAsync("fetchLazySrc", () => this.fetchData("lazysrc"));
    } catch (e) {
      if (!(e instanceof EmptySrcError)) {
        // keep working with the src data only; the failed URL is marked as unavailable
        console.warn("Failed to fetch lazysrc data", e);
      }
      return;
    }
    this.lazySrcLoaded = true;
  }

  previous(previous: HTMLButtonElement, next: HTMLButtonElement): Promise<void> {
    return this.lineaplot.runWithButtonLoading(previous, () => this.previous0(previous, next));
  }

  private async previous0(previous: HTMLButtonElement, next: HTMLButtonElement) {
    await this.fetchLazySrc();
    if (!this.dp || !this.dp.selectedDates || this.dp.selectedDates.length < 2) return;
    const start = this.dateToZonedDateTime(new Date(this.dp.selectedDates[0]));
    const end = this.dateToZonedDateTime(new Date(this.dp.selectedDates[1]));
    if (!start || !end) return;
    next.disabled = false;
    let newEnd = end.subtract({ days: 1 });
    let newStart = start.subtract({ days: 1 });
    if (newStart.toInstant().epochMilliseconds < this.minTime) {
      newStart = Temporal.Instant.fromEpochMilliseconds(this.minTime).toZonedDateTimeISO(
        i18n.timezone(),
      );
      previous.disabled = true;
      newEnd = end;
    } else if (newStart.toInstant().epochMilliseconds > this.maxTime) {
      this.lineaplot.setStartEndDateToMinMax();
      this.filterAndUpdateData();
      return;
    }
    this.select(newStart, newEnd);
  }

  next(previous: HTMLButtonElement, next: HTMLButtonElement): void {
    this.lineaplot.runWithButtonLoading(next, () => this.next0(previous, next));
  }

  private async next0(previous: HTMLButtonElement, next: HTMLButtonElement): Promise<void> {
    if (!this.dp || !this.dp.selectedDates || this.dp.selectedDates.length < 2) return;
    const start = this.dateToZonedDateTime(new Date(this.dp.selectedDates[0]));
    const end = this.dateToZonedDateTime(new Date(this.dp.selectedDates[1]));
    if (!start || !end) return;
    previous.disabled = false;
    let newStart = start.add({ days: 1 });
    let newEnd = end.add({ days: 1 });

    if (newEnd.toInstant().epochMilliseconds > this.maxTime && !this.forecastLoaded) {
      await this.ensureForecastLoaded();
    }

    if (newEnd.toInstant().epochMilliseconds > this.maxTime && this.hasForecastRange()) {
      this.enableForecastRange();
    }

    if (newEnd.toInstant().epochMilliseconds > this.maxTime) {
      newEnd = Temporal.Instant.fromEpochMilliseconds(this.maxTime).toZonedDateTimeISO(
        i18n.timezone(),
      );
      next.disabled = true;
      newStart = start;
    } else if (newEnd.toInstant().epochMilliseconds < this.minTime) {
      this.lineaplot.setStartEndDateToMinMax();
      this.filterAndUpdateData();
      return;
    }
    this.select(newStart, newEnd);
  }

  getDatePickerStartDate(): Temporal.ZonedDateTime {
    if (!this.dp || !this.dp.selectedDates || this.dp.selectedDates.length === 0) {
      return Temporal.Instant.fromEpochMilliseconds(this.minTime).toZonedDateTimeISO(
        i18n.timezone(),
      );
    }
    // Create a copy to avoid mutating the datepicker's internal date
    const date = new Date(this.dp.selectedDates[0]);
    date.setHours(0);
    date.setMinutes(0);
    return this.dateToZonedDateTime(date);
  }

  getDatePickerEndDate(): Temporal.ZonedDateTime {
    if (!this.dp || !this.dp.selectedDates || this.dp.selectedDates.length === 0) {
      return Temporal.Instant.fromEpochMilliseconds(this.maxTime).toZonedDateTimeISO(
        i18n.timezone(),
      );
    }
    let date: Date;
    if (this.dp.selectedDates.length == 1) {
      // Create a copy to avoid any potential issues
      date = new Date(this.dp.selectedDates[0]);
    } else {
      date = new Date(this.dp.selectedDates[1]);
    }
    return this.dateToZonedDateTime(date).add({ days: 1 });
  }
}
