import { Preferences, ShortcutReference, ThemeSelect, type Theme } from './components/Preferences'
import {
  Activity, ArrowDownToLine, Cloud,
  FlaskConical, LayoutGrid, LockKeyhole, ScanLine, Settings2, Copy, Eye, Monitor, RotateCw, Trash2, Upload,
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
  const [theme, setTheme] = useState<Theme>(() => {
    const value = document.documentElement.dataset.theme
    return value === 'light' || value === 'dark' ? value : 'system'
  })
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [defaultMode, setDefaultMode] = useState<Mode>('full')
  const [highlights, setHighlights] = useState(true)
  const [scanNumber, rescan] = useState(0)
  const [confirmation, setConfirmation] = useState<'clear' | Source | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (confirmation && !dialog.current?.open) dialog.current?.showModal()
    else if (!confirmation && dialog.current?.open) dialog.current.close()
  }, [confirmation])
  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(''), 3500)
    return () => clearTimeout(timer)
  }, [feedback])
  function changeTheme(next: Theme) {
    setTheme(next)
    document.documentElement.dataset.theme = next
    try {
      if (next === 'system') localStorage.removeItem('datavault.theme')
      else localStorage.setItem('datavault.theme', next)
    } catch { /* The current tab still applies the preference. */ }
  }

  const log = useCallback((event: Omit<AuditEvent, 'id' | 'time'>) => {
    const entry = { ...event, id: ++eventId.current, time: Date.now() }
    setEvents((current) => [...current.slice(-39), entry])
  }, [])

  const request = useMemo(() => ({
    text: source.text,
    format: source.format,
    mode,
    enabled,
  }), [source.text, source.format, mode, enabled, scanNumber])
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
    setMode(defaultMode)
    setSource(next)
    setInputError('')
    setFeedback('Document loaded.')
    setEditing(!next.text)
    log({ action: 'Opened a document', origin: next.origin })
  }

  const replaceDocument = (next: Source) => {
    if (source.text && source.origin !== 'Synthetic sample') setConfirmation(next)
    else openSource(next)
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
      if (id === fileJob.current) replaceDocument({ ...data, origin: data.format === 'csv' ? 'CSV file' : 'TXT file' })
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
    setMode(defaultMode)
    setSource(empty)
    setEditing(true)
    setInputError('')
    setFeedback('Workspace cleared.')
    log({ action: 'Cleared the workspace' })
  }

  const detectorsEnabled = enabled.length > 0
  const canExport = Boolean(detectorsEnabled && result && source.text && !reading && !inputError)
  const download = () => {
    if (!result || !canExport) return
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

  const copyOutput = async () => {
    if (!result || !canExport) return
    try {
      await navigator.clipboard.writeText(result.output)
      setFeedback('Sanitized output copied.')
    } catch {
      setFeedback('Clipboard access failed. Select the sanitized text and copy it manually.')
    }
  }
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (page !== 'sanitizer' || confirmation || event.defaultPrevented || event.isComposing ||
          event.altKey || !(event.metaKey || event.ctrlKey)) return
      const typing = event.target instanceof HTMLElement && (event.target.matches('input, textarea, select') || event.target.isContentEditable)
      const key = event.key.toLowerCase()
      if (key === 'enter' && !event.shiftKey && source.text && !reading) rescan(n => n + 1)
      else if (key === 'c' && event.shiftKey && !typing && canExport) void copyOutput()
      else if (key === 'o' && !event.shiftKey && !typing) fileInput.current?.click()
      else if (key === 'backspace' && event.shiftKey && !typing && source.text) setConfirmation('clear')
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  })
  const setCategory = (category: Category) => setEnabled((current) =>
    current.includes(category) ? current.filter((item) => item !== category) : [...current, category],
  )
  const usedCategories = result ? Object.values(result.counts).filter((count) => count > 0).length : 0
  const originalSpans = reading ? [] : result?.originalSpans ?? []
  const output = reading || !detectorsEnabled ? '' : result?.output ?? ''
  const outputLabel = reading ? 'Reading' : error ? 'Needs review' : !detectorsEnabled ? 'Detectors disabled'
    : pending ? 'Scanning' : result ? 'Ready' : 'Waiting'
  const violation = inputError || error
  useEffect(() => { if (violation) setFeedback(violation) }, [violation])

  return (
    <div className="app-shell" data-reduced={reduced}>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="masthead">
        <button type="button" className="brand" onClick={() => changePage('dashboard')}>
          <img src="/vault.svg" width="28" height="28" alt="" />
          <span>DataVault</span>
        </button>
        <nav aria-label="Workspace">

          {destinations.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" className="nav-item" aria-current={id === page ? 'page' : undefined} onClick={() => changePage(id)}>
              <Icon size={18} aria-hidden="true" /><span>{label}</span>

            </button>
          ))}
        </nav>
        <label className="appearance"><Monitor size={15} /><ThemeSelect theme={theme} change={changeTheme} label="Quick theme" /></label>
      </header>
      <div className="main-shell">
        <main className="main-content" id="main" tabIndex={-1} ref={mainContent}>
          <div key={page}>
            {page === 'dashboard' && <Dashboard result={result} enabled={enabled} events={events} onOpen={() => changePage('sanitizer')} />}
            {page === 'audit' && <Audit events={events} result={result} onClear={() => setEvents([])} />}
            {page === 'settings' && <Settings enabled={enabled} onToggle={setCategory} onReset={() => setEnabled(allCategories)} appearance={<Preferences {...{ theme, changeTheme, reduced, setReduced, defaultMode, setDefaultMode, highlights, setHighlights }} />} shortcuts={<ShortcutReference />} />}
            {page === 'infrastructure' && <Infrastructure />}
            {page === 'sanitizer' && (
              <>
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
                    <div><h1 id="workspace-title">Document workspace</h1><p>Paste text or drop a TXT or CSV file to begin.</p></div>
                    <div className="workspace-actions">
                      <input ref={fileInput} type="file" hidden accept=".txt,.csv,text/plain,text/csv" onChange={(event) => {
                        const file = event.target.files?.[0]
                        event.target.value = ''
                        if (file) void openFile(file)
                      }} />
                      <button type="button" className="button" onClick={() => { cancelFileRead(); replaceDocument(sample) }}><FlaskConical size={16} /> Load sample</button>
                      <button type="button" className="button upload" onClick={() => fileInput.current?.click()}><Upload size={16} /> Upload file</button>
                    </div>
                  </div>
                  <div className="workbench"><div className="editor"><div className="workspace-toolbar">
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
                  {!detectorsEnabled && <p className="input-error" role="status">All detectors are disabled. Enable a category to redact and export this document.</p>}
                  <div className="diff-grid" aria-label="Document comparison">
                    <DocumentPanel kind="original" text={source.text} spans={highlights ? originalSpans : []} label={source.origin} editable={editing} onEditMode={setEditing} onChange={editText} />

                    <DocumentPanel kind="sanitized" text={output} spans={highlights ? result?.outputSpans ?? [] : []} label={outputLabel} pending={reading || (detectorsEnabled && pending)} />
                  </div>
                  <div className="workspace-footer">
                    <div className="document-meta" role="status" aria-live="polite">
                      <span className="meta-dot" />
                      {(reading ? 'Reading file locally…' : error ? 'Scan failed' : pending ? 'Scanning on this device…' : result
                        ? result.total + (result.total === 1 ? ' match' : ' matches') + ' across ' + usedCategories + (usedCategories === 1 ? ' category' : ' categories')
                        : 'No document loaded')}
                      {source.text && <span className="document-origin">{source.origin}</span>}
                    </div>
                    <div className="workspace-actions">
                      <button type="button" className="button clear" disabled={!source.text && !reading} onClick={() => setConfirmation('clear')}><Trash2 size={15} /> Clear</button>
                      <button type="button" className="button" disabled={!canExport} onClick={copyOutput}><Copy size={15} />Copy</button>
                      <button type="button" className="button primary" disabled={!canExport} onClick={download}><ArrowDownToLine size={17} /> Download {source.format.toUpperCase()}</button>
                    </div>
                  </div>
                  </div>
                  {dragging && <div className="drop-overlay" aria-hidden="true"><Upload size={29} /><strong>Drop one TXT or CSV file</strong><span>Up to 1 MiB</span></div>}
                <aside className="detections" aria-labelledby="detections-title">
                  <div className="section-heading"><h2 id="detections-title">Inspection</h2><ScanLine size={17} /></div>
                  <div className="match-count"><strong>{error ? '—' : reading || pending ? '…' : result?.total ?? 0}</strong><span>detected matches</span></div>
                  <div className="inspector-head"><span>Detector / check</span><span>Count</span></div>
                  <CategoryList result={reading ? undefined : result} enabled={enabled} onToggle={setCategory} />
                  <button className="inspector-button" aria-pressed={highlights} onClick={() => setHighlights(!highlights)}><Eye size={15} /> Highlights <b>{highlights ? 'On' : 'Off'}</b></button>
                  <button className="inspector-button" disabled={!source.text || reading || pending} onClick={() => rescan(n => n + 1)}><RotateCw size={15} /> Process document</button>
                  <button className="inspector-button" onClick={() => changePage('audit')}><Activity size={15} /> View activity</button>
                </aside></div></section>
                <footer className="footnote"><LockKeyhole size={14} /> Processed on this device <span>Format and checksum checks do not verify identity.</span></footer>
              </>
            )}
          </div>
        </main>
        {feedback && <div className="toast" aria-live="polite">{feedback}</div>}
        <dialog ref={dialog} aria-labelledby="confirm-title" onCancel={() => setConfirmation(null)}>
          <h2 id="confirm-title">{confirmation === 'clear' ? 'Clear workspace?' : 'Replace this document?'}</h2>
          <p>The current document and its sanitized output will be removed from this tab.</p>
          <div className="workspace-actions"><button className="button" autoFocus onClick={() => setConfirmation(null)}>Cancel</button>
          <button className="button primary" onClick={() => {
            if (confirmation === 'clear') clear()
            else if (confirmation) openSource(confirmation)
            setConfirmation(null)
          }}>{confirmation === 'clear' ? 'Clear document' : 'Replace document'}</button></div>
        </dialog>
      </div>
    </div>
  )
}
