#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ELECTRON_BIN="$APP_DIR/node_modules/electron/dist/electron"
ICON_PATH="$APP_DIR/assets/icon.png"
APPLICATIONS_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
AUTOSTART_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/autostart"
DESKTOP_FILE="$APPLICATIONS_DIR/mountain-weather-widget.desktop"
LEGACY_DESKTOP_FILE="$APPLICATIONS_DIR/golden-weather-widget.desktop"
LEGACY_AUTOSTART_FILE="$AUTOSTART_DIR/golden-weather-widget.desktop"

if [ ! -x "$ELECTRON_BIN" ]; then
  echo "Electron is missing. Run 'npm install' in $APP_DIR first." >&2
  exit 1
fi

if [ ! -f "$ICON_PATH" ]; then
  echo "The app icon is missing at $ICON_PATH." >&2
  exit 1
fi

mkdir -p "$APPLICATIONS_DIR"

# Remove shortcuts created by the earlier location-specific name.
if [ -f "$LEGACY_DESKTOP_FILE" ]; then
  rm -f -- "$LEGACY_DESKTOP_FILE"
  echo "Removed the old shortcut at:"
  echo "  $LEGACY_DESKTOP_FILE"
fi
if [ -f "$LEGACY_AUTOSTART_FILE" ]; then
  rm -f -- "$LEGACY_AUTOSTART_FILE"
fi

write_desktop_file() {
  local target="$1"
  cat > "$target" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=Mountain Weather Widget
Comment=Local mountain weather from Windy or SpotWx and avalanche conditions from Avalanche Canada
Exec="$ELECTRON_BIN" "$APP_DIR" --ozone-platform=x11
Icon=$ICON_PATH
Terminal=false
Categories=Utility;
Keywords=weather;avalanche;forecast;mountain;
StartupNotify=false
EOF
  chmod 0644 "$target"
}

write_desktop_file "$DESKTOP_FILE"
echo "Installed the applications-menu entry at:"
echo "  $DESKTOP_FILE"

if [ "${1:-}" = "--autostart" ]; then
  mkdir -p "$AUTOSTART_DIR"
  write_desktop_file "$AUTOSTART_DIR/mountain-weather-widget.desktop"
  echo "X-GNOME-Autostart-enabled=true" >> "$AUTOSTART_DIR/mountain-weather-widget.desktop"
  echo "Also enabled start-at-login. The widget will open when you sign in."
fi

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPLICATIONS_DIR" >/dev/null 2>&1 || true
fi

echo
echo "Launch it from your applications menu, or with:"
echo "  \"$ELECTRON_BIN\" \"$APP_DIR\" --ozone-platform=x11"
