const { app, BrowserWindow, dialog, ipcMain, net, protocol, shell } = require('electron')
const { createWriteStream } = require('node:fs')
const fs = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { once } = require('node:events')
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts')
const { splitSpeechText } = require('./speech-text.cjs')

protocol.registerSchemesAsPrivileged([
  { scheme: 'audiobook', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
])

let mainWindow

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 900,
    minWidth: 760,
    minHeight: 700,
    backgroundColor: '#f7f6f2',
    title: 'VozLibro',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  if (app.isPackaged) {
    mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'))
  } else {
    mainWindow.loadURL('http://127.0.0.1:5173')
  }
}

function safeFileName(name) {
  return Array.from(name || 'audiolibro', (character) => {
    const code = character.codePointAt(0)
    return /[<>:"/\\|?*]/.test(character) || code < 32 ? '-' : character
  }).join('')
    .replace(/[. ]+$/g, '')
    .slice(0, 120) || 'audiolibro'
}

function escapeXmlText(text) {
  return Array.from(text)
    .filter((character) => {
      const code = character.codePointAt(0)
      return code === 9 || code === 10 || code === 13 ||
        (code >= 32 && code <= 0xd7ff) ||
        (code >= 0xe000 && code <= 0xfffd) ||
        (code >= 0x10000 && code <= 0x10ffff)
    })
    .join('')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

async function validateAudioPath(filePath) {
  if (typeof filePath !== 'string' || !path.isAbsolute(filePath) || path.extname(filePath).toLowerCase() !== '.mp3') {
    throw new Error('La ruta del audiolibro no es válida.')
  }
  const file = await fs.stat(filePath)
  if (!file.isFile()) throw new Error('No se encontró el archivo de audio.')
  return filePath
}

ipcMain.handle('audiobook:create-mp3', async (event, options) => {
  if (!options || typeof options.text !== 'string' || !options.text.trim()) {
    throw new Error('No hay texto para convertir.')
  }
  if (typeof options.voice !== 'string' || typeof options.rate !== 'string') {
    throw new Error('La configuración de voz no es válida.')
  }

  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Guardar audiolibro MP3',
    defaultPath: path.join(app.getPath('music'), `${safeFileName(options.suggestedName)}.mp3`),
    buttonLabel: 'Guardar audiolibro',
    filters: [{ name: 'Audio MP3', extensions: ['mp3'] }],
  })
  if (canceled || !filePath) return { canceled: true }
  const outputPath = filePath.toLowerCase().endsWith('.mp3') ? filePath : `${filePath}.mp3`
  const partialPath = `${outputPath}.${Date.now()}.partial`
  const chunks = splitSpeechText(options.text)
  const sender = event.sender
  const sendProgress = (current, message) => {
    if (!sender.isDestroyed()) {
      sender.send('audiobook:progress', {
        percent: Math.min(99, Math.round((current / chunks.length) * 100)),
        message,
      })
    }
  }

  const tts = new MsEdgeTTS({ connectionTimeoutMs: 20000, synthesisTimeoutMs: 120000 })
  const output = createWriteStream(partialPath, { flags: 'wx' })
  let outputError
  output.on('error', (error) => { outputError = error })
  try {
    await tts.setMetadata(options.voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3)
    if (outputError) throw outputError
    for (let index = 0; index < chunks.length; index += 1) {
      sendProgress(index, `Generando fragmento ${index + 1} de ${chunks.length}…`)
      const { audioStream } = tts.toStream(escapeXmlText(chunks[index]), { rate: options.rate })
      for await (const audioChunk of audioStream) {
        await new Promise((resolve, reject) => {
          output.write(audioChunk, (error) => error ? reject(error) : resolve())
        })
        if (outputError) throw outputError
      }
    }
    output.end()
    await once(output, 'finish')
    await fs.rm(outputPath, { force: true })
    await fs.rename(partialPath, outputPath)
    sendProgress(chunks.length, 'Finalizando archivo MP3…')
    return { canceled: false, path: outputPath }
  } catch (error) {
    output.destroy()
    if (!output.closed) await once(output, 'close')
    await fs.rm(partialPath, { force: true })
    throw new Error(`No se pudo generar el audio. Comprueba tu conexión e inténtalo otra vez. ${error.message}`)
  } finally {
    tts.close()
  }
})

ipcMain.handle('audiobook:reveal-file', async (_event, filePath) => {
  if (typeof filePath !== 'string' || !path.isAbsolute(filePath)) {
    throw new Error('La ruta del archivo no es válida.')
  }
  const error = await shell.openPath(path.dirname(filePath))
  if (error) throw new Error(`No se pudo abrir la carpeta: ${error}`)
})

ipcMain.handle('audiobook:get-audio-url', async (_event, filePath) => {
  await validateAudioPath(filePath)
  return `audiobook://audio?path=${encodeURIComponent(filePath)}`
})

app.whenReady().then(() => {
  protocol.handle('audiobook', async (request) => {
    const filePath = new URL(request.url).searchParams.get('path')
    await validateAudioPath(filePath)
    return net.fetch(pathToFileURL(filePath).href)
  })
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
