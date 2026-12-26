import { useEffect, useMemo, useRef, useState } from 'react'
import body from './sample-body.txt?raw'
import { layout } from './text'
import sample from './sample.json'
import { ask, backend, draft, Failure, readerKey, keep, recall } from './api'
import { estimate, vague } from './estimate'
import { Sheet } from './Sheet'
import { HandIn } from './HandIn'
import { Verdict } from './Verdict'
import { Link } from './App'

type Answer = { n: number; words: number[]; wrong: string; fix: string; why: string }
type Partner = { label: string; words: number[] }
const WORDS = layout(body).reduce((n, l) => n + l.words.length, 0)

type Pair = { found: number; shared: number; hidden: number }
type Outcome = { answers: Answer[]; partner: Partner; pairs: Pair[]; caught: Map<number, number>; recorded: boolean }
type Peek = { status: 'asking' | 'refused' | 'asleep' }

const { id, pageKey } = sample
const SAVED = `marks:${id}`
const hits = (answers: Answer[], words: Iterable<number>) => {
  const set = new Set(words)
  return new Set(answers.filter(a => a.words.some(w => set.has(w))).map(a => a.n))
}

async function results(reader: string): Promise<Outcome> {
  const db = backend({ page: pageKey, reader })
  const [answers, partners, pairs, tally] = await Promise.all([
    ask<Answer[]>(db.from('answers').select('n,words,wrong,fix,why').eq('page_id', id).order('n')),
    ask<Partner[]>(db.rpc('sample_partner', { p_page: id })),
    ask<Pair[]>(db.rpc('sample_pairs', { p_page: id })),
    ask<{ n: number; readers: number; total: number }[]>(db.rpc('sample_tally', { p_page: id })),
  ])
  if (!answers.length || !partners[0]) throw new Failure('not_sealed')
  const caught = new Map(tally.filter(t => t.total >= 10).map(t => [t.n, Math.round((100 * t.readers) / t.total)]))
  return { answers, partner: partners[0], pairs, caught, recorded: false }
}

async function recorded(): Promise<Outcome> {
  const { default: copy } = await import('./recorded.json')
  return { ...copy, pairs: [], caught: new Map(), recorded: true }
}

export function Sample() {
  const [saved] = useState(() => draft.load(id)), [marks, setMarks] = useState(saved.marks)
  const [outcome, setOutcome] = useState<Outcome>()
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  const [practice, setPractice] = useState<Outcome>()
  const [peek, setPeek] = useState<Peek>()
  const [note, setNote] = useState('')
  const panel = useRef<HTMLElement>(null), opened = useRef(performance.now() - saved.seconds * 1000)
  const seconds = () => Math.round((performance.now() - opened.current) / 1000)

  // Someone who has already handed in sees their result, not a second go at the same flyer.
  useEffect(() => {
    const saved = recall(SAVED)
    if (!saved) return
    let live = true
    results(readerKey(id)).then(r => {
      if (!live) return
      setMarks(new Set(JSON.parse(saved) as number[])); setOutcome(r)
    }).catch(() => { /* not handed in, or asleep: start fresh */ })
    return () => { live = false }
  }, [])

  const toggle = (w: number) => {
    setNote('')
    setMarks(old => { const next = new Set(old); if (!next.delete(w)) next.add(w); draft.save(id, next, seconds()); return next })
  }

  async function handIn() {
    if (!marks.size) { setNote('Tap at least one word first.'); return }
    setBusy(true)
    const words = [...marks]
    try {
      if (practice) { setOutcome(practice); return }
      const reader = readerKey(id)
      try {
        await ask(backend({ page: pageKey, reader }).rpc('seal_marks', { p_page: id, p_label: 'Visitor', p_words: words, p_seconds: seconds() }))
      } catch (e) { if (!(e instanceof Failure) || e.message === 'offline') throw e }
      keep(SAVED, JSON.stringify(words))
      setOutcome(await results(reader))
    } catch { setOutcome(await recorded()) }
    finally {
      setBusy(false)
      requestAnimationFrame(() => {
        panel.current?.querySelector('h2')?.focus({ preventScroll: true })
        if (innerWidth < 900) panel.current?.scrollIntoView({ block: 'start' })
      })
    }
  }

  async function tryPeek() {
    setPeek({ status: 'asking' })
    try {
      const rows = await ask<unknown[]>(backend({ page: pageKey, reader: readerKey(id) }).from('marks').select('word').limit(5))
      setPeek({ status: rows.length ? 'asleep' : 'refused' })
    } catch { setPeek({ status: 'asleep' }) }
  }

  const score = useMemo(() => {
    if (!outcome) return
    const mine = hits(outcome.answers, marks), theirs = hits(outcome.answers, outcome.partner.words)
    const both = [...mine].filter(n => theirs.has(n)).length
    const missed = outcome.answers.filter(a => !mine.has(a.n) && !theirs.has(a.n))
    const real = new Set(outcome.answers.flatMap(a => a.words))
    return { mine, theirs, both, missed, stray: [...marks].filter(w => !real.has(w)).length }
  }, [outcome, marks])

  // Draw each planted mistake as one thing: if I tapped "Saturday" and the AI tapped the date, both marks cover both words.
  const drawn = useMemo(() => {
    if (!outcome || !score) return
    const theirs = new Set(outcome.partner.words), mine = new Set(marks)
    for (const a of outcome.answers) {
      const touched = a.words.filter(w => marks.has(w) || theirs.has(w))
      if (score.mine.has(a.n)) touched.forEach(w => mine.add(w))
      if (score.theirs.has(a.n)) touched.forEach(w => theirs.add(w))
    }
    const real = new Set(outcome.answers.flatMap(a => a.words))
    return { mine, theirs, stray: new Set([...marks].filter(w => !real.has(w))),
      missed: new Set(shown ? score.missed.flatMap(a => a.words) : []),
      notes: new Map(shown ? score.missed.map(a => [a.words.at(-1)!, a.why] as const) : []) }
  }, [outcome, score, marks, shown])
  const reveal = () => {
    setShown(true)
    requestAnimationFrame(() => document.querySelector('.highlighter')?.scrollIntoView({ block: 'center' }))
  }
  const again = () => { setPractice(outcome); setOutcome(undefined); setShown(false); setMarks(new Set()); setPeek(undefined); scrollTo(0, 0) }

  return <section className="check">
    <div className="intro">
      <h1>What did you both miss?</h1>
      <p>An AI has already proofread this flyer, and it is about to be printed. Tap everything that is wrong, facts included. Then see how many mistakes are <em>still hiding</em> from both of you.</p>
    </div>
    <Sheet body={body} printed mine={drawn?.mine ?? marks} theirs={drawn?.theirs} missed={drawn?.missed} notes={drawn?.notes} stray={drawn?.stray} onToggle={outcome ? undefined : toggle} />

    <aside className={outcome ? 'panel' : 'panel still-reading'} ref={panel} aria-label={outcome ? 'Result' : 'Your marks'}>
      {!outcome || !score ? <>
        <h2>You are the second reader</h2>
        <p>{practice ? 'This is practice, so these marks will not be saved.' : 'You cannot see what the AI marked until you hand in your own marks.'}</p>
        <HandIn count={marks.size} busy={busy} onHandIn={handIn}>{note && <p className="error" role="alert">{note}</p>}</HandIn>
        {!practice && <button type="button" className="text-button" onClick={tryPeek}>Ask for its marks anyway</button>}
        <div role="status">{peek && peek.status !== 'asking' && (peek.status === 'refused'
          ? <div className="reply"><p>The database refused. It sent back an empty list: <code>[]</code></p>
            <p>It keeps the AI’s marks sealed until yours are in. If you could copy, the count would mean nothing.</p></div>
          : <p className="reply">The database is not answering right now, so there is nothing to ask for.</p>)}</div>
      </> : <>
        <h2 tabIndex={-1}>You and the AI</h2>
        {outcome.recorded && <p className="reply">The database is not answering right now, so your marks were not saved. The AI’s marks are the same ones.</p>}
        <Verdict me={score.mine.size} them={score.theirs.size} both={score.both} words={WORDS} them_label="The AI">
          {!shown && <button type="button" className="button" onClick={reveal}>Show what you both missed</button>}
        </Verdict>
        {shown && <Truth extra={[...score.mine].filter(n => !score.theirs.has(n)).length} missed={score.missed} me={score.mine.size} them={score.theirs.size} both={score.both} caught={outcome.caught} />}
        {shown && <p className="aside">The AI is GLM-5. These are the marks it made on this flyer, unedited.</p>}
        {score.stray > 0 && <p className="aside">{score.stray === 1 ? 'One word you marked was fine. It has a dashed circle and does not count.' : `${score.stray} words you marked were fine. They have dashed circles and do not count.`}</p>}
        {shown && <>
          <Record pairs={outcome.pairs} ai={score.theirs.size} />
          <div className="next"><Link href="/new" className="button">Check your own page</Link>
            <button type="button" className="text-button" onClick={again}>Read the flyer again, just for practice</button></div>
        </>}
      </>}
    </aside>
  </section>
}

