# Mountain Weather Widget

A compact desktop widget for local mountain weather and trip planning. It opens in **Golden, British Columbia** by default, and the weather location and avalanche region can be changed in Settings. It combines live weather, avalanche data, and a packing checklist in one small window:

- **Weather from Windy.com or SpotWx** — switch between Windy’s official embedded ECMWF forecast and SpotWx’s graphical HRDPS or GDPS meteogram.
- **Avalanche conditions from Avalanche Canada** — danger ratings for the alpine, treeline, and below treeline, avalanche problems, a short summary, and any active Special Avalanche Warning.
- **Packing Checklist** — a saved checklist for **Ski tourer** or **Sledder** trips. The rescue trio (transceiver, probe, shovel) sits together at the top; Mountaineering, Sled & recovery, and Extras start collapsed.

| Conditions, light mode | Conditions, dark mode |
| --- | --- |
| ![Mountain Weather Widget in light mode](preview.png) | ![Mountain Weather Widget in dark mode](preview-dark.png) |
| **Packing Checklist, light mode** | **Packing Checklist, dark mode** |
| ![Packing Checklist in light mode](preview-packing.png) | ![Packing Checklist in dark mode](preview-packing-dark.png) |

Use the **Conditions / Packing Checklist** switch below the header. The **Activity** setting in Settings chooses Ski tourer or Sledder; each keeps its own checkmarks. Hover or keyboard-focus a small **i** for an item’s details, click it to pin the detail open, and press Escape or click elsewhere to close it.

The Weather card has a **Windy / SpotWx** switch at its top. In Settings, the location label is searchable: choose a suggestion to fill the label and coordinates, or use **Choose on map** to click a forecast point on an OpenStreetMap map. See the [place search](preview-search.png), [map picker](preview-map.png), and [SpotWx](preview-spotwx.png) previews.

The widget opens with the header as a drag handle. The round buttons there switch the theme, refresh the data, open settings, and close the widget. By default the widget follows your desktop’s light or dark setting and updates automatically when the desktop changes. The sun/moon button sets the opposite mode directly; choose **Follow system** under **Settings → Appearance** to return to automatic switching. Your theme choice is saved with the other settings. On desktops that support it, an extra pin button keeps the window above other windows. The forecast table can be dragged sideways to see later days.

## Download and install

The GitHub Actions workflow in `.github/workflows/release.yml` builds installers for Windows, macOS, and Linux and attaches them to each **GitHub Release**. Once a release has been published, download the file for your system:

| System | Installer | How to open it |
| --- | --- | --- |
| Windows | `Mountain-Weather-Widget-Setup-<version>.exe` | Run the installer. |
| macOS | `Mountain-Weather-Widget-<version>-universal.dmg` | Open the disk image, drag the app into Applications, then open it. |
| Linux | `Mountain-Weather-Widget-<version>-x86_64.AppImage` | Make the file executable, then run it. |

