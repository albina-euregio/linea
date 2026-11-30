import * as v from "valibot";
import { dewPoint } from "../linea-plot/dew-point";
import * as listing from "../schema/listing";
import { StationData, type ParameterType, type Units } from "./station-data";
import { fetchOrThrow } from "./fetchOrThrow";
import type { LineaDataProvider } from "./provider";
import { Length, Scalar, Speed, Temperature, type Unit } from "./units";

export const URL = Object.freeze({
  BASE: "https://iot.arantec.com",
  DASHBOARD: "https://iot.arantec.com/app/dashboards/public/dashboard/",
  DEVICE: "https://iot.arantec.com/api/v2.0/devices/",
  SERIES: "https://iot.arantec.com/api/v1.6/data/raw/series",
});

/**
 * Weather stations of Lauegi (Val d'Aran) and Aragon published as public Arantec (Ubidots) dashboards,
 * see https://lauegi.report/content/conditions/estacions.ES-CT-L/oc.html
 */
export type ArantecStation = {
  /** Ubidots device ID */
  id: string;
  /** public dashboard code, used to obtain a public token */
  dashboard: string;
  name: string;
  altitude: number;
  region: string;
  operator: string;
  operatorLink: string;
};

export const STATIONS: ArantecStation[] = [
  {
    id: "65310e2f79beec000c122904",
    dashboard: "6hDHEndWXvOTyz8i3tO9TbSKEFtBD4Axfd8zNJfEx0Y",
    name: "Comalada",
    altitude: 2072,
    region: "ES-CT-L",
    operator: "Conselh Generau d'Aran",
    operatorLink: "https://lauegi.report/",
  },
  {
    id: "677ce656fd0df5c5be118242",
    dashboard: "HOrMNAAEpqqyBZBWuWxV88fUdEKiic5yBbIZYcdb4To",
    name: "Flowcapt Comalada",
    altitude: 2155,
    region: "ES-CT-L",
    operator: "Conselh Generau d'Aran",
    operatorLink: "https://lauegi.report/",
  },
  {
    id: "65310e3b0ad319000ca96c13",
    dashboard: "_3OBUyogATCav4lakvIfUM_ODiXnzfQrvnZKybEJokU",
    name: "Cap deth Pòrt",
    altitude: 2230,
    region: "ES-CT-L",
    operator: "Conselh Generau d'Aran",
    operatorLink: "https://lauegi.report/",
  },
  {
    id: "6900e891d6115b0010f00f0d",
    dashboard: "hbZkEq5y2ryq2QGdXIdzExr-KbyQI6oqkcJIERkXZUg",
    name: "Colomèrs",
    altitude: 2558,
    region: "ES-CT-L",
    operator: "Conselh Generau d'Aran",
    operatorLink: "https://lauegi.report/",
  },
  {
    id: "65ae916fe0ee1a000e8fcbb8",
    dashboard: "zj859zAXU7U5rssZMumuKXTx1M2rnvIJ1_6gUipGmW4",
    name: "Bonaigua",
    altitude: 2264,
    region: "ES-CT-L",
    operator: "Servei Meteorològic de Catalunya",
    operatorLink: "https://www.meteo.cat/",
  },
  {
    id: "65ae91560d8b1f000da09d4e",
    dashboard: "r3mlRajaggyCe4_jrDFurasf5KoimJ1_XSu5IgodH8A",
    name: "Sassèuva",
    altitude: 2221,
    region: "ES-CT-L",
    operator: "Servei Meteorològic de Catalunya",
    operatorLink: "https://www.meteo.cat/",
  },
  {
    id: "65ae918bf620cd000e76bda1",
    dashboard: "qW90N2ZxToHDA0Qia4oxbfBSxM7Y0SdC0CcVpghFurk",
    name: "Estanh Redon",
    altitude: 2235,
    region: "ES-CT-L",
    operator: "Servei Meteorològic de Catalunya",
    operatorLink: "https://www.meteo.cat/",
  },
  {
    id: "67161dad0ae73a9785c6e44b",
    dashboard: "zClCrT6DAE8-0me_YzoEohCdhhez6qfYgnUtPkFRwCI",
    name: "Cap de Vaquèira",
    altitude: 2447,
    region: "ES-CT-L",
    operator: "AEMET",
    operatorLink: "https://www.aemet.es/",
  },
  {
    id: "65ddc84bd78621000c3d5e9a",
    dashboard: "FRl2Oceoca4hj5TIIlySUtHIz9je_yug",
    name: "Diente Maladeta",
    altitude: 2725,
    region: "ES-AR",
    operator: "Federación Aragonesa de Montaña",
    operatorLink: "https://www.fam.es/",
  },
];

