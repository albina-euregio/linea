import * as v from "valibot";
import {
  EmptySrcError,
  NoDataError,
  type StationData,
  StationDataArray,
  type Units,
  type ValuesInput,
} from "./data/station-data";
import type { AbstractLineaChart } from "./abstract-linea-chart";
import type AirDatepicker from "air-datepicker";
import { LineaPlot } from "./linea-plot";
import { i18n } from "./i18n";
import { FeatureSchema, type Feature } from "./schema/listing";
import { PROVIDERS } from "./data/providers";
import { markDataUnavailable } from "./data/data-availability";
import { profile, profileAsync, profileUntilPaint } from "./shared/profiler";
import { MeasurementSelection } from "./shared/measurement-dates";
import { KeyDispatcher, type KeyHandler } from "./shared/key-dispatcher";

/**
 * Abstract base class for view implementations (Station view and Winter view)
 * Handles common view functionality such as data filtering and chart management
 */
export abstract class LineaView {
  charts: AbstractLineaChart[] = [];
  protected backgroundColors: string[];
  protected dp: AirDatepicker | undefined;
  protected showTitle: boolean = false;
  minTime: number = +Infinity;
  maxTime: number = -Infinity;
  results = new StationDataArray();
  protected lineaplot: LineaPlot;
  #features: Feature[] = [];
  /**
   * The analyzer selection of this view, shared by all of its charts.
   * Each (re)load of the views creates a new one, which resets the analyzer for the new stations.
   */
  readonly measurementSelection = new MeasurementSelection();
  readonly #keyDispatcher = new KeyDispatcher();
  /**
   * Whether the iframe and blog exports can rebuild this view: they embed the data in a
   * `<linea-plot data="…">`, which shows the station (or winter) view.
   */
  readonly supportsInteractiveExport: boolean = true;

