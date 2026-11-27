import { domAnimation, LazyMotion, m, useReducedMotion } from 'framer-motion'
import {
  Activity, ArrowDownToLine, ArrowRight, ChevronRight, CircleHelp, Cloud, FileText,
  FlaskConical, LayoutGrid, LockKeyhole, ScanLine, Settings2, ShieldCheck, Trash2, Upload,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { CategoryList } from './components/CategoryList'
import { DocumentPanel } from './components/DocumentPanel'
import { Audit, Dashboard, Infrastructure, Settings, type AuditEvent } from './components/SecondaryViews'
import { readDocumentFile } from './core/files'
import { sampleText } from './core/sample'
import { allCategories, maxDocumentBytes, modes, type Category, type FileOrigin, type Format, type Mode, type ScanResponse } from './core/types'
import { useScan } from './useScan'

const destinations = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
  { id: 'sanitizer', label: 'Sanitizer', icon: ScanLine },
  { id: 'audit', label: 'Security audit', icon: Activity },
  { id: 'settings', label: 'Detection settings', icon: Settings2 },
  { id: 'infrastructure', label: 'Infrastructure', icon: Cloud },
] as const
type Page = typeof destinations[number]['id']
type Source = { text: string; format: Format; origin: FileOrigin }

const sample: Source = { text: sampleText, format: 'txt', origin: 'Synthetic sample' }
const empty: Source = { text: '', format: 'txt', origin: 'Pasted text' }

