import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import { analyzeDocument } from './analyze'
import { detect, resolveOverlaps } from './detect'
import { readDocumentFile } from './files'
import { allCategories, maxDocumentBytes, type Format, type Mode } from './types'
import { passesLuhn, passesVerhoeff, validAadhaar, validPan } from './validation'

const analyze = (text: string, mode: Mode = 'full', format: Format = 'txt') => analyzeDocument({ text, mode, format, enabled: allCategories })
const testAadhaar = '23456789012' + Array.from({ length: 10 }, (_, i) => i).find((i) => passesVerhoeff('23456789012' + i))

describe('validation', () => {
  it('validates known Luhn vectors and rejects an altered check digit', () => {
    expect(passesLuhn('79927398713')).toBe(true)
    expect(passesLuhn('4111111111111111')).toBe(true)
    expect(passesLuhn('4111111111111112')).toBe(false)
    expect(passesLuhn('')).toBe(false)
  })

  it('checks a known Verhoeff vector and detects an adjacent transposition', () => {
    expect(passesVerhoeff('2363')).toBe(true)
    expect(passesVerhoeff('2633')).toBe(false)
    expect(passesVerhoeff('2364')).toBe(false)
    expect(validAadhaar(testAadhaar)).toBe(true)
    expect(validAadhaar('0' + testAadhaar.slice(1))).toBe(false)
  })

  it('checks PAN holder type and numeric structure', () => {
    expect(validPan('abcpa1234z')).toBe(true)
    expect(validPan('ABCXA1234Z')).toBe(false)
    expect(validPan('ABCPA0000Z')).toBe(false)
  })
})

describe('detection', () => {
  it('detects all categories with original offsets, including both IP families', () => {
    const source = [
      'Email: A.User+test@example.com',
      'Phone: +91 98765 43210',
      'Callback: +1 (202) 555-0142',
      'IPv4: 192.0.2.17',
      'IPv6: [2001:db8::ab]',
      'IPv6 trailing punctuation: fe80::1%en0.',
      'PAN: ABCPA1234Z',
      'Aadhaar: ' + testAadhaar.match(/.{4}/g)?.join(' '),
      'Card: 4111-1111-1111-1111',
    ].join('\n')
    expect(analyze(source).counts).toEqual({ EMAIL: 1, PHONE: 2, IP: 3, PAN: 1, AADHAAR: 1, CARD: 1 })
    expect(detect(source).map(({ start, end }) => source.slice(start, end))).toContain('2001:db8::ab')
  })

  it('rejects malformed candidates, version/build numbers, and non-phone labels', () => {
    const noise = [
      'Email: user..name@example.org; user@example.invalid_tld',
      'Order: 8765432100',
      'Version: 20.2.4',
      'Timestamp: 2025-01-03 15:45',
      'IP: 999.23.4.8 and 01.2.3.4 and 1.2.3.4.5',
      'Bad card: 4111 1111 1111 1112',
      'Repeated zeros: 0000000000000000',
      'Bad PAN: ABCXA1234Z',
      'Bad Aadhaar: 1111 1111 1111',
    ].join('\n')
    expect(analyze(noise).total).toBe(0)
  })

  it('prefers full IPv6 over embedded IPv4 and email over an embedded PAN', () => {
    const source = 'ABCPA1234Z@example.com ::ffff:192.0.2.1'
    expect(detect(source).map(({ category, start, end }) => [category, source.slice(start, end)])).toEqual([
      ['EMAIL', 'ABCPA1234Z@example.com'],
      ['IP', '::ffff:192.0.2.1'],
    ])
  })

  it('handles international grouping and Unicode separators without shifting source offsets', () => {
    const text = 'UK +44 7911 123456\nTest card ４１１１ １１１１‑１１１１ １１１１\nVPN fe80::1%en0.'
    expect(analyze(text).output).toBe('UK [REDACTED]\nTest card [REDACTED]\nVPN [REDACTED].')
  })

  it('keeps disjoint matches when an overlapping lower-priority candidate is rejected', () => {
    const candidates = [
      { start: 0, end: 5, category: 'EMAIL', key: '', partial: '' },
      { start: 4, end: 10, category: 'PHONE', key: '', partial: '' },
      { start: 8, end: 12, category: 'IP', key: '', partial: '' },
    ] as const
    expect(resolveOverlaps([...candidates], 12).map(({ category }) => category)).toEqual(['EMAIL', 'IP'])
  })
})

