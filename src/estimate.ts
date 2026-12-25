/**
 * How many mistakes did both readers miss?
 *
 * The classic answer multiplies the two readers' counts and divides by the overlap. It assumes every mistake is
 * equally easy to see. People do not work like that: what hides from one reader tends to hide from the next, so the
 * classic answer comes out too low. These numbers were fitted on ten people who each marked the same 50 essays
 * (Bryant and Ng, 2015), counting as a real mistake anything at least half of the other readers marked.
 */
const LEVEL = -0.37, OVERLAP = -2.231, SPREAD = 2.67

export type Estimate = { hidden: number; low: number; high: number }

export function estimate(found: number, shared: number): Estimate | null {
  if (found <= 0) return null
  const hidden = found * Math.exp(LEVEL + OVERLAP * (shared / found))
  const give = 1.28 * Math.sqrt(SPREAD * hidden) // four times in five
  return { hidden, low: Math.floor(Math.max(0, hidden - give)), high: Math.ceil(hidden + give) }
}

/** The number to print. "About 0" would read as "you're done", so anything under one says so in words. */
export const rounded = (e: Estimate) => (e.hidden < 0.75 ? 0 : Math.round(e.hidden))
