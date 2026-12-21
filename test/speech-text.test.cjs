const assert = require('node:assert/strict')
const test = require('node:test')
const { normalizeSpeechText, splitSpeechText } = require('../speech-text.cjs')

test('normalizes PDF line and paragraph breaks to a single space', () => {
  assert.equal(normalizeSpeechText('Primera línea\nsegunda línea\r\n\r\ntercera línea'), 'Primera línea segunda línea tercera línea')
})

test('keeps punctuation pauses while normalizing line breaks', () => {
  assert.equal(normalizeSpeechText('Hola,\n¿cómo estás?\n¡Muy bien!'), 'Hola, ¿cómo estás? ¡Muy bien!')
})

test('splits long speech at punctuation when a boundary is available', () => {
  const chunks = splitSpeechText(`${'a'.repeat(1000)}, ${'b'.repeat(500)}. fin`, 1200)
  assert.equal(chunks[0].at(-1), ',')
  assert.equal(chunks.join(' ').replace(/\s+/g, ' '), `${'a'.repeat(1000)}, ${'b'.repeat(500)}. fin`)
})
