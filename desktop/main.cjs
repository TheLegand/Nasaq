const { app, BrowserWindow, ipcMain, Menu, nativeImage, Notification, shell, Tray } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const dist = path.join(__dirname, '..', 'dist')
const entry = path.join(dist, 'index.html')
const entryUrl = pathToFileURL(entry).href
const preview = require('../package.json').nasaqPreview === true
const desktopId = 'com.nasaq.desktop'
const supportsStartup = process.platform === 'win32' && app.isPackaged && !preview
const profile = app.commandLine.getSwitchValue('user-data-dir') ||
  (!app.isPackaged && process.env.NOTE_PROJECT_PROFILE) ||
  (preview && path.join(app.getPath('appData'), 'Nasaq Preview'))
if (profile) {
  const dir = path.resolve(profile)
  fs.mkdirSync(dir, { recursive: true })
  app.setPath('userData', dir)
  app.setPath('sessionData', dir)
}

let win
let icon
let tray
let quitting = false
const nativeLabels = {
  ar: {
    tooltip: preview ? 'نَسَق · نسخة تجريبية' : 'نَسَق — Nasaq',
    open: 'فتح نَسَق', quit: 'خروج', alarm: 'منبّه', alarmTitle: 'منبّه نَسَق',
  },
  en: {
    tooltip: preview ? 'Nasaq Preview' : 'Nasaq',
    open: 'Open Nasaq', quit: 'Quit', alarm: 'Alarm', alarmTitle: 'Nasaq alarm',
  },
}
let labels = nativeLabels.ar

function show() {
  if (!win || win.isDestroyed()) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function refreshTrayLabels() {
  if (!tray) return
  tray.setToolTip(labels.tooltip)
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: labels.open, click: show },
    { type: 'separator' },
    { label: labels.quit, click: () => app.quit() },
  ]))
}

function setTray(enabled) {
  if (enabled === Boolean(tray)) return
  if (!enabled) {
    tray.destroy()
    tray = null
    if (!win.isVisible()) show()
    return
  }
  tray = new Tray(icon)
  refreshTrayLabels()
  tray.on('click', show)
  tray.on('balloon-click', show)
}

function trusted(event) {
  return win && !win.isDestroyed() && event.sender === win.webContents &&
    event.senderFrame === win.webContents.mainFrame && event.senderFrame.url.split('#')[0] === entryUrl
}

function connectDesktop() {
  if (supportsStartup) {
    ipcMain.handle('nasaq:startup', (event, enabled) => {
      if (!trusted(event)) throw Error('Unauthorized')
      if (enabled !== undefined) {
        if (typeof enabled !== 'boolean') throw Error('Invalid startup preference')
        app.setLoginItemSettings({name: desktopId, openAtLogin: enabled})
      }
      // Only our entry counts. Windows can disable it in Task Manager without removing it.
      return app.getLoginItemSettings().launchItems.some(item =>
        item.scope === 'user' && item.name === desktopId && item.enabled)
    })
  }
  ipcMain.on('nasaq:language', (event, language) => {
    if (!trusted(event) || (language !== 'ar' && language !== 'en')) return
    if (labels === nativeLabels[language]) return
    labels = nativeLabels[language]
    refreshTrayLabels()
  })
  ipcMain.on('nasaq:tray', (event, enabled) => {
    if (trusted(event) && typeof enabled === 'boolean') setTray(enabled)
  })
  ipcMain.on('nasaq:quit', event => {
    if (trusted(event)) app.quit()
  })
  ipcMain.on('nasaq:ring', (event, title) => {
    if (!trusted(event) || typeof title !== 'string') return
    show()
    if (!win.isFocused()) win.flashFrame(true)
    const body = title.slice(0, 100) || labels.alarm
    if (tray) {
      tray.displayBalloon({ title: labels.alarmTitle, content: body, icon, noSound: true })
    } else if (Notification.isSupported()) {
      const notification = new Notification({ title: labels.alarmTitle, body, icon, silent: true })
      notification.on('click', show)
      notification.show()
    }
  })
}

function handleLink({ url }) {
  const link = URL.parse(url)
  if (link && ['https:', 'http:'].includes(link.protocol) && !link.username && !link.password) {
    shell.openExternal(link.href).catch(error => console.error('Cannot open link:', error.message))
  }
  return { action: 'deny' }
}

async function start() {
  app.setAppUserModelId(preview ? 'com.nasaq.preview' : desktopId)
  Menu.setApplicationMenu(null)
  icon = nativeImage.createFromPath(path.join(dist, 'Nasaq.ico'))
  if (icon.isEmpty()) icon = await app.getFileIcon(process.execPath)
  win = new BrowserWindow({
    title: 'نَسَق — Nasaq',
    width: 1480, height: 930, minWidth: 800, minHeight: 570,
    icon, backgroundColor: '#f8f9fc', show: false,
    webPreferences: {
      additionalArguments: preview ? ['--nasaq-preview'] : supportsStartup ? ['--nasaq-startup-control'] : [],
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      navigateOnDragDrop: false,
      // Scheduled alarms run in this local window even while hidden in the tray.
      autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false,
    },
  })
  const contents = win.webContents
  contents.setWindowOpenHandler(handleLink)
  contents.on('will-frame-navigate', event => {
    if (!event.isMainFrame || event.url !== entryUrl) event.preventDefault()
  })
  const permits = permission => permission === 'clipboard-sanitized-write' || permission === 'fullscreen'
  contents.session.setPermissionCheckHandler((_wc, permission) => permits(permission))
  contents.session.setPermissionRequestHandler((_wc, permission, answer) => answer(permits(permission)))
  win.on('focus', () => win.flashFrame(false))
  win.on('close', event => {
    if (!quitting && tray) {
      event.preventDefault()
      win.hide()
    }
  })
  win.once('ready-to-show', show)
  setTray(true)
  connectDesktop()
  if (!preview) require('./updates.cjs').connectUpdates(win,trusted)
  await win.loadFile(entry)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', show)
  app.on('activate', show)
  app.on('before-quit', () => { quitting = true })
  app.on('window-all-closed', () => app.quit())
  app.whenReady().then(start).catch(error => {
    console.error('Nasaq failed to start:', error)
    app.quit()
  })
}
