function normalizeSpeechText(text) {
  return text.replace(/\s+/g, ' ').trim()
}

function splitSpeechText(text, maxLength = 1800) {
  const chunks = []
  let remaining = normalizeSpeechText(text)

  while (remaining.length > maxLength) {
    let splitAt = -1
    const boundaryPattern = /[,.;:!?…—–-](?:["'»”’)\]]*)\s/g
    for (const match of remaining.slice(0, maxLength).matchAll(boundaryPattern)) {
      if (match.index >= maxLength * 0.55) splitAt = match.index + match[0].length
    }
    if (splitAt < maxLength * 0.55) splitAt = remaining.lastIndexOf(' ', maxLength)
    if (splitAt < 1) splitAt = maxLength
    chunks.push(remaining.slice(0, splitAt).trim())
    remaining = remaining.slice(splitAt).trim()
  }

  if (remaining) chunks.push(remaining)
  return chunks
}

module.exports = { normalizeSpeechText, splitSpeechText }
