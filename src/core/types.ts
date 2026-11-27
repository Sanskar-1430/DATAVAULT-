export const categories = {
  EMAIL: { label: 'Email', color: 'violet', validation: 'Format' },
  PHONE: { label: 'Phone', color: 'blue', validation: 'Numbering plan' },
  IP: { label: 'IP address', color: 'cyan', validation: 'Format' },
  PAN: { label: 'PAN', color: 'pink', validation: 'Structure' },
  AADHAAR: { label: 'Aadhaar', color: 'amber', validation: 'Verhoeff' },
  CARD: { label: 'Payment card', color: 'green', validation: 'Luhn' },
} as const

export type Category = keyof typeof categories
export const allCategories = Object.keys(categories) as Category[]

export const modes = [
  { id: 'full', label: 'Full mask', description: 'Replace each match with [REDACTED].' },
  { id: 'partial', label: 'Partial mask', description: 'Keep limited context, such as the final four digits.' },
  { id: 'pseudonym', label: 'Pseudonymize', description: 'Give repeated values the same alias throughout this document.' },
] as const

export type Mode = typeof modes[number]['id']
export type Format = 'txt' | 'csv'
export type FileOrigin = 'Pasted text' | 'Synthetic sample' | 'TXT file' | 'CSV file'

export interface CandidateValidation {
  formatValid: boolean
  checksumValid?: boolean
  numberingPlanValid?: boolean
}

export function isInvalidCandidate(validation: CandidateValidation) {
  return !validation.formatValid || validation.checksumValid === false || validation.numberingPlanValid === false
}

export interface Span {
  start: number
  end: number
  category: Category
  validation?: CandidateValidation
}

export interface Analysis {
  output: string
  originalSpans: Span[]
  outputSpans: Span[]
  counts: Record<Category, number>
  invalidCounts: Partial<Record<Category, number>>
  total: number
  formulaCells: number
}

export interface ScanRequest {
  id: number
  text: string
  mode: Mode
  format: Format
  enabled: Category[]
}

export type ScanResponse = { id: number; result: Analysis } | { id: number; error: string }

export const maxDocumentBytes = 1024 * 1024
