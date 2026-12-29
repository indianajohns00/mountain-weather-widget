'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {
  app,
  BrowserWindow,
  Menu,
  ipcMain,
  nativeTheme,
  screen,
  shell
} = require('electron');

const avalanche = require('./lib/avalanche');
const geocode = require('./lib/geocode');
const {
  cleanCheckedItems,
  isActivity,
  isWeatherProvider,
  readConfig,
  writeConfig,
  mergeSettings
} = require('./lib/config');

const APP_DIR = __dirname;
const RENDERER_FILE = path.join(APP_DIR, 'renderer', 'index.html');
const RENDERER_URL = pathToFileURL(RENDERER_FILE).toString();
const WINDOW_WIDTH = 460;
const INITIAL_WINDOW_HEIGHT = 780;
const MIN_WINDOW_HEIGHT = 280;
const MAX_WINDOW_HEIGHT = 1600;
const EDGE_MARGIN = 24;

if (process.env.WIDGET_DATA_DIR) {
  const dataDirectory = path.resolve(process.env.WIDGET_DATA_DIR);
  fs.mkdirSync(dataDirectory, { recursive: true });
  app.setPath('userData', dataDirectory);
}

let mainWindow = null;
let config = null;
let configPath = null;
let moveSaveTimer = null;
let avalancheRequest = null;
let avalancheRequestKey = '';
let pinCapabilityKnown = false;
let pinSupported = false;
let resolvePinCapability = null;

const pinCapabilityPromise = new Promise((resolve) => {
  resolvePinCapability = resolve;
});

const hasSingleInstanceLock = app.requestSingleInstanceLock();

function isSafeExternalUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'https:';
  } catch {
    return false;
  }
}

function openExternalSafely(rawUrl) {
  if (!isSafeExternalUrl(rawUrl)) return false;
  shell.openExternal(rawUrl).catch((error) => {
    console.warn(`Could not open the link: ${error.message}`);
  });
  return true;
}

function isFromThisWindow(event) {
  return Boolean(mainWindow && !mainWindow.isDestroyed() && event.sender === mainWindow.webContents);
}

function pinCapabilities() {
  return {
    pinSupported,
    alwaysOnTop: Boolean(config && config.alwaysOnTop)
  };
}

async function waitForPinCapabilities() {
  if (pinCapabilityKnown) return pinCapabilities();
  return Promise.race([
    pinCapabilityPromise,
    new Promise((resolve) => {
      setTimeout(() => resolve(pinCapabilities()), 2500);
    })
  ]);
}

function finishPinDetection(supported) {
  if (pinCapabilityKnown) return;
  pinSupported = Boolean(supported);
  pinCapabilityKnown = true;

  if (!pinSupported && config) {
    config = {
      ...config,
      alwaysOnTop: false
    };
    saveConfigSafely();
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setAlwaysOnTop(pinSupported && Boolean(config.alwaysOnTop));
  }

  if (resolvePinCapability) {
    resolvePinCapability(pinCapabilities());
    resolvePinCapability = null;
  }
}

function detectPinSupport() {
  if (pinCapabilityKnown) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setAlwaysOnTop(pinSupported && Boolean(config.alwaysOnTop));
    }
    return;
  }

  if (process.platform !== 'linux') {
    finishPinDetection(true);
    return;
  }

  const ozonePlatform = app.commandLine.getSwitchValue('ozone-platform');
  const nativeWayland = ozonePlatform === 'wayland'
    || (ozonePlatform !== 'x11' && process.env.XDG_SESSION_TYPE === 'wayland');
  if (nativeWayland) {
    // Electron's setAlwaysOnTop has no effect on native Wayland.
    finishPinDetection(false);
    return;
  }

  setTimeout(() => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    finishPinDetection(mainWindow.isAlwaysOnTop());
  }, 700);
}

function saveConfigSafely(nextConfig = config) {
  if (!configPath) return;
  try {
    writeConfig(configPath, nextConfig);
  } catch (error) {
    console.warn(`Could not save the widget settings: ${error.message}`);
  }
}

function setThemeSource(theme) {
  nativeTheme.themeSource = theme === 'light' || theme === 'dark' ? theme : 'system';
}

function persistWindowPosition() {
  if (!mainWindow || mainWindow.isDestroyed() || !config) return;
  const [x, y] = mainWindow.getPosition();
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  config = {
    ...config,
    windowPosition: { x, y }
  };
  saveConfigSafely();
}

function schedulePositionSave() {
  if (moveSaveTimer) clearTimeout(moveSaveTimer);
  moveSaveTimer = setTimeout(() => {
    moveSaveTimer = null;
    persistWindowPosition();
  }, 500);
}

