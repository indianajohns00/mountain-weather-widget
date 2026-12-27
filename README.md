# Mountain Weather Widget

A compact desktop widget for local mountain weather. It opens in **Golden, British Columbia** by default, and the weather location and avalanche region can be changed in Settings. It combines two live sources in one small window:

- **Weather from Windy.com** — temperature, rain, wind, wind gusts, and wind direction from Windy’s official forecast widget.
- **Avalanche conditions from Avalanche Canada** — danger ratings for the alpine, treeline, and below treeline, avalanche problems, a short summary, and any active Special Avalanche Warning.

| Light mode | Dark mode |
| --- | --- |
| ![Mountain Weather Widget in light mode](preview.png) | ![Mountain Weather Widget in dark mode](preview-dark.png) |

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

## Change appearance, location, or avalanche region

Open **Settings** with the sliders button in the header.

- **Appearance** chooses **Follow system**, **Light**, or **Dark**. Follow system is the default and changes with your desktop. The header button sets Light or Dark directly.
- **Location label** is what appears in the header, for example `Golden, British Columbia`.
- **Latitude** and **longitude** decide which point Windy shows.
- **Avalanche forecast region** is separate. “Nearest forecast region (automatic)” lets the widget choose. You can pick a specific region instead.
- Where your desktop supports it, the **pin checkbox** matches the pin button in the header. COSMIC currently does not allow ordinary apps to keep themselves above other windows, so the pin is hidden here and Settings explains why.

For Golden, the automatic choice is currently **Bull-Dogtooth-East Purcell**. That is the exact forecast title returned by Avalanche Canada’s current data, not a name generated by the widget. Region names and boundaries are not hard-coded in the widget, so they update as Avalanche Canada changes them. Avalanche Canada’s mountain forecast areas leave out many valley bottoms, including Golden’s. The widget first asks Avalanche Canada for a point forecast; when the town is in one of those gaps, it selects the closest mapped forecast area. The small **Nearest** badge shows when this automatic choice was used.

The three date buttons in the avalanche card switch between forecast days. A **Special Avalanche Warning** badge is shown when Avalanche Canada includes one for the selected region.

## Update behaviour

The widget refreshes both sources when you press the refresh button and automatically every 30 minutes while it is open. If an update fails, it keeps showing the last avalanche forecast and adds a red note saying that the refresh failed. It never invents a forecast.

Avalanche forecast region names and boundaries come from the same live service. Automatic selection is recalculated as those regions change. If you chose a specific region manually and Avalanche Canada later removes it, the widget will not silently switch you to another area: it keeps the last forecast with a warning, or shows an error if it has no forecast yet, and asks you to choose a region in Settings.

## Where the data comes from

**Windy:** The weather table is Windy’s official embeddable forecast widget. It loads directly from [Windy.com](https://www.windy.com/) and keeps Windy’s logo visible. This is the real forecast, not the deliberately shuffled data returned by Windy’s free *testing* Point Forecast API keys ([Windy’s pricing page](https://api.windy.com/point-forecast/pricing)). Using the official embed avoids scraping Windy’s site or needing a paid data key. The “Windy map” link opens the same location on Windy.com.

**Avalanche Canada:** The widget uses Avalanche Canada’s [public forecast API](https://avalanche.ca/developers/docs). It reads the current forecast products, forecast area shapes, danger ratings, problems, and notifications. The danger-rating colours follow Avalanche Canada’s published rating graphics, with contrast adjustments for the light and dark themes. The “Full forecast” link opens the matching page on avalanche.ca.

Neither Windy nor Avalanche Canada endorses this widget. Their public data and embed can change or be unavailable at any time.

> **Safety note:** Avalanche forecasts are regional guidance, not a guarantee of conditions on a particular route. Read the full forecast on [avalanche.ca](https://avalanche.ca/forecasts), check the weather and current observations, and carry the appropriate avalanche training and rescue equipment before heading into the backcountry.

## Privacy

- The widget itself has no analytics and no accounts.
- The weather table is an embedded Windy page, so Windy may use cookies or local storage like any website. The widget denies browser permission requests such as location, notifications, and camera.
- Your coordinates go only to Windy, and to Avalanche Canada for its forecast lookup.
- Settings are stored locally in Electron’s user-data folder. That is normally `~/.config/Mountain Weather Widget/config.json` on Linux, `~/Library/Application Support/Mountain Weather Widget/config.json` on macOS, and `%APPDATA%\Mountain Weather Widget\config.json` on Windows.

## How it is built

- **Electron** is the desktop shell. It gives a normal web page a small, borderless window without needing a separate web browser.
- The window’s own code asks Avalanche Canada for data through Electron’s **main process**. Ordinary web pages are blocked from reading another site’s data by a rule called cross-origin resource sharing (CORS), so the request is made outside the page and only the cleaned-up result is passed to it.
- The Windy forecast is an **iframe**: a separate web page embedded inside the widget. It runs in a sandbox and cannot read the widget’s settings or page content. A content security policy (a list of loading rules) restricts what the widget page may load.
- **Electron Builder** packages the same app for Linux, Windows, and macOS. The GitHub Actions workflow runs the build on a native runner for each system, then attaches the results to a GitHub Release.

The project layout is small:

- `main.js`, `preload.js`, `lib/` — window management, local settings, the API request, and the safe bridge between the main process and the page.
- `renderer/` — the HTML, CSS, and JavaScript for the visible widget.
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
- The Windy forecast table is Windy’s own embedded page. In dark mode it stays light inside a rounded inset; the widget around it uses the dark colours.
- On some desktops, including COSMIC, the window manager also decides where new windows open. The widget may open in the centre each time instead of the last position. Drag it by the header to place it.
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