If no release is available yet, see [Publishing a release](#publishing-a-release) below.

**First-launch warnings:** Until code-signing certificates are configured, Windows SmartScreen and macOS Gatekeeper will warn about the installers. On Windows choose **More info → Run anyway**; on macOS right-click the app and choose **Open** (or allow it in **System Settings → Privacy & Security → Open Anyway**). The Linux AppImage may need its executable permission enabled first; if it reports a missing FUSE device, run it with `--appimage-extract-and-run`. Adding signing credentials to the GitHub repository removes those warnings for Windows and macOS users.

The Linux AppImage is tested on COSMIC under both X11/XWayland and native Wayland. The Windows and macOS installers are built on their own GitHub Actions runners, since macOS disk images cannot be produced on Linux; smoke-test those first installers on each system after the workflow runs.

## Run from source

You need a Linux desktop with X11 or XWayland, Node.js 22.12 or newer (with npm), and an internet connection. This version was built and tested on COSMIC.

Download or clone the project, then run these commands in its folder:

```bash
cd mountain-weather-widget
npm install
npm run install-launcher
npm start
```

`npm install` downloads Electron for that computer. The `node_modules` folder is intentionally not part of the project on GitHub. After the shortcut is installed, you can also open **Mountain Weather Widget** from the applications menu. These source-run steps and the menu installer are for Linux; on Windows and macOS use the installers above.

The applications-menu installer uses XWayland. `npm start` uses Electron’s default display backend; on this desktop you can use `npm run start:x11` to force XWayland or `npm run start:wayland` to use Wayland.

To open it automatically after you sign in:

```bash
npm run install-launcher -- --autostart
```

If you move or rename this folder, run `npm run install-launcher` again so the shortcut points to the new location. To remove the shortcuts, delete:

- `~/.local/share/applications/mountain-weather-widget.desktop`
- `~/.config/autostart/mountain-weather-widget.desktop` (only if you enabled start at login)

## Change appearance, activity, forecast source, location, or avalanche region

Use the **Windy / SpotWx** switch at the top of the Weather card to change the forecast source. It saves immediately. Open **Settings** with the sliders button in the header for the remaining choices.

- **Appearance** chooses **Follow system**, **Light**, or **Dark**. Follow system is the default and changes with your desktop. The header button sets Light or Dark directly.
- **Activity** selects **Ski tourer** or **Sledder** for the Packing Checklist. It does not change the weather location, forecast source, or avalanche forecast. The choice and the separate checkmarks are saved.
- **Location label** is what appears in the header, for example `Golden, British Columbia`. Start typing to search: choosing a suggestion fills both the label and the coordinates. You can still type your own label if no suggestion matches. Search uses the current coordinates as a hint, so nearby places appear first. Nothing is saved until you choose **Save changes**.
- **Choose on map** opens a map inside Settings. Click the spot you want, then **Use this spot**. The widget asks a reverse geocoder for a short place name; if none is available, it uses a label such as `Map location, 51.296, -116.963`. You can edit that label before saving.
- **Latitude** and **longitude** decide the point used by Windy or SpotWx and by Avalanche Canada’s lookup. A search suggestion or map point fills both fields with up to five decimal places.
- **Avalanche forecast region** is separate. “Nearest forecast region (automatic)” lets the widget choose. You can pick a specific region instead.
- **Weather source** is separate from the location. **Windy** is the default. **SpotWx** shows a graphical meteogram: the widget requests HRDPS Continental for points in North America and GDPS 15 km elsewhere, and passes your computer’s time zone to SpotWx.
- Where your desktop supports it, the **pin checkbox** matches the pin button in the header. COSMIC currently does not allow ordinary apps to keep themselves above other windows, so the pin is hidden here and Settings explains why.

For Golden, the automatic choice is currently **Bull-Dogtooth-East Purcell**. That is the exact forecast title returned by Avalanche Canada’s current data, not a name generated by the widget. Region names and boundaries are not hard-coded in the widget, so they update as Avalanche Canada changes them. Avalanche Canada’s mountain forecast areas leave out many valley bottoms, including Golden’s. The widget first asks Avalanche Canada for a point forecast; when the town is in one of those gaps, it selects the closest mapped forecast area. The small **Nearest** badge shows when this automatic choice was used.

The three date buttons in the avalanche card switch between forecast days. A **Special Avalanche Warning** badge is shown when Avalanche Canada includes one for the selected region.

## Packing Checklist

The **Packing Checklist** tab holds lists for two activities:

- **Ski tourer** — Essentials, Mountaineering, and Extras.
- **Sledder** — Essentials, Sled & recovery, and Extras. Mountaineering is hidden in this mode; glacier route gear is noted in the Extras list.

Choose the activity under **Settings → Activity**. Weather, avalanche, and location settings are shared; the activity only changes the checklist, and each activity has its own checkmarks.

- **Essentials** is always open. The transceiver, probe, and shovel are grouped in the left column at the top with an orange **Rescue** tag. The rest of Essentials uses two columns.
- **Mountaineering**, **Sled & recovery**, and **Extras** start collapsed. Click a section heading to open or close it. The counts show how many items in that section are checked.
- Check a box to save it immediately. **Clear all** clears only the activity you are looking at. The other activity keeps its checkmarks.
- Hover or keyboard-focus an **i** button for more detail. Click it to pin the detail open; clicking elsewhere or pressing Escape closes it. A tap works too.

The lists are deliberately opinionated starting points, not an official gear list. Adjust them for your route, season, group, and training. The app does not check the weather or avalanche data against the gear list.

## Update behaviour

The widget refreshes both sources when you press the refresh button and automatically every 30 minutes while it is open. If an update fails, it keeps showing the last avalanche forecast and adds a red note saying that the refresh failed. It never invents a forecast.

Avalanche forecast region names and boundaries come from the same live service. Automatic selection is recalculated as those regions change. If you chose a specific region manually and Avalanche Canada later removes it, the widget will not silently switch you to another area: it keeps the last forecast with a warning, or shows an error if it has no forecast yet, and asks you to choose a region in Settings.

## Where the data comes from

**Windy:** The default weather source is Windy’s official embeddable forecast widget. It loads directly from [Windy.com](https://www.windy.com/) and keeps Windy’s logo visible. This is the real forecast, not the deliberately shuffled data returned by Windy’s free *testing* Point Forecast API keys ([Windy’s pricing page](https://api.windy.com/point-forecast/pricing)). Using the official embed avoids scraping Windy’s site or needing a paid data key. The **Forecast by Windy.com** link opens the same location on Windy.com.

**SpotWx:** The optional SpotWx source loads [SpotWx’s public graphical meteogram page](https://spotwx.com/) inside the widget. The widget chooses HRDPS Continental for North American points and GDPS 15 km elsewhere, using the point and the computer’s time zone. SpotWx is a separate service: it may show its own donation buttons, links, or changes, and its forecast pages include their own cookies or local storage. The **Forecast by SpotWx** link opens the full page in the default browser. If SpotWx is unavailable, switch back to Windy.

**Place search and map labels:** Location search uses the public [Photon](https://photon.komoot.io/) geocoder, which is built on OpenStreetMap data. Map labels use the public [Nominatim](https://nominatim.openstreetmap.org/) reverse geocoder. The map itself uses [Leaflet](https://leafletjs.com/) and standard [OpenStreetMap](https://www.openstreetmap.org/copyright) tiles. Map data must credit OpenStreetMap; the widget shows that credit under the map and in the map picker. No search, map, or geocoding API key is needed. Requests are spaced at least one second apart and repeated lookups are cached briefly so the public services are not overused.

**Avalanche Canada:** The widget uses Avalanche Canada’s [public forecast API](https://avalanche.ca/developers/docs). It reads the current forecast products, forecast area shapes, danger ratings, problems, and notifications. The danger-rating colours follow Avalanche Canada’s published rating graphics, with contrast adjustments for the light and dark themes. The “Full forecast” link opens the matching page on avalanche.ca.

**Packing checklist:** The gear suggestions are a planning aid based on [Avalanche Canada’s Check Your Gear guidance](https://avysavvy.avalanche.ca/en-ca/essential-gear), [Avalanche Canada’s gear page](https://avalanche.ca/gear), the [ACMG’s archived winter touring and mountaineering gear lists](https://webarchiveweb.wayback.bac-lac.canada.ca/web/20180104002135/http://www.acmg.ca/03public/resources/gearlist.asp), and the [BC Snowmobile Federation’s gear-failure guidance](https://bcsf.org/articles/the-human-factors-of-gear-failure) plus the [BC snowmobile safety course](https://www.snowmobile-ed.com/britishcolumbia/studyGuide/Gear-for-Riding-in-Mountainous-Areas-or-on-Ice/50110201_179542/). The checklist is not a guarantee and does not replace training or route-specific planning.

Neither Windy, SpotWx, Avalanche Canada, Photon, Nominatim, nor OpenStreetMap endorses this widget. Their public data, tiles, and embedded pages can change or be unavailable at any time.

> **Safety note:** Avalanche forecasts are regional guidance, not a guarantee of conditions on a particular route. Read the full forecast on [avalanche.ca](https://avalanche.ca/forecasts), check the weather and current observations, and carry the appropriate avalanche training and rescue equipment before heading into the backcountry. The packing checklist is a memory aid, not a substitute for training, local knowledge, or route-specific advice.

## Privacy

- The widget itself has no analytics and no accounts.
- The Packing Checklist is static local data. Checking or clearing items does not send anything over the network.
- Windy and SpotWx are embedded pages, so each may use cookies or local storage like any website. The widget denies browser permission requests such as location, notifications, and camera.
- When you search for a place, the search text and current coordinates are sent to the public Photon service. When you choose a map point, its coordinates are sent to Nominatim for a place label. Map tiles load from OpenStreetMap. These services receive ordinary web request information such as your IP address.
- Your selected coordinates go to the active weather source (Windy or SpotWx) and to Avalanche Canada for its forecast lookup. If you switch weather sources, the new source receives the coordinates.
- Settings, the chosen weather source, Activity, and Packing Checklist checkmarks are stored locally in Electron’s user-data folder. That is normally `~/.config/Mountain Weather Widget/config.json` on Linux, `~/Library/Application Support/Mountain Weather Widget/config.json` on macOS, and `%APPDATA%\Mountain Weather Widget\config.json` on Windows.

## How it is built

- **Electron** is the desktop shell. It gives a normal web page a small, borderless window without needing a separate web browser.
- The window’s own code asks Avalanche Canada, Photon, and Nominatim for data through Electron’s **main process**. Ordinary web pages are blocked from reading another site’s data by a rule called cross-origin resource sharing (CORS), so the requests are made outside the page and only the cleaned-up results are passed to it.
- The Windy or SpotWx forecast is an **iframe**: a separate web page embedded inside the widget. It runs in a sandbox and cannot read the widget’s settings or page content. A content security policy (a list of loading rules) restricts what the widget page may load.
- The map uses the **Leaflet** library, vendored locally under `renderer/vendor/leaflet/` (BSD-2-Clause), and OpenStreetMap tiles. Leaflet draws the map; the geocoding requests that label a clicked point still go through the main process.
- **Electron Builder** packages the same app for Linux, Windows, and macOS. The GitHub Actions workflow runs the build on a native runner for each system, then attaches the results to a GitHub Release.

The project layout is small:

- `main.js`, `preload.js`, `lib/` — window management, local settings, the API request, and the safe bridge between the main process and the page.
- `renderer/` — the HTML, CSS, and JavaScript for the visible widget, including the static checklist gear data in `renderer/packing-data.js`.
- `test/` — unit tests for the data and settings logic.
- `scripts/` — the launcher installer, the live-data check, and the icon generator.
- `electron-builder.yml`, `build/` — installer configuration, the high-resolution app icon, and macOS signing entitlements.
- `.github/workflows/release.yml` — builds installers for all three systems and publishes tagged releases.

## Checks

```bash
npm test
npm run check:data
```

`npm test` runs the unit tests. `npm run check:data` fetches a live forecast for Golden and prints a summary, which is useful when checking whether a network or data-source problem is real.

## Notes and troubleshooting

- COSMIC does not currently honour an ordinary app window’s request to stay above other windows ([COSMIC issue #1960](https://github.com/pop-os/cosmic-comp/issues/1960)). The widget detects this and hides the pin instead of showing a control that does nothing. You can bring the window back with the applications menu (launching it again focuses the existing window) or from the taskbar.
- On Linux, Electron uses native Wayland when available. Native Wayland does not let an app control its stacking order, so the pin is hidden there. The source applications-menu launcher forces XWayland; the AppImage follows Electron’s default. The pin also appears only when the desktop actually honours the always-on-top request.
- Windy and SpotWx are their own embedded pages. In dark mode they stay light inside a rounded inset; the widget around them uses the dark colours.
- The SpotWx page is taller than the Windy table and has its own vertical scrollbar. The widget shows the top of the meteogram; scroll inside the forecast box to see lower charts. SpotWx’s graphs have a wide minimum size, so the widget renders that page slightly wider and scales it down to fit; this keeps the graph labels visible without sideways scrolling.
- On some desktops, including COSMIC, the window manager also decides where new windows open. The widget may open in the centre each time instead of the last position. Drag it by the header to place it.
- SpotWx makes the widget taller. COSMIC does not let ordinary apps reposition their own windows, so if the widget is near the bottom of the screen, drag it upward by the header to see the bottom of the avalanche card.
- The Packing Checklist starts with only Essentials open. Opening Mountaineering, Sled & recovery, or Extras makes the window taller; on COSMIC, drag the header upward if it extends below the screen.
- Place search and the map need an internet connection. If a search or map label fails, coordinates can still be typed manually. If the map tiles cannot load, the rest of the widget still works.
- If the applications-menu shortcut does not appear, run `npm run install-launcher` again, then search for “Mountain Weather Widget”.
- If the avalanche card reports that it cannot reach Avalanche Canada, check the internet connection and press refresh. If it says the selected region is no longer available, open Settings and choose a region again.
- If `npm install` is ever needed, it will reinstall Electron into `node_modules`. That folder is local and not part of the source.
- On macOS, closing the widget window leaves the app running in the Dock. Use **Quit Mountain Weather Widget** from the app menu to exit completely.

## Build installers locally

```bash
npm install
npm run dist:linux   # Linux AppImage
npm run dist:win     # Windows installer
npm run dist:mac     # macOS universal DMG
```

The finished files appear in `dist/`. A macOS DMG must be built on macOS. The Windows installer is normally built on Windows; building it from Linux may require Wine. The GitHub Actions workflow runs each build on its native operating system and is the recommended path.

## Publishing a release

1. Create an empty repository on GitHub.
2. Push this folder to it, without `node_modules` or `dist`:

   ```bash
   git init
   git add .
   git commit -m "Initial Mountain Weather Widget"
   git branch -M main
   git remote add origin https://github.com/<your-account>/<repository>.git
   git push -u origin main
   ```

3. Push a version tag:

   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

The **Build installers** workflow then builds the Windows, macOS, and Linux files and creates a release with them. You can also run the workflow manually from the repository’s **Actions** tab and download the installers from that run before making a tag.

### Code-signing secrets

The workflow can sign the builds if you add these encrypted **Actions secrets** in the GitHub repository settings. Leave them empty to keep producing unsigned builds.

| Secret | Used for |
| --- | --- |
| `WINDOWS_CSC_LINK` | Base64 content or URL of the Windows code-signing certificate (`.pfx`). |
| `WINDOWS_CSC_KEY_PASSWORD` | Password for that Windows certificate. |
| `MACOS_CSC_LINK` | Base64 content or URL of the macOS **Developer ID Application** certificate (`.p12`). |
| `MACOS_CSC_KEY_PASSWORD` | Password for that macOS certificate. |
| `APPLE_ID` | Apple ID used for macOS notarization. |
| `APPLE_APP_SPECIFIC_PASSWORD` | An app-specific password for that Apple ID. |
| `APPLE_TEAM_ID` | The Apple Developer team ID. |

Windows needs a publicly trusted code-signing certificate; a self-signed certificate will not remove SmartScreen warnings. macOS needs an Apple Developer Program membership, a Developer ID Application certificate, and notarization to avoid Gatekeeper warnings. Never commit certificate files or passwords to the repository.

## License

Mountain Weather Widget is released under the [MIT License](LICENSE).

The map picker uses [Leaflet](https://leafletjs.com/) 1.9.4, distributed under the BSD-2-Clause license. Its license text is included with the app at [`renderer/vendor/leaflet/LICENSE`](renderer/vendor/leaflet/LICENSE). Map tiles and place data are © OpenStreetMap contributors, with attribution shown in the widget and in Settings.
