import { AtSign, CreditCard, Fingerprint, Globe2, IdCard, Phone } from 'lucide-react'
import { allCategories, categories, type Analysis, type Category } from '../core/types'

export const categoryIcons = { EMAIL: AtSign, PHONE: Phone, IP: Globe2, PAN: IdCard, AADHAAR: Fingerprint, CARD: CreditCard }

export function CategoryList({ result, enabled }: { result?: Analysis; enabled: Category[] }) {
  return (
    <div className="category-grid">
      {allCategories.map((category) => {
        const info = categories[category]
        const Icon = categoryIcons[category]
        const isEnabled = enabled.includes(category)
        return (
          <div className={'category-item tone-' + info.color} key={category}>
            <span className="category-icon"><Icon size={16} aria-hidden="true" /></span>
            <div className="category-description"><strong>{info.label}</strong><span>{isEnabled ? info.validation : 'Disabled'}</span></div>
            <span className="category-count" aria-label={(result?.counts[category] ?? 0) + ' matches'}>{result?.counts[category] ?? 0}</span>
          </div>
        )
      })}
    </div>
  )
}