function clampPosition(position, width, height, workArea) {
  const minimumX = workArea.x;
  const maximumX = workArea.x + workArea.width - width;
  const minimumY = workArea.y;
  const maximumY = workArea.y + workArea.height - height;
  return {
    x: Math.min(Math.max(position.x, minimumX), Math.max(minimumX, maximumX)),
    y: Math.min(Math.max(position.y, minimumY), Math.max(minimumY, maximumY))
  };
}

function getInitialPosition(workArea, height) {
  if (config?.windowPosition) {
    const display = screen.getDisplayMatching({
      x: config.windowPosition.x,
      y: config.windowPosition.y,
      width: WINDOW_WIDTH,
      height
    });
    return clampPosition(
      config.windowPosition,
      WINDOW_WIDTH,
      height,
      display.workArea
    );
  }

  return clampPosition(
    {
      x: workArea.x + workArea.width - WINDOW_WIDTH - EDGE_MARGIN,
      y: workArea.y + EDGE_MARGIN
    },
    WINDOW_WIDTH,
    height,
    workArea
  );
}

function configureApplicationMenu() {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
    return;
  }

  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        { role: 'close' },
        { type: 'separator' },
        { role: 'front' }
      ]
    }
  ]));
}

function setWindowHeight(requestedHeight) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const height = Math.max(
    MIN_WINDOW_HEIGHT,
    Math.min(MAX_WINDOW_HEIGHT, Math.round(Number(requestedHeight) || INITIAL_WINDOW_HEIGHT))
  );
  const [, currentHeight] = mainWindow.getContentSize();
  if (Math.abs(currentHeight - height) < 2) return;

  const [x, y] = mainWindow.getPosition();
  const display = screen.getDisplayMatching({
    x,
    y,
    width: WINDOW_WIDTH,
    height
  });
  const { workArea } = display;
  const maximumBottom = workArea.y + workArea.height - 8;
  const adjustedY = Math.max(
    workArea.y + 8,
    Math.min(y, maximumBottom - height)
  );

  mainWindow.setContentBounds({
    x,
    y: adjustedY,
    width: WINDOW_WIDTH,
    height
  });
}

