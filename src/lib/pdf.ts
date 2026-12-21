import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export type AudiobookChapter = {
  id: string
  title: string
  pageStart: number
  pageEnd: number
  words: number
}

const chapterHeading =
  /^(?:cap[ií]tulo|chapter|chapitre|kapitel|capitolo)\s+(?:[0-9]+|[ivxlcdm]+|[a-záéíóúü-]+)(?:\s*[:.\-–—]\s*|\s+)?/i

const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length

type PdfTextItem = { str?: string; transform?: number[]; hasEOL?: boolean }

function pageTextFromItems(items: PdfTextItem[]) {
  const lines: string[] = []
  let currentLine = ''
  let previousY: number | undefined

  for (const item of items) {
    const text = item.str?.trim()
    if (!text) continue
    const y = item.transform?.[5]
    if (previousY !== undefined && y !== undefined && Math.abs(y - previousY) > 2.5) {
      if (currentLine) lines.push(currentLine.trim())
      currentLine = ''
    }
    currentLine += `${currentLine ? ' ' : ''}${text}`
    if (item.hasEOL) {
      lines.push(currentLine.trim())
      currentLine = ''
    }
    if (y !== undefined) previousY = y
  }
  if (currentLine) lines.push(currentLine.trim())
  return lines.join('\n')
}

function buildChapters(pages: string[]): AudiobookChapter[] {
  const countPageWords = (start: number, end: number) => {
    let total = 0
    for (let page = start; page < end; page += 1) total += countWords(pages[page])
    return total
  }
  const headingPages: Array<{ page: number; title: string }> = []
  pages.forEach((text, index) => {
    for (const line of text.split('\n')) {
      const candidate = line.trim()
      if (candidate.length > 100 || !chapterHeading.test(candidate)) continue
      const title = candidate.replace(/\s+/g, ' ')
      if (headingPages.at(-1)?.title !== title) headingPages.push({ page: index, title })
    }
  })

  const uniqueHeadings = headingPages.filter((heading, index) => {
    const previous = headingPages[index - 1]
    return !previous || previous.title.toLocaleLowerCase() !== heading.title.toLocaleLowerCase()
  })

  if (uniqueHeadings.length > 1) {
    return uniqueHeadings.map((heading, index) => {
      const pageEnd = uniqueHeadings[index + 1]?.page ?? pages.length
      return {
        id: `chapter-${index + 1}`,
        title: heading.title,
        pageStart: heading.page,
        pageEnd,
        words: countPageWords(heading.page, pageEnd),
      }
    }).filter((chapter) => chapter.words > 0)
  }

  const pagesPerPart = 20
  const sections: AudiobookChapter[] = []
  for (let start = 0; start < pages.length; start += pagesPerPart) {
    const end = Math.min(start + pagesPerPart, pages.length)
    const words = countPageWords(start, end)
    if (!words) continue
    sections.push({
      id: `part-${sections.length + 1}`,
      title: `Parte ${sections.length + 1} · páginas ${start + 1}–${end}`,
      pageStart: start,
      pageEnd: end,
      words,
    })
  }
  return sections
}

export async function loadPdfBook(
  file: File,
  onProgress: (page: number, total: number) => void,
) {
  const data = new Uint8Array(await file.arrayBuffer())
  const loadingTask = pdfjsLib.getDocument({ data })
  const document = await loadingTask.promise
  try {
    const pages: string[] = []
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      onProgress(pageNumber, document.numPages)
      const page = await document.getPage(pageNumber)
      const content = await page.getTextContent()
      pages.push(pageTextFromItems(content.items as PdfTextItem[]))
      page.cleanup()
    }
    const chapters = buildChapters(pages)
    const wordCount = pages.reduce((total, page) => total + countWords(page), 0)
    return { pages, chapters, wordCount }
  } finally {
    await loadingTask.destroy()
  }
}
