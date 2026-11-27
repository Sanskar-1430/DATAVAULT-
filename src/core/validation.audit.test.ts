import { describe, expect, it } from 'vitest'
import { analyzeDocument } from './analyze'
import { detect } from './detect'
import type { Category } from './types'
import { digitsOnly, passesLuhn, validCard, validPan, validateAadhaar } from './validation'

function findCandidate(value: string, category: Category) {
  const text = 'Value: ' + value + ';'
  return detect(text, [category]).find(({ start, end }) => text.slice(start, end) === value)
}

describe('validation audit · payment cards', () => {
  it.each([
    { value: '4111 1111 1111 1111', luhn: true, accepted: true },
    { value: '4111 1111 1111 1112', luhn: false, accepted: false },
    { value: '0000 0000 0000 0000', luhn: true, accepted: false },
  ])('checks Luhn and card acceptance independently for $value', ({ value, luhn, accepted }) => {
    expect(passesLuhn(digitsOnly(value))).toBe(luhn)
    expect(validCard(value)).toBe(accepted)
    expect(Boolean(findCandidate(value, 'CARD'))).toBe(accepted)
  })
})

describe('validation audit · Aadhaar', () => {
  it.each([
    { value: '2345 6789 0124', formatValid: true, checksumValid: true },
    { value: '2345 6789 0125', formatValid: true, checksumValid: false },
    { value: '0345 6789 0128', formatValid: false, checksumValid: true },
    { value: '0000 0000 0000', formatValid: false, checksumValid: false },
  ])('reports independent format and Verhoeff results for $value', ({ value, ...expected }) => {
    expect(validateAadhaar(value)).toEqual(expected)
    expect(findCandidate(value, 'AADHAAR')?.validation).toEqual(expected)
  })
})

describe('validation audit · PAN', () => {
  it.each([
    { value: 'ABCPA1234Z', formatValid: true },
    { value: 'ABCDE1234F', formatValid: false },
    { value: 'ABCPA0000Z', formatValid: false },
  ])('recognizes the candidate shape and checks the structure of $value', ({ value, formatValid }) => {
    expect(validPan(value)).toBe(formatValid)
    expect(findCandidate(value, 'PAN')?.validation).toEqual({ formatValid })
  })

  it('rejects a value outside the PAN candidate shape', () => {
    expect(validPan('ABCP1234Z')).toBe(false)
    expect(findCandidate('ABCP1234Z', 'PAN')).toBeUndefined()
  })
})

describe('validation audit · Indian phones', () => {
  it.each([
    { value: '+91 81234 56789', numberingPlanValid: true },
    { value: '+91 00000 00000', numberingPlanValid: false },
  ])('recognizes the +91 candidate shape and checks the numbering plan for $value', ({ value, numberingPlanValid }) => {
    expect(findCandidate(value, 'PHONE')?.validation).toEqual({ formatValid: true, numberingPlanValid })
  })

  it('rejects a shortened mobile number outside the tested +91 candidate shape', () => {
    expect(findCandidate('+91 81234 5678', 'PHONE')).toBeUndefined()
  })
})

describe('validation audit · IP syntax', () => {
  it.each([
    { value: '192.0.2.17', accepted: true },
    { value: '256.0.2.17', accepted: false },
    { value: '192.00.2.17', accepted: false },
    { value: '2001:db8::ab', accepted: true },
    { value: '2001:0db8:0000:0000:0000:0000:0000:0001', accepted: true },
    { value: '::ffff:192.0.2.17', accepted: true },
    { value: '2001:db8::ab::1', accepted: false },
    { value: '2001:db8::zz', accepted: false },
    { value: '::ffff:256.0.2.17', accepted: false },
  ])('applies the syntax check to $value', ({ value, accepted }) => {
    expect(Boolean(findCandidate(value, 'IP'))).toBe(accepted)
  })

  it('reports a padded embedded IPv4 octet as invalid and still detects the whole candidate', () => {
    const candidate = '::ffff:192.00.2.17'
    expect(findCandidate(candidate, 'IP')?.validation).toEqual({ formatValid: false })
    expect(findCandidate('::ffff:192.0.2.17', 'IP')?.validation).toEqual({ formatValid: true })
    const analysis = analyzeDocument({ text: candidate, mode: 'full', format: 'txt', enabled: ['IP'] })
    expect(analysis.invalidCounts).toEqual({ IP: 1 })
    expect(analysis.output).toBe('[REDACTED]')
  })
})
