import { type ChangeEvent, type CSSProperties, type DragEvent, useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  Check,
  ChevronDown,
  Clock3,
  FileText,
  Headphones,
  LoaderCircle,
  Music2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  StopCircle,
  Upload,
  Volume2,
  X,
} from 'lucide-react'
import { loadPdfBook, type AudiobookChapter } from './lib/pdf'
import { clearMobileReading, saveMobileReading, type SavedMobileReading } from './lib/mobile-reading'
import { splitSpeechIntoChunks } from './lib/speech-chunks'
import './App.css'
import './MobileApp.css'

type DeviceVoice = {
  label: string
  voiceURI: string
}

const formatNumber = (value: number) => new Intl.NumberFormat('es').format(value)
const formatFileSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`

function MobileApp({
  initialReading,
  initialRestoreError = '',
}: {
  initialReading: SavedMobileReading | null
  initialRestoreError?: string
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const speechSession = useRef(0)
  const lastProgressSave = useRef(0)
  const savedPosition = useRef(initialReading?.position ?? 0)
  const [bookName, setBookName] = useState(initialReading?.bookName ?? '')
  const [fileSize, setFileSize] = useState(initialReading?.fileSize ?? 0)
  const [chapters, setChapters] = useState<AudiobookChapter[]>(initialReading?.chapters ?? [])
  const [bookPages, setBookPages] = useState<string[]>(initialReading?.pages ?? [])
  const [wordCount, setWordCount] = useState(initialReading?.wordCount ?? 0)
  const [selectedChapter, setSelectedChapter] = useState(initialReading?.selectedChapter ?? 'all')
  const [deviceVoices, setDeviceVoices] = useState<SpeechSynthesisVoice[]>(() =>
    'speechSynthesis' in window ? window.speechSynthesis.getVoices() : [],
  )
  const [selectedVoice, setSelectedVoice] = useState('')
  const [rate, setRate] = useState(0)
  const [position, setPosition] = useState(initialReading?.position ?? 0)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [loadingPdf, setLoadingPdf] = useState(false)
  const [status, setStatus] = useState(initialReading ? 'Se restauró el último libro y su avance.' : '')
  const [error, setError] = useState(initialRestoreError)
  const [isDragging, setIsDragging] = useState(false)

  const selected = chapters.find((chapter) => chapter.id === selectedChapter)
  const text = selected
    ? bookPages.slice(selected.pageStart, selected.pageEnd).join('\n\n')
    : bookPages.join('\n\n')
  const selectedWords = selected?.words ?? wordCount
  const estimatedMinutes = Math.max(1, Math.round(selectedWords / 150))
  const progressPercent = text.length ? Math.min(100, Math.round((position / text.length) * 100)) : 0
  const voiceOptions: DeviceVoice[] = deviceVoices.map((voice) => ({
    label: `${voice.name} (${voice.lang})`,
    voiceURI: voice.voiceURI,
  }))

  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const updateVoices = () => setDeviceVoices(window.speechSynthesis.getVoices())
    window.speechSynthesis.addEventListener('voiceschanged', updateVoices)
    const timer = window.setTimeout(updateVoices, 1000)
    return () => {
      window.clearTimeout(timer)
      window.speechSynthesis.removeEventListener('voiceschanged', updateVoices)
    }
  }, [])

  useEffect(() => () => {
    speechSession.current += 1
    window.speechSynthesis?.cancel()
  }, [])

  const defaultVoice = deviceVoices.find((voice) => voice.lang.toLowerCase().startsWith('es')) ?? deviceVoices[0]
  const activeVoice = selectedVoice || defaultVoice?.voiceURI || ''
  const speechSupported = 'speechSynthesis' in window

  const updatePosition = (nextPosition: number) => {
    savedPosition.current = nextPosition
    setPosition(nextPosition)
  }

  const makeReading = (
    nextPosition = savedPosition.current,
    nextChapter = selectedChapter,
    nextBook?: Pick<SavedMobileReading, 'bookName' | 'fileSize' | 'pages' | 'chapters' | 'wordCount'>,
  ): SavedMobileReading => ({
    bookName: nextBook?.bookName ?? bookName,
    fileSize: nextBook?.fileSize ?? fileSize,
    pages: nextBook?.pages ?? bookPages,
    chapters: nextBook?.chapters ?? chapters,
    wordCount: nextBook?.wordCount ?? wordCount,
    selectedChapter: nextChapter,
    position: nextPosition,
  })

  const persistReading = (nextPosition = position, nextChapter = selectedChapter) => {
    const reading = makeReading(nextPosition, nextChapter)
    if (!reading.bookName || !reading.pages.length) return
    void saveMobileReading(reading).catch((caught: unknown) => {
      setError(caught instanceof Error ? `No se pudo guardar el avance: ${caught.message}` : 'No se pudo guardar el avance.')
    })
  }

  const stopSpeech = () => {
    speechSession.current += 1
    window.speechSynthesis?.cancel()
    setIsSpeaking(false)
  }

  const handleFile = async (file?: File) => {
    if (!file) return
    setError('')
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Elige un archivo PDF para continuar.')
      return
    }

    stopSpeech()
    setLoadingPdf(true)
    setStatus('Abriendo PDF…')
    try {
      const book = await loadPdfBook(file, (page, total) => {
        setStatus(`Leyendo página ${formatNumber(page)} de ${formatNumber(total)}…`)
      })
      if (!book.wordCount) {
        throw new Error('No se encontró texto seleccionable. Los PDF escaneados necesitan OCR previo.')
      }

      const readingBook = {
        bookName: file.name,
        fileSize: file.size,
        pages: book.pages,
        chapters: book.chapters,
        wordCount: book.wordCount,
      }
      setBookName(readingBook.bookName)
      setFileSize(readingBook.fileSize)
      setBookPages(readingBook.pages)
      setChapters(readingBook.chapters)
      setWordCount(readingBook.wordCount)
      setSelectedChapter('all')
      updatePosition(0)
      setStatus('Libro listo. El texto y el avance se guardan en este dispositivo.')
      try {
        await saveMobileReading({ ...readingBook, selectedChapter: 'all', position: 0 })
      } catch (caught) {
        setError(caught instanceof Error ? `El PDF se abrió, pero no se pudo guardar localmente: ${caught.message}` : 'El PDF se abrió, pero no se pudo guardar localmente.')
      }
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

  const selectChapter = (chapterId: string) => {
    stopSpeech()
    setSelectedChapter(chapterId)
    updatePosition(0)
    persistReading(0, chapterId)
  }

  const startSpeech = () => {
    if (!text.trim()) {
      setError('El PDF no contiene texto para escuchar.')
      return
    }
    if (!speechSupported) {
      setError('La síntesis de voz no está disponible en este navegador.')
      return
    }
    if (window.speechSynthesis.paused && window.speechSynthesis.speaking) {
      window.speechSynthesis.resume()
      setIsSpeaking(true)
      return
    }

    const chunks = splitSpeechIntoChunks(text)
    if (!chunks.length) return
    const startPosition = position >= text.length ? 0 : position
    const firstChunk = chunks.findIndex((chunk) => startPosition < chunk.end)
    if (firstChunk < 0) return

    window.speechSynthesis.cancel()
    const session = speechSession.current + 1
    speechSession.current = session
    setError('')
    setIsSpeaking(true)
    updatePosition(startPosition)
    persistReading(startPosition)

    const speakChunk = (chunkIndex: number, offset: number) => {
      if (speechSession.current !== session) return
      const chunk = chunks[chunkIndex]
      const utteranceText = chunk.text.slice(offset)
      const utterance = new SpeechSynthesisUtterance(utteranceText)
      const browserVoice = deviceVoices.find((voice) => voice.voiceURI === activeVoice)
      if (browserVoice) {
        utterance.voice = browserVoice
        utterance.lang = browserVoice.lang
      }
      utterance.rate = 1 + rate / 100
      utterance.onboundary = (event) => {
        if (speechSession.current !== session) return
        const currentPosition = Math.min(chunk.end, chunk.start + offset + event.charIndex)
        updatePosition(currentPosition)
        const now = Date.now()
        if (now - lastProgressSave.current >= 2500) {
          lastProgressSave.current = now
          persistReading(currentPosition)
        }
      }
      utterance.onend = () => {
        if (speechSession.current !== session) return
        updatePosition(chunk.end)
        persistReading(chunk.end)
        if (chunkIndex + 1 < chunks.length) {
          speakChunk(chunkIndex + 1, 0)
        } else {
          setIsSpeaking(false)
          setStatus('Terminaste este contenido.')
        }
      }
      utterance.onerror = (event) => {
        if (speechSession.current !== session || event.error === 'canceled' || event.error === 'interrupted') return
        setIsSpeaking(false)
        setError(`La voz del dispositivo no pudo continuar: ${event.error}.`)
        persistReading(savedPosition.current)
      }
      window.speechSynthesis.speak(utterance)
    }

    const initialChunk = chunks[firstChunk]
    speakChunk(firstChunk, startPosition - initialChunk.start)
  }

  const toggleSpeech = () => {
    if (!speechSupported) {
      setError('Este navegador no incluye síntesis de voz. Prueba Safari actualizado en iPhone/iPad o Chrome en Android.')
      return
    }
    if (isSpeaking) {
      window.speechSynthesis.pause()
      setIsSpeaking(false)
      persistReading(savedPosition.current)
    } else {
      startSpeech()
    }
  }

  const reset = async () => {
    stopSpeech()
    try {
      await clearMobileReading()
      setBookName('')
      setFileSize(0)
      setChapters([])
      setBookPages([])
      setWordCount(0)
      setSelectedChapter('all')
      updatePosition(0)
      setStatus('')
      setError('')
    } catch (caught) {
      setError(caught instanceof Error ? `No se pudo borrar el libro guardado: ${caught.message}` : 'No se pudo borrar el libro guardado.')
    }
  }

  const chapterOptions = [
    { id: 'all', title: 'Libro completo', words: wordCount },
    ...chapters.map(({ id, title, words }) => ({ id, title, words })),
  ]

  return (
    <main className="app-shell mobile-shell">
      <header className="topbar">
        <a className="brand" href="./" aria-label="VozLibro, inicio">
          <span className="brand-mark"><Headphones size={20} strokeWidth={2.2} /></span>
          <span>voz<span className="brand-accent">libro</span></span>
        </a>
        <div className="topbar-right">
          <span className="privacy-chip"><span className="privacy-dot" /> Voz del dispositivo</span>
          {bookName && (
            <button className="icon-button reset-button" onClick={() => void reset()} disabled={isSpeaking} title="Empezar otro libro">
              <RotateCcw size={16} /><span>Nuevo libro</span>
            </button>
          )}
        </div>
      </header>

      <section className="hero mobile-hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> TU BIBLIOTECA, EN VOZ ALTA</div>
          <h1>Los libros también<br />se <span>escuchan.</span></h1>
          <p>Escucha tus PDF con la voz de tu teléfono y retoma donde quedaste.</p>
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
            <div className="step-label"><span>01</span> TU LIBRO</div>
            <h2>{bookName ? 'Tu audiolibro' : 'Escucha un PDF'}</h2>
          </div>
          {bookName && <span className="book-ready"><Check size={14} /> Listo</span>}
        </div>

        {!bookName ? (
          <div
            className={`upload-zone ${isDragging ? 'dragging' : ''} ${loadingPdf ? 'is-loading' : ''}`}
            onDragOver={(event) => { event.preventDefault(); setIsDragging(true) }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={onDrop}
          >
            <input ref={fileInput} className="visually-hidden" type="file" accept=".pdf,application/pdf" onChange={onFileChange} />
            <div className="upload-icon">{loadingPdf ? <LoaderCircle className="spin" size={23} /> : <Upload size={23} />}</div>
            <div className="upload-copy">
              <strong>{loadingPdf ? 'Leyendo tu libro…' : 'Selecciona un PDF'}</strong>
              <span>{loadingPdf ? status : 'El PDF y el texto permanecen en este dispositivo.'}</span>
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
              <span>{formatFileSize(fileSize)} <i /> {formatNumber(chapters.length > 1 ? chapters.length : 1)} {chapters.length > 1 ? 'capítulos' : 'sección'}</span>
            </div>
            <span className="word-count"><BookOpen size={15} /> {formatNumber(wordCount)} palabras</span>
          </div>
        )}

        {error && <div className="error-banner" role="alert"><X size={16} /> {error}</div>}

        {bookName && (
          <>
            <div className="step-label settings-step"><span>02</span> PERSONALIZA TU LECTURA</div>
            <div className="settings-grid">
              <label className="setting-card">
                <span className="setting-title"><Volume2 size={16} /> Voz del teléfono</span>
                <span className="select-wrap">
                  <select value={activeVoice} onChange={(event) => setSelectedVoice(event.target.value)} disabled={isSpeaking || !voiceOptions.length}>
                    {!voiceOptions.length && <option value="">Cargando voces del dispositivo…</option>}
                    {voiceOptions.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.label}</option>)}
                  </select>
                  <ChevronDown size={16} />
                </span>
                <span className="setting-hint">Las voces disponibles dependen del teléfono y del navegador.</span>
              </label>

              <div className="setting-card speed-card">
                <div className="setting-title"><Clock3 size={16} /> Velocidad de lectura</div>
                <div className="speed-control">
                  <span className="speed-caption">Lento</span>
                  <input aria-label="Velocidad de lectura" type="range" min="-50" max="50" step="5" value={rate} onChange={(event) => setRate(Number(event.target.value))} disabled={isSpeaking} style={{ '--range-progress': `${rate + 50}%` } as CSSProperties} />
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
              <select value={selectedChapter} onChange={(event) => selectChapter(event.target.value)} disabled={isSpeaking}>
                {chapterOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.title}{option.id !== 'all' ? ` · ${formatNumber(option.words)} palabras` : ''}
                  </option>
                ))}
              </select>
              <ChevronDown className="chapter-chevron" size={17} />
            </label>

            <section className="mobile-player" aria-label="Reproductor de voz">
              <div className="mobile-player-top">
                <span className="audio-player-icon"><Headphones size={18} /></span>
                <div className="audio-player-copy">
                  <strong>{isSpeaking ? 'Leyendo en voz alta…' : 'Reproductor del teléfono'}</strong>
                  <span>{status || 'El avance se guarda en este dispositivo.'}</span>
                </div>
              </div>
              <div className="mobile-progress" role="progressbar" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${progressPercent}%` }} />
              </div>
              <div className="mobile-player-controls">
                <span>{progressPercent}% leído</span>
                <div>
                  <button className="button button-outline" onClick={toggleSpeech} disabled={!text.trim() || loadingPdf}>
                    {isSpeaking ? <><Pause size={16} /> Pausar</> : <><Play size={16} /> {position > 0 && position < text.length ? 'Continuar' : 'Escuchar'}</>}
                  </button>
                  <button className="button button-outline mobile-stop" onClick={() => { stopSpeech(); updatePosition(0); persistReading(0) }} disabled={!isSpeaking && position === 0}>
                    <StopCircle size={16} /> Reiniciar
                  </button>
                </div>
              </div>
            </section>
          </>
        )}

        <div className="privacy-note">
          <span className="privacy-lock">⌑</span>
          La lectura usa la voz integrada en el teléfono. El PDF, el texto y el avance se guardan localmente; no se generan ni descargan MP3.
        </div>
      </section>

      <footer className="footer">
        <span><Headphones size={14} /> Hecho para escuchar sin prisa</span>
        <span>Versión web instalable · sin cuenta de desarrollador</span>
      </footer>
    </main>
  )
}

export default MobileApp
