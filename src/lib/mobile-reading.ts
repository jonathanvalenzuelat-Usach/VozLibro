import type { AudiobookChapter } from './pdf'

export type SavedMobileReading = {
  bookName: string
  fileSize: number
  pages: string[]
  chapters: AudiobookChapter[]
  wordCount: number
  selectedChapter: string
  position: number
}

const databaseName = 'vozlibro-mobile'
const storeName = 'reading'
const recordKey = 'current'

function isChapter(value: unknown): value is AudiobookChapter {
  if (typeof value !== 'object' || value === null) return false
  return 'id' in value &&
    typeof value.id === 'string' &&
    'title' in value &&
    typeof value.title === 'string' &&
    'pageStart' in value &&
    typeof value.pageStart === 'number' &&
    'pageEnd' in value &&
    typeof value.pageEnd === 'number' &&
    'words' in value &&
    typeof value.words === 'number'
}

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('No se pudo abrir el almacenamiento local.'))
  })
}

function validateReading(value: unknown): value is SavedMobileReading {
  if (typeof value !== 'object' || value === null) return false
  return 'bookName' in value &&
    typeof value.bookName === 'string' &&
    'fileSize' in value &&
    typeof value.fileSize === 'number' &&
    'pages' in value &&
    Array.isArray(value.pages) &&
    value.pages.every((page) => typeof page === 'string') &&
    'chapters' in value &&
    Array.isArray(value.chapters) &&
    value.chapters.every(isChapter) &&
    'wordCount' in value &&
    typeof value.wordCount === 'number' &&
    'selectedChapter' in value &&
    typeof value.selectedChapter === 'string' &&
    'position' in value &&
    typeof value.position === 'number' &&
    Number.isFinite(value.position) &&
    value.position >= 0
}

export async function loadMobileReading() {
  const database = await openDatabase()
  return new Promise<SavedMobileReading | null>((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readonly')
    const request = transaction.objectStore(storeName).get(recordKey)
    request.onsuccess = () => {
      const value: unknown = request.result
      if (value === undefined) {
        resolve(null)
      } else if (validateReading(value)) {
        resolve(value)
      } else {
        reject(new Error('Los datos del último libro guardado no son válidos.'))
      }
    }
    request.onerror = () => reject(request.error ?? new Error('No se pudo restaurar el avance guardado.'))
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => database.close()
  })
}

export async function saveMobileReading(reading: SavedMobileReading) {
  const database = await openDatabase()
  return new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite')
    transaction.objectStore(storeName).put(reading, recordKey)
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('No se pudo guardar el avance.'))
    }
    transaction.onabort = () => {
      database.close()
      reject(transaction.error ?? new Error('Se canceló el guardado del avance.'))
    }
  })
}

export async function clearMobileReading() {
  const database = await openDatabase()
  return new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite')
    transaction.objectStore(storeName).delete(recordKey)
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('No se pudo borrar el libro guardado.'))
    }
    transaction.onabort = () => {
      database.close()
      reject(transaction.error ?? new Error('Se canceló el borrado del libro guardado.'))
    }
  })
}
