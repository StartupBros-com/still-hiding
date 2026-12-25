import { useState, type FormEvent } from 'react'
import { ask, backend, Failure, keep, newKey } from './api'
import { layout } from './text'
import { go } from './App'

export function NewPage() {
  const [title, setTitle] = useState(''), [text, setText] = useState('')
  const [error, setError] = useState<{ field?: 'title' | 'text'; say: string }>(), [busy, setBusy] = useState(false)

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const stop = (field: 'title' | 'text', say: string) => { setError({ field, say }); document.getElementById(field)?.focus() }
    if (!title.trim()) return stop('title', 'Give the page a name, so the other reader knows what it is.')
    const words = layout(text).reduce((n, l) => n + l.words.length, 0)
    if (words < 20) return stop('text', 'Paste at least 20 words. Shorter than that, there is not enough to compare.')
    if (words > 3000) return stop('text', `Paste 3,000 words or fewer. This is ${words.toLocaleString('en-US')}. Split a longer document into parts.`)
    if (text.trim().length > 12000) return stop('text', `Paste 12,000 characters or fewer. This is ${text.trim().length.toLocaleString('en-US')}. Split a longer document into parts.`)
    setBusy(true); setError(undefined)
    const page = newKey(), owner = newKey()
    try {
      const id = await ask<string>(backend({ page, owner }).rpc('create_page', { p_title: title.trim(), p_body: text.trim() }))
      keep(`owner:${id}`, owner)
      go(`/p/${id}#${page}`)
    } catch (e) {
      setBusy(false)
      setError({ say: e instanceof Failure && e.message === 'too_many_pages' ? 'Too many pages were made in the last hour. Your text is still here. Try again in an hour.' : 'Unable to save the page. Your text is still here. Try again in a minute.' })
    }
  }

  return <section className="plain">
    <h1>Check your own page</h1>
    <p>Paste the words from a flyer, menu, program or form. You read it first, then send a link to one other person.</p>
    <form onSubmit={create} noValidate>
      <label htmlFor="title">What is it?</label>
      <input id="title" name="title" maxLength={120} value={title} onChange={e => setTitle(e.target.value)} autoComplete="off"
        aria-invalid={error?.field === 'title'} aria-describedby={error?.field === 'title' ? 'problem' : undefined} />
      <label htmlFor="text">The words, exactly as they will be printed</label>
      <textarea id="text" name="text" rows={14} value={text} onChange={e => setText(e.target.value)} spellCheck={false}
        aria-invalid={error?.field === 'text'} aria-describedby={error?.field === 'text' ? 'problem' : 'private'} />
      <p id="private" className="aside">Anyone with the link can read the page. It is deleted after 30 days, and it is never sent to an AI.</p>
      {error && <p id="problem" className="error" role="alert">{error.say}</p>}
      <button className="button" disabled={busy}>{busy ? 'Saving…' : 'Start checking'}</button>
    </form>
  </section>
}
