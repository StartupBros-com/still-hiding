import type { ReactNode } from 'react'
import { estimate, rounded } from './estimate'

/** The three counts and the number this app exists for. */
export function Verdict({ me, them, both, me_label = 'You', them_label, children }: { me: number; them: number; both: number; me_label?: string; them_label: string; children?: ReactNode }) {
  const found = me + them - both, e = estimate(found, both), n = e ? rounded(e) : 0
  return <div className="verdict">
    <dl className="counts">
      <div className="you"><dt>{me_label}</dt><dd>{me}</dd></div>
      <div className="other"><dt>{them_label}</dt><dd>{them}</dd></div>
      <div><dt>Both</dt><dd>{both}</dd></div>
    </dl>
    {e ? <>
      <p className="big" role="status">
        {n ? <><strong>About {n}</strong> still hiding</> : <><strong>Maybe none</strong> still hiding</>}
      </p>
      <p>{e.low === e.high ? `Most likely ${e.low}.` : `Most likely somewhere from ${e.low} to ${e.high}.`}{' '}
        {overlapReason(both / found)}
        {found < 5 && ' With so few mistakes to compare, treat this as a rough guess.'}</p>
    </> : <p role="status">Neither of you marked a mistake, so there is no overlap to learn from. The page may be clean, or the mistakes may be well hidden.</p>}
    {children}
  </div>
}

function overlapReason(overlap: number) {
  if (overlap >= 0.7) return 'You mostly found the same mistakes, so there are probably not many others.'
  if (overlap >= 0.4) return 'Some of these were caught by only one of you, so others have probably slipped past you both.'
  return 'Most of these were caught by only one of you, which means there are plenty that are easy to miss.'
}