describe('sanitization', () => {
  it('keeps original and output offsets correct after different-length replacements', () => {
    const text = '🔒 a@example.com • 192.0.2.1, again a@example.com.'
    const output = analyze(text)
    expect(output.output).toBe('🔒 [REDACTED] • [REDACTED], again [REDACTED].')
    expect(output.outputSpans.map(({ start, end }) => output.output.slice(start, end))).toEqual(Array(3).fill('[REDACTED]'))
    expect(output.originalSpans.map(({ start, end }) => text.slice(start, end))).toEqual(['a@example.com', '192.0.2.1', 'a@example.com'])
  })

  it('keeps limited context in partial mode', () => {
    expect(analyze('Card 4111 1111 1111 1111', 'partial').output).toBe('Card •••• •••• •••• 1111')
  })

  it('normalizes repeated aliases, isolates categories, and resets aliases each time', () => {
    const text = 'A@example.com +91 98765 43210\nb@example.com a@example.com 9876543210'
    expect(analyze(text, 'pseudonym').output).toBe('EMAIL_01 PHONE_01\nEMAIL_02 EMAIL_01 PHONE_01')
    expect(analyze('b@example.com', 'pseudonym').output).toBe('EMAIL_01')
    expect(analyze('2001:db8::1 2001:0db8:0:0:0:0:0:1', 'pseudonym').output).toBe('IP_01 IP_01')
  })

  it('does not scan disabled entity categories', () => {
    const result = analyzeDocument({ text: 'x@example.com 192.0.2.1', mode: 'full', format: 'txt', enabled: ['IP'] })
    expect(result.output).toBe('x@example.com [REDACTED]')
    expect(result.total).toBe(1)
  })

  it('rejects over-limit UTF-8 documents before scanning', () => {
    expect(() => analyze('é'.repeat(maxDocumentBytes / 2 + 1))).toThrow('1 MiB')
  })
})

describe('CSV', () => {
  it('preserves BOM, CRLF, quote escaping, column count, multiline fields, and final newline', () => {
    const input = '\uFEFFnote,email,detail\r\n"He said ""hi""\r\nagain","a@example.com","a,b"\r\nx,a@example.com,\r\n'
    const result = analyze(input, 'pseudonym', 'csv')
    expect(result.output).toBe('\uFEFFnote,email,detail\r\n"He said ""hi""\r\nagain","EMAIL_01","a,b"\r\nx,EMAIL_01,\r\n')
    expect(result.originalSpans.map(({ start, end }) => input.slice(start, end))).toEqual(['a@example.com', 'a@example.com'])
    expect(result.outputSpans.map(({ start, end }) => result.output.slice(start, end))).toEqual(['EMAIL_01', 'EMAIL_01'])
  })

  it('escapes spreadsheet expressions including leading control characters and whitespace', () => {
    const dangerous = ['=1+1', '+2', '-5', '@A1', '  =1+1', '\tdata', '\u200b\u00a0＋2', 'plain']
    const result = analyze(Papa.unparse([dangerous]), 'full', 'csv')
    expect(Papa.parse(result.output, { delimiter: ',' }).data).toEqual([dangerous.map((cell, index) => index < 7 ? "'" + cell : cell)])
    expect(result.formulaCells).toBe(7)
  })

  it('maps highlights through quotes and apostrophes inserted in a formula cell', () => {
    const input = '"=""""a@example.com""",foo'
    const result = analyze(input, 'full', 'csv')
    expect(input.slice(result.originalSpans[0].start, result.originalSpans[0].end)).toBe('a@example.com')
    expect(result.output.slice(result.outputSpans[0].start, result.outputSpans[0].end)).toBe('[REDACTED]')
    expect(result.formulaCells).toBe(1)
  })

  it('rejects malformed quoted files without returning a misleading result', () => {
    expect(() => analyze('name,email\nExample,"a@example.com', 'full', 'csv')).toThrow(/CSV/)
    expect(() => analyze('name,email\nEx"ample,a@example.com', 'full', 'csv')).toThrow(/CSV/)
  })
})

describe('file handling', () => {
  it('reads UTF-8 TXT or CSV without trusting browser MIME reporting', async () => {
    await expect(readDocumentFile(new File(['a,b'], 'sample.CSV'))).resolves.toEqual({ text: 'a,b', format: 'csv' })
    await expect(readDocumentFile(new File(['hello'], 'sample.txt'))).resolves.toEqual({ text: 'hello', format: 'txt' })
  })

  it('rejects unsupported, oversized, binary, and malformed UTF-8 files', async () => {
    await expect(readDocumentFile(new File(['text'], 'sample.pdf'))).rejects.toThrow('TXT or CSV')
    await expect(readDocumentFile(new File([new Uint8Array(maxDocumentBytes + 1)], 'sample.txt'))).rejects.toThrow('1 MiB')
    await expect(readDocumentFile(new File([new Uint8Array([0, 42])], 'sample.csv'))).rejects.toThrow('binary')
    await expect(readDocumentFile(new File([new Uint8Array([0xff, 0xfe])], 'sample.txt'))).rejects.toThrow('UTF-8')
  })
})
