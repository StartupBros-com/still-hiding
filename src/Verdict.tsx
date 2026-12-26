import type { ReactNode } from 'react'
import { estimate } from './estimate'

/** The three counts and the number this app exists for. */
export function Verdict({ me, them, both, words, me_label = 'You', them_label, children }: { me: number; them: number; both: number; words: number; me_label?: string; them_label: string; children?: ReactNode }) {
  const found = me + them - both, e = estimate(found, both, words), n = e?.hidden
  return <div className="verdict">
    <h3>Mistakes found</h3>
    <dl className="counts">
      <div><dt><Key loop>{me_label}</Key></dt><dd>{me}</dd></div>
      <div><dt><Key line>{them_label}</Key></dt><dd>{them}</dd></div>
      <div><dt><Key loop line>Both</Key></dt><dd>{both}</dd></div>
    </dl>
    {e ? <>
      <p className="big" role="status">
        {n ? <><strong>About {n}</strong> still hiding</> : <><strong>Maybe none</strong> still hiding</>}
      </p>
      <p>{e.low === e.high ? `Most likely ${e.low}.` : `Most likely somewhere from ${e.low} to ${e.high}.`}{' '}
        {overlapReason(both / found)}
        {found < 5 && ' With so few mistakes to compare, treat this as a rough guess.'}</p>
    </> : <p role="status">{noOverlap(me, them)}</p>}
    {children}
  </div>
}

/** A name wearing the mark it stands for on the page. */
function Key({ loop, line, children }: { loop?: boolean; line?: boolean; children: ReactNode }) {
  return <span className="key">{children}
    {line && <svg className="line-mark" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M2 5c20-4 34 3 50 0s30-3 46 1" /></svg>}
    {loop && <svg className="loop-mark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M52 5C24 3 4 11 4 21s22 15 49 14 44-7 43-17S74 3 41 7" /></svg>}
  </span>
}

/** Without one shared mistake there is nothing to count with, so say why and give no number. */
function noOverlap(me: number, them: number) {
  if (!me && !them) return 'Neither of you marked a mistake, so there is no overlap to learn from. The page may be clean, or the mistakes may be well hidden.'
  if (!me || !them) return 'Only one of you marked any mistakes, so there is no overlap to learn from. Ask someone else to read it too.'
  return 'You did not find a single mistake in common. That usually means many more are hiding, too many to put a number on. Fix these, then have it read again.'
}

function overlapReason(overlap: number) {
  if (overlap >= 0.7) return 'You both found mostly the same mistakes, so there are probably not many others.'
  if (overlap >= 0.4) return 'Some mistakes were caught by only one of you, so others have probably slipped past you both.'
  return 'Most mistakes were caught by only one of you, so there are probably more that are easy to miss.'
}
