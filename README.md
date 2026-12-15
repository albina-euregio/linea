# LINEA

LINEA provides web components for weather-station plots and avalanche-warning statistics. The visualization is done using the [uPlot](https://github.com/leeoniya/uPlot) library.

The project is split into two main modules:

1. Weather station visualization (`linea.mjs`)

- Main component: `<linea-plot>`
- Data format: SMET ([specification](https://code.wsl.ch/snow-models/meteoio/-/blob/master/doc/SMET_specifications.pdf))
- Integrates C-LAEF forecasts from the Geosphere Austria
- Visualize the mesured data and yearly overview
- Support lazy loading of greater timespans

2. Avalanche statistics visualization (`aws-stats.mjs`)

- Wrapper component: `<aws-stats-wrapper>`
- Multiple chart components for observations, danger ratings, products, patterns, activity, stress level, and danger-source-variant analytics
- `<aws-stats-wrapper>` fetches input data and mounts one or more `aws-*` chart components.

3. Fetching of weather station listings (`cli.mjs`)

![Screenshot_2026-04-15_at_18-36-08_linea](https://gitlab.com/-/project/70517866/uploads/8267516a09e03edc1a87b03f54749618/Screenshot_2026-04-15_at_18-36-08_linea.png)

![Aws-stats](https://gitlab.com/-/project/70517866/uploads/d6c0330c9e2d61fdcb54ae2f7c3c3ade/grafik.png)

## Featuring

LINEA is featuring weather station visualization on:

- https://avalanche.report/weather/stations
- https://eaws-bulletin-map.legner.me/?stations=1

## Usage: integrating weather stations in albina-website

1. Provide a weather station listing in the GeoJSON format specified in https://albina-euregio.gitlab.io/linea/listing.schema.json (`src/schema/listing.ts`)
2. For each weather station, provide the following SMET files ([specification](https://code.wsl.ch/snow-models/meteoio/-/blob/master/doc/SMET_specifications.pdf))
   - make sure the correct units are used wrt. SMET (as a rule of thumb, [SI units](https://en.wikipedia.org/wiki/International_System_of_Units) are used)
   - last week for short-range view
   - last half year for winter view (for lazy loading)
   - full-range data as daily average (for winter statistics): the timestamp 1991-12-31T23:00:00Z (1992-01-01T00:00:00+01:00) shall contain all measured values of the calendar day 1992-01-01, i.e., 1992-01-01T00:00:00+01:00..1992-01-02T23:59:59+01:00

Examples: https://static.avalanche.report/weather_stations/linea.geojson, https://wiski.tirol.gv.at/lawine/grafiken/smet/woche/GGAL1.smet.gz, https://wiski.tirol.gv.at/lawine/grafiken/smet/winter/GGAL1.smet.gz, https://wiski.tirol.gv.at/lawine/grafiken/smet/woche/GGAL2.smet.gz, https://wiski.tirol.gv.at/lawine/grafiken/smet/winter/GGAL2.smet.gz

![Test](https://gitlab.com/-/project/70517866/uploads/3602e37b19ce37112b0bfc2bd2e7d048/Weather_Stations_Avalanche.report.jpg)

## Usage: CLI

```sh
> pnpm build:cli
> node dist/cli.mjs
Writing 1302 features to linea.geojson
```

## Weather station providers

Station counts as of 2026-10-06.

| Provider ID     | Region ID(s)   | Stations | GeoJSON URL                                                                                                                         |
| --------------- | -------------- | -------: | ----------------------------------------------------------------------------------------------------------------------------------- |
| ALBINA          | AT-07          |      405 | https://static.avalanche.report/weather_stations/linea.geojson.gz                                                                   |
| ARANTEC         | ES-AR, ES-CT-L |        9 | no GeoJSON — Arantec/Ubidots public dashboards, e.g. linked from https://lauegi.report/content/conditions/estacions.ES-CT-L/oc.html |
| AT-02           | AT-02          |       27 | https://smet.hydrographie.info/stations_ktn_destiny.geojson                                                                         |
| AT-02-GEOSPHERE | AT-02          |       37 | https://lawinen.at/smet/ktn/stations_ktn.geojson                                                                                    |
| AT-03           | AT-03          |       81 | https://lawinen.at/smet/noe/stations_noe.geojson                                                                                    |
| AT-04           | AT-04          |       55 | https://lawinen.at/smet/ooe/stations_ooe.geojson                                                                                    |
| AT-05           | AT-05          |       89 | https://lawinen.at/smet/sbg/stations_sbg.geojson                                                                                    |
| AT-06           | AT-06          |      131 | https://lawinen.at/smet/stm/stations_stm.geojson                                                                                    |
| AT-07-GEOSPHERE | AT-07          |       69 | https://lawinen.at/smet/tir/stations_tir.geojson                                                                                    |
| AT-08           | AT-08          |       58 | https://lawinen.at/smet/vor/stations_vor.geojson                                                                                    |
| DE-BY           | DE-BY          |       37 | https://lawinen.at/smet/bay/stations_bay.geojson                                                                                    |
| GEOSPHERE       | AT-01 … AT-09  |      288 | built dynamically from https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min (`output_format: geojson`)         |
| IT-32-BZ        | IT-32-BZ       |      120 | https://geoservices.buergernetz.bz.it/services/meteo/v1/station/data/geojson/stations.geojson                                       |
| IT-34 (Belluno) | IT-34          |      192 | no GeoJSON — XML source https://meteo.arpa.veneto.it/meteo/dati_meteo/xml/stazioni.xml                                              |
| IT-36           | IT-36          |        8 | https://smet.hydrographie.info/stations_fvg_destiny.geojson                                                                         |
| OEBB            | AT-02 … AT-08  |       81 | https://oebb.infra.tbbm.at/smet/linea.geojson                                                                                       |
| SI              | SI             |       32 | https://lawinen.at/smet/slo/stations_slo.geojson                                                                                    |
| SLF             | CH, LI         |      208 | multiple, e.g. https://public-meas-data-v2.slf.ch/public/station-data/timepoint/SNOW_HEIGHT/current/geojson                         |

## Contributing

1. Install [NodeJS](https://nodejs.org/en/) and [pnpm](https://pnpm.io/) in the versions of `.tool-versions`, e.g. via [mise](https://mise.jdx.dev/) (`mise install`)
2. Run `pnpm install`
3. Run `pnpm dev`
4. Open browser at http://localhost:5173/
5. Run `pnpm run ci` (lint, test, build) before committing

The SMET parsing hot loops are implemented in Rust (`wasm/smet/`) and compiled to `src/data/smet.wasm` via `pnpm build:wasm`.
The compiled `smet.wasm` is committed, so Rust is only needed when changing the Rust code:
install [Rust](https://rust-lang.org/) via [rustup](https://rustup.rs/), which picks up the pinned toolchain and WebAssembly target from `rust-toolchain.toml` (without custom `RUSTFLAGS`, as the build has to be byte-identical to the CI build),
then run `pnpm build:wasm` and commit the updated `src/data/smet.wasm` together with the Rust changes; CI fails if they do not match.
Run `cargo test --manifest-path wasm/smet/Cargo.toml` for its unit tests.
Without `smet.wasm`, LINEA falls back to the TypeScript implementation; `VITE_LINEA_WASM=0 pnpm test` tests that fallback.

## Deployment

1. Build project
2. Or download the [build artifacts from GitLab CI](https://gitlab.com/albina-euregio/linea/-/jobs/artifacts/master/file/package.tgz?job=build)
3. Transfer `demo.html` and `dist/` to the webserver

## Translation

This project uses Transifex for its translations: https://app.transifex.com/albina-euregio/albina-website/linea/

To interact with Transifex, install the official [transifex-client](https://github.com/transifex/cli).

## Usage

Install `@albina-euregio/linea` from the GitLab package registry,
or use the prebuilt browser bundles:

- https://albina-euregio.gitlab.io/linea/linea.mjs
- https://albina-euregio.gitlab.io/linea/aws-stats.mjs

```html
<script type="module" src="https://albina-euregio.gitlab.io/linea/linea.mjs"></script>
<script type="module" src="https://albina-euregio.gitlab.io/linea/aws-stats.mjs"></script>
```

Package exports:

- `@albina-euregio/linea`
- `@albina-euregio/linea/linea`
- `@albina-euregio/linea/aws-stats`
- `@albina-euregio/linea/providers`
- `@albina-euregio/linea/listing`
- `@albina-euregio/linea/aws-stats-plot-config`

### `<linea-plot>`

To use the `<linea-plot>` component, include it in your HTML with the `src` attribute pointing to your SMET file:

#### Attributes

- `data` {string} - JSON-encoded array of Result objects (optional, either this or the `src` attribute)
- `src` {string} - JSON-encoded array (or single url) of SMET file URLs to fetch data from (optional, either this or the `data` attribute or `wintersrc` in combination with `showonlywinter`)
- `lazysrc` {string} - JSON-encoded array (or single url) of SMET file URLs to fetch data from after the component is rendered and has data from the `src` attribute (data from `src` is replaced by data from `lazysrc`). The data from `src` should be a subset of `lazysrc`. Each URL is checked with a HEAD request before loading; if any URL is unavailable to the browser, the additional historical data is not loaded. (optional)
- `wintersrc` {string} - JSON-encoded array (or single url) of SMET file URLs to fetch winter data from (optional). Each URL is checked with a HEAD request; if missing or unavailable to the browser, the option to switch to yearly overviews is hidden.
- `showonlywinter` {string} - When present, just the winter view is shown. Just in combination with `wintersrc`.
- `showdatepicker` {boolean} - When present, displays date range picker controls for filtering data
- `showtitle` {boolean} - When present, display the station name and altitude as title
- `backgroundcolors` {string} - JSON-encoded array with colorcodes for the background color in the plots, same order as the SMET files.
  If there are more SMET files than colorcodes for the other stations there is no background color set. Per default the first station is set in light grey, if there is more than one.
- `showsurfacehoarseries` {boolean} - When present, display a series which shows the surface hoar potential
- `showexport` - toggles if the export button is shown
- `showinteractiveblogexport` - in combination with `showexport` it shows a button to export a wordpress shortcode, which can be used together with the `linea-plot-blog.php` plugin for Wordpress. See Export options for more details.
- `activatedrysnowfalllevel` {boolean} - When present, the dry snowfall level of each station can be shown instead of the dew point: press <kbd>t</kbd> to toggle.
- `drysnowfalllevelfeatures` {string} - JSON-encoded array of GeoJSON features (stations with their `dataProviderID` and `dataURLs` for `src`, `lazysrc` and `wintersrc`, as in `features`) for the dry snowfall level view, see [Dry snowfall level](#linea-plot-dry-snowfall-level). Without `features`, only this view is shown, otherwise a button switches to it.
- `forecast` {string} - JSON-encoded forecast object, or an array of them with one entry per station. A single object or an array with one entry applies to all stations. Use `null` in an array to skip forecast for a station. Either `latlong` or `model.label` is required:
  - `latlong` - coordinates (`"lat,lon"` or `[lat, lon]`) to fetch the C-LAEF forecast from GeoSphere Austria for. Without it nothing is fetched, for stations whose SMET file contains the forecast.
  - `model` - the forecast model shown at the forecast marker, e.g. `{"t0": "2026-02-20T20:00:00Z", "label": {"upper": "My model", "lower": "(ACME)"}}` (`lower` is optional). If only `latlong` provides the forecast, `label` can be omitted to show the C-LAEF label. The forecast marker is set at `t0`. The optional `labelOffset`, e.g. `{"x": 10, "y": 20}`, moves the label from its default position, in pixels.

  ```html
  <!-- C-LAEF forecast -->
  forecast='{"latlong": "47.180105,11.288011"}'
  <!-- forecast contained in the SMET file -->
  forecast='{"model": {"label": {"upper": "My model", "lower": "(ACME)"}}}'
  ```

- `forecast-latlon` {string} - **Deprecated**, use `forecast`, which takes precedence. Forecast coordinates in `lat,lon` format.
  Supported formats:
  - single value, e.g. `"47.180105,11.288011"` (applies to all stations)
  - JSON array, e.g. `'["47.180105,11.288011", "46.90,10.90"]'` (one per station)
    Use `null` or empty entries in array mode to skip forecast for a station.

If the data from `src` is not a subset from `lazysrc`, the inital view for the user is not changed after loading and replacing the data from `src` with data from `lazysrc` element. Available dates for the date picker are updated to timespan of data of `lazysrc` element. Clicking the previous/next week button for the first time lead to a zoom to the whole available timespan of the data of `lazysrc` element.

#### Export options

The export allows to create png and iframe files from the shown plots. There are selections available to export only specific stations or specific plots.
For png export it is possible to adjust the width, height and title of the plot. The png file is in a similar style to the former wiskiplot with a combined title, legend at the bottom and a background color for the first station.

An exported `Embed Code (iframe)` is useable in a website. To use in wordpress, place a _individual HTML_ block in a _group_ block. The _group_ block aligns the iframe correctly centered.

The export option `Embed Code (blog)` is useable in a wordpress blog, where the `linea-plot-blog.php` plugin is installed. Therefore, per default it should not be shown. Also the embedding site needs to provide this `css` code:

```css
/* ── LINEA Blog export overlay ──────────────────────────────────── */
[data-lineaplot-wrapper]:has(.linea-custom-element) > img {
  display: none;
}
```

#### Measurements

To do quick analyzes of the displayed weather data there is a small measurement tool implemented. To use the tool, simply click into a chart and set the two borders by pressing key '1' and '2'. As soon both are set, a label shows up, per default with the difference between both points for the different series.
Following actions can be performed further:

- Press <kbd>d</kbd> to switch to delta mode -> total difference between the two datums: `y2-y1`
- Press <kbd>i</kbd> to switch to integral mode -> `∫ [series.values] dt`, unit is `unit*hours`
- Press <kbd>m</kbd> to switch to mean mode -> mean for each series between the datums that are marked: `(y1+y2)/2`
- Press <kbd>s</kbd> to switch to series mean mode -> mean by `∑ [series.values] / [series.length]`
- Press <kbd>x</kbd> to clear datums
- Press <kbd>Escape</kbd> to clear datums

In the `png` export the markers stay!

#### Examples

Minimal working example:
Shows the whole dataset which is in the SMET source file. Does not show surface hoar potential, datepickers, export functions.

```html
<linea-plot src="data/station1.smet"> </linea-plot>
```

Maximum example, uses every available attribute:

```html
<!-- Display all data with date picker -->
<linea-plot
  src='["data/station1.smet", "data/station2.smet"]'
  backgroundcolors='["#b31c1c2b", "rgba(0, 0, 0, 0.05)"]'
  showdatepicker
  showsurfacehoarseries
  showtitle
  showexport
  forecast='{"latlong": "47.180105,11.288011"}'
>
</linea-plot>
```

Shows a fixed date span from the given smet file:

```html
<!-- Fixed date view without picker -->
<linea-plot src="data/station1.smet"> </linea-plot>
```

#### `<linea-plot>` yearly overview

For yearly overviews, use the `<linea-plot>` component like this:

```html
<!-- Handle winterview -->
<linea-plot wintersrc="/prototype/mock.data" showtitle showexport showdatepicker showonlywinter>
</linea-plot>
```

#### `<linea-plot>` dry snowfall level

The dry snowfall level view compares the dry snowfall level of several stations in one plot. It is calculated from the temperature, the relative humidity and the altitude of each station with the method of Steinacker (1983), as the hourly maximum.

Together with the dry snowfall level, the plot shows the hourly precipitation sum of one station with a precipitation gauge (`PSUM`) as bars on the right axis. The station is selected in the box above the plot, or with <kbd>↑</kbd> and <kbd>↓</kbd>. Both axes have the same number of intervals, so that their ticks share the grid lines.

Date selection and navigation work as in the station view. There is no forecast in this view. The export offers the PNG image and the SMET files; the embed codes (iframe and blog) are not available, as they show the station view.

```html
<linea-plot
  drysnowfalllevelfeatures='[
    {"type": "Feature", "id": "AXLIZ1",
     "geometry": {"type": "Point", "coordinates": [11.288, 47.180, 2103]},
     "properties": {"name": "Speicherteich Axamer Lizum", "dataProviderID": "ALBINA",
       "dataURLs": ["https://wiski.tirol.gv.at/lawine/grafiken/smet/woche/AXLIZ1.smet.gz"]}},
    {"type": "Feature", "id": "SMAS2",
     "geometry": {"type": "Point", "coordinates": [10.488, 47.020, 2491]},
     "properties": {"name": "Serfaus Masner", "dataProviderID": "ALBINA",
       "dataURLs": ["https://wiski.tirol.gv.at/lawine/grafiken/smet/woche/SMAS2.smet.gz"]}}
  ]'
  showdatepicker
  showtitle
>
</linea-plot>
```

### aws-statistics

Each chart handles its own aggregation and visualization.
Data can be provided directly to a chart component via the `data` attribute, but must match the `PlotInformation` interface of each chart, or fetched and distributed by `<aws-stats-wrapper>`.

Common input attributes used by charts:

- `weather` - JSON encoded station weather data
- `bulletins` - JSON encoded [CAAML V6 JSON](http://caaml.org/Schemas/BulletinEAWS/v6.0/json/CAAMLv6_BulletinEAWS.json) array
- `observations` - content of `observations.geojson`
- `danger-source-variants` - JSON encoded danger source variant records
- `filter-micro-region` - JSON encoded micro-region ID array
- `region-code` - region selector used by micro-region charts

#### Implemented chart components

- `<aws-observations>`
- `<aws-danger-rating>`
- `<aws-danger-rating-altitude>`
- `<aws-danger-rating-distribution>`
- `<aws-avalanche-activity-index>`
- `<aws-danger-rating-micro-regions>`
- `<aws-danger-rating-micro-regions-bars>`
- `<aws-products>`
- `<aws-danger-pattern-micro-regions>`
- `<aws-avalanche-problem-micro-regions>`
- `<aws-danger-rating-danger-source-variants>`
- `<aws-danger-source-variants-matrix-parameter-avalanche-size>`
- `<aws-danger-source-variants-matrix-parameter-frequency>`
- `<aws-danger-source-variants-matrix-parameter-stability>`
- `<aws-stress-level>`

#### `<aws-stats-wrapper>`

Helper web component which does data fetching/forwarding and appends the requested chart elements.

Supported attributes:

- `chart-type` (required): comma-separated chart tags to render
- `observations`: URL to observations GeoJSON
- `stationsrc`: URL to one SMET station source
- `bulletins`: JSON string with bulletins
- `danger-source-variants`: JSON string with danger source variants
- `stress-level`: JSON string with stress-level records
- `region-code`: region selector
- `filter-micro-region`: JSON array of micro-region IDs
- `start-date`: date boundary (`YYYY-MM-DD`)
- `end-date`: date boundary (`YYYY-MM-DD`)
- `virtual-trainings`, `field-trainings`, `blogs`: JSON strings used by products charts

Example:

```html
<aws-stats-wrapper
  chart-type="aws-observations,aws-danger-rating,aws-danger-rating-altitude"
  observations="./observations.geojson"
  stationsrc="https://wiski.tirol.gv.at/lawine/grafiken/smet/winter/AXLIZ1.smet.gz"
  bulletins="[<JSON-string array of JSON_V6 Caaml bulletins>]"
  start-date="2026-01-01"
  end-date="2026-03-18"
  filter-micro-region='["AT-07-14-01", "AT-07-01", "AT-07-27", "AT-07-14-02", "AT-07-15", "AT-07-17-01"]'
></aws-stats-wrapper>
```

The chart tags listed in `chart-type` are appended after data has been loaded and mapped to chart attributes.

## Installing the Wordpress plugin

To install the wordpress `linea-plot-blog.php` plugin simply go to your wordpress installations `wp-content` folder and copy the plugin file into `mu-plugins` (create folder, if no exists). Then reload your webserver.
For Apache `systemctl reload apache2` is enough to load it.

The plugin is necessary, because wordpress disabled custom javascript for almost all users. For more details visit [the wordpress wp_kses documentation](https://developer.wordpress.org/reference/functions/wp_kses/).

## Functional Development & Contact

The domain development and key decisions for this project were established by a working group of the German-speaking avalanche warning services (_Arbeitsgruppe der deutschsprachigen Lawinenwarndienste_).

For technical or domain-related questions and discussions, please contact: [lawine@salzburg.gv.at](mailto:lawine@salzburg.gv.at)

## License

This project is licensed under the GNU Lesser General Public License (see `LICENSE`).