function Truth({ extra, missed, me, them, both, caught }: { extra: number; missed: Answer[]; me: number; them: number; both: number; caught: Map<number, number> }) {
  const e = estimate(me, them, both, WORDS), loose = !!e && vague(e, me + them - both), guess = e && (loose ? `at least ${e.low}` : `about ${e.hidden}`)
  return <div className="truth">
    <h3>{missed.length ? `${missed.length} ${missed.length === 1 ? 'was' : 'were'} still hiding` : 'Nothing was hiding'}</h3>
    <p>{!e ? '' : !loose && missed.length === e.hidden ? 'The estimate was right.' : missed.length >= e.low && missed.length <= e.high
      ? `The estimate was ${guess}${loose ? '' : `, with a range of ${e.low} to ${e.high}`}.` : `The estimate was ${guess}, so this time it was wrong.`}
      {extra > 0 && ` You caught ${extra} that the AI missed.`}</p>
    <ul>{missed.map(a => <li key={a.n}><mark>{a.wrong}</mark> <span>{a.why} It should be {a.fix}.{caught.has(a.n) && ` ${caught.get(a.n)}% of visitors caught it.`}</span></li>)}</ul>
  </div>
}

/** The estimate's running score on real visitors. Shown only once there are enough of them to mean something. */
function Record({ pairs, ai }: { pairs: Pair[]; ai: number }) {
  const usable = useMemo(() => {
    const known = new Map<string, number | undefined>()   // hundreds of visitors, but only a few different results
    return pairs.flatMap(p => {
      const key = `${p.found} ${p.shared}`
      if (!known.has(key)) known.set(key, estimate(p.found + p.shared - ai, ai, p.shared, WORDS)?.hidden)
      const guess = known.get(key)
      return guess === undefined ? [] : [{ guess, really: p.hidden }]
    })
  }, [pairs, ai])
  if (usable.length < 10) return null
  const mean = (f: (p: { guess: number; really: number }) => number) => (usable.reduce((s, p) => s + f(p), 0) / usable.length).toFixed(1)
  return <p className="aside">Over the last {usable.length} visitors who agreed with the AI on something, this estimate was off by {mean(p => Math.abs(p.really - p.guess))} mistakes on average. Assuming nothing was left would have been off by {mean(p => p.really)}.</p>
}
