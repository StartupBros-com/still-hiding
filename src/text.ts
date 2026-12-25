export type Word = { n: number; text: string }
export type Line = { kind: 'title' | 'heading' | 'item' | 'text'; gap: boolean; words: Word[] }

/** Split a page into lines and numbered words. A mark is a word number, so two readers' marks compare exactly. */
export function layout(body: string): Line[] {
  let n = 0, gap = false
  const lines: Line[] = []
  for (const raw of body.replace(/\r\n?/g, '\n').split('\n')) {
    const found = /^\s*(#{1,2}|-)\s+(.*)$/.exec(raw)
    const words = (found ? found[2]! : raw).split(/\s+/).filter(Boolean).map(text => ({ n: n++, text }))
    if (!words.length) { gap = true; continue }
    const mark = found?.[1]
    lines.push({ kind: mark === '#' ? 'title' : mark === '##' ? 'heading' : mark === '-' ? 'item' : 'text', gap, words })
    gap = false
  }
  return lines
}

/** Seconds the page takes to read once at a brisk 300 words a minute. Quicker than that is a skim, not a check. */
export const briskSeconds = (words: number) => Math.round(words / 5)

export type Spot = { words: number[]; mine: boolean; theirs: boolean }

/** Marks on neighbouring words are one mistake: one reader taps "Saturday", the other taps the date beside it. */
export function spots(mine: number[], theirs: number[]): Spot[] {
  const a = new Set(mine), b = new Set(theirs), out: Spot[] = []
  for (const w of [...new Set([...mine, ...theirs])].sort((x, y) => x - y)) {
    const last = out.at(-1)
    if (last && w - last.words.at(-1)! <= 1) {
      last.words.push(w); last.mine ||= a.has(w); last.theirs ||= b.has(w)
    } else out.push({ words: [w], mine: a.has(w), theirs: b.has(w) })
  }
  return out
}