function registerIpcHandlers() {
  ipcMain.handle('config:get', () => config);

  ipcMain.handle('config:save', (event, patch) => {
    if (!isFromThisWindow(event)) {
      return { ok: false, error: 'This request did not come from the widget.' };
    }

    const result = mergeSettings(config, patch);
    if (!result.ok) return result;

    if (pinCapabilityKnown && !pinSupported) {
      result.config.alwaysOnTop = false;
    }
    config = result.config;
    try {
      writeConfig(configPath, config);
    } catch (error) {
      console.warn(`Could not save the widget settings: ${error.message}`);
      return { ok: false, error: 'The settings could not be saved. Check that your settings folder is writable.' };
    }

    setThemeSource(config.theme);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setAlwaysOnTop(pinSupported && config.alwaysOnTop);
    }
    return { ok: true, config };
  });

  ipcMain.handle('theme:toggle', (event) => {
    if (!isFromThisWindow(event)) {
      return { ok: false, error: 'This request did not come from the widget.' };
    }

    const nextTheme = nativeTheme.shouldUseDarkColors ? 'light' : 'dark';
    const nextConfig = {
      ...config,
      theme: nextTheme
    };
    try {
      writeConfig(configPath, nextConfig);
    } catch (error) {
      console.warn(`Could not save the theme setting: ${error.message}`);
      return { ok: false, error: 'The theme could not be saved. Check that your settings folder is writable.' };
    }

    config = nextConfig;
    setThemeSource(config.theme);
    return { ok: true, theme: config.theme };
  });

  ipcMain.handle('weather:set-provider', (event, provider) => {
    if (!isFromThisWindow(event)) {
      return { ok: false, error: 'This request did not come from the widget.' };
    }
    if (!isWeatherProvider(provider)) {
      return { ok: false, error: 'The forecast source was not valid.' };
    }
    if (config.weatherProvider === provider) {
      return { ok: true, weatherProvider: provider };
    }

    const nextConfig = {
      ...config,
      weatherProvider: provider
    };
    try {
      writeConfig(configPath, nextConfig);
    } catch (error) {
      console.warn(`Could not save the forecast source: ${error.message}`);
      return { ok: false, error: 'The forecast source could not be saved. Check that your settings folder is writable.' };
    }

    config = nextConfig;
    return { ok: true, weatherProvider: config.weatherProvider };
  });

  ipcMain.handle('checklist:save', (event, payload) => {
    if (!isFromThisWindow(event)) {
      return { ok: false, error: 'This request did not come from the widget.' };
    }
    const activity = payload?.activity;
    if (!isActivity(activity)) {
      return { ok: false, error: 'The checklist activity was not valid.' };
    }
    if (!Array.isArray(payload?.checked)) {
      return { ok: false, error: 'The checklist state was not valid.' };
    }

    const checked = cleanCheckedItems(payload.checked);
    const nextChecklist = {
      ...config.checklist,
      [activity]: checked
    };
    const nextConfig = {
      ...config,
      checklist: nextChecklist
    };
    try {
      writeConfig(configPath, nextConfig);
    } catch (error) {
      console.warn(`Could not save the packing checklist: ${error.message}`);
      return {
        ok: false,
        error: 'The checklist could not be saved. Check that your settings folder is writable.'
      };
    }

    config = nextConfig;
    return { ok: true, checklist: config.checklist };
  });

  ipcMain.handle('location:search', async (event, payload) => {
    if (!isFromThisWindow(event)) {
      return { ok: false, error: 'This request did not come from the widget.' };
    }
    try {
      const results = await geocode.searchPlaces(payload?.query, payload?.near);
      return { ok: true, results };
    } catch (error) {
      console.warn(`Place search failed: ${error.message}`);
      return {
        ok: false,
        error: 'Place search is unavailable right now. You can still enter coordinates manually.'
      };
    }
  });

  ipcMain.handle('location:reverse', async (event, payload) => {
    if (!isFromThisWindow(event)) {
      return { ok: false, error: 'This request did not come from the widget.' };
    }
    try {
      const place = await geocode.reverseGeocode(payload?.latitude, payload?.longitude);
      return { ok: true, place };
    } catch (error) {
      console.warn(`Reverse geocoding failed: ${error.message}`);
      if (error.code === 'GEOCODE_NOT_FOUND') {
        return { ok: false, error: 'No place name was found for that point.' };
      }
      return {
        ok: false,
        error: 'The place name could not be looked up. You can type a label yourself.'
      };
    }
  });

  ipcMain.handle('window:capabilities', async (event) => {
    if (!isFromThisWindow(event)) {
      return { ok: false, error: 'This request did not come from the widget.' };
    }
    return {
      ok: true,
      ...(await waitForPinCapabilities())
    };
  });

  ipcMain.handle('window:toggle-pin', (event) => {
    if (!isFromThisWindow(event)) {
      return { ok: false, error: 'This request did not come from the widget.' };
    }
    if (!pinSupported) {
      return {
        ok: false,
        error: 'This desktop does not support keeping normal app windows above others.'
      };
    }
    config = {
      ...config,
      alwaysOnTop: !config.alwaysOnTop
    };
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setAlwaysOnTop(config.alwaysOnTop);
    }
    saveConfigSafely();
    return { ok: true, alwaysOnTop: config.alwaysOnTop };
  });

  ipcMain.handle('avalanche:get', async (event) => {
    if (!isFromThisWindow(event)) {
      return { ok: false, error: 'This request did not come from the widget.' };
    }

    const requestKey = `${config.latitude},${config.longitude},${config.avalancheAreaId || 'auto'}`;
    if (!avalancheRequest || avalancheRequestKey !== requestKey) {
      avalancheRequestKey = requestKey;
      avalancheRequest = avalanche.fetchAvalanche({
        latitude: config.latitude,
        longitude: config.longitude,
        areaId: config.avalancheAreaId
      });
    }

    const request = avalancheRequest;
    request.finally(() => {
      if (avalancheRequest === request) {
        avalancheRequest = null;
        avalancheRequestKey = '';
      }
    }).catch(() => {});

    try {
      return { ok: true, data: await request };
    } catch (error) {
      console.warn(`Avalanche lookup failed: ${error.message}`);
      if (error.code === 'AVALANCHE_UNKNOWN_REGION') {
        return {
          ok: false,
          error: 'The saved avalanche forecast region is no longer available. Open settings and choose another region.'
        };
      }
      if (error.code === 'AVALANCHE_NO_REGION') {
        return {
          ok: false,
          error: 'No Avalanche Canada forecast region was found near this location. Open settings and choose a region, or update the coordinates.'
        };
      }
      return {
        ok: false,
        error: 'Could not reach Avalanche Canada. Check your internet connection and try again.'
      };
    }
  });

  ipcMain.handle('avalanche:regions', async (event) => {
    if (!isFromThisWindow(event)) {
      return { ok: false, error: 'This request did not come from the widget.' };
    }
    try {
      return { ok: true, regions: await avalanche.getAvalancheRegions() };
    } catch (error) {
      console.warn(`Avalanche region list failed: ${error.message}`);
      return {
        ok: false,
        error: 'Could not load the list of avalanche regions. Check your internet connection.'
      };
    }
  });

  ipcMain.handle('app:open-external', (event, rawUrl) => {
    if (!isFromThisWindow(event)) {
      return { ok: false, error: 'This request did not come from the widget.' };
    }
    if (!openExternalSafely(rawUrl)) {
      return { ok: false, error: 'That link is not supported.' };
    }
    return { ok: true };
  });

  ipcMain.on('window:set-height', (event, height) => {
    if (!isFromThisWindow(event)) return;
    setWindowHeight(height);
  });

  ipcMain.on('window:close', (event) => {
    if (!isFromThisWindow(event)) return;
    if (moveSaveTimer) {
      clearTimeout(moveSaveTimer);
      moveSaveTimer = null;
    }
    persistWindowPosition();
    mainWindow.close();
  });
}

