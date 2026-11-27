import Papa from 'papaparse'
import { detect } from './detect'
import { isInvalidCandidate, maxDocumentBytes, type Analysis, type Category, type Mode, type ScanRequest, type Span } from './types'

export class DocumentError extends Error {}

function createRedactor(mode: Mode, enabled: Category[], analysis: Analysis) {
  const aliases = new Map<Category, Map<string, string>>()

  return (text: string) => {
    if (!text) return { output: '', originalSpans: [], outputSpans: [] }
    const entities = detect(text, enabled)
    let delta = 0
    const replacements = entities.map(({ key, partial, ...span }) => {
      const { start, end, category, validation } = span
      let replacement = '[REDACTED]'
      if (mode === 'partial') replacement = partial
      if (mode === 'pseudonym') {
        let categoryAliases = aliases.get(category)
        if (!categoryAliases) {
          categoryAliases = new Map()
          aliases.set(category, categoryAliases)
        }
        const existing = categoryAliases.get(key)
        replacement = existing ?? category + '_' + String(categoryAliases.size + 1).padStart(2, '0')
        if (!existing) categoryAliases.set(key, replacement)
      }
      analysis.counts[category] += 1
      if (validation && isInvalidCandidate(validation)) {
        analysis.invalidCounts[category] = (analysis.invalidCounts[category] ?? 0) + 1
      }
      analysis.total += 1
      const outputStart = start + delta
      delta += replacement.length - (end - start)
      return { ...span, replacement, outputStart }
    })

    // Assemble from right to left so original offsets always stay valid.
    let cursor = text.length
    const chunks: string[] = []
    for (let index = replacements.length - 1; index >= 0; index -= 1) {
      const { start, end, replacement } = replacements[index]
      chunks.push(text.slice(end, cursor), replacement)
      cursor = start
    }
    chunks.push(text.slice(0, cursor))

    return {
      output: chunks.reverse().join(''),
      originalSpans: replacements.map(({ replacement, outputStart, ...span }) => span),
      outputSpans: replacements.map(({ outputStart, category, replacement }) =>
        ({ start: outputStart, end: outputStart + replacement.length, category })),
    }
  }
}

function appendSpans(target: Span[], spans: Span[], start: number, value: string, quoted: boolean) {
  // Index each quote once so repeated highlights in a long quoted field remain linear.
  const quotePattern = /"/g
  let quote = quoted ? quotePattern.exec(value) : null
  let extra = 0
  const toOffset = (offset: number) => {
    while (quote && quote.index < offset) {
      extra += 1
      quote = quotePattern.exec(value)
    }
    return start + Number(quoted) + offset + extra
  }
  for (const span of spans) target.push({ ...span, start: toOffset(span.start), end: toOffset(span.end) })
}

function redactCsv(text: string, redact: ReturnType<typeof createRedactor>, analysis: Analysis) {
  const bom = text.startsWith('\uFEFF') ? '\uFEFF' : ''
  const finalNewline = text.match(/(?:\r\n|\n|\r)$/)?.[0] ?? ''
  const source = text.slice(bom.length, text.length - finalNewline.length)
  const { data, errors, meta } = Papa.parse<string[]>(source, {
    delimiter: ',',
    skipEmptyLines: false,
  })
  if (errors.length) throw new DocumentError('This CSV has invalid quoting. Repair the CSV or use TXT mode.')
  // PapaParse owns parsing. This scanner maps its decoded cells back to raw editor offsets.
  const rawCell = /("(?:[^"]|"")*"|[^",\r\n]*)(,|\r\n|\n|\r|$)/gy
  const rows = data.length ? data : [['']]
  const chunks = [bom]
  let outputOffset = bom.length
  let sourceOffset = 0

  rows.forEach((row, rowIndex) => {
    row.forEach((cell, cellIndex) => {
      rawCell.lastIndex = sourceOffset
      const raw = rawCell.exec(source)
      const separator = cellIndex < row.length - 1 ? ',' : rowIndex < rows.length - 1 ? meta.linebreak : ''
      const quoted = raw?.[1].startsWith('"') ?? false
      const decoded = quoted ? raw?.[1].slice(1, -1).replaceAll('""', '"') : raw?.[1]
      if (!raw || raw[2] !== separator || decoded !== cell) {
        throw new DocumentError('This CSV has inconsistent quoting or line endings. Repair the CSV or use TXT mode.')
      }

      const result = redact(cell)
      const formula = /^[\t\r\n]|^[\p{White_Space}\p{Cf}\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(result.output)
      const safeValue = formula ? "'" + result.output : result.output
      if (formula) analysis.formulaCells += 1
      const serialized = Papa.unparse([[safeValue]], { delimiter: ',', quotes: quoted || (row.length === 1 && !safeValue) })
      appendSpans(analysis.originalSpans, result.originalSpans, sourceOffset + bom.length, cell, quoted)
      appendSpans(analysis.outputSpans, result.outputSpans, outputOffset + Number(formula), result.output, serialized.startsWith('"'))
      chunks.push(serialized, separator)
      sourceOffset = rawCell.lastIndex
      outputOffset += serialized.length + separator.length
    })
  })
  chunks.push(finalNewline)
  analysis.output = chunks.join('')
}

export function analyzeDocument({ text, mode, format, enabled }: Omit<ScanRequest, 'id'>): Analysis {
  if (text.length > maxDocumentBytes || new TextEncoder().encode(text).length > maxDocumentBytes) {
    throw new DocumentError('This document exceeds the 1 MiB limit. Split it into smaller documents.')
  }
  const analysis: Analysis = {
    output: '',
    originalSpans: [],
    outputSpans: [],
    counts: { EMAIL: 0, PHONE: 0, IP: 0, PAN: 0, AADHAAR: 0, CARD: 0 },
    invalidCounts: {},
    total: 0,
    formulaCells: 0,
  }
  if (!text) return analysis

  const redact = createRedactor(mode, enabled, analysis)
  if (format === 'csv') redactCsv(text, redact, analysis)
  else Object.assign(analysis, redact(text))
  return analysis
}
