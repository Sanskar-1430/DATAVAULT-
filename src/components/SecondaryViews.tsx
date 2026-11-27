import type { ReactNode } from 'react'
import { ArrowUpRight, Cloud, Database, LockKeyhole, ScanLine, ShieldCheck, Workflow } from 'lucide-react'
import { CategoryList, categoryIcons } from './CategoryList'
import { allCategories, categories, type Analysis, type Category, type FileOrigin, type Mode } from '../core/types'

export type AuditEvent = {
  id: number
  time: number
  action: 'Opened a document' | 'Finished a scan' | 'Exported sanitized output' | 'Cleared the workspace'
  origin?: FileOrigin
  mode?: Mode
  matches?: number
}

export function Dashboard({ result, enabled, events, onOpen }: {
  result?: Analysis
  enabled: Category[]
  events: AuditEvent[]
  onOpen: () => void
}) {
  const active = result ? Object.values(result.counts).filter(Boolean).length : 0
  return (
    <>
      <PageIntro title="Dashboard" subtitle="See what’s happening in your current DataVault session." />
      <div className="dashboard-action">
        <span className="secondary-feature-icon"><ShieldCheck size={27} /></span>
        <div><h2>Sanitize a document</h2><p>Paste text or open a TXT or CSV file to find and mask sensitive values.</p></div>
        <button className="button primary" type="button" onClick={onOpen}>Open workspace <ArrowUpRight size={16} /></button>
      </div>
      <div className="summary-grid">
        <Summary label="Matches in current document" value={result?.total ?? 0} />
        <Summary label="Categories with matches" value={active} />
        <Summary label="Session events" value={events.length} />
      </div>
      <div className="section-heading"><h2>Detection summary</h2></div>
      <CategoryList result={result} enabled={enabled} />
    </>
  )
}

export function Audit({ events, result, onClear }: { events: AuditEvent[]; result?: Analysis; onClear: () => void }) {
  return (
    <>
      <PageIntro title="Security audit" subtitle="Review scan and export activity for this tab. Entries contain only summaries." />
      <div className="summary-grid">
        <Summary label="Current matches" value={result?.total ?? 0} />
        <Summary label="CSV formula cells escaped" value={result?.formulaCells ?? 0} />
        <Summary label="Session events" value={events.length} />
      </div>
      <section className="data-section" aria-labelledby="activity-title">
        <div className="data-section-header"><h2 id="activity-title">Activity log</h2><button type="button" className="button compact" disabled={!events.length} onClick={onClear}>Clear activity</button></div>
        {events.length ? (
          <ol className="audit-list">
            {[...events].reverse().map((event) => (
              <li key={event.id}>
                <span className="audit-icon"><ScanLine size={17} /></span>
                <div><strong>{event.action}</strong><p>{[event.origin, event.mode && modeLabels[event.mode], event.matches !== undefined && event.matches + ' matches'].filter(Boolean).join(' · ')}</p></div>
                <time dateTime={new Date(event.time).toISOString()}>{new Date(event.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
              </li>
            ))}
          </ol>
        ) : <p className="section-empty">Scan or export a document to see activity here.</p>}
      </section>
    </>
  )
}

const modeLabels: Record<Mode, string> = { full: 'Full mask', partial: 'Partial mask', pseudonym: 'Pseudonymize' }
const detail: Record<Category, string> = {
  EMAIL: 'Checks email address syntax.',
  PHONE: 'Checks numbering plans and excludes common non-phone labels.',
  IP: 'Checks dotted IPv4 and compressed or expanded IPv6.',
  PAN: 'Checks the ten-character structure and holder type.',
  AADHAAR: 'Checks the 12-digit pattern and Verhoeff checksum.',
  CARD: 'Checks candidate length and the Luhn checksum.',
}

export function Settings({ enabled, onToggle, onReset, appearance, shortcuts }: { appearance: ReactNode; shortcuts: ReactNode; enabled: Category[]; onToggle: (category: Category) => void; onReset: () => void }) {
  return (
    <>
      <PageIntro title="Detection settings" subtitle="Choose which categories to check. Changes apply immediately to the current document." />
      {appearance}
      <section className="data-section" aria-labelledby="detectors-title">
        <div className="data-section-header"><h2 id="detectors-title">Active detectors</h2><button type="button" className="button compact" disabled={enabled.length === allCategories.length} onClick={onReset}>Enable all</button></div>
        <div className="setting-list">
          {allCategories.map((category) => {
            const info = categories[category]
            const Icon = categoryIcons[category]
            return (
              <label className={'setting-row tone-' + info.color} key={category}>
                <span className="category-icon"><Icon size={17} /></span>
                <span><strong>{info.label}</strong><small id={category + '-detail'}>{detail[category]}</small></span>
                <input type="checkbox" role="switch" checked={enabled.includes(category)} onChange={() => onToggle(category)} aria-label={'Detect ' + info.label} aria-describedby={category + '-detail'} />
              </label>
            )
          })}
        </div>
      </section>
      {shortcuts}
    </>
  )
}

const cloudHost = document.querySelector('meta[name="datavault-host"]')?.getAttribute('content') === 'cloud-run'

export function Infrastructure() {
  const services = [
    { name: 'Cloud Run', icon: Cloud, detail: 'Serves the static app and a health endpoint.', state: cloudHost ? 'Serving this page' : 'Local preview', live: cloudHost },
    { name: 'Cloud Build', icon: Workflow, detail: 'Build and deploy pipeline in cloudbuild.yaml.', state: 'Configuration included' },
    { name: 'Artifact Registry', icon: Database, detail: 'Stores the versioned deployment image when the pipeline runs.', state: 'Configuration included' },
    { name: 'Cloud Monitoring', icon: ScanLine, detail: 'The deployment guide covers a public HTTPS uptime check.', state: 'Setup required' },
  ]
  return (
    <>
      <PageIntro title="Infrastructure" subtitle="View the hosting configuration and the boundary around document processing." />
      <div className="dashboard-action infrastructure-action">
        <span className="secondary-feature-icon"><LockKeyhole size={25} /></span>
        <div><h2>Document processing runs in your browser</h2><p>Hosting delivers the application. A local worker scans and masks text in this tab.</p></div>
        <span className="status-pill"><i /> On-device</span>
      </div>
      <section className="data-section" aria-labelledby="services-title">
        <div className="data-section-header"><h2 id="services-title">Google Cloud services</h2></div>
        <ul className="service-list">
          {services.map(({ name, icon: Icon, detail, state, live }) => (
            <li key={name}><span className="audit-icon"><Icon size={18} /></span><div><strong>{name}</strong><p>{detail}</p></div><span className={'service-state' + (live ? ' live' : '')}>{state}</span></li>
          ))}
        </ul>
      </section>
    </>
  )
}

export function PageIntro({ title, subtitle }: { title: string; subtitle: string }) {
  return <div className="page-intro"><h1>{title}</h1><p>{subtitle}</p></div>
}

function Summary({ label, value }: { label: string; value: number }) {
  return <div className="summary"><span>{label}</span><strong>{value.toLocaleString()}</strong></div>
}