function createWindow() {
  const primaryWorkArea = screen.getPrimaryDisplay().workArea;
  const initialHeight = Math.min(
    INITIAL_WINDOW_HEIGHT,
    Math.max(MIN_WINDOW_HEIGHT, primaryWorkArea.height - EDGE_MARGIN)
  );
  const initialPosition = getInitialPosition(primaryWorkArea, initialHeight);

  const iconPath = path.join(APP_DIR, 'assets', 'icon.png');
  const windowOptions = {
    x: initialPosition.x,
    y: initialPosition.y,
    width: WINDOW_WIDTH,
    height: initialHeight,
    useContentSize: true,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    show: false,
    resizable: true,
    minimizable: true,
    maximizable: false,
    fullscreenable: false,
    hasShadow: true,
    title: 'Mountain Weather Widget',
    alwaysOnTop: pinCapabilityKnown ? pinSupported && Boolean(config.alwaysOnTop) : true,
    webPreferences: {
      preload: path.join(APP_DIR, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
      webSecurity: true
    }
  };
  if (fs.existsSync(iconPath)) windowOptions.icon = iconPath;

  mainWindow = new BrowserWindow(windowOptions);
  mainWindow.setMenuBarVisibility(false);
  mainWindow.setAlwaysOnTop(windowOptions.alwaysOnTop);
  mainWindow.setMinimumSize(WINDOW_WIDTH, MIN_WINDOW_HEIGHT);
  mainWindow.setMaximumSize(WINDOW_WIDTH, MAX_WINDOW_HEIGHT);
  if (process.platform !== 'linux') {
    // Keep the fixed-width widget from being manually resized; automatic content
    // sizing uses setContentBounds and does not emit will-resize.
    mainWindow.on('will-resize', (event) => {
      event.preventDefault();
    });
  }

  const widgetSession = mainWindow.webContents.session;
  widgetSession.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(false);
  });
  widgetSession.setPermissionCheckHandler(() => false);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafely(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const currentUrl = mainWindow.webContents.getURL();
    if (url === currentUrl || url === RENDERER_URL) return;
    event.preventDefault();
    openExternalSafely(url);
  });

  mainWindow.webContents.on('context-menu', (event, params) => {
    const template = [];
    if (params.isEditable) {
      const editFlags = params.editFlags || {};
      template.push(
        { role: 'undo', enabled: Boolean(editFlags.canUndo) },
        { role: 'redo', enabled: Boolean(editFlags.canRedo) },
        { type: 'separator' },
        { role: 'cut', enabled: Boolean(editFlags.canCut) },
        { role: 'copy', enabled: Boolean(editFlags.canCopy) },
        { role: 'paste', enabled: Boolean(editFlags.canPaste) },
        { type: 'separator' },
        { role: 'selectAll', enabled: Boolean(editFlags.canSelectAll) }
      );
    } else if (params.selectionText && params.selectionText.trim()) {
      template.push({ role: 'copy' });
    }

    if (template.length === 0) return;
    Menu.buildFromTemplate(template).popup({ window: mainWindow });
  });

  mainWindow.on('move', schedulePositionSave);
  mainWindow.on('close', () => {
    if (moveSaveTimer) {
      clearTimeout(moveSaveTimer);
      moveSaveTimer = null;
    }
    persistWindowPosition();
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadFile(RENDERER_FILE).catch((error) => {
    console.error(`Could not load the widget page: ${error.message}`);
  });

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.showInactive();
    detectPinSupport();
  });
}

async function start() {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.mountainweather.widget');
  }
  configureApplicationMenu();
  configPath = path.join(app.getPath('userData'), 'config.json');
  config = readConfig(configPath);
  setThemeSource(config.theme);

  // A fresh install writes defaults once, making the configuration easy to find.
  if (!fs.existsSync(configPath)) {
    saveConfigSafely();
  }

  registerIpcHandlers();
  createWindow();
}

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      createWindow();
      return;
    }
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(start).catch((error) => {
    console.error(`The widget could not start: ${error.message}`);
    app.quit();
  });

  app.on('activate', () => {
    if (!mainWindow || mainWindow.isDestroyed()) createWindow();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', () => {
    if (moveSaveTimer) {
      clearTimeout(moveSaveTimer);
      moveSaveTimer = null;
    }
    persistWindowPosition();
  });
}
