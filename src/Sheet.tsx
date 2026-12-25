import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { layout } from './text'

type Props = {
  body: string
  printed?: boolean
  mine: ReadonlySet<number>
  theirs?: ReadonlySet<number>
  missed?: ReadonlySet<number>
  /** What is wrong, printed after the last word of a missed mistake. */
  notes?: ReadonlyMap<number, string>
  /** Words I marked that were fine. */
  stray?: ReadonlySet<number>
  onToggle?: (word: number) => void
}

// A few hand-drawn loops, so a page of circles does not look stamped.
const LOOPS = [
  'M52 5C24 3 4 11 4 21s22 15 49 14 44-7 43-17S74 3 41 7',
  'M44 6C18 6 3 14 5 23s26 13 50 12 42-8 41-18S70 2 36 8',
  'M58 4C30 1 5 9 4 20s20 17 47 15 46-6 45-17S80 5 47 5',
]

/** The page being checked. Red loop: you. Blue line: the other reader. Yellow: nobody. */
export function Sheet({ body, printed, mine, theirs, missed, notes, stray, onToggle }: Props) {
  const lines = useMemo(() => layout(body), [body])
  const last = (lines.at(-1)?.words.at(-1)?.n ?? 0)
  const [at, setAt] = useState(0)
  const root = useRef<HTMLDivElement>(null)

  const move = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 8, ArrowUp: -8, Home: -last, End: last }[e.key]
    if (!step || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    e.preventDefault()
    const next = Math.min(last, Math.max(0, at + step))
    setAt(next)
    root.current?.querySelector<HTMLElement>(`[data-n="${next}"]`)?.focus()
  }

  return (
    <div className={printed ? 'sheet printed' : 'sheet'} ref={root} role="group" aria-label="The page to check" aria-describedby={onToggle && 'keys'} onKeyDown={onToggle && move}>
      {onToggle && <p id="keys" className="keys">Move with the arrow keys. Press Enter to mark a word.</p>}
      {lines.map((line, i) => {
        const Tag = line.kind === 'title' || line.kind === 'heading' ? 'h2' : 'p'
        return (
          <Tag key={i} className={`line ${line.kind}${line.gap ? ' gap' : ''}`}>
            {line.words.map(w => {
              const me = mine.has(w.n), them = theirs?.has(w.n), nobody = missed?.has(w.n)
              const marks = <>
                {nobody && <span className="highlighter" aria-hidden="true" />}
                <span className="ink">{w.text}</span>
                {them && <svg className="line-mark" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M2 5c20-4 34 3 50 0s30-3 46 1" /></svg>}
                {me && <svg className={stray?.has(w.n) ? 'loop-mark stray' : 'loop-mark'} viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d={LOOPS[w.n % LOOPS.length]} /></svg>}
              </>
              const note = [me && (stray?.has(w.n) ? 'marked by you, but fine' : 'marked by you'), them && 'marked by the other reader', nobody && 'missed by both'].filter(Boolean).join(', ')
              return <span key={w.n}>{onToggle
                ? <button type="button" className="word" data-n={w.n} aria-pressed={me} tabIndex={w.n === at ? 0 : -1}
                    onFocus={() => setAt(w.n)} onClick={() => onToggle(w.n)}>{marks}</button>
                : <span className="word" data-n={w.n}>{marks}{note && <span className="sr"> ({note})</span>}</span>}{notes?.has(w.n) && <span className="margin-note">{notes.get(w.n)}</span>} </span>
            })}
          </Tag>
        )
      })}
    </div>
  )
}
