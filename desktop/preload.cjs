const { contextBridge, ipcRenderer } = require('electron')

const preview = process.argv.includes('--nasaq-preview')
contextBridge.exposeInMainWorld('nasaq', {
  preview,
  startup: !preview && process.argv.includes('--nasaq-startup-control') ? {
    get: () => ipcRenderer.invoke('nasaq:startup'),
    set: enabled => ipcRenderer.invoke('nasaq:startup', enabled),
  } : undefined,
  setLanguage: language => {
    if (language === 'ar' || language === 'en') ipcRenderer.send('nasaq:language', language)
  },
  ring: title => ipcRenderer.send('nasaq:ring', title),
  tray: enabled => ipcRenderer.send('nasaq:tray', enabled),
  quit: () => ipcRenderer.send('nasaq:quit'),
  updates: preview ? undefined : {
    action: action => ipcRenderer.invoke('updates:action', action),
    listen: callback => {
      const listener=(_event,state)=>callback(state)
      ipcRenderer.on('updates:state',listener)
      return ()=>ipcRenderer.removeListener('updates:state',listener)
    },
  },
})
