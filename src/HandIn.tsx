import type { ReactNode } from 'react'

/** On a phone this bar stays at the bottom of the screen, so anything it has to say is said inside it. */
export function HandIn({ count, busy, onHandIn, children }: { count: number; busy: boolean; onHandIn: () => void; children?: ReactNode }) {
  return <div className="hand-in">
    {children}
    <div className="hand-in-row">
      <p className="tally" role="status"><strong>{count}</strong> marked</p>
      <button type="button" className="button" onClick={onHandIn} disabled={busy}>{busy ? 'Handing in…' : 'Hand in my marks'}</button>
    </div>
  </div>
}