  /**
   * @param featuresAttribute the attribute of the `linea-plot` with the JSON-encoded features (stations) of this view
   */
  constructor(
    backgroundColors: string[],
    lineaplot: LineaPlot,
    featuresAttribute: string = LineaPlot.FEATURES,
  ) {
    this.backgroundColors = backgroundColors;
    this.lineaplot = lineaplot;
    this.dp = lineaplot.dp;
    this.showTitle = lineaplot.hasAttribute("showtitle");
    this.#features = v.parse(
      v.array(FeatureSchema),
      JSON.parse(this.lineaplot.getAttribute(featuresAttribute) || "[]"),
    );
    this.onKeyDown((e) => this.measurementSelection.handleKeyEvent(e));
  }

  /**
   * Subscribes to the key events of the `linea-plot` while this view is the current one.
   * View handlers run before the handlers of the `linea-plot` itself.
   *
   * @returns a function to unsubscribe the handler
   */
  onKeyDown(handler: KeyHandler): () => void {
    return this.#keyDispatcher.subscribe(handler);
  }

  /**
   * Called by the `linea-plot` for key events while this view is the current one.
   *
   * @returns `true` if a handler consumed the event
   */
  handleKeyEvent(e: KeyboardEvent): boolean {
    return this.#keyDispatcher.dispatch(e);
  }

  /**
   * Initialize the view with data
   */
  abstract initialize(): Promise<void>;

  /**
   * This method is called on each switching of views and is responsible for rendering the charts in the current view and updating the datepicker if available.
   * It is important to note that this method can be called multiple times and should not create new charts or datepickers if they already exist,
   * but rather update the existing ones.
   */
  abstract show(): void;

  /**
   * Get all charts in this view
   */
  getCharts(): AbstractLineaChart[] {
    return this.charts;
  }

  /**
   * The EAWS micro region IDs of the stations of this view, each once, in the order of the stations.
   * Some providers append the name of the region to its ID (e.g. `AT-07-08 Lechtaler Alpen Mitte`),
   * only the ID is kept.
   */
  getMicroRegionIDs(): string[] {
    const ids = this.#features
      .map((f) => f.properties.microRegionID?.trim().split(/\s+/)[0])
      .filter((id): id is string => !!id);
    return [...new Set(ids)];
  }

  getDataURLsIndex(attribute: "src" | "lazysrc" | "wintersrc"): number {
    return ["src", "lazysrc", "wintersrc"].indexOf(attribute);
  }

  getDataURLs(attribute: "src" | "lazysrc" | "wintersrc"): (string | undefined)[] {
    const dataURLsIndex = this.getDataURLsIndex(attribute);
    return this.#features.map((f) => f.properties.dataURLs[dataURLsIndex]);
  }

  /**
   * Fetch data from sources and stores it into the results.
   * Also updates the min and max time of the data and generalizes the data so that all results have the same timestamps with null values for missing data.
   * Finally, it updates the valid date inputs in the LineaPlot.
   * @param attribute the attribute from which to fetch the data (e.g. "src" or "wintersrc")
   */
  async fetchData(attribute: "src" | "lazysrc" | "wintersrc") {
    const dataURLsIndex = this.getDataURLsIndex(attribute);
    if (this.getDataURLs(attribute).filter(Boolean).length == 0) {
      throw new EmptySrcError(`No ${attribute} specified`);
    }

    const results = new StationDataArray();
    const data$ = this.#features.map((f) =>
      PROVIDERS.fetchStationData(f, dataURLsIndex).catch((e: unknown) => {
        // don't offer (or fetch) this file again, e.g. the winter view or lazy data
        markDataUnavailable(f.properties.dataURLs[dataURLsIndex]);
        throw e;
      }),
    );
    const data = await profileAsync(`fetch ${attribute}`, () => Promise.all(data$));
    results.push(...data);
    const detail = { points: data.map((d) => d.timestamps.length) };
    profile(`mergeWith ${attribute}`, () => this.results.mergeWith(results), detail);
    this.#setMinMaxTime();
    profile("updateValidDateInputs", () => this.lineaplot.updateValidDateInputs());
  }

  /**
   * Loads the data from the "data" attribute, which is expected to be a JSON string representing an array of Result objects.
   * It also updates the min and max time of the data and generalizes the data so that all results have the same timestamps with null values for missing data.
   * Finally, it updates the valid date inputs in the LineaPlot.
   * This method is used when the data is directly provided in the HTML and no fetching from a source is needed.
   */
  loadFromDataAttribute() {
    let results: {
      station: string;
      altitude: number;
      timestamps: number[];
      units: Units;
      values: ValuesInput;
    }[] = JSON.parse(this.lineaplot.getAttribute("data") ?? "");
    this.results = StationDataArray.from(results);
    this.results.generalize();
    this.#setMinMaxTime();
    this.lineaplot.updateValidDateInputs();
  }

  /**
   * Sets the time range of the data.
   * @throws {@link NoDataError} if no station has any data, e.g. for empty SMET files
   */
  #setMinMaxTime() {
    const [minTime, maxTime] = profile("minMaxTime", () => this.results.minMaxTime);
    if (!Number.isFinite(minTime) || !Number.isFinite(maxTime)) {
      throw new NoDataError("No station has any measurements");
    }
    [this.minTime, this.maxTime] = [minTime, maxTime];
  }

  /**
   * Filters the Results for each LineaChart for the given timespan.
   * Passes the filtered data to the LineaCharts
   * @param startDate from where the data shall be shown
   * @param endDate to when the data shall be shown
   */
  filterAndUpdateData(
    startDate: Temporal.ZonedDateTime = this.getDatePickerStartDate(),
    endDate: Temporal.ZonedDateTime = this.getDatePickerEndDate(),
  ) {
    profileUntilPaint("filterAndUpdateData→paint");
    for (let i = 0; i < this.charts.length; i++) {
      const res: StationData | undefined = this.results[i];
      if (!res) {
        continue;
      }
      try {
        const filtered = profile("filter", () => res.filter(startDate, endDate), {
          points: res.timestamps.length,
        });
        profile("setData", () => this.charts[i].setData(filtered), {
          points: filtered.timestamps.length,
        });
      } catch (e) {
        console.error("Error filtering data for chart", i, e);
        this.charts[i].setData(res);
      }
    }
  }

  /**
   * Keeps the y-axis limits of the plots of the same kind (e.g. temperature) equal across all stations,
   * so that the stations can be compared: whenever a y scale changes, all plots of that kind get the
   * union of their limits. Call after the charts have been created.
   */
  protected syncAxisLimits() {
    let scheduled = false;
    for (const chart of this.charts) {
      for (const plot of chart.plots) {
        plot.hooks.setScale ??= [];
        plot.hooks.setScale.push((_u, key) => {
          if (key === "x" || scheduled) return;
          // a microtask runs after the other plots updated their scales, e.g. in filterAndUpdateData
          scheduled = true;
          queueMicrotask(() => {
            scheduled = false;
            this.#applyAxisLimits();
          });
        });
      }
    }
  }

  #applyAxisLimits() {
    const plotsByName = Map.groupBy(
      this.charts.flatMap((chart) =>
        chart.plots.map((plot, i) => ({ plot, name: chart.plotnames[i] })),
      ),
      ({ name }) => name,
    );
    for (const entries of plotsByName.values()) {
      const plots = entries.map(({ plot }) => plot);
      if (plots.length < 2) continue;
      const keys = new Set(
        plots
          .flatMap((p) => p.axes.filter((a) => a.show !== false && a.scale !== "x"))
          .map((a) => a.scale!),
      );
      for (const key of keys) {
        const scaled = plots.filter(
          (p) => p.scales[key]?.min != null && p.scales[key]?.max != null,
        );
        const min = Math.min(...scaled.map((p) => p.scales[key].min!));
        const max = Math.max(...scaled.map((p) => p.scales[key].max!));
        scaled
          .filter((p) => p.scales[key].min !== min || p.scales[key].max !== max)
          .forEach((p) => p.setScale(key, { min, max }));
      }
    }
  }

  /**
   * Clean up and remove all charts
   */
  clearCharts() {
    this.charts = [];
  }

  /**
   * Called when switching to this view
   */
  onSwitchTo() {}

  /**
   * Called when switching away from this view
   */
  onSwitchFrom() {}

  /**
   * Handle the click on the previous button in the datepicker
   */
  abstract previous(previous: HTMLButtonElement, next: HTMLButtonElement): void | Promise<void>;

  /**
   * Handles the click on the next button in the datepicker
   */
  abstract next(previous: HTMLButtonElement, next: HTMLButtonElement): void;

  /**
   * Selects the given timespan in the datepicker and updates the charts to show the data for this timespan.
   * @param startDate  from where the data shall be shown
   * @param endDate  to when the data shall be shown
   */
  abstract select(startDate: Temporal.ZonedDateTime, endDate: Temporal.ZonedDateTime): void;

  /**
   * Returns the start date currently selected in the datepicker.
   */
  abstract getDatePickerStartDate(): Temporal.ZonedDateTime;

  /**
   * Returns the end date currently selected in the datepicker.
   */
  abstract getDatePickerEndDate(): Temporal.ZonedDateTime;

  /**
   * Updates the datepicker to select the given start and end date and updates the charts to show the data for this timespan.
   * @param startDate  from where the data shall be shown
   * @param endDate  to when the data shall be shown
   */
  updateDatepickerStartEndDate(startDate: Temporal.ZonedDateTime, endDate: Temporal.ZonedDateTime) {
    this.dp?.selectDate([this.zonedDateTimeToDate(startDate), this.zonedDateTimeToDate(endDate)], {
      silent: true,
    });
  }

  /**
   * Provides a utility function to convert a Temporal.ZonedDateTime to a JavaScript Date object, which is needed for the AirDatepicker.
   * @param value  the Temporal.ZonedDateTime to convert
   * @returns  the corresponding JavaScript Date object
   */
  zonedDateTimeToDate(value: Temporal.ZonedDateTime): Date {
    return new Date(value.toInstant().toString());
  }

  /**
   * Provides a utility function to convert a JavaScript Date object to a Temporal.ZonedDateTime, which is needed for handling the selected dates from the AirDatepicker.
   * @param value  the JavaScript Date to convert
   * @returns  the corresponding Temporal.ZonedDateTime object
   */
  dateToZonedDateTime(value: Date): Temporal.ZonedDateTime {
    const instant = Temporal.Instant.from(value.toISOString());
    return instant.toZonedDateTimeISO(i18n.timezone());
  }
}