/**
 * Maps Ubidots variable labels to SMET ParameterType and unit.
 */
const PARAMETERS: Record<string, [ParameterType, Unit]> = {
  temperature: ["TA", "℃"],
  humidity: ["RH", "%"],
  snow_depth: ["HS", "cm"],
  depth: ["HS", "cm"],
  snow_temperature: ["TSS", "℃"],
  wind_speed: ["VW", "km/h"],
  wind_gust: ["VW_MAX", "km/h"],
  wind_direction: ["DW", "°"],
  solar_radiation: ["ISWR", "W/m²"],
  rain: ["PSUM", "mm"],
  atmospheric_pressure: ["P", "hPa"],
  pres: ["P", "hPa"],
};

const LastValueSchema = v.object({
  value: v.nullable(v.number()),
  timestamp: v.number(),
});

const VariablesSchema = v.object({
  results: v.array(
    v.object({
      id: v.string(),
      label: v.string(),
      lastValue: v.nullish(v.union([LastValueSchema, v.object({})])),
    }),
  ),
});
type Variable = v.InferOutput<typeof VariablesSchema>["results"][number];

const DeviceSchema = v.object({
  id: v.string(),
  location: v.object({ lat: v.number(), lng: v.number() }),
});

const SeriesSchema = v.object({
  results: v.array(v.array(v.nullable(v.number()))),
});

export class ArantecDataProvider implements LineaDataProvider {
  readonly dataProviderID = "ARANTEC";
  readonly regions = ["ES-CT-L", "ES-AR"];
  readonly #tokens = new Map<string, Promise<string>>();

  constructor(readonly stations: ArantecStation[] = STATIONS) {}

