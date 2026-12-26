import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { estimate, vague } from '../src/estimate'
import { layout, spots } from '../src/text'
import recorded from '../src/recorded.json'
import sample from '../src/sample.json'

describe('estimate', () => {
  it('has nothing to say when the readers share nothing', () => { expect(estimate(0, 0, 0)).toBeNull(); expect(estimate(6, 4, 0)).toBeNull() })
  it('never hides more mistakes than the page has words left', () => {
    expect(estimate(7, 10, 6, 20)).toEqual({ low: 1, hidden: 4, high: 9 })
    expect(estimate(8, 8, 1, 20)).toBeNull() // even the low end does not fit on the page
  })
  it('only says "at least" when the middle number means nothing', () => {
    expect(vague(estimate(13, 13, 1, 60)!, 25)).toBe(true); expect(vague(estimate(13, 13, 1)!, 25)).toBe(true)
    for (let me = 1; me <= 13; me++) for (let both = 1; both <= Math.min(me, 10); both++) if (me - both <= 3) expect(vague(estimate(me, 10, both, 140)!, me + 10 - both)).toBe(false)
  })
  it('falls as the overlap grows', () => {
    const n = [1, 3, 6, 9].map(both => estimate(10, 10, both)!.hidden)
    expect(n).toEqual([...n].sort((a, b) => b - a)); expect(n[0]).toBeGreaterThan(n[3]! * 3)
  })
  it('keeps the number inside its own range', () => {
    for (let mine = 1; mine <= 21; mine += 2) for (let theirs = 1; theirs <= mine; theirs += 2) for (let both = 1; both <= theirs; both += 2) {
      const e = estimate(mine, theirs, both)!
      expect(e.low).toBeLessThanOrEqual(e.hidden); expect(e.high).toBeGreaterThanOrEqual(e.hidden)
      expect(estimate(theirs, mine, both)).toEqual(e) // it does not matter who is who
    }
  })
  // From study/check.py, which does the same sum in Python.
  it.each([[1, 1, 1, 0, 0, 2], [3, 4, 2, 0, 3, 10], [7, 10, 6, 1, 4, 11], [1, 10, 1, 2, 8, 26], [13, 12, 5, 8, 20, 49], [38, 37, 25, 8, 16, 29]])('agrees with the study for %i and %i found, %i shared', (mine, theirs, both, low, hidden, high) =>
    expect(estimate(mine, theirs, both)).toEqual({ low, hidden, high }))
  it('stays quick on a long page where almost nothing overlaps', () => {
    const start = performance.now(); expect(estimate(100, 100, 2, 6000)!.high).toBeGreaterThan(5000)
    expect(performance.now() - start).toBeLessThan(1000)
  })
})

describe('layout', () => {
  it('numbers words once, in reading order, without the markers', () => {
    const lines = layout('# Big Day\r\n\n- one  two\nend')
    expect(lines.map(l => l.kind)).toEqual(['title', 'item', 'text'])
    expect(lines.flatMap(l => l.words)).toEqual(['Big', 'Day', 'one', 'two', 'end'].map((text, n) => ({ n, text })))
    expect(lines[1]!.gap).toBe(true)
  })
})

describe('spots', () => {
  it('counts neighbouring marks as one mistake', () =>
    expect(spots([4], [5])).toEqual([{ words: [4, 5], mine: true, theirs: true }]))
  it('keeps marks two words apart separate', () => expect(spots([4], [6])).toHaveLength(2))
})

describe('sample flyer', () => {
  const file = readFileSync('src/sample-body.txt', 'utf8'), migration = readFileSync('migrations/20261225100100_sample_flyer.sql', 'utf8')
  const words = layout(file).flatMap(l => l.words)
  it('points every answer at the words it names', () => {
    for (const a of recorded.answers) expect(words[a.words[0]!]!.text.startsWith(a.wrong.split(' ')[0]!)).toBe(true)
  })
  it('matches the page, the key and the reader in the database', () => {
    expect(execFileSync('node', ['scripts/make-sample.mjs'], { encoding: 'utf8' })).toBe(migration)
    expect(migration).toContain(sample.id)
  })
  it('never ships the answer key in the first download', () => {
    const page = readFileSync('src/Sample.tsx', 'utf8')
    expect(page).toContain("import('./recorded.json')"); expect(page).not.toMatch(/from '\.\/recorded/)
  })
})

describe('reading time', () => {
  it('expects about 33 seconds for the sample', async () => {
    const { briskSeconds } = await import('../src/text')
    const words = layout(readFileSync('src/sample-body.txt', 'utf8')).flatMap(l => l.words).length
    expect(briskSeconds(words)).toBe(33)
  })
})

describe('what the page says about the six AI readers', () => {
  it('matches their recorded marks', async () => {
    const { readers } = (await import('../study/ai-readers.json')).default
    const facts = new Set([0, 6, 7]) // the date, the raffle, the ticket price
    const caught = Object.values(readers).map(marks => recorded.answers.filter(a => a.words.some(w => marks.includes(w))).map(a => a.n))
    expect(caught).toHaveLength(6)
    expect(caught.filter(c => c.filter(n => !facts.has(n)).length === 10)).toHaveLength(5)
    expect(caught.filter(c => c.filter(n => facts.has(n)).length === 3)).toHaveLength(0)
    expect(readers['zai.glm-5']).toEqual(recorded.partner.words)
  })
})
