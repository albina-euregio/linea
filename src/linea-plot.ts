import { i18n } from "./i18n";
import type { LineaExportModal } from "./linea-plot/linea-export-modal";
import type { AirDatepicker } from "./datepicker";
import css from "./linea-plot.css?inline";
import cssuPlot from "uplot/dist/uPlot.min.css?raw";
import { WinterView } from "./linea-plot/winter-view";
import type { LineaView } from "./linea-view";
import { StationView } from "./linea-plot/station-view";
import { DrySnowfallLevelView } from "./linea-plot/dry-snowfall-level-view";
import { KeyDispatcher, type KeyHandler } from "./shared/key-dispatcher";
import { isDataAvailable } from "./data/data-availability";
import { EmptySrcError, NoDataError } from "./data/station-data";

type LineaViewType = "station" | "winter" | "drysnowfalllevel";

/**
 * LineaPlot Web Component
 *
 * A custom HTML element for displaying and filtering SMET (Standard Meteorological Exchange Format) data
 * with interactive date range selection and multi-station chart visualization. Plotting it accordingly to the EAWS workgroup.

 *
 * @element linea-plot
 *
 * @attributes
 * - `data` {string} - JSON-encoded array of @class Result objects (optional, either this or the `src` attribute)
 * - `src` {string} - JSON-encoded array (or single url) of SMET file URLs to fetch data from (optional, either this or the `data` attribute)
 * - `lazysrc` {string} - JSON-encoded array (or single url) of SMET file URLs to lazy fetch data from after loading the component and the data from `src` (optional; each URL is checked with a HEAD request before loading)
 * - `wintersrc` {string} - JSON-encoded array (or single url) of SMET file URLs to fetch winter data from (optional; each URL is checked with a HEAD request before showing the winter statistics button)
 * - `showonlywinter` {string} - When present, just the winter view is shown. Just in combination with `wintersrc`.
 * - `showdatepicker` {boolean} - When present, displays date range picker controls for filtering data
 * - `showtitle` {boolean} - When present, display the station name and altitude as title
 * - `backgroundcolors` {string} - JSON-encoded array with colorcodes for the background color in the plots, same order as the SMET files.
 *    If there are more SMET files than colorcodes for the other stations there is no background color set. Per default the first station is set in light grey, if there is more than one.
 * - `showsurfacehoarseries` {boolean} - When present, display a series which shows the surface hoar potential
 * - `showexport` - toggles if the export button is shown
 * - `showinteractiveblogexport` - toggles if the export for the interactive blog button is shown, just in combination with `showexport`
 * - `activatedrysnowfalllevel` - activate the dry snowfall level calculation
 * - `drysnowfalllevelfeatures` {string} - JSON-encoded array of features (stations, as in `features`) for the dry snowfall level view:
 *    one plot with the dry snowfall level of all these stations, and the hourly precipitation of one of them with a precipitation gauge
 *    (selectable above the plot, or with the arrow up/down keys). Without `features`, only this view is shown, otherwise a button switches to it.
 * - `forecast` {string} - Optional JSON-encoded forecast object, or an array of them with one entry per station. A single object
 *    or an array with one entry applies to all stations. Use `null` in an array to skip forecast for specific stations. A forecast object has:
 *    - `latlong` - coordinates (`"lat,lon"` or `[lat, lon]`) to fetch the GeoSphere forecast for, which loads lazily when navigating past
 *      the measured data range. Without it nothing is fetched, for stations whose SMET file contains the forecast.
 *    - `model` - `{"t0": "2026-02-20T20:00:00Z", "label": {"upper": "My model", "lower": "(ACME)"}}` is shown at the forecast marker, `lower` is optional.
 *      `label` can be omitted with `latlong`, the GeoSphere C-LAEF label is shown then. `t0` is the position of the line, per default now.
 *      `labelOffset` (e.g. `{"x": 10, "y": 20}`) moves the label from its default position, in pixels.
 *    Either `latlong` or `model.label` is required.
 * - `forecast-latlon` {string} - Deprecated, use `forecast`, which takes precedence. Optional forecast coordinates. Supports two formats:
 *    - Single value: `"lat,lon"` applies forecast to all stations
 *    - Array format: `'["lat1,lon1", "lat2,lon2", ...]'` one coordinate per station. Use `null` or empty string to skip forecast for specific stations.
 *    Forecast data loads lazily when navigating past the measured data range.
 *
 *
 * @example
 * ```html
 * <!-- Display all data with date picker and single forecast -->
 * <linea-plot
 *   src='["data/station1.smet", "data/station2.smet"]'
 *   backgroundcolors = '["#b31c1c2b", "rgba(0, 0, 0, 0.05)"]'
 *   forecast='{"latlong": "48.5,11.3"}'
 *   showdatepicker
 *   showsurfacehoarseries
 *   showtitle
 *   showexport>
 * </linea-plot>
 *
 * <!-- Multiple stations with individual forecasts -->
 * <linea-plot
 *   src='["data/station1.smet", "data/station2.smet"]'
 *   forecast='[{"latlong": "48.5,11.3"}, {"latlong": "47.2,10.8"}]'
 *   showdatepicker
 *   showtitle>
 * </linea-plot>
 *
 * <!-- Forecast contained in the SMET file -->
 * <linea-plot
 *   src='["data/station1.smet"]'
 *   forecast='{"model": {"label": {"upper": "My model", "lower": "(ACME)"}}}'
 *   showdatepicker
 *   showtitle>
 * </linea-plot>
 *
 * <!-- Fixed date view without picker -->
 * <linea-plot
 *   src='["data/station1.smet"]'
 *   wintersrc='["data/station1_winter.smet"]'>
 * </linea-plot>
 * ```
 *
 * @features
 * - Multi-source data fetching and aggregation
 * - Automatic data generalization across multiple stations with different time ranges
 * - Interactive date range filtering with datetime-local inputs
 * - Fixed date view mode for static data display
 * - Timezone-aware date handling based on browser settings
 * - uPlot-based chart rendering with customizable background styling
 * - Null value handling for missing data points
 * - Export charts as png
 * - Automatic calculations of surface hoar potential if data is present
 * - Showing a overview over the winter
 */