export default function App() {
  const [page, setPage] = useState<Page>('sanitizer')
  const [source, setSource] = useState<Source>(sample)
  const [mode, setMode] = useState<Mode>('full')
  const [enabled, setEnabled] = useState<Category[]>(allCategories)
  const [events, setEvents] = useState<AuditEvent[]>([])
  const [editing, setEditing] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [reading, setReading] = useState(false)
  const [inputError, setInputError] = useState('')
  const [feedback, setFeedback] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const mainContent = useRef<HTMLElement>(null)
  const eventId = useRef(0)
  const fileJob = useRef(0)
  const downloadUrls = useRef(new Map<string, number>())
  const reduceMotion = useReducedMotion()
  const activePage = destinations.find((destination) => destination.id === page)!

  const log = useCallback((event: Omit<AuditEvent, 'id' | 'time'>) => {
    const entry = { ...event, id: ++eventId.current, time: Date.now() }
    setEvents((current) => [...current.slice(-39), entry])
  }, [])

  const request = useMemo(() => ({
    text: source.text,
    format: source.format,
    mode,
    enabled,
  }), [source.text, source.format, mode, enabled])
  const onScan = useCallback((response: ScanResponse) => {
    if ('result' in response) log({ action: 'Finished a scan', origin: source.origin, mode, matches: response.result.total })
  }, [log, mode, source.origin])
  const { result, pending, error } = useScan(request, onScan)

  useEffect(() => {
    const urls = downloadUrls.current
    return () => {
      for (const [url, timer] of urls) {
        window.clearTimeout(timer)
        URL.revokeObjectURL(url)
      }
      urls.clear()
    }
  }, [])

  const changePage = (next: Page) => {
    if (next === page) return
    setPage(next)
    mainContent.current?.focus()
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  const openSource = (next: Source) => {
    setSource(next)
    setInputError('')
    setFeedback('')
    setEditing(!next.text)
    log({ action: 'Opened a document', origin: next.origin })
  }

  const cancelFileRead = () => {
    fileJob.current += 1
    setReading(false)
  }

  const openFile = async (file: File) => {
    const id = ++fileJob.current
    setReading(true)
    setInputError('')
    setFeedback('')
    try {
      const data = await readDocumentFile(file)
      if (id === fileJob.current) openSource({ ...data, origin: data.format === 'csv' ? 'CSV file' : 'TXT file' })
    } catch (fileError) {
      if (id === fileJob.current) setInputError(fileError instanceof Error ? fileError.message : 'This file could not be read.')
    } finally {
      if (id === fileJob.current) setReading(false)
    }
  }

  const dropFile = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    setDragging(false)
    const files = event.dataTransfer.files
    if (files.length === 1) void openFile(files[0])
    else if (files.length > 1) {
      cancelFileRead()
      setInputError('Drop one TXT or CSV file at a time.')
    }
  }

  const editText = (text: string) => {
    cancelFileRead()
    setFeedback('')
    if (text.length > maxDocumentBytes) {
      setInputError('This document exceeds the 1 MiB limit. Split it into smaller documents.')
      return
    }
    setInputError('')
    setSource((current) => ({ ...current, text, origin: 'Pasted text' }))
  }

  const clear = () => {
    cancelFileRead()
    setSource(empty)
    setEditing(true)
    setInputError('')
    setFeedback('Workspace cleared.')
    log({ action: 'Cleared the workspace' })
  }

  const download = () => {
    if (!result || !source.text || reading || inputError) return
    const fileName = 'datavault-sanitized.' + source.format
    const blob = new Blob([result.output], { type: source.format === 'csv' ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    document.body.append(link)
    link.click()
    link.remove()
    const timer = window.setTimeout(() => {
      URL.revokeObjectURL(url)
      downloadUrls.current.delete(url)
    }, 1000)
    downloadUrls.current.set(url, timer)
    setFeedback('Download started.')
    log({ action: 'Exported sanitized output', origin: source.origin, mode, matches: result.total })
  }

  const setCategory = (category: Category) => setEnabled((current) =>
    current.includes(category) ? current.filter((item) => item !== category) : [...current, category],
  )
  const modeInfo = modes.find((choice) => choice.id === mode)!
  const usedCategories = result ? Object.values(result.counts).filter((count) => count > 0).length : 0
  const originalSpans = reading ? [] : result?.originalSpans ?? []
  const output = reading ? '' : result?.output ?? ''
  const violation = inputError || error

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <aside className="sidebar" aria-label="DataVault navigation">
        <button type="button" className="brand" onClick={() => changePage('dashboard')}>
          <img src="/vault.svg" width="37" height="37" alt="" />
          <span>DataVault<small>Privacy workspace</small></span>
        </button>
        <nav aria-label="Workspace">
          <p className="nav-label">Workspace</p>
          {destinations.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" className="nav-item" aria-current={id === page ? 'page' : undefined} onClick={() => changePage(id)}>
              <Icon size={18} aria-hidden="true" /><span>{label}</span>
              {id === page && <ChevronRight className="nav-chevron" size={14} aria-hidden="true" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-card"><span className="privacy-icon"><LockKeyhole size={15} /></span><div><strong>Local by design</strong><p>Files stay in this tab.</p></div></div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="top-bar">
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={13} aria-hidden="true" /><strong>{activePage.label}</strong></div>
          <span className="status-pill"><i /> On-device processing</span>
        </header>
        <main className="main-content" id="main" tabIndex={-1} ref={mainContent}>
          <LazyMotion features={domAnimation} strict>
          <m.div key={page} initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }}>
            {page === 'dashboard' && <Dashboard result={result} enabled={enabled} events={events} onOpen={() => changePage('sanitizer')} />}
            {page === 'audit' && <Audit events={events} result={result} onClear={() => setEvents([])} />}
            {page === 'settings' && <Settings enabled={enabled} onToggle={setCategory} onReset={() => setEnabled(allCategories)} />}
            {page === 'infrastructure' && <Infrastructure />}
            {page === 'sanitizer' && (
              <>
                <section className="hero" aria-labelledby="hero-title">
                  <div className="hero-copy">
                    <span className="hero-kicker"><ScanLine size={15} aria-hidden="true" /> Data sanitizer</span>
                    <h1 id="hero-title">Make it safe to share.</h1>
                    <p>Find personal data in text and CSV files.<br className="hero-break" /> Review the redactions before you export.</p>
                  </div>
                  <div className="hero-art" aria-hidden="true">
                    <span className="orbit orbit-outer" /><span className="orbit orbit-inner" />
                    <span className="vault-tile"><ShieldCheck size={67} strokeWidth={1.1} /></span>
                    <span className="satellite satellite-one"><LockKeyhole size={17} strokeWidth={1.5} /></span>
                    <span className="satellite satellite-two"><FileText size={16} strokeWidth={1.5} /></span>
                    <span className="orbit-dot dot-one" /><span className="orbit-dot dot-two" />
                  </div>
                </section>
                <section className={'workspace' + (dragging ? ' dragging' : '')} aria-labelledby="workspace-title"
                  onDragOver={(event) => {
                    if (event.dataTransfer.types.includes('Files')) {
                      event.preventDefault()
                      event.dataTransfer.dropEffect = 'copy'
                      setDragging(true)
                    }
                  }}
                  onDragLeave={(event) => {
                    if (!event.relatedTarget || !event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false)
                  }}
                  onDrop={dropFile}>
                  <div className="workspace-heading">
                    <div><h2 id="workspace-title">Document workspace</h2><p>Paste text, drop a file, or explore the synthetic sample.</p></div>
                    <div className="workspace-actions">
                      <input ref={fileInput} type="file" hidden accept=".txt,.csv,text/plain,text/csv" onChange={(event) => {
                        const file = event.target.files?.[0]
                        event.target.value = ''
                        if (file) void openFile(file)
                      }} />
                      <button type="button" className="button" onClick={() => { cancelFileRead(); openSource(sample) }}><FlaskConical size={16} /> Load sample</button>
                      <button type="button" className="button upload" onClick={() => fileInput.current?.click()}><Upload size={16} /> Upload file</button>
                    </div>
                  </div>
                  <div className="workspace-toolbar">
                    <div className="mode-controls" role="group" aria-label="Redaction mode">
                      <span className="toolbar-label">Redaction mode</span>
                      <div className="mode-toggle">
                        {modes.map((choice) => (
                          <button key={choice.id} type="button" aria-pressed={choice.id === mode} onClick={() => { setMode(choice.id); setFeedback('') }} title={choice.description}>{choice.label}</button>
                        ))}
                      </div>
                    </div>
                    <label className="format-control"><span className="toolbar-label">Format</span>
                      <select aria-label="Document format" value={source.format} disabled={reading} onChange={(event) => {
                        const format = event.target.value as Format
                        setInputError('')
                        setFeedback('')
                        setSource((current) => ({ ...current, format }))
                      }}><option value="txt">TXT</option><option value="csv">CSV</option></select>
                    </label>
                  </div>
                  {violation && <p className="input-error" role="alert">{violation}</p>}
                  {!enabled.length && <p className="input-error" role="status">All detectors are disabled. Enable a category in Detection settings to redact matches.</p>}
                  <div className="diff-grid" aria-label="Document comparison">
                    <DocumentPanel kind="original" text={source.text} spans={originalSpans} label={source.origin} editable={editing} onEditMode={setEditing} onChange={editText} />
                    <div className="diff-arrow" aria-hidden="true"><ArrowRight size={15} /></div>
                    <DocumentPanel kind="sanitized" text={output} spans={result?.outputSpans ?? []} label={reading ? 'Reading' : error ? 'Needs review' : pending ? 'Scanning' : result ? 'Ready' : 'Waiting'} pending={pending || reading} />
                  </div>
                  <div className="workspace-footer">
                    <div className="document-meta" role="status" aria-live="polite">
                      <span className="meta-dot" />
                      {feedback || (reading ? 'Reading file locally…' : pending ? 'Scanning on this device…' : result
                        ? result.total + (result.total === 1 ? ' match' : ' matches') + ' across ' + usedCategories + (usedCategories === 1 ? ' category' : ' categories')
                        : 'No document loaded')}
                      {source.text && <span className="document-origin">{source.origin}</span>}
                    </div>
                    <div className="workspace-actions">
                      <button type="button" className="button clear" disabled={!source.text && !reading} onClick={clear}><Trash2 size={15} /> Clear</button>
                      <button type="button" className="button primary" disabled={!result || reading || Boolean(inputError)} onClick={download}><ArrowDownToLine size={17} /> Download {source.format.toUpperCase()}</button>
                    </div>
                  </div>
                  {dragging && <div className="drop-overlay" aria-hidden="true"><Upload size={29} /><strong>Drop one TXT or CSV file</strong><span>Up to 1 MiB</span></div>}
                </section>
                <section className="detections" aria-labelledby="detections-title">
                  <div className="section-heading"><div><h2 id="detections-title">Detected entities</h2><p>{modeInfo.description}</p></div><button className="text-button" type="button" onClick={() => changePage('audit')}>View activity <ArrowRight size={15} /></button></div>
                  <CategoryList result={reading ? undefined : result} enabled={enabled} />
                  <p className="validation-note"><CircleHelp size={15} aria-hidden="true" /> Format and checksum checks cannot confirm that an identifier was issued. Review the output before sharing.</p>
                </section>
              </>
            )}
          </m.div>
          </LazyMotion>
        </main>
      </div>
    </div>
  )
}