  /**
   * Obtains the public (JWT) token embedded in the HTML of a public dashboard.
   */
  #token(dashboard: string): Promise<string> {
    let token = this.#tokens.get(dashboard);
    if (!token) {
      token = fetchOrThrow(URL.DASHBOARD + dashboard)
        .then((r) => r.text())
        .then((html) => {
          const match = html.match(/public_token\s*=\s*'([^']+)'/);
          if (!match) throw new Error("No public token found for Arantec dashboard " + dashboard);
          return match[1];
        });
      token.catch(() => this.#tokens.delete(dashboard));
      this.#tokens.set(dashboard, token);
    }
    return token;
  }

  async #fetchJSON(dashboard: string, url: string, body?: unknown): Promise<unknown> {
    const token = await this.#token(dashboard);
    const response = await fetchOrThrow(url, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return response.json();
  }

  async #fetchVariables(dashboard: string, id: string): Promise<Variable[]> {
    const json = await this.#fetchJSON(dashboard, `${URL.DEVICE}${id}/variables/?page_size=500`);
    return v
      .parse(VariablesSchema, json)
      .results.filter((variable) => variable.label in PARAMETERS);
  }

  async fetchStationListing(): Promise<listing.FeatureCollection> {
    const features = await Promise.all(this.stations.map((s) => this.#fetchFeature(s)));
    return { type: "FeatureCollection", features };
  }

  async #fetchFeature(station: ArantecStation): Promise<listing.Feature> {
    const [device, variables] = await Promise.all([
      this.#fetchJSON(station.dashboard, `${URL.DEVICE}${station.id}/`).then((json) =>
        v.parse(DeviceSchema, json),
      ),
      this.#fetchVariables(station.dashboard, station.id),
    ]);
    const lastValues = new Map(
      variables.flatMap((variable) =>
        variable.lastValue && "timestamp" in variable.lastValue
          ? [[variable.label, variable.lastValue] as const]
          : [],
      ),
    );
    const feature = v.parse(listing.FeatureSchema, {
      type: "Feature",
      id: station.id,
      geometry: {
        type: "Point",
        coordinates: [device.location.lng, device.location.lat, station.altitude],
      },
      properties: {
        name: station.name,
        dataProviderID: this.dataProviderID,
        dataURLs: this.#dataURLs(station.dashboard),
        microRegionID: station.region,
        operator: station.operator,
        operatorLink: station.operatorLink,
      },
    } satisfies listing.Feature);
    const lastValue = (label: string) => lastValues.get(label)?.value ?? undefined;
    const timestamp =
      lastValues.get("temperature")?.timestamp ?? lastValues.get("wind_speed")?.timestamp;
    feature.properties.date = timestamp ? new Date(timestamp) : undefined;
    feature.properties.HS = new Length(lastValue("snow_depth") ?? lastValue("depth"), "cm");
    feature.properties.TA = new Temperature(lastValue("temperature"), "℃");
    feature.properties.TSS = new Temperature(lastValue("snow_temperature"), "℃");
    feature.properties.VW = new Speed(lastValue("wind_speed"), "km/h");
    feature.properties.DW = new Scalar(lastValue("wind_direction"), "°");
    return feature;
  }

  /**
   * Public dashboard URLs annotated with the time range (epoch milliseconds) to fetch.
   */
  #dataURLs(dashboard: string): string[] {
    const end = Date.now();
    const start = end - 7 * 24 * 3600e3;
    const lazystart = end - (180 * 24 + 12) * 3600e3;
    return [
      `${URL.DASHBOARD}${dashboard}#${new URLSearchParams({ start: String(start), end: String(end) })}`,
      `${URL.DASHBOARD}${dashboard}#${new URLSearchParams({ start: String(lazystart), end: String(start) })}`,
    ];
  }

  async fetchStationData(f: listing.Feature, dataURLsIndex: number): Promise<StationData> {
    const dataURL = new globalThis.URL(f.properties.dataURLs[dataURLsIndex]);
    const dashboard = dataURL.pathname.split("/").pop() ?? "";
    const range = new URLSearchParams(dataURL.hash.slice(1));
    const variables = await this.#fetchVariables(dashboard, f.id);
    if (!variables.length) {
      throw new Error("No variables found for Arantec device " + f.id);
    }
    const json = await this.#fetchJSON(dashboard, URL.SERIES, {
      variables: variables.map((variable) => variable.id),
      columns: ["timestamp", "value.value"],
      join_dataframes: true,
      start: Number(range.get("start")),
      end: Number(range.get("end")),
    });
    // rows of [timestamp, value1, value2, ...] in descending order
    const rows = v.parse(SeriesSchema, json).results.toReversed();

    const values: Partial<Record<ParameterType, (number | null)[]>> = {};
    const units: Units = {};
    variables.forEach((variable, i) => {
      const [parameter, unit] = PARAMETERS[variable.label];
      const series = rows.map((row) => row[i + 1] ?? null);
      if (!series.some((value) => value != null)) return;
      values[parameter] = series;
      units[parameter] = unit;
    });
    if (values.TA && values.RH && !values.TD) {
      values.TD = values.TA.map((t, i) => dewPoint(t, values.RH?.[i] ?? null));
      units.TD = "℃";
    }
    return new StationData(
      f.properties.name,
      f.geometry.coordinates[2] as number,
      rows.map((row) => row[0] as number),
      units,
      values,
    );
  }
}
