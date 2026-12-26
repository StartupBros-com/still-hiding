/**
 * How many mistakes did both readers miss?
 *
 * The classic answer multiplies the two readers' counts and divides by the overlap. It assumes every mistake is
 * equally easy to see. People do not work like that: what hides from one reader tends to hide from the next, so the
 * classic answer comes out too low. This one lets mistakes differ. CLUMPING is how much of the luck belongs to the
 * mistake instead of the reader: 0 is the classic answer, 1 means both readers always see the same things.
 *
 * SEEN and WEIGHT say how much of a page one reader usually catches, before we have looked at these two. All of
 * these come from documents that many people checked separately. study/check.py works them out and tests them.
 */
const CLUMPING = [0.1, 0.15, 0.2, 0.25, 0.3], SEEN = 0.36, WEIGHT = 6, STEPS = 50

export type Estimate = { hidden: number; low: number; high: number }

/** When two readers barely agree, only the low end means anything, so the app says "at least". */
export const vague = (e: Estimate, found: number) => e.hidden > 2 * found

/** `words` is the length of the page, which cannot hide more mistakes than it has words left. */
export function estimate(found: number, shared: number, words = Infinity): Estimate | null {
  if (shared <= 0) return null // no overlap, nothing to count with
  // Try every catch rate and clumping, and weigh each pair by how well it explains this overlap.
  const tries = CLUMPING.flatMap(clump => Array.from({ length: STEPS }, (_, i) => {
    const seen = (i + 0.5) / STEPS, luck = seen * (1 - seen)
    const both = seen ** 2 + clump * luck, one = 2 * luck * (1 - clump), none = 1 - both - one
    const fit = (SEEN * WEIGHT - 1) * Math.log(seen) + ((1 - SEEN) * WEIGHT - 1) * Math.log(1 - seen)
      + shared * Math.log(both / (both + one)) + (found - shared) * Math.log(one / (both + one))
    return { fit, none }
  }))
  const best = Math.max(...tries.map(t => t.fit)), likely = tries.filter(t => t.fit > best - 20)
  const total = likely.reduce((s, t) => s + Math.exp(t.fit - best), 0)
  // Then add up the chance of 0 hidden, 1 hidden, 2 hidden... and read off the middle and the range.
  const log = likely.map(t => t.fit - best - Math.log(total) + found * Math.log(1 - t.none))
  const at: number[] = []
  for (let hidden = 0, sum = 0; at.length < 3; hidden++) {
    for (const l of log) sum += Math.exp(l)
    while (at.length < 3 && (sum >= [0.1, 0.5, 0.9][at.length]! || hidden > 100 * found)) at.push(hidden)
    likely.forEach((t, i) => { log[i]! += Math.log(t.none * (found + hidden) / (hidden + 1)) })
  }
  const [low, hidden, high] = at.map(n => Math.min(n, words - found)) as [number, number, number]
  return low < at[0]! ? null : { low, hidden, high } // the range is meant to hold four times in five
}
