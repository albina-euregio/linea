import { expect, test, vi } from "vite-plus/test";
import * as arantec from "./arantec-data";
import type { Feature } from "../schema/listing";

const dashboard = "6hDHEndWXvOTyz8i3tO9TbSKEFtBD4Axfd8zNJfEx0Y";
const device = "65310e2f79beec000c122904";

function stubFetch() {
  const fetch = vi.fn((url: string, init?: RequestInit) => {
    if (url === arantec.URL.DASHBOARD + dashboard) {
      return Promise.resolve(new Response("<script>var public_token = 'TOKEN';</script>"));
    }
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer TOKEN");
    let json = {};
    switch (url) {
      case `${arantec.URL.DEVICE}${device}/`:
        json = { id: device, location: { lat: 42.712, lng: 0.938 } };
        break;
      case `${arantec.URL.DEVICE}${device}/variables/?page_size=500`:
        json = {
          results: [
            {
              id: "v1",
              label: "temperature",
              lastValue: { value: 11.08, timestamp: 1791878400000 },
            },
            { id: "v2", label: "humidity", lastValue: { value: 71.54, timestamp: 1791878400000 } },
            { id: "v3", label: "snow_depth", lastValue: { value: 12, timestamp: 1791878400000 } },
            { id: "v4", label: "battery", lastValue: { value: 100, timestamp: 1791878400000 } },
            { id: "v5", label: "wind_speed", lastValue: {} },
          ],
        };
        break;
      case arantec.URL.SERIES:
        expect(JSON.parse(String(init?.body))).toMatchObject({
          variables: ["v1", "v2", "v3", "v5"],
          start: 1791273600000,
          end: 1791878400000,
        });
        json = {
          results: [
            [1791878400000, 11.08, 71.54, 12, null],
            [1791877500000, 11.02, 67.99, null, null],
          ],
        };
        break;
      default:
        throw new Error(`Unsupported URL ${url}`);
    }
    return Promise.resolve(new Response(JSON.stringify(json)));
  });
  vi.stubGlobal("fetch", fetch);
}

test("Arantec station listing", async () => {
  stubFetch();
  const { features } = await new arantec.ArantecDataProvider([
    arantec.STATIONS[0],
  ]).fetchStationListing();
  expect(features).toHaveLength(1);
  expect(features[0].id).toBe(device);
  expect(features[0].geometry.coordinates).toEqual([0.938, 42.712, 2072]);
  expect(features[0].properties.name).toBe("Comalada");
  expect(features[0].properties.date).toEqual(new Date(1791878400000));
  expect(features[0].properties.dataURLs?.[0]).toMatch(arantec.URL.DASHBOARD + dashboard + "#");
});

test("Arantec data parsing", async () => {
  stubFetch();
  const stationData = await new arantec.ArantecDataProvider().fetchStationData(
    {
      id: device,
      geometry: { type: "Point", coordinates: [0.938, 42.712, 2072] },
      properties: {
        name: "Comalada",
        dataURLs: [`${arantec.URL.DASHBOARD}${dashboard}#start=1791273600000&end=1791878400000`],
      },
    } as Feature,
    0,
  );
  expect(stationData.timestamps).toEqual([1791877500000, 1791878400000]);
  expect(stationData.values.TA).toEqual(Float64Array.of(11.02, 11.08));
  expect(stationData.values.RH).toEqual(Float64Array.of(67.99, 71.54));
  expect(stationData.values.HS).toEqual(Float64Array.of(NaN, 12));
  expect(stationData.values.VW).toBeUndefined();
  expect(stationData.units).toMatchObject({ TA: "℃", RH: "%", HS: "cm", TD: "℃" });
  expect(stationData.values.TD).toHaveLength(2);
});
