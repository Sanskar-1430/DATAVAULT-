import { Braces, FileCheck2, FileText } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { categories, type Span } from '../core/types'

const previewLimit = 65_536
const highlightLimit = 1_000

function describeMatch({ category, validation }: Span) {
  const label = categories[category].label
  if (!validation) return label

  const checks = [validation.formatValid ? 'format valid' : 'format invalid']
  if (validation.checksumValid !== undefined) checks.push(validation.checksumValid ? 'Verhoeff passed' : 'Verhoeff failed')
  if (validation.numberingPlanValid !== undefined) {
    checks.push(validation.numberingPlanValid ? 'numbering plan valid' : 'numbering plan invalid')
  }
  return [label, ...checks].join(' · ')
}

function HighlightedText({ text, spans }: { text: string; spans: Span[] }) {
  const displayed = text.slice(0, previewLimit)
  const visibleSpans = spans.slice(0, highlightLimit).filter((span) => span.end <= displayed.length)
  const lines: React.ReactNode[][] = [[]]
  let cursor = 0
  function append(value: string, span?: Span) {
    const parts = value.split('\n')
    for (const [index, part] of parts.entries()) {
      if (lines.length > 500) break
      if (index) lines.push([])
      const line = lines[lines.length - 1]
      if (part) {
        line.push(span
          ? <mark key={line.length} className={'tone-' + categories[span.category].color} title={describeMatch(span)}>{part}</mark>
          : part)
      }
    }
  }
  for (const span of visibleSpans) {
    append(displayed.slice(cursor, span.start))
    append(displayed.slice(span.start, span.end), span)
    cursor = span.end
  }
  append(displayed.slice(cursor))
  const truncated = lines.length > 500 || text.length > displayed.length || spans.length > highlightLimit
  return (
    <>
      <pre className="document-text" tabIndex={0}>{lines.slice(0, 500).map((line, i) => <span key={i} className="code-line"><span className="line-number" aria-hidden="true" data-line={i + 1} /><span>{line}{i + 1 < lines.length ? '\n' : ''}</span></span>)}</pre>
      {truncated && <p className="preview-note">Preview limited to 500 lines, 64K characters and 1,000 highlights.</p>}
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
