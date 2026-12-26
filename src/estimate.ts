/**
 * How many mistakes did both readers miss?
 *
 * The classic answer multiplies the two readers' counts and divides by the overlap. It assumes every mistake is
 * equally easy to see. People do not work like that: what hides from one reader tends to hide from the next, so the
 * classic answer comes out too low. This one lets mistakes differ. CLUMPING is how much of the luck belongs to the
 * mistake instead of the reader: 0 is the classic answer, 1 means both readers always see the same things.
 *
 * SEEN and WEIGHT say how much of a page one reader usually catches, and how much readers differ, before we have
 * looked at these two. All of these come from documents that many people checked separately. study/check.py works
 * them out and tests them.
 */
const CLUMPING = [0.12, 0.15, 0.17, 0.2, 0.22], SEEN = 0.36, WEIGHT = 4.6
const RATES = Array.from({ length: 25 }, (_, i) => (i + 0.5) / 25)

export type Estimate = { hidden: number; low: number; high: number }

/** When two readers barely agree, or the middle runs into the end of the page, only the low end means anything, so the app says "at least". */
export const vague = (e: Estimate, found: number) => e.hidden > 2 * found || (e.hidden > found && e.hidden === e.high)

/** `words` is the length of the page, which cannot hide more mistakes than it has words left. */
export function estimate(mine: number, theirs: number, both: number, words = Infinity): Estimate | null {
  if (both <= 0) return null // no overlap, nothing to count with
  const found = mine + theirs - both, room = words - found
  // Try every catch rate for each reader, and every clumping, and weigh each by how well it explains these counts.
  const tries = CLUMPING.flatMap(clump => RATES.flatMap(p => RATES.flatMap(q => {
    const shared = p * q + clump * Math.sqrt(p * (1 - p) * q * (1 - q)), onlyP = p - shared, onlyQ = q - shared, seen = onlyP + onlyQ + shared
    if (onlyP <= 0 || onlyQ <= 0 || seen >= 1) return []
    const fit = (SEEN * WEIGHT - 1) * Math.log(p * q) + ((1 - SEEN) * WEIGHT - 1) * Math.log((1 - p) * (1 - q))
      + both * Math.log(shared) + (mine - both) * Math.log(onlyP) + (theirs - both) * Math.log(onlyQ) - found * Math.log(seen)
    return [{ fit, none: 1 - seen }]
  })))
  const best = tries.reduce((m, t) => Math.max(m, t.fit), -Infinity), likely = tries.filter(t => t.fit > best - 20)
  const total = likely.reduce((s, t) => s + Math.exp(t.fit - best), 0)
  // Then add up the chance of 0 hidden, 1 hidden, 2 hidden... and read off the middle and the range.
  const log = likely.map(t => t.fit - best - Math.log(total) + found * Math.log(1 - t.none))
  const at: number[] = []
  for (let hidden = 0, sum = 0; at.length < 3; hidden++) {
    for (const l of log) sum += Math.exp(l)
    if (hidden >= room && sum < 0.1) return null // even the low end does not fit on the page
    while (at.length < 3 && (sum >= [0.1, 0.5, 0.9][at.length]! || hidden >= Math.min(room, 100 * found))) at.push(hidden)
    likely.forEach((t, i) => { log[i]! += Math.log(t.none * (found + hidden) / (hidden + 1)) })
  }
  const [low, hidden, high] = at as [number, number, number]
  return { low, hidden, high } // the range is meant to hold four times in five
}
