import type { ReactNode } from 'react'
import { estimate, vague } from './estimate'

/** The three counts and the number this app exists for. */
export function Verdict({ me, them, both, words, me_label = 'You', them_label, children }: { me: number; them: number; both: number; words: number; me_label?: string; them_label: string; children?: ReactNode }) {
  const found = me + them - both, e = estimate(me, them, both, words), n = e?.hidden
  const loose = !!e && vague(e, found)
  return <div className="verdict">
    <h3>Mistakes found</h3>
    <dl className="counts">
      <div><dt><Key loop>{me_label}</Key></dt><dd>{me}</dd></div>
      <div><dt><Key line>{them_label}</Key></dt><dd>{them}</dd></div>
      <div><dt><Key loop line>Both</Key></dt><dd>{both}</dd></div>
    </dl>
    {e ? <>
      <p className="big" role="status">
        {loose ? <><strong>At least {e.low}</strong> still hiding</> : n ? <><strong>About {n}</strong> still hiding</> : <><strong>Maybe none</strong> still hiding</>}
      </p>
      <p>{loose ? 'You agreed on so little that it is hard to say more than that. ' : e.low === e.high ? `Most likely ${e.low}. ` : `Most likely somewhere from ${e.low} to ${e.high}. `}
        {Math.min(me, them) < 0.4 * Math.max(me, them) ? 'One of you marked far fewer mistakes than the other.' : overlapReason(both / found)}
        {(found < 5 || both < 3) && ' With so few mistakes to compare, treat this as a rough guess.'}</p>
    </> : <p role="status">{noNumber(me, them, both / found)}</p>}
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

/** With next to no overlap there is nothing to count with, so say why and give no number. */
function noNumber(me: number, them: number, overlap: number) {
  if (!me && !them) return 'Nobody marked a mistake, so there is no overlap to learn from. The page may be clean, or the mistakes may be well hidden.'
  if (!me || !them) return 'Only one reader marked any mistakes, so there is no overlap to learn from. It takes two readers who each find something.'
  if (overlap >= 0.4) return 'So much of the page is marked that there is no room left to estimate more.'
  return 'The two readers hardly agreed on anything, so there is too little overlap to put a number on what is left. There may be many more hiding. Fix these, then have it read again.'
}

function overlapReason(overlap: number) {
  if (overlap >= 0.7) return 'You both found mostly the same mistakes, so there are probably not many others.'
  if (overlap >= 0.4) return 'Some mistakes were caught by only one of you, so others have probably slipped past you both.'
  return 'Most mistakes were caught by only one of you, so there are probably more that are easy to miss.'
}
