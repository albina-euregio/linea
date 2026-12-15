import { LineaPlot } from "../linea-plot";
import { profile, profileAsync, profileUntilPaint } from "../shared/profiler";
import { DrySnowfallLevelChart } from "./dry-snowfall-level-chart";
import { StationView } from "./station-view";

/**
 * Dry Snowfall Level View - compares the dry snowfall level of several stations in one plot, together
 * with the hourly precipitation of one station with a precipitation gauge.
 *
 * The stations are given by the {@link LineaPlot.DRY_SNOWFALL_LEVEL_FEATURES} attribute, independent of the station view.
 * Date selection and navigation (incl. the older data of `lazysrc`) work as in the {@link StationView},
 * there is no forecast.
 */
export class DrySnowfallLevelView extends StationView {
  readonly supportsInteractiveExport = false;

  constructor(backgroundColors: string[] = [], lineaplot: LineaPlot) {
    super(backgroundColors, lineaplot, LineaPlot.DRY_SNOWFALL_LEVEL_FEATURES);
    // the forecast and the dry snowfall level toggle belong to the stations of the station view
    this.forecastOptions = [];
    this.activateDrySnowfallLevel = false;
    this.onKeyDown((e) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") {
        return;
      }
      const stepped = this.#chart?.stepPrecipitationStation(e.key === "ArrowUp" ? -1 : 1);
      if (stepped) {
        // don't scroll the page
        e.preventDefault();
      }
      return stepped;
    });
  }

  get #chart(): DrySnowfallLevelChart | undefined {
    return this.charts[0] as DrySnowfallLevelChart | undefined;
  }

  async initialize() {
    await profileAsync("fetchSrc", () => this.fetchData("src"));
    this.measuredMaxTime = this.maxTime;
    this.charts.push(
      new DrySnowfallLevelChart(
        [...this.results],
        this.showTitle,
        this.measurementSelection,
        this.getMicroRegionIDs(),
      ),
    );
  }

  /**
   * Filters the data of all stations for the given timespan and passes it to the one chart.
   */
  filterAndUpdateData(
    startDate: Temporal.ZonedDateTime = this.getDatePickerStartDate(),
    endDate: Temporal.ZonedDateTime = this.getDatePickerEndDate(),
  ) {
    const chart = this.#chart;
    if (!chart) {
      return;
    }
    profileUntilPaint("filterAndUpdateData→paint");
    const filtered = Array.from(this.results, (res) => res.filter(startDate, endDate));
    profile("setData", () => chart.setStations(filtered), {
      points: filtered[0]?.timestamps.length ?? 0,
    });
  }
}
