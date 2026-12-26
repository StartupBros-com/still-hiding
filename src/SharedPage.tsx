import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ask, backend, draft, Failure, keep, readerKey, recall } from './api'
import { briskSeconds, layout, spots, type Spot } from './text'
import { Sheet } from './Sheet'
import { HandIn } from './HandIn'
import { Verdict } from './Verdict'
import { estimate } from './estimate'
import { go, Link } from './App'

type Page = { title: string; body: string; expires_at: string }
type Read = { id: number; label: string; seconds: number | null; words: number[] }
type State =
  | { at: 'loading' } | { at: 'gone' } | { at: 'offline' }
  | { at: 'reading'; page: Page; ready: number }
  | { at: 'full'; page: Page }
  | { at: 'waiting'; page: Page; mine: number[] }
  | { at: 'done'; page: Page; reads: [Read, Read]; ruled: Map<number, boolean> }

export function SharedPage({ id }: { id: string }) {
  const [state, setState] = useState<State>({ at: 'loading' })
  const [saved] = useState(() => draft.load(id)), [marks, setMarks] = useState(saved.marks)
  const [name, setName] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const opened = useRef(0), [rushing, setRushing] = useState(0)
  const nameless = error === NO_NAME && !name.trim()
  const elapsed = () => Math.round((performance.now() - opened.current) / 1000)
  const pageKey = useMemo(() => location.hash.slice(1), [])
  const owner = recall(`owner:${id}`), myRead = Number(recall(`read:${id}`) ?? 0)
  const db = useMemo(() => { try { return backend({ page: pageKey, reader: readerKey(id), owner }) } catch { return undefined } }, [id, pageKey, owner])

  const load = useCallback(async () => {
    if (!db) return setState({ at: 'offline' })
    try {
      const [pages, count, reads, verdicts] = await Promise.all([
        ask<Page[]>(db.from('pages').select('title,body,expires_at').eq('id', id)),
        ask<number>(db.rpc('sealed_count', { p_page: id })),
        // One request for both, so a hand-in landing halfway cannot show a reader with no marks.
        ask<(Omit<Read, 'words'> & { marks: { word: number }[] })[]>(db.from('reads').select('id,label,seconds,marks(word)').eq('page_id', id).order('id')),
        ask<{ word: number; is_real: boolean }[]>(db.from('verdicts').select('word,is_real').eq('page_id', id)),
      ])
      const page = pages[0]
      if (!page) return setState({ at: 'gone' })
      const full = reads.map(({ marks, ...r }) => ({ ...r, words: marks.map(m => m.word).sort((a, b) => a - b) }))
      const [first, second] = full.sort((a, b) => Number(b.id === myRead) - Number(a.id === myRead))
      if (first && second) return setState({ at: 'done', page, reads: [first, second], ruled: new Map(verdicts.map(v => [v.word, v.is_real])) })
      if (first) return setState({ at: 'waiting', page, mine: first.words })
      setState(count >= 2 ? { at: 'full', page } : { at: 'reading', page, ready: count })
    } catch { setState(s => (s.at === 'loading' ? { at: 'offline' } : s)) }
  }, [db, id, myRead])

  useEffect(() => { void load() }, [load])
  useEffect(() => { if (state.at === 'reading' && !opened.current) opened.current = performance.now() - saved.seconds * 1000 }, [state.at, saved])
  useEffect(() => {
    if (state.at !== 'waiting') return
    const t = setInterval(() => { if (!document.hidden) void load() }, 5000)
    return () => clearInterval(t)
  }, [state.at, load])

  if (state.at === 'loading') return <section className="plain"><p role="status">Opening the page…</p></section>
  if (state.at === 'gone') return <section className="plain"><h1>This page is not here</h1>
    <p>It may have been deleted, or part of the link may be missing. Ask for the whole link, including everything after the # sign.</p>
    <p><Link href="/">Try the sample flyer instead</Link></p></section>
  if (state.at === 'offline') return <section className="plain"><h1>Unable to open the page</h1><p>The database is not answering. Your page is safe. Try again in a few minutes.</p>
    <button type="button" className="button" onClick={() => { setState({ at: 'loading' }); void load() }}>Try again</button></section>

  const { page } = state

  async function handIn(anyway = false) {
    if (!name.trim()) { setError(NO_NAME); document.getElementById('name')?.focus(); return }
    const seconds = elapsed()
    if (!anyway && seconds < briskSeconds(wordCount(page.body))) { setError(''); setRushing(Math.max(1, seconds)); return }
    setRushing(0); setBusy(true); setError('')
    try {
      const read = await ask<number>(db!.rpc('seal_marks', { p_page: id, p_label: name, p_words: [...marks], p_seconds: seconds }))
      keep(`read:${id}`, String(read)); await load(); scrollTo(0, 0)
      requestAnimationFrame(() => document.querySelector<HTMLElement>('.panel h2')?.focus({ preventScroll: true }))
    } catch (e) {
      if (e instanceof Failure && e.message === 'page_full') await load()
      else if (e instanceof Failure && e.message === 'too_many_marks') setError('Mark 300 words or fewer.')
      else setError('Unable to hand in your marks. They are still here. Try again in a minute.')
    } finally { setBusy(false) }
  }

  async function rule(spot: Spot, real: boolean) {
    if (state.at !== 'done') return
    const before = state.ruled
    setState({ ...state, ruled: new Map(before).set(spot.words[0]!, real) }); setError('')
    try { await ask(db!.rpc('judge_mark', { p_page: id, p_word: spot.words[0], p_real: real })) }
    catch { setState({ ...state, ruled: before }); setError('Unable to save that. Try again.') }
  }

  async function remove() {
    if (!confirm('Delete this page and both sets of marks? This cannot be undone.')) return
    try { await ask(db!.rpc('delete_page', { p_page: id })); go('/') } catch { setError('Unable to delete the page. Try again in a minute.') }
  }

  const both = state.at === 'done' ? spots(state.reads[0].words, state.reads[1].words) : []
  const mine = state.at === 'done' ? new Set(both.filter(s => s.mine).flatMap(s => s.words)) : state.at === 'waiting' ? new Set(state.mine) : marks
  return <section className="check">
    <div className="intro"><h1>{page.title}</h1></div>
    <Sheet body={page.body} mine={mine} theirs={state.at === 'done' ? new Set(both.filter(s => s.theirs).flatMap(s => s.words)) : undefined}
      onToggle={state.at === 'reading' ? w => setMarks(old => { const next = new Set(old); if (!next.delete(w)) next.add(w); draft.save(id, next, elapsed()); return next }) : undefined} />
    <aside className={state.at === 'done' ? 'panel' : 'panel still-reading'} aria-label={state.at === 'done' ? 'Result' : 'Your marks'}>
      {state.at === 'reading' && <>
        <h2>{state.ready ? 'The other reader is done' : 'You are the first reader'}</h2>
        <p>Tap every word that looks wrong. If a word is missing, tap the word after the gap.{state.ready > 0 && ' You will see their marks when you hand in yours.'} Take your time: the result says if either of you rushed.</p>
        <label htmlFor="name">Your name</label>
        <input id="name" name="name" autoComplete="given-name" maxLength={60} value={name} onChange={e => setName(e.target.value)} aria-invalid={nameless} aria-describedby={nameless ? 'problem' : undefined} />
        {nameless && <p id="problem" className="error" role="alert">{error}</p>}
        <HandIn count={marks.size} busy={busy} onHandIn={() => handIn()}>
          {rushing > 0 && <div className="reply" role="alert"><p>That took {rushing === 1 ? 'a second' : `${rushing} seconds`}. Reading this page once takes about {briskSeconds(wordCount(page.body))}. A quick look finds the easy mistakes and makes the page seem cleaner than it is.</p>
            <button type="button" className="button" onClick={() => setRushing(0)}>Keep reading</button>
            <button type="button" className="text-button" onClick={() => handIn(true)}>Hand in anyway</button></div>}
          {error && error !== NO_NAME && <p className="error" role="alert">{error}</p>}
        </HandIn>
      </>}
      {state.at === 'full' && <><h2>Two people have already checked this page</h2><p>Ask whoever sent you the link for the result.</p></>}
      {state.at === 'waiting' && <><h2 tabIndex={-1}>Your marks are in</h2><p>Now send this link to one other person. Do not tell them what you found. The result appears here when they hand in theirs.</p><Copy /></>}
      {state.at === 'done' && <Done state={state} isReader={state.reads[0].id === myRead} owner={!!owner} rule={rule} />}
      {error && state.at !== 'reading' && <p className="error" role="alert">{error}</p>}
      {owner && <button type="button" className="text-button" onClick={remove}>Delete this page</button>}
    </aside>
  </section>
}

