import { type ChangeEvent, type CSSProperties, type DragEvent, useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  Check,
  ChevronDown,
  Clock3,
  FileAudio2,
  FileText,
  Headphones,
  LoaderCircle,
  Music2,
  Play,
  Plus,
  RotateCcw,
  Upload,
  Volume2,
  X,
} from 'lucide-react'
import { loadPdfBook, type AudiobookChapter } from './lib/pdf'
import './App.css'

const voices = [
  { label: 'Español latinoamericano', voice: 'es-MX-DaliaNeural', short: 'ES' },
  { label: 'English (US)', voice: 'en-US-AriaNeural', short: 'EN' },
  { label: 'Português (Brasil)', voice: 'pt-BR-FranciscaNeural', short: 'PT' },
  { label: 'Italiano', voice: 'it-IT-ElsaNeural', short: 'IT' },
  { label: 'Deutsch', voice: 'de-DE-KatjaNeural', short: 'DE' },
  { label: 'Français', voice: 'fr-FR-DeniseNeural', short: 'FR' },
]

const formatNumber = (value: number) => new Intl.NumberFormat('es').format(value)
const formatFileSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`

const AUDIO_STORAGE_KEY = 'vozlibro:last-audiobook'

type SavedAudio = {
  path: string
  title: string
  position: number
}

const isSavedAudio = (value: unknown): value is SavedAudio =>
  typeof value === 'object' &&
  value !== null &&
  'path' in value &&
  typeof value.path === 'string' &&
  'title' in value &&
  typeof value.title === 'string' &&
  'position' in value &&
  typeof value.position === 'number' &&
  Number.isFinite(value.position) &&
  value.position >= 0

const restoreSavedAudio = (): { audio: SavedAudio | null; error: string } => {
  try {
    const storedAudio = window.localStorage.getItem(AUDIO_STORAGE_KEY)
    if (!storedAudio) return { audio: null, error: '' }
    const parsed: unknown = JSON.parse(storedAudio)
    if (!isSavedAudio(parsed)) throw new Error('Los datos guardados del audiolibro no son válidos.')
    return { audio: parsed, error: '' }
  } catch (caught) {
    return {
      audio: null,
      error: caught instanceof Error ? `No se pudo restaurar el audiolibro: ${caught.message}` : 'No se pudo restaurar el audiolibro.',
    }
  }
}

function App() {
  const fileInput = useRef<HTMLInputElement>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  const lastProgressSave = useRef(0)
  const [restoredAudio] = useState(restoreSavedAudio)
  const [bookName, setBookName] = useState('')
  const [fileSize, setFileSize] = useState(0)
  const [chapters, setChapters] = useState<AudiobookChapter[]>([])
  const [bookPages, setBookPages] = useState<string[]>([])
  const [bookWordCount, setBookWordCount] = useState(0)
  const [selectedChapter, setSelectedChapter] = useState('all')
  const [voice, setVoice] = useState(voices[0])
  const [rate, setRate] = useState(0)
  const [loadingPdf, setLoadingPdf] = useState(false)
  const [converting, setConverting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('')
  const [error, setError] = useState(restoredAudio.error)
  const [savedPath, setSavedPath] = useState('')
  const [savedAudio, setSavedAudio] = useState<SavedAudio | null>(restoredAudio.audio)
  const [audioResource, setAudioResource] = useState<{ path: string; source: string } | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const totalWords = bookWordCount
  const selected = chapters.find((chapter) => chapter.id === selectedChapter)
  const selectedWords = selected?.words ?? totalWords
  const estimatedMinutes = Math.max(1, Math.round(selectedWords / 150))

  const savedAudioPath = savedAudio?.path
  useEffect(() => {
    if (!savedAudioPath) return
    let active = true
    void window.audiobook.getAudioUrl(savedAudioPath)
      .then((source) => {
        if (active) setAudioResource({ path: savedAudioPath, source })
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : 'No se pudo abrir el audiolibro guardado.')
      })
    return () => { active = false }
  }, [savedAudioPath])

  const audioSource = audioResource && audioResource.path === savedAudioPath ? audioResource.source : ''
  const savePlaybackPosition = (position: number) => {
    if (!savedAudio) return
    const updatedAudio = { ...savedAudio, position }
    try {
      window.localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(updatedAudio))
      setSavedAudio(updatedAudio)
    } catch (caught) {
      setError(caught instanceof Error ? `No se pudo guardar el avance: ${caught.message}` : 'No se pudo guardar el avance.')
    }
  }

  const onAudioTimeUpdate = () => {
    const audio = audioRef.current
    const now = Date.now()
    if (!audio || now - lastProgressSave.current < 1000) return
    lastProgressSave.current = now
    savePlaybackPosition(audio.currentTime)
  }

  const handleFile = async (file?: File) => {
    if (!file) return
    setError('')
    setSavedPath('')
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Elige un archivo PDF para continuar.')
      return
    }

    setLoadingPdf(true)
    setStatus('Abriendo PDF…')
    try {
      const book = await loadPdfBook(file, (page, total) => {
        setStatus(`Leyendo página ${formatNumber(page)} de ${formatNumber(total)}…`)
      })
      if (!book.wordCount) {
        throw new Error(
          'No se encontró texto seleccionable. Si el PDF es un escaneo, primero necesitas aplicar OCR con otra herramienta.',
        )
      }
      setBookName(file.name)
      setFileSize(file.size)
      setBookPages(book.pages)
      setBookWordCount(book.wordCount)
      setChapters(book.chapters)
      setSelectedChapter('all')
      setStatus('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo leer este PDF.')
      setStatus('')
    } finally {
      setLoadingPdf(false)
    }
  }

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    void handleFile(event.target.files?.[0])
    event.target.value = ''
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
    void handleFile(event.dataTransfer.files[0])
  }

  const onProgress = (event: { percent: number; message: string }) => {
    setProgress(event.percent)
    setStatus(event.message)
  }

  const convert = async () => {
    setError('')
    setSavedPath('')
    const text = selected
      ? bookPages.slice(selected.pageStart, selected.pageEnd).join('\n\n')
      : bookPages.join('\n\n')
    if (!text.trim()) {
      setError('El PDF no contiene texto para convertir.')
      return
    }

    setConverting(true)
    setProgress(0)
    setStatus('Preparando el audio…')
    const removeProgressListener = window.audiobook.onProgress(onProgress)
    try {
      const result = await window.audiobook.createMp3({
        text,
        voice: voice.voice,
        rate: `${rate >= 0 ? '+' : ''}${rate}%`,
        suggestedName: `${bookName.replace(/\.pdf$/i, '')}${selected ? ` - ${selected.title}` : ''}`,
      })
      if (result.canceled) {
        setStatus('')
      } else {
        if (!result.path) throw new Error('No se recibió la ruta del audiolibro creado.')
        setProgress(100)
        setStatus('Tu audiolibro está listo.')
        setSavedPath(result.path)
        const title = `${bookName.replace(/\.pdf$/i, '')}${selected ? ` - ${selected.title}` : ''}`
        const audio = { path: result.path, title, position: 0 }
        try {
          window.localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(audio))
          setSavedAudio(audio)
        } catch (caught) {
          setError(caught instanceof Error ? `El audio se creó, pero no se pudo guardar su avance: ${caught.message}` : 'El audio se creó, pero no se pudo guardar su avance.')
        }
      }
    } catch (caught) {
      setStatus('')
      setError(caught instanceof Error ? caught.message : 'Falló la generación del MP3.')
    } finally {
      removeProgressListener()
      setConverting(false)
    }
  }

  const reset = () => {
    setBookName('')
    setFileSize(0)
    setChapters([])
    setBookPages([])
    setBookWordCount(0)
    setSelectedChapter('all')
    setStatus('')
    setError('')
    setSavedPath('')
    setProgress(0)
  }

  const chapterOptions = [
    { id: 'all', title: 'Libro completo', words: totalWords },
    ...chapters.map(({ id, title, words }) => ({ id, title, words })),
  ]

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="VozLibro, inicio">
          <span className="brand-mark"><Headphones size={20} strokeWidth={2.2} /></span>
          <span>voz<span className="brand-accent">libro</span></span>
        </a>
        <div className="topbar-right">
          <span className="privacy-chip"><span className="privacy-dot" /> PDF procesado en tu equipo</span>
          {chapters.length > 0 && (
            <button className="icon-button reset-button" onClick={reset} disabled={converting} title="Empezar otro libro">
              <RotateCcw size={16} /><span>Nuevo libro</span>
            </button>
          )}
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> TU BIBLIOTECA, EN VOZ ALTA</div>
          <h1>Los libros también<br />se <span>escuchan.</span></h1>
          <p>Convierte tus PDF en audiolibros y escucha cada página a tu ritmo.</p>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="art-glow" />
          <div className="art-disc"><div className="disc-center"><BookOpen size={29} /></div></div>
          <div className="sound-wave wave-one"><i /><i /><i /><i /><i /><i /><i /></div>
          <div className="sound-wave wave-two"><i /><i /><i /><i /><i /><i /><i /></div>
          <div className="art-spark spark-one">✳</div>
          <div className="art-spark spark-two">✦</div>
        </div>
      </section>

      <section className="workspace">
        <div className="workspace-heading">
          <div>
            <div className="step-label"><span>01</span> EMPIEZA AQUÍ</div>
            <h2>Tu próximo audiolibro</h2>
          </div>
          {chapters.length > 0 && <span className="book-ready"><Check size={14} /> PDF listo</span>}
        </div>

        {chapters.length === 0 ? (
          <div
            className={`upload-zone ${isDragging ? 'dragging' : ''} ${loadingPdf ? 'is-loading' : ''}`}
            onDragOver={(event) => { event.preventDefault(); setIsDragging(true) }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={onDrop}
          >
            <input ref={fileInput} className="visually-hidden" type="file" accept=".pdf,application/pdf" onChange={onFileChange} />
            <div className="upload-icon">{loadingPdf ? <LoaderCircle className="spin" size={23} /> : <Upload size={23} />}</div>
            <div className="upload-copy">
              <strong>{loadingPdf ? 'Leyendo tu libro…' : 'Arrastra tu PDF hasta aquí'}</strong>
              <span>{loadingPdf ? status : 'o selecciónalo desde tu equipo · libros largos admitidos'}</span>
            </div>
            <button className="button button-outline" onClick={() => fileInput.current?.click()} disabled={loadingPdf}>
              <Plus size={16} /> Elegir PDF
            </button>
          </div>
        ) : (
          <div className="book-card">
            <div className="book-file-icon"><FileText size={22} /></div>
            <div className="book-file-info">
              <strong title={bookName}>{bookName}</strong>
              <span>{formatFileSize(fileSize)} <i /> {formatNumber(chapters.length > 1 ? chapters.length : 1)} {chapters.length > 1 ? 'capítulos detectados' : 'sección de lectura'}</span>
            </div>
            <span className="word-count"><BookOpen size={15} /> {formatNumber(totalWords)} palabras</span>
          </div>
        )}

        {error && <div className="error-banner" role="alert"><X size={16} /> {error}</div>}

        {chapters.length > 0 && (
          <>
            <div className="step-label settings-step"><span>02</span> PERSONALIZA TU AUDIO</div>
            <div className="settings-grid">
              <label className="setting-card">
                <span className="setting-title"><Volume2 size={16} /> Idioma de narración</span>
                <span className="select-wrap">
                  <select value={voice.voice} onChange={(event) => setVoice(voices.find((item) => item.voice === event.target.value) ?? voices[0])} disabled={converting}>
                    {voices.map((item) => <option key={item.voice} value={item.voice}>{item.label}</option>)}
                  </select>
                  <ChevronDown size={16} />
                </span>
                <span className="setting-hint">La voz narra el texto original; no traduce el contenido</span>
              </label>

              <div className="setting-card speed-card">
                <div className="setting-title"><Clock3 size={16} /> Velocidad de lectura</div>
                <div className="speed-control">
                  <span className="speed-caption">Lento</span>
                  <input aria-label="Velocidad de lectura" type="range" min="-50" max="50" step="5" value={rate} onChange={(event) => setRate(Number(event.target.value))} disabled={converting} style={{ '--range-progress': `${rate + 50}%` } as CSSProperties} />
                  <span className="speed-caption">Rápido</span>
                </div>
                <span className="speed-value">{rate === 0 ? 'Normal' : `${rate > 0 ? '+' : ''}${rate}%`}</span>
              </div>
            </div>

            <div className="step-label chapter-step"><span>03</span> ELIGE QUÉ ESCUCHAR</div>
            <label className="chapter-picker">
              <span className="chapter-icon"><Music2 size={17} /></span>
              <span className="chapter-picker-copy">
                <strong>Contenido</strong>
                <span>{formatNumber(selectedWords)} palabras · aprox. {estimatedMinutes} min</span>
              </span>
              <select value={selectedChapter} onChange={(event) => setSelectedChapter(event.target.value)} disabled={converting}>
                {chapterOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.title}{option.id !== 'all' ? ` · ${formatNumber(option.words)} palabras` : ''}
                  </option>
                ))}
              </select>
              <ChevronDown className="chapter-chevron" size={17} />
            </label>
          </>
        )}

        <div className="action-row">
          {chapters.length > 0 ? (
            <button className="button button-primary" onClick={() => void convert()} disabled={converting || loadingPdf}>
              {converting ? <><LoaderCircle className="spin" size={17} /> Generando MP3…</> : <><FileAudio2 size={17} /> Crear audiolibro MP3</>}
            </button>
          ) : (
            <button className="button button-primary" onClick={() => fileInput.current?.click()} disabled={loadingPdf}>
              {loadingPdf ? <><LoaderCircle className="spin" size={17} /> Procesando PDF…</> : <><Upload size={17} /> Subir un PDF</>}
            </button>
          )}
          {chapters.length > 0 && <span className="action-note"><Check size={14} /> MP3 listo para guardar en tu equipo</span>}
        </div>

        {(converting || status) && (
          <div className="progress-card" aria-live="polite">
            <div className="progress-copy"><span>{status}</span><strong>{progress}%</strong></div>
            <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>
          </div>
        )}

        {savedPath && (
          <div className="success-card">
            <div className="success-icon"><Check size={18} /></div>
            <div className="success-copy"><strong>¡Audiolibro creado!</strong><span>{savedPath}</span></div>
            <button className="button button-small" onClick={() => void window.audiobook.revealFile(savedPath)}><Play size={14} /> Ver archivo</button>
          </div>
        )}

        {savedAudio && (
          <section className="audio-player-card" aria-label="Reproductor de audiolibro">
            <div className="audio-player-heading">
              <span className="audio-player-icon"><Headphones size={18} /></span>
              <div className="audio-player-copy">
                <strong>Reproductor</strong>
                <span title={savedAudio.title}>{savedAudio.title}</span>
              </div>
              <span className="audio-resume-note">Avance guardado automáticamente</span>
            </div>
            {audioSource
              ? <audio
                  ref={audioRef}
                  controls
                  preload="metadata"
                  src={audioSource}
                  onLoadedMetadata={(event) => {
                    const audio = event.currentTarget
                    if (savedAudio.position > 0 && savedAudio.position < audio.duration) {
                      audio.currentTime = savedAudio.position
                    } else if (savedAudio.position > 0) {
                      audio.currentTime = 0
                      savePlaybackPosition(0)
                    }
                  }}
                  onTimeUpdate={onAudioTimeUpdate}
                  onPause={(event) => {
                    const audio = event.currentTarget
                    savePlaybackPosition(audio.duration > 0 && audio.currentTime >= audio.duration ? 0 : audio.currentTime)
                  }}
                  onEnded={() => savePlaybackPosition(0)}
                  onError={() => setError('No se pudo reproducir este archivo MP3. Comprueba que todavía exista en tu equipo.')}
                />
              : <span className="audio-loading">Abriendo el audiolibro…</span>}
          </section>
        )}

        <div className="privacy-note">
          <span className="privacy-lock">⌑</span>
          El PDF se procesa en tu equipo. Solo el texto se envía al servicio de voz para generar el audio; necesitas conexión a internet.
        </div>
      </section>

      <footer className="footer">
        <span><Headphones size={14} /> Hecho para escuchar sin prisa</span>
        <span>Español latino · English · Português · Italiano · Deutsch · Français</span>
      </footer>
    </main>
  )
}

export default App
