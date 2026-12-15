import uPlot from "uplot";
import { AbstractLineaChart } from "../abstract-linea-chart";
import type { StationData } from "../data/station-data";
import { i18n } from "../i18n";
import { MeasurementDatesPlugin, type MeasurementSelection } from "../shared/measurement-dates";
import { profilerPlugin } from "../shared/profiler";
import { TouchZoom } from "../shared/touch-zoom";
import {
  calculateHourlyDrySnowfallLevelSeries,
  calculateHourlyPrecipitationSum,
} from "./dry-snowfall-level";
import { opts_DSL, Precipitation, stationDslSeries } from "./opts_DSL";

/**
 * One plot with the dry snowfall level of several stations, and the precipitation of one of
 * them (a station with a precipitation gauge), which is chosen with a select box above the plot.
 */
export class DrySnowfallLevelChart extends AbstractLineaChart {
  readonly stations: StationData[];
  /** indices of the stations with a precipitation gauge, i.e. with PSUM values */
  readonly precipitationStations: number[];
  /** index into {@link precipitationStations} */
  #selectedPrecipitation = 0;
  #precipitationSelect: HTMLSelectElement | undefined;
  /** the data of the last {@link setStations}, to update the precipitation after another selection */
  #shownStations: StationData[];

  /** the micro regions of the stations, shown in the title */
  readonly microRegionIDs: string[];

  constructor(
    stations: StationData[],
    showTitle: boolean,
    measurementSelection: MeasurementSelection,
    microRegionIDs: string[] = [],
  ) {
    // all stations share the same timeline (see StationDataArray.mergeWith), the first one represents them
    super("#00000000", showTitle, stations[0], measurementSelection);
    this.stations = stations;
    this.microRegionIDs = microRegionIDs;
    this.#shownStations = stations;
    this.precipitationStations = stations
      .map((station, i) => (station.values.PSUM?.some((v) => !Number.isNaN(v)) ? i : -1))
      .filter((i) => i >= 0);
    this.#createPlot();
  }

  get exportFilenameParts(): string[] {
    return [i18n.message("linea:plotnames:drysnowfalllevel"), ...this.microRegionIDs];
  }

  /** the title of the plot, also without `showtitle` */
  get exportTitle(): string {
    const title = i18n.message("linea:plotnames:drysnowfalllevel");
    const regions = this.microRegionIDs.join(", ");
    return regions ? `${title} (${regions})` : title;
  }

  /** the station whose precipitation is shown */
  get selectedPrecipitationStation(): StationData | undefined {
    const stationIdx = this.precipitationStations[this.#selectedPrecipitation];
    return stationIdx === undefined ? undefined : this.stations[stationIdx];
  }

  /**
   * Selects the next (`+1`) or previous (`-1`) station with a precipitation gauge.
   *
   * @returns `true` if there was another station to select
   */
  stepPrecipitationStation(delta: 1 | -1): boolean {
    const next = this.#selectedPrecipitation + delta;
    if (next < 0 || next >= this.precipitationStations.length) {
      return false;
    }
    this.#selectPrecipitation(next);
    return true;
  }

  #selectPrecipitation(index: number) {
    this.#selectedPrecipitation = index;
    if (this.#precipitationSelect) {
      this.#precipitationSelect.selectedIndex = index;
    }
    this.setStations(this.#shownStations);
  }

  /**
   * Shows the given (e.g. filtered) data, in the same order as the stations of the constructor.
   */
  setStations(stations: StationData[]) {
    this.#shownStations = stations;
    const timestamps = stations[0]?.timestamps ?? [];
    const precipitationStation = stations[this.precipitationStations[this.#selectedPrecipitation]];
    this.updateData(this.plots[0], [
      timestamps,
      ...stations.map((station) => this.#drySnowfallLevel(station)),
      ...(this.precipitationStations.length ? [this.#precipitation(precipitationStation)] : []),
    ]);
    this.resizePlots(this.clientWidth, this.style);
  }

  setData(data: StationData) {
    this.setStations([data]);
  }

  /** the gaps have the same length as the timeline, as all series of a plot have to */
  #drySnowfallLevel(station: StationData): (number | null)[] {
    return (
      calculateHourlyDrySnowfallLevelSeries(
        station.timestamps,
        station.altitude,
        station.values.TA,
        station.values.RH,
      ) ?? station.timestamps.map((): null => null)
    );
  }

  /** the hourly precipitation sum, see {@link Precipitation} */
  #precipitation(station: StationData | undefined): (number | undefined)[] {
    const timestamps = station?.timestamps ?? [];
    const psum = station?.values.PSUM;
    return psum
      ? calculateHourlyPrecipitationSum(timestamps, psum)
      : timestamps.map((): undefined => undefined);
  }

  #createPlot() {
    const plotContainer = document.createElement("div");
    this.replaceChildren(...this.#createPrecipitationControl(), plotContainer);

    const p = new uPlot(
      {
        ...opts_DSL,
        ...this.getStationTitle(),
        plugins: [
          TouchZoom.touchZoomPlugin(),
          new MeasurementDatesPlugin(this.measurementSelection).plugin(),
          profilerPlugin("DSL"),
        ],
      },
      [this.result.timestamps],
      plotContainer,
    );
    this.modifyDrawHook(p);
    this.plotnames.push(i18n.message("linea:plotnames:drysnowfalllevel"));
    this.stations.forEach((station, i) => {
      const label = `${station.station} (${i18n.number(station.altitude, { maximumFractionDigits: 0 })} m)`;
      this.addSeries(p, stationDslSeries(i, label), this.#drySnowfallLevel(station));
    });
    if (this.precipitationStations.length) {
      this.addSeries(
        p,
        Precipitation.series!,
        this.#precipitation(this.selectedPrecipitationStation),
      );
    }
    this.resizePlots(this.clientWidth, this.style);
  }

  /**
   * The select box of the station whose precipitation is shown, or just its name if there is only one.
   */
  #createPrecipitationControl(): HTMLElement[] {
    if (!this.precipitationStations.length) {
      return [];
    }
    const control = document.createElement("label");
    control.className = "dsl-precipitation-control";
    control.append(`${i18n.message("linea:drysnowfalllevel:precipitationstation")}: `);
    if (this.precipitationStations.length === 1) {
      control.append(this.selectedPrecipitationStation!.station);
      return [control];
    }
    this.#precipitationSelect = document.createElement("select");
    this.#precipitationSelect.className = "toggle-btn";
    for (const stationIdx of this.precipitationStations) {
      this.#precipitationSelect.add(new Option(this.stations[stationIdx].station));
    }
    this.#precipitationSelect.addEventListener("change", () => {
      this.#selectPrecipitation(this.#precipitationSelect!.selectedIndex);
    });
    control.append(this.#precipitationSelect);
    return [control];
  }

  protected getStationTitle(): {} {
    return this.showTitle ? { title: this.exportTitle } : {};
  }
}

customElements.define("dry-snowfall-level-chart", DrySnowfallLevelChart);
