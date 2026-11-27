import { Braces, FileCheck2, FileText } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { categories, type Span } from '../core/types'

const previewLimit = 65_536
const highlightLimit = 1_000

function HighlightedText({ text, spans }: { text: string; spans: Span[] }) {
  const displayed = text.slice(0, previewLimit)
  const visibleSpans = spans.slice(0, highlightLimit).filter((span) => span.end <= displayed.length)
  let cursor = 0
  const pieces = visibleSpans.map(({ start, end, category }) => {
    const before = displayed.slice(cursor, start)
    cursor = end
    const info = categories[category]
    return <span key={start}>{before}<mark className={'tone-' + info.color} title={info.label}>{displayed.slice(start, end)}</mark></span>
  })
  const truncated = text.length > displayed.length || spans.length > highlightLimit
  return (
    <>
      <pre className="document-text" tabIndex={0}>{pieces}{displayed.slice(cursor)}</pre>
      {truncated && <p className="preview-note">Preview limited to 64K characters and 1,000 highlights.</p>}
    </>
  )
}

interface PanelProps {
  kind: 'original' | 'sanitized'
  text: string
  spans: Span[]
  label: string
  editable?: boolean
  onEditMode?: (edit: boolean) => void
  onChange?: (text: string) => void
  pending?: boolean
}

export function DocumentPanel({ kind, text, spans, label, editable, onEditMode, onChange, pending }: PanelProps) {
  const original = kind === 'original'
  const editor = useRef<HTMLTextAreaElement>(null)
  const focusRequested = useRef(false)
  useLayoutEffect(() => {
    if (editable && focusRequested.current) {
      editor.current?.focus()
      focusRequested.current = false
    }
  }, [editable])

  return (
    <section className={'document-panel ' + kind} aria-labelledby={kind + '-title'}>
      <header className="document-header">
        <span className="document-icon">{original ? <FileText size={17} /> : <FileCheck2 size={17} />}</span>
        <h3 id={kind + '-title'}>{original ? 'Original input' : 'Sanitized output'}</h3>
        {original ? (
          <div className="view-toggle" role="group" aria-label="Original document view">
            <button type="button" aria-pressed={Boolean(editable)} onClick={() => {
              if (!editable) focusRequested.current = true
              onEditMode?.(true)
            }}>Edit</button>
            <button type="button" aria-pressed={!editable} onClick={() => onEditMode?.(false)}>Highlights</button>
          </div>
        ) : <span className={'output-label' + (text ? ' ready' : '')}><i />{label}</span>}
      </header>
      {original && editable ? (
        <textarea
          ref={editor}
          className="document-text"
          aria-label="Original text"
          placeholder="Paste your text or CSV here…"
          value={text}
          onChange={(event) => onChange?.(event.target.value)}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          translate="no"
        />
      ) : text ? <HighlightedText text={text} spans={spans} /> : (
        <div className="empty-document">
          {original ? <FileText size={22} /> : <Braces size={22} />}
          <span>{original ? 'Your document will appear here.' : pending ? 'Scanning on this device…' : 'Sanitized text will appear here.'}</span>
        </div>
      )}
    </section>
  )
}
