export type SpeechChunk = {
  text: string
  start: number
  end: number
}

export function splitSpeechIntoChunks(text: string, maxLength = 700): SpeechChunk[] {
  const chunks: SpeechChunk[] = []
  let start = 0

  while (start < text.length) {
    let length = Math.min(maxLength, text.length - start)
    if (start + length < text.length) {
      const candidate = text.slice(start, start + length)
      const sentenceBoundary = Math.max(
        candidate.lastIndexOf('. ') + 1,
        candidate.lastIndexOf('? ') + 1,
        candidate.lastIndexOf('! ') + 1,
        candidate.lastIndexOf('\n'),
      )
      const spaceBoundary = candidate.lastIndexOf(' ')
      const boundary = sentenceBoundary >= maxLength * 0.45 ? sentenceBoundary : spaceBoundary + 1
      if (boundary > 0) length = boundary
    }

    const end = start + length
    chunks.push({ text: text.slice(start, end), start, end })
    start = end
  }

  return chunks
}
