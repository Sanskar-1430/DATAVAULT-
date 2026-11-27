import { modes, type Mode } from '../core/types'

export type Theme = 'system' | 'dark' | 'light'
export const themeNames = { system: 'System default', dark: 'Dark mode', light: 'Light mode' }
export function ThemeSelect({ theme, change, label }: { theme: Theme; change: (value: Theme) => void; label: string }) {
  return <select aria-label={label} value={theme} onChange={e => change(e.target.value as Theme)}>
    {Object.entries(themeNames).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
  </select>
}

export type PreferencesProps = {
  theme: Theme; changeTheme: (value: Theme) => void
  reduced: boolean; setReduced: (value: boolean) => void
  defaultMode: Mode; setDefaultMode: (value: Mode) => void
  highlights: boolean; setHighlights: (value: boolean) => void
}

export function Preferences(p: PreferencesProps) {
  return <section className="data-section"><h2>Appearance & behavior</h2>
    <label className="setting-row">Theme <ThemeSelect theme={p.theme} change={p.changeTheme} label="Settings theme" /></label>
    <label className="setting-row">Reduce motion <input type="checkbox" checked={p.reduced} onChange={e => p.setReduced(e.target.checked)} /></label>
    <label className="setting-row"><span>Default redaction mode<small>Applies when opening or starting a document.</small></span><select value={p.defaultMode} onChange={e => p.setDefaultMode(e.target.value as Mode)}>{modes.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
    <label className="setting-row">Highlight detected values <input type="checkbox" checked={p.highlights} onChange={e => p.setHighlights(e.target.checked)} /></label>
  </section>
}

export function ShortcutReference() {
  return <section className="data-section"><h2>Keyboard shortcuts</h2>
    {[['Process document','Ctrl / ⌘ + Enter'],['Copy sanitized output','Ctrl / ⌘ + Shift + C'],['Open file picker','Ctrl / ⌘ + O'],['Clear workspace','Ctrl / ⌘ + Shift + Backspace'],['Dismiss dialog or menu','Esc']].map(([label,key]) => <div className="setting-row" key={key}>{label}<kbd>{key}</kbd></div>)}
    <p className="privacy-note">Document contents and aliases stay in tab memory. Only your theme preference is saved. Copy and download send sanitized output to your clipboard or device.</p>
  </section>
}
