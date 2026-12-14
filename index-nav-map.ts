import * as v from "valibot";
import { LineaPlot } from "./src/linea-plot";
import { PROVIDERS } from "./src/data/providers";
import { fetchOrThrow } from "./src/data/fetchOrThrow";
import { FeatureCollectionSchema, type Feature } from "./src/schema/listing";

// proxied to dev.avalanche.report by the dev server, see vite.config.ts
const response = await fetchOrThrow("/eaws_weather_stations/linea.geojson");
const providerIDs = PROVIDERS.filtered((c) => c.regions.includes("AT-07")).providers.map(
  (p) => p.dataProviderID,
);
const features = v
  .parse(FeatureCollectionSchema, await response.json())
  .features.filter((f) => providerIDs.includes(f.properties.dataProviderID!));
features.sort((f1, f2) => f1.properties.name.localeCompare(f2.properties.name));
const preselectedStation = new URLSearchParams(location.search).get("station");
document.querySelector("nav details")!.toggleAttribute("open", !preselectedStation);

const map = document.querySelector<HTMLElement>("nav .map")!;
const tiles = document.createElement("div");
tiles.className = "tiles";
const markers = document.createElement("div");
markers.className = "markers";
map.append(tiles, markers);

function plotFeatures(plot: Element): Feature[] {
  return JSON.parse(plot.getAttribute(LineaPlot.FEATURES) || "[]");
}

function select(feature: Feature, add: boolean) {
  Array.from(document.getElementsByTagName("linea-plot")).forEach((plot, i) => {
    if (i > 0) plot.remove();
    const features = add ? plotFeatures(plot) : [];
    if (!features.some((f) => f.id === feature.id)) features.push(feature);
    plot.setAttribute(LineaPlot.FEATURES, JSON.stringify(features));
  });
}

// adds the station to the dry snowfall level view
function addToDrySnowfallLevel(feature: Feature) {
  Array.from(document.getElementsByTagName("linea-plot")).forEach((plot, i) => {
    if (i > 0) plot.remove();
    const attribute = LineaPlot.DRY_SNOWFALL_LEVEL_FEATURES;
    const features: Feature[] = JSON.parse(plot.getAttribute(attribute) || "[]");
    plot.setAttribute(attribute, JSON.stringify([...features, feature]));
  });
}

// highlight the markers of the stations shown in the plot, however its features were changed
function updateMarkers() {
  const plot = document.querySelector("linea-plot");
  const selected = new Set(plot ? plotFeatures(plot).map((f) => f.id) : []);
  for (const marker of markers.children) {
    marker.classList.toggle("selected", selected.has((marker as HTMLElement).dataset.id!));
  }
}
new MutationObserver(updateMarkers).observe(document.body, {
  subtree: true,
  attributeFilter: [LineaPlot.FEATURES],
});

const buttons = features.map((feature) => {
  const button = document.createElement("button");
  button.dataset.id = feature.id;
  button.title = feature.properties.name;
  button.setAttribute("aria-label", feature.properties.name);
  // Shift+click adds the station to the dry snowfall level view
  button.onclick = (e) =>
    e.shiftKey ? addToDrySnowfallLevel(feature) : select(feature, e.ctrlKey || e.metaKey);
  markers.append(button);
  return button;
});
updateMarkers();

// Web Mercator: world pixel coordinates at zoom level z
const TILE_SIZE = 256;
function project([lon, lat]: readonly number[], z: number): [number, number] {
  const size = TILE_SIZE * 2 ** z;
  const sin = Math.sin((lat * Math.PI) / 180);
  return [
    ((lon + 180) / 360) * size,
    (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  ];
}

// Tyrol (North and East Tyrol): [west, north], [east, south]
const bbox = [
  [10.1, 47.75],
  [12.97, 46.65],
] as const;

// tile images by URL, reused across renders so that a resize does not fetch them again
let tileImgs = new Map<string, HTMLImageElement>();

function render() {
  const width = map.clientWidth;
  const height = map.clientHeight;
  if (!width || !height) return;
  // (fractional) zoom level at which Tyrol fills the map
  const [ox0, oy0] = project(bbox[0], 0);
  const [ox1, oy1] = project(bbox[1], 0);
  const z = Math.min(18, Math.log2(Math.min(width / (ox1 - ox0), height / (oy1 - oy0))));
  const [x0, y0] = project(bbox[0], z);
  const [x1, y1] = project(bbox[1], z);
  const left = (x0 + x1 - width) / 2;
  const top = (y0 + y1 - height) / 2;

  // fetch tiles of the next higher integer zoom and scale them down
  const tz = Math.ceil(z);
  const tileSize = TILE_SIZE * 2 ** (z - tz);
  const max = 2 ** tz;
  const imgs = new Map<string, HTMLImageElement>();
  for (let ty = Math.floor(top / tileSize); ty * tileSize < top + height; ty++) {
    if (ty < 0 || ty >= max) continue;
    for (let tx = Math.floor(left / tileSize); tx * tileSize < left + width; tx++) {
      const src = `https://tile.openstreetmap.org/${tz}/${((tx % max) + max) % max}/${ty}.png`;
      let img = tileImgs.get(src);
      if (!img) {
        img = document.createElement("img");
        img.alt = "";
        img.src = src;
      }
      img.style.left = `${tx * tileSize - left}px`;
      img.style.top = `${ty * tileSize - top}px`;
      img.style.width = img.style.height = `${tileSize}px`;
      imgs.set(src, img);
    }
  }
  tileImgs = imgs;
  tiles.replaceChildren(...imgs.values());

  features.forEach((feature, i) => {
    const [x, y] = project(feature.geometry.coordinates, z);
    buttons[i].style.left = `${x - left}px`;
    buttons[i].style.top = `${y - top}px`;
  });
}

// also fires once the (initially closed) <details> is opened
let frame = 0;
new ResizeObserver(() => {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(render);
}).observe(map);

const preselected = features.find(
  (f) => preselectedStation && preselectedStation === (f.properties.shortName ?? f.id),
);
if (preselected) select(preselected, false);
