const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('audiobook', {
  createMp3: (options) => ipcRenderer.invoke('audiobook:create-mp3', options),
  revealFile: (filePath) => ipcRenderer.invoke('audiobook:reveal-file', filePath),
  getAudioUrl: (filePath) => ipcRenderer.invoke('audiobook:get-audio-url', filePath),
  onProgress: (callback) => {
    const listener = (_event, progress) => callback(progress)
    ipcRenderer.on('audiobook:progress', listener)
    return () => ipcRenderer.removeListener('audiobook:progress', listener)
  },
})
