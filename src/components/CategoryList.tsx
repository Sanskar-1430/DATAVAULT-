import { AtSign, CreditCard, Fingerprint, Globe2, IdCard, Phone } from 'lucide-react'
import { allCategories, categories, type Analysis, type Category } from '../core/types'

export const categoryIcons = { EMAIL: AtSign, PHONE: Phone, IP: Globe2, PAN: IdCard, AADHAAR: Fingerprint, CARD: CreditCard }

export function CategoryList({ result, enabled, onToggle }: { onToggle?: (category: Category) => void; result?: Analysis; enabled: Category[] }) {
  return (
    <div className="category-grid">
      {allCategories.map((category) => {
        const info = categories[category]
        const Icon = categoryIcons[category]
        const isEnabled = enabled.includes(category)
        const invalidCount = result?.invalidCounts[category] ?? 0
        const check = info.validation + (invalidCount ? ' · ' + invalidCount + ' invalid' : '')
        const Row = onToggle ? 'button' : 'div'
        return (
          <Row title={onToggle ? 'Filter ' + info.label : undefined} aria-pressed={onToggle ? isEnabled : undefined} onClick={onToggle ? () => onToggle(category) : undefined} className={'category-item tone-' + info.color} key={category}>
            <span className="category-icon"><Icon size={16} aria-hidden="true" /></span>
            <div className="category-description"><strong>{info.label}</strong><span>{isEnabled ? check : 'Disabled'}</span></div>
            <span className="category-count" aria-label={(result?.counts[category] ?? 0) + ' matches'}>{result?.counts[category] ?? 0}</span>
          </Row>
        )
      })}
    </div>
  )
}