const NO_NAME = 'Add your name, so the other reader knows whose marks these are.'
const wordCount = (body: string) => layout(body).reduce((n, l) => n + l.words.length, 0)

function Copy() {
  const [said, setSaid] = useState('')
  return <div className="copy">
    <label htmlFor="link">Link for the second reader</label>
    <input id="link" readOnly value={location.href} onFocus={e => e.target.select()} />
    <button type="button" className="button" onClick={() => navigator.clipboard.writeText(location.href).then(() => setSaid('Copied'), () => setSaid('Select the link and copy it'))}>Copy link</button>
    <span role="status">{said}</span>
  </div>
}

function Done({ state, isReader, owner, rule }: { state: Extract<State, { at: 'done' }>; isReader: boolean; owner: boolean; rule: (s: Spot, real: boolean) => void }) {
  const [a, b] = state.reads
  const words = useMemo(() => layout(state.page.body).flatMap(l => l.words.map(w => w.text)), [state.page.body])
  const all = spots(a.words, b.words), kept = all.filter(s => state.ruled.get(s.words[0]!) !== false)
  const first = isReader ? 'You' : a.label
  const mine = kept.filter(s => s.mine).length, theirs = kept.filter(s => s.theirs).length, both = kept.filter(s => s.mine && s.theirs).length
  const numbered = estimate(mine, theirs, both, words.length)
  const rushed = [a, b].filter(r => r.seconds !== null && r.seconds < briskSeconds(words.length))
  return <>
    <h2 tabIndex={-1}>{isReader ? `You and ${b.label}` : `${a.label} and ${b.label}`}</h2>
    <Verdict me={mine} them={theirs} both={both} words={words.length} me_label={first} them_label={b.label}>
      {rushed.map(r => <p key={r.id} className="reply">{r === a ? first : b.label} handed in after {r.seconds === 1 ? '1 second' : `${r.seconds} seconds`}. Reading this page once takes about {briskSeconds(words.length)}, so {numbered ? 'the real number is probably higher' : 'a slower read would probably find more'}.</p>)}
    </Verdict>
    <p>Fix what you found, then have someone fresh read the corrected page.</p>
    {all.length > 0 && <div className="truth"><h3>What was marked</h3>
      {owner && <p>If a mark was not really a mistake, say so. The estimate updates.</p>}
      <ul className="rulings">{all.map(s => {
        const real = state.ruled.get(s.words[0]!) !== false, from = Math.max(0, s.words[0]! - 2), to = s.words.at(-1)! + 3
        return <li key={s.words[0]} className={real ? '' : 'dropped'}>
          <span>{words.slice(from, s.words[0]).join(' ')} <b>{words.slice(s.words[0], s.words.at(-1)! + 1).join(' ')}</b> {words.slice(s.words.at(-1)! + 1, to).join(' ')}</span>
          <small>{s.mine && s.theirs ? 'Both' : s.mine ? first : b.label}</small>
          {owner ? <button type="button" className="text-button" aria-pressed={!real} onClick={() => rule(s, !real)}>{real ? 'Not a mistake' : 'Count it again'}</button> : !real && <small>Not a mistake</small>}
        </li>
      })}</ul></div>}
  </>
}