export class LineaPlot extends HTMLElement {
  static FEATURES = "features" as const;
  static DRY_SNOWFALL_LEVEL_FEATURES = "drysnowfalllevelfeatures" as const;
  static observedAttributes = [LineaPlot.FEATURES, LineaPlot.DRY_SNOWFALL_LEVEL_FEATURES];
  private isLoaded: boolean = false;

  private exportModal!: LineaExportModal;
  private daterange!: HTMLInputElement;
  private styleTag!: HTMLStyleElement;
  private winterviewBtn?: HTMLButtonElement;
  private winterviewBtnLabel?: HTMLSpanElement;
  private drySnowfallLevelBtn?: HTMLButtonElement;
  private helpBtn!: HTMLButtonElement;
  private helpHint!: HTMLDivElement;
  private daterangeContainer!: HTMLDivElement;
  private previousBtn!: HTMLButtonElement;
  private nextBtn!: HTMLButtonElement;

  /** keyboard shortcuts to show the last days */
  static readonly #daysByKey: Record<string, number | undefined> = {
    "1": 1,
    "2": 2,
    "3": 3,
    "4": 4,
    "5": 5,
    "6": 6,
    "7": 7,
    "8": 14,
    "9": 21,
    "0": 28,
  };

  async #selectLastDays(days: number) {
    if (days > 7 && this.view instanceof StationView) {
      // loads the older data only if every station has it, otherwise names the stations without
      await this.#fetchLazySrc();
    }
    const endDate = this.view.getDatePickerEndDate();
    let startDate = endDate.subtract({ days });
    // without (all) older data, select just the available range instead of empty days
    if (startDate.toInstant().epochMilliseconds < this.view.minTime) {
      startDate = Temporal.Instant.fromEpochMilliseconds(this.view.minTime).toZonedDateTimeISO(
        i18n.timezone(),
      );
    }
    this.view.select(startDate, endDate.subtract({ days: 1 }));
  }

  #createLoadingOverlay(): HTMLSpanElement {
    const loader = document.createElement("span");
    loader.className = "loading-btn-loader";
    loader.setAttribute("aria-hidden", "true");

    const spinner = document.createElement("span");
    spinner.className = "loading-btn-spinner";
    loader.appendChild(spinner);

    return loader;
  }

  async runWithButtonLoading(
    button: HTMLElement,
    action: () => void | Promise<void>,
  ): Promise<void> {
    if (button.classList.contains("loading")) {
      return;
    }

    button.classList.add("loading");
    button.setAttribute("aria-busy", "true");

    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });

    try {
      await Promise.resolve(action());
    } finally {
      button.classList.remove("loading");
      button.setAttribute("aria-busy", "false");
    }
  }

  view!: LineaView;
  private lineaViews!: Map<LineaViewType, LineaView>;
  readonly #keyDispatcher = new KeyDispatcher();

  constructor() {
    super();
    this.addEventListener("keydown", (e) => this.#handleKeyDown(e));
  }

  /**
   * Subscribes to the key events of this element. These handlers run after the ones of the
   * current view (see {@link LineaView.onKeyDown}) and are skipped if a view handler consumed the event.
   *
   * @returns a function to unsubscribe the handler
   */
  onKeyDown(handler: KeyHandler): () => void {
    return this.#keyDispatcher.subscribe(handler);
  }

  #handleKeyDown(e: KeyboardEvent) {
    // leave browser shortcuts (e.g. Ctrl+C) and typing in form fields alone
    if (e.ctrlKey || e.metaKey || e.altKey || LineaPlot.#isEditable(e.target)) {
      return;
    }
    if (this.view?.handleKeyEvent(e)) {
      return;
    }
    this.#keyDispatcher.dispatch(e);
  }

  static #isEditable(target: EventTarget | null): boolean {
    return (
      target instanceof HTMLSelectElement ||
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLInputElement && !target.readOnly) ||
      (target instanceof HTMLElement && target.isContentEditable)
    );
  }

  //AirDatePicker, never name it datepicker, it causes a lot of trouble!!!!!
  public dp: AirDatepicker | undefined;

  private backgroundColors = ["rgba(0, 0, 0, 0.05)"];

  async connectedCallback() {
    this.styleTag = document.createElement("style");

    this.styleTag.textContent = [css, cssuPlot].join(" ");
    this.append(this.styleTag);
    await this.#addControls();
    this.#addExportModal();

    this.#loadViews().then(() => {
      this.#updateWinterViewButton();
    });

    this.tabIndex = 0;
    this.focus();
    this.isLoaded = true;
  }

  attributeChangedCallback(name: string) {
    if (!this.isLoaded) {
      return;
    }
    if (name === LineaPlot.FEATURES || name === LineaPlot.DRY_SNOWFALL_LEVEL_FEATURES) {
      this.#loadViews().then(() => {
        this.#updateWinterViewButton();
      });
    }
  }

  /**
   * Reload all views with the new data from updated attributes
   */
  /** counts the calls of {@link #loadViews}, only the latest one shows its view (or error) */
  #loadViewsSeq = 0;

  async #loadViews(): Promise<void> {
    const seq = ++this.#loadViewsSeq;
    if (this.view) {
      for (const chart of this.view.getCharts()) {
        this.removeChild(chart);
      }
    }
    this.#errorMessage?.remove();
    this.#errorMessage = undefined;
    // the stations may have changed, the hint is updated on the next datepicker opening
    this.#lazySrcHint?.remove();
    this.#lazySrcHint = undefined;

    this.lineaViews = new Map();
    try {
      if (!this.hasAttribute("showonlywinter")) {
        this.lineaViews.set("station", new StationView(this.backgroundColors, this));
        if (this.#hasFeatures(LineaPlot.DRY_SNOWFALL_LEVEL_FEATURES)) {
          this.lineaViews.set(
            "drysnowfalllevel",
            new DrySnowfallLevelView(this.backgroundColors, this),
          );
        }
      }
      this.lineaViews.set("winter", new WinterView(this.backgroundColors, this));
    } catch (error) {
      // e.g. invalid features, which are parsed in the view constructors
      console.error(error);
      this.#showError(i18n.message("linea:error:loadfailed"));
      return;
    }

    if (this.hasAttribute("showonlywinter")) {
      this.view = this.lineaViews.get("winter")!;
    } else if (
      this.lineaViews.has("drysnowfalllevel") &&
      !this.hasAttribute("data") &&
      !this.#hasFeatures(LineaPlot.FEATURES)
    ) {
      this.view = this.lineaViews.get("drysnowfalllevel")!;
    } else {
      this.view = this.lineaViews.get("station")!;
    }
    this.#updateViewButtons();
    const view = this.view;
    try {
      await view.initialize();
    } catch (error: any) {
      if (seq !== this.#loadViewsSeq) {
        // the attributes changed again while loading, the newer call is responsible
        return;
      }
      if (error instanceof EmptySrcError) {
        console.warn("No data to load for the " + this.#getCurrentViewKey() + " view");
        this.#showError(i18n.message("linea:error:nosrc"));
      } else if (error instanceof NoDataError) {
        console.warn("No data available for the " + this.#getCurrentViewKey() + " view");
        this.#showError(i18n.message("linea:error:nodata"));
      } else {
        console.error(error);
        this.#showError(i18n.message("linea:error:loadfailed"));
      }
      return;
    }
    if (seq !== this.#loadViewsSeq) {
      return;
    }
    view.onSwitchTo();
    view.show();
  }

  /** whether the attribute contains a non-empty JSON array of features */
  #hasFeatures(attribute: string): boolean {
    try {
      const features: unknown = JSON.parse(this.getAttribute(attribute) || "[]");
      return Array.isArray(features) && features.length > 0;
    } catch {
      return false;
    }
  }

  #errorMessage: HTMLElement | undefined;

  /**
   * Shows an error message in place of the charts, e.g. if the src data could not be loaded
   */
  #showError(message: string) {
    this.#errorMessage ??= document.createElement("p");
    this.#errorMessage.className = "linea-error";
    this.#errorMessage.setAttribute("role", "alert");
    this.#errorMessage.textContent = message;
    this.appendChild(this.#errorMessage);
  }

  /**
   * Get the current view key
   */
  #getCurrentViewKey(): string {
    for (const [key, view] of this.lineaViews.entries()) {
      if (view === this.view) {
        return key;
      }
    }
    return "station";
  }

  /**
   * Switch to view
   */
  async #switchView(viewkey: LineaViewType): Promise<void> {
    const view = this.lineaViews.get(viewkey);
    if (!view) {
      throw new Error(viewkey + " view not available");
    }

    const needsInitialization = view.results.length === 0;
    if (needsInitialization) {
      try {
        await view.initialize();
      } catch (error: any) {
        console.error(error);
        if (viewkey === "winter" && this.winterviewBtn) {
          // no winter data available
          this.winterviewBtn.style.display = "none";
        } else {
          // keep the button, so that loading can be retried
          this.#showError(i18n.message("linea:error:loadfailed"));
        }
        return;
      }
    }
    this.#errorMessage?.remove();
    this.#errorMessage = undefined;

    this.view.onSwitchFrom();
    for (const chart of this.view.getCharts()) {
      if (this.contains(chart)) {
        this.removeChild(chart);
      }
    }

    this.view = view;

    view.show();
    view.onSwitchTo();

    this.updateValidDateInputs();
    this.#updateViewButtons();
  }

  /**
   * Switches to the given view, or back to the station view if it is the current one.
   */
  async #toggleView(viewkey: Exclude<LineaViewType, "station">): Promise<void> {
    await this.#switchView(this.#getCurrentViewKey() === viewkey ? "station" : viewkey);
  }

  /**
   * Updates the labels of the view buttons to the current view, and shows the dry snowfall level button where it can switch.
   */
  #updateViewButtons() {
    const current = this.#getCurrentViewKey();
    if (this.winterviewBtnLabel) {
      this.winterviewBtnLabel.textContent = i18n.message(
        current === "winter"
          ? "linea:controls:value:winterview:station"
          : "linea:controls:value:winterview:winter",
      );
    }
    if (this.drySnowfallLevelBtn) {
      // a toggle needs the station view to go back to
      const available = this.lineaViews.has("drysnowfalllevel") && current !== "winter";
      const toggles = available && this.#hasFeatures(LineaPlot.FEATURES);
      this.drySnowfallLevelBtn.style.display = toggles ? "" : "none";
      this.drySnowfallLevelBtn.textContent = i18n.message(
        current === "drysnowfalllevel"
          ? "linea:controls:value:winterview:station"
          : "linea:controls:value:drysnowfalllevel",
      );
    }
  }

  /**
   * Adds the exportmodal to the DOM and to this object.
   */
  async #addExportModal() {
    if (!this.hasAttribute("showexport")) {
      return;
    }
    const { LineaExportModal } = await import("./linea-plot/linea-export-modal");
    this.exportModal = new LineaExportModal(document.createElement("div"), this);
    this.appendChild(this.exportModal.modal);
  }

  /**
   * Adds the controls to the Plot:
   * - Datepicker with (previous|startDate|endDate|next)
   * - Menu buttons with (export) (winterstats)
   *
   * export exports the drawed canvas on the screen, see @class ExportModal
   * winterstats show the overview of the year, see @class LineaYearChart
   */
  async #addControls() {
    if (!this.hasAttribute("showdatepicker") && !this.hasAttribute("showexport")) {
      return;
    }
    const controls = document.createElement("div");
    controls.classList.add("controls");

    if (this.hasAttribute("showdatepicker")) {
      const controlsdates = document.createElement("div");
      controlsdates.classList.add("controls-dates");
      controls.appendChild(controlsdates);

      this.daterange = document.createElement("input");
      this.daterange.type = "text";
      this.daterange.id = "daterangeinput";
      this.daterange.classList.add("toggle-btn");
      this.daterange.classList.add("dpclass");
      this.daterange.readOnly = true;
      this.daterange.style.caretColor = "transparent";

      this.daterangeContainer = document.createElement("div");
      this.daterangeContainer.classList.add("loading-btn");
      this.daterangeContainer.classList.add("daterange-loading");
      this.daterangeContainer.appendChild(this.daterange);
      this.daterangeContainer.appendChild(this.#createLoadingOverlay());

      this.previousBtn = document.createElement("button");
      this.previousBtn.classList.add("toggle-btn");
      this.previousBtn.classList.add("controls-dates-inputs");
      this.previousBtn.classList.add("linea-tooltip");
      this.previousBtn.classList.add("loading-btn");

      const previousLabel = document.createElement("span");
      previousLabel.className = "loading-btn-label";
      previousLabel.textContent = "\u2190";
      this.previousBtn.appendChild(previousLabel);

      const previousTooltip = document.createElement("span");
      previousTooltip.className = "linea-tooltiptext";
      previousTooltip.textContent = i18n.message("linea:controls:tooltips:previous");
      this.previousBtn.appendChild(previousTooltip);
      this.previousBtn.appendChild(this.#createLoadingOverlay());

      this.onKeyDown((e) => {
        if (e.key === "ArrowLeft" && !this.previousBtn.classList.contains("loading")) {
          this.previousBtn.click();
          return true;
        }
      });
      this.previousBtn.addEventListener("click", async () => {
        await this.view.previous(this.previousBtn, this.nextBtn);
        // going back loads the older data, show which stations prevent it
        if (this.view instanceof StationView) {
          await this.#updateLazySrcHint(this.view);
        }
      });
      this.nextBtn = document.createElement("button");
      this.nextBtn.classList.add("toggle-btn");
      this.nextBtn.classList.add("controls-dates-inputs");
      this.nextBtn.classList.add("linea-tooltip");
      this.nextBtn.classList.add("loading-btn");

      const nextLabel = document.createElement("span");
      nextLabel.className = "loading-btn-label";
      nextLabel.textContent = "\u2192";
      this.nextBtn.appendChild(nextLabel);

      const nextTooltip = document.createElement("span");
      nextTooltip.className = "linea-tooltiptext";
      nextTooltip.textContent = i18n.message("linea:controls:tooltips:next");
      this.nextBtn.appendChild(nextTooltip);
      this.nextBtn.appendChild(this.#createLoadingOverlay());
      this.onKeyDown((e) => {
        if (e.key === "ArrowRight") {
          this.nextBtn.click();
          return true;
        }
      });
      this.onKeyDown((e) => {
        const days = LineaPlot.#daysByKey[e.key];
        if (!days) {
          return;
        }
        void this.#selectLastDays(days);
        return true;
      });
      this.nextBtn.addEventListener("click", () => {
        this.view.next(this.previousBtn, this.nextBtn);
      });
      controlsdates.appendChild(this.previousBtn);
      controlsdates.appendChild(this.daterangeContainer);
      controlsdates.appendChild(this.nextBtn);
    }
    const menu = document.createElement("div");
    menu.classList.add("controls-menu");
    if (this.hasAttribute("showexport")) {
      const exportbtn = document.createElement("button");
      exportbtn.innerHTML = `${i18n.message("linea:controls:value:export")}`;
      exportbtn.classList.add("toggle-btn");
      exportbtn.addEventListener("click", () => {
        if (this.view.charts.length == 0) {
          alert(i18n.message("linea:message:noplotselected"));
          return;
        }
        this.exportModal.show();
      });
      menu.appendChild(exportbtn);
    }
    this.drySnowfallLevelBtn = document.createElement("button");
    this.drySnowfallLevelBtn.classList.add("toggle-btn");
    this.drySnowfallLevelBtn.setAttribute("type", "button");
    // shown by #updateViewButtons if there are stations for the dry snowfall level view
    this.drySnowfallLevelBtn.style.display = "none";
    this.drySnowfallLevelBtn.addEventListener("click", () => {
      void this.runWithButtonLoading(this.drySnowfallLevelBtn!, () =>
        this.#toggleView("drysnowfalllevel"),
      );
    });
    menu.appendChild(this.drySnowfallLevelBtn);
    this.winterviewBtn = document.createElement("button");
    this.winterviewBtn.id = "winterviewbtn";
    // hidden until #updateWinterViewButton confirms that winter data exists
    this.winterviewBtn.style.display = "none";
    this.winterviewBtn.classList.add("toggle-btn");
    this.winterviewBtn.classList.add("winterview-btn");
    this.winterviewBtn.classList.add("loading-btn");
    this.winterviewBtn.setAttribute("aria-busy", "false");
    this.winterviewBtn.setAttribute("type", "button");

    this.winterviewBtnLabel = document.createElement("span");
    this.winterviewBtnLabel.className = "loading-btn-label winterview-btn-label";
    this.winterviewBtnLabel.textContent = i18n.message("linea:controls:value:winterview:winter");

    this.winterviewBtn.append(this.winterviewBtnLabel, this.#createLoadingOverlay());
    this.winterviewBtn.addEventListener("click", () => {
      if (this.winterviewBtn.classList.contains("loading")) return;

      void this.runWithButtonLoading(this.winterviewBtn, () => this.#toggleView("winter"));
    });

    this.helpBtn = document.createElement("button");
    this.helpBtn.classList.add("toggle-btn");
    this.helpBtn.classList.add("linea-help-btn");
    this.helpBtn.setAttribute("type", "button");
    this.helpBtn.setAttribute("aria-expanded", "false");
    this.helpBtn.setAttribute("aria-controls", "linea-measurement-hint");
    this.helpBtn.textContent = i18n.message("linea:controls:value:help");

    this.helpHint = document.createElement("div");
    this.helpHint.id = "linea-measurement-hint";
    this.helpHint.classList.add("linea-help-hint");
    this.helpHint.setAttribute("role", "dialog");
    this.helpHint.setAttribute("aria-hidden", "true");
    this.helpHint.innerHTML = i18n.message("linea:measurement-dates:usage");
    if (this.hasAttribute("activatedrysnowfalllevel")) {
      // the key "t" is handled by the station view only if activated
      this.helpHint.innerHTML +=
        "<br/>" + i18n.message("linea:measurement-dates:usage:drysnowfalllevel");
    }

    const hideHelpHint = () => {
      this.helpHint.classList.remove("visible");
      this.helpHint.setAttribute("aria-hidden", "true");
      this.helpBtn.setAttribute("aria-expanded", "false");
    };

    this.helpBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const isVisible = this.helpHint.classList.toggle("visible");
      this.helpHint.setAttribute("aria-hidden", String(!isVisible));
      this.helpBtn.setAttribute("aria-expanded", String(isVisible));
    });

    this.onKeyDown((e) => {
      if (e.key === "Escape") {
        hideHelpHint();
      }
    });

    this.addEventListener("click", (e) => {
      if (
        this.helpHint.classList.contains("visible") &&
        e.target instanceof Node &&
        !this.helpHint.contains(e.target) &&
        e.target !== this.helpBtn
      ) {
        hideHelpHint();
      }
    });

    menu.appendChild(this.winterviewBtn);
    menu.appendChild(this.helpBtn);
    menu.appendChild(this.helpHint);

    controls.appendChild(menu);
    this.appendChild(controls);
    if (this.hasAttribute("showdatepicker")) {
      await this.#constructDatePicker();
    }
    this.focus();
  }

  /**
   * sets the valid data range to the startDate and endDate inputs
   * @returns
   */
  updateValidDateInputs() {
    if (!this.dp) {
      return;
    }
    const minTime = Temporal.Instant.fromEpochMilliseconds(this.view.minTime).toZonedDateTimeISO(
      i18n.timezone(),
    );
    const maxTime = Temporal.Instant.fromEpochMilliseconds(this.view.maxTime).toZonedDateTimeISO(
      i18n.timezone(),
    );
    this.#updateDatePickerMinMax(minTime, maxTime);
  }

  /**
   *
   * set the Input fields to the widthest available timespan
   */
  setStartEndDateToMinMax() {
    if (!this.daterange || !this.dp) {
      return;
    }
    const minDate = Temporal.Instant.fromEpochMilliseconds(this.view.minTime).toZonedDateTimeISO(
      i18n.timezone(),
    );
    const maxDate = Temporal.Instant.fromEpochMilliseconds(this.view.maxTime).toZonedDateTimeISO(
      i18n.timezone(),
    );
    this.#updateDatepickerStartEndDate(minDate, maxDate);
  }

  /**
   * Set the start and endate in the datepicker to the given values
   * values are given in UTC epoch milliseconds
   *
   */
  setStartEndDateTo(min: number, max: number) {
    if (!this.dp || !this.daterange || min === +Infinity || max === -Infinity) {
      return;
    }
    const startDate = Temporal.Instant.fromEpochMilliseconds(min).toZonedDateTimeISO(
      i18n.timezone(),
    );
    const endDate = Temporal.Instant.fromEpochMilliseconds(max).toZonedDateTimeISO(i18n.timezone());
    this.#updateDatepickerStartEndDate(startDate, endDate);
  }

  /**
   * Converts a ZonedDateTime to a Date
   * @param value Temporal.ZonedDateTime to convert
   * @returns a Date Object
   */
  #zonedDateTimeToDate(value: Temporal.ZonedDateTime): Date {
    // Get the Instant from the ZonedDateTime and return a Date
    return new Date(value.toInstant().toString());
  }

  #updateDatepickerStartEndDate(
    startDate: Temporal.ZonedDateTime,
    endDate: Temporal.ZonedDateTime,
  ) {
    this.dp.selectDate([this.#zonedDateTimeToDate(startDate), this.#zonedDateTimeToDate(endDate)]);
  }

  #updateDatePickerMinMax(minDate: Temporal.ZonedDateTime, maxDate: Temporal.ZonedDateTime) {
    this.dp.update({
      minDate: this.#zonedDateTimeToDate(minDate),
      maxDate: this.#zonedDateTimeToDate(maxDate),
    });
  }

  /**
   * cosntructs the AirDatePicker
   */
  async #constructDatePicker() {
    const { AirDatepicker, localizeDatePicker, cssAirDatepicker } = await import("./datepicker");
    this.styleTag.textContent += cssAirDatepicker;

    this.dp = new AirDatepicker(this.daterange, {
      locale: localizeDatePicker(),
      range: true,
      multipleDatesSeparator: " - ",
      container: this,
      autoClose: true,
      showEvent: "none",
    });

    // registered once here (not per #loadViews), #fetchLazySrc uses the current station view
    this.daterange.addEventListener("focus", async () => {
      if (this.hasAttribute("showonlywinter")) {
        return;
      }
      await this.#fetchLazySrc();
      if (this.dp && !this.dp.visible && document.activeElement === this.daterange) {
        this.dp.show();
      }
    });

    //AirDatepicker on mobile devices has problems with focusing the input field, so we add a touchstart listener
    this.daterange.addEventListener("touchstart", async (e) => {
      e.preventDefault();
      if (this.dp.visible) {
        this.dp.hide();
        return;
      }
      await this.#fetchLazySrc();
      this.dp.show();
    });
  }

  /**
   * The current view if it shows station data over time (station or dry snowfall level view),
   * otherwise the station view.
   */
  #currentStationView(): StationView | undefined {
    if (this.view instanceof StationView) {
      return this.view;
    }
    const stationView = this.lineaViews?.get("station");
    return stationView instanceof StationView ? stationView : undefined;
  }

  /**
   * Loads the lazysrc data of the current station view, so that the datepicker offers the full date range
   */
  async #fetchLazySrc() {
    const stationView = this.#currentStationView();
    if (stationView) {
      if (await stationView.hasLazySrcs()) {
        await this.runWithButtonLoading(this.daterangeContainer, () => stationView.fetchLazySrc());
      }
      // after the attempt, as a failed lazysrc fetch marks its URL as unavailable
      await this.#updateLazySrcHint(stationView);
    }
  }

  #lazySrcHint: HTMLParagraphElement | undefined;

  /**
   * The older data (lazysrc) is only loaded if every station has it, see {@link StationView.hasLazySrcs}.
   * Names the stations without it below the datepicker, if other stations have older data.
   */
  async #updateLazySrcHint(stationView: StationView) {
    const urls = stationView.getDataURLs("lazysrc");
    const available = await Promise.all(urls.map((url) => isDataAvailable(url)));
    // the stations (or the view) may have changed in the meantime, see #loadViews
    if (stationView !== this.#currentStationView()) {
      return;
    }
    const blocking = available.some(Boolean)
      ? stationView.results.filter((_, i) => !available[i]).map((r) => r.station)
      : [];
    if (!blocking.length) {
      this.#lazySrcHint?.remove();
      this.#lazySrcHint = undefined;
      return;
    }
    if (!this.#lazySrcHint) {
      this.#lazySrcHint = document.createElement("p");
      this.#lazySrcHint.className = "linea-hint";
      this.#lazySrcHint.setAttribute("role", "status");
      this.querySelector(":scope > .controls")?.after(this.#lazySrcHint);
    }
    this.#lazySrcHint.textContent = i18n
      .message("linea:hint:nohistory")
      .replace("{stations}", () => blocking.join(", "));
  }

  #winterProbeSeq = 0;

  /**
   * Checks if the winter view is available based on attributes and existing winter data
   */
  async #updateWinterViewButton() {
    if (!this.winterviewBtn) {
      // controls (and thus the button) are only rendered with showdatepicker or showexport
      return;
    }
    if (this.#getCurrentViewKey() === "winter") {
      this.winterviewBtnLabel.textContent = i18n.message("linea:controls:value:winterview:station");
    } else {
      this.winterviewBtnLabel.textContent = i18n.message("linea:controls:value:winterview:winter");
    }
    this.winterviewBtn.classList.remove("loading");
    this.winterviewBtn.disabled = false;

    const seq = ++this.#winterProbeSeq;
    const hasWinterSrcs = await this.#hasWinterSrcs();
    if (seq !== this.#winterProbeSeq) {
      // a newer check (e.g. after changed features) is responsible for the button
      return;
    }
    this.winterviewBtn.style.display = hasWinterSrcs ? "block" : "none";
  }

  /**
   * Check that winter data exists for every station
   * @returns true if all wintersrc files exist, false otherwise
   */
  async #hasWinterSrcs(): Promise<boolean> {
    if (this.hasAttribute("showonlywinter")) {
      return false;
    }
    const stationView = this.lineaViews?.get("station");
    if (!(stationView instanceof StationView)) {
      return false;
    }
    const urls = stationView.getDataURLs("wintersrc");
    if (!urls.length) {
      return false;
    }
    const available = await Promise.all(urls.map((url) => isDataAvailable(url)));
    return available.every(Boolean);
  }
}

// no top-level await, it is unsupported by consumers such as Angular with zone.js
void (async () => {
  if (!globalThis.Temporal) {
    await import("temporal-polyfill/global");
  }
  customElements.define("linea-plot", LineaPlot);
})();
