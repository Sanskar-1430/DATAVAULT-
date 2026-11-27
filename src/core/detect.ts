import ipaddr from 'ipaddr.js'
import { findPhoneNumbersInText } from 'libphonenumber-js/max'
import { allCategories, type Category, type Span } from './types'
import { digitsOnly, validAadhaar, validCard, validPan } from './validation'

export interface Entity extends Span {
  key: string
  partial: string
}

const email = /(?<![\p{L}\p{N}._%+\-])([a-z0-9!#$%&'*+/=?^_{}|~-]{1,64}(?:\.[a-z0-9!#$%&'*+/=?^_{}|~-]{1,64}){0,8})@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.){1,12}(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})(?![\p{L}\p{N}_-]|\.[a-z0-9])/giu
const ipv4 = /(?<![\p{L}\p{N}_.])(?:\d{1,3}\.){3}\d{1,3}(?![\p{L}\p{N}_]|\.\d)/gu
const ipv6 = /(?<![\p{L}\p{N}_:])(?:[a-f0-9]{0,4}:[a-f0-9:.]{0,42}[a-f0-9:]|::)(?:%[a-z0-9_~-](?:[a-z0-9_.~-]{0,30}[a-z0-9_~-])?)?(?![\p{L}\p{N}_:]|\.[a-f0-9])/giu
const pan = /(?<![\p{L}\p{N}_])[a-z]{5}\d{4}[a-z](?![\p{L}\p{N}_])/giu
const aadhaar = /(?<![\p{L}\p{N}_])(?:[2-9]\d{11}|[2-9]\d{3}[ -]\d{4}[ -]\d{4})(?![\p{L}\p{N}_])/gu
const card = /(?<![\p{L}\p{N}_])(?:\d{13,19}|\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{4}(?:[ -]\d{3}(?!\d))?|\d{4}[ -]\d{6}[ -]\d{4,5}|\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{1,3})(?![\p{L}\p{N}_])/gu
const nonPhoneContext = /\b(?:order|invoice|ticket|account|tracking|reference|ref|serial|version|id|timestamp)(?:[ -]?(?:number|no\.?))?\s*[:=#-]?\s*$/i
const priority: Record<Category, number> = { EMAIL: 6, IP: 5, PAN: 4, CARD: 3, AADHAAR: 2, PHONE: 1 }

export function resolveOverlaps(candidates: Entity[], length: number) {
  if (candidates.length < 2) return candidates
  const occupied = new Uint8Array(length)
  return candidates
    .sort((a, b) => priority[b.category] - priority[a.category] || (b.end - b.start) - (a.end - a.start) || a.start - b.start)
    .filter(({ start, end }) => {
      if (occupied.subarray(start, end).includes(1)) return false
      occupied.fill(1, start, end)
      return true
    })
    .sort((a, b) => a.start - b.start)
}

export function detect(text: string, enabled: readonly Category[] = allCategories): Entity[] {
  const candidates: Entity[] = []
  // These substitutions each preserve one UTF-16 code unit and keep the source offsets valid.
  const normalized = text.replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[\u2010-\u2013\u2212]/g, '-')
    .replace(/[\uff01-\uff5e]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))

  function collect(
    category: Category,
    pattern: RegExp,
    describe: (value: string, start: number) => Pick<Entity, 'key' | 'partial'> | null,
  ) {
    if (!enabled.includes(category)) return
    for (const match of normalized.matchAll(pattern)) {
      const value = match[0]
      const start = match.index
      const info = describe(value, start)
      if (info) candidates.push({ ...info, category, start, end: start + value.length })
    }
  }

  collect('EMAIL', email, (value) => {
    const [local, domain] = value.split('@')
    if (local.length > 64 || value.length > 254) return null
    return { key: value.toLowerCase(), partial: local.slice(0, 1) + '•••@•••' + domain.slice(domain.lastIndexOf('.')) }
  })
  collect('IP', ipv4, (value) => ipaddr.IPv4.isValidFourPartDecimal(value)
    ? { key: value, partial: value.split('.')[0] + '.•••.•••.•••' }
    : null)
  collect('IP', ipv6, (value) => {
    const host = value.split('%')[0]
    if (!ipaddr.IPv6.isValid(host)) return null
    const address = ipaddr.IPv6.parse(host)
    if (address.isIPv4MappedAddress()) return { key: address.toIPv4Address().toString(), partial: '::ffff:••••' }
    return { key: address.toNormalizedString(), partial: (host.split(':')[0] || '::') + '••••' }
  })
  collect('PAN', pan, (value) => validPan(value)
    ? { key: value.toUpperCase(), partial: '••••••••' + value.slice(-2) }
    : null)
  collect('AADHAAR', aadhaar, (value) => validAadhaar(value)
    ? { key: digitsOnly(value), partial: '•••• •••• ' + digitsOnly(value).slice(-4) }
    : null)
  collect('CARD', card, (value) => validCard(value)
    ? { key: digitsOnly(value), partial: '•••• •••• •••• ' + digitsOnly(value).slice(-4) }
    : null)
  if (enabled.includes('PHONE')) {
    for (const { number, startsAt: start, endsAt: end } of findPhoneNumbersInText(normalized, 'IN')) {
      const prefix = normalized.slice(Math.max(0, start - 36), start)
      if (/[\p{L}\p{N}_]$/u.test(prefix) || /^[\p{L}\p{N}_]/u.test(normalized.slice(end, end + 2)) || nonPhoneContext.test(prefix)) continue
      candidates.push({ start, end, category: 'PHONE', key: number.number, partial: '•••• ' + number.nationalNumber.slice(-2) })
    }
  }
  return resolveOverlaps(candidates, text.length)
}
