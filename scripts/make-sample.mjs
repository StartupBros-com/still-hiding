// Writes the sample flyer's migration: the page, its planted mistakes and the recorded readers.
// Usage: node scripts/make-sample.mjs > migrations/<timestamp>_sample_flyer.sql
import { readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
const body = readFileSync('src/sample-body.txt', 'utf8').trim()
const { id, pageKey } = JSON.parse(readFileSync('src/sample.json', 'utf8'))
const words = body.split('\n').flatMap(l => l.replace(/^(#{1,2}|-) /, '').split(/\s+/)).filter(Boolean)
// [first words of the phrase as printed, how many words count as marking it, what it should say, why]
export const planted = [
  ['Saturday, April 18, 2027,', 4, 'Saturday, April 17', 'April 18, 2027 is a Sunday.'],
  ['libary', 1, 'library', 'Spelling.'],
  ['the the', 2, 'the', 'The word is printed twice.'],
  ['tomatos,', 1, 'tomatoes', 'Spelling.'],
  ['weak', 1, 'week', 'A real word, but the wrong one.'],
  ['form', 1, 'from', 'A real word, but the wrong one.'],
  ['Grand raffle draw at 3:30 pm', 6, 'before 3 pm', 'The fair closes at 3 pm.'],
  ['Family ticket for two adults and two children: $18.', 9, 'less than $16', 'Two adults and two children cost $16 without the family ticket.'],
  ['there', 1, 'their', 'A real word, but the wrong one.'],
  ['accross', 1, 'across', 'Spelling.'],
  ['recieve', 1, 'receive', 'Spelling.'],
  ['will move the gym.', 4, 'move to the gym', 'A word is missing.'],
  ['Its', 1, "It's", 'Missing apostrophe.'],
]
const at = phrase => {
  const p = phrase.split(' '), hits = words.flatMap((_, i) => p.every((w, j) => words[i + j] === w) ? [i] : [])
  if (hits.length !== 1) throw new Error(`"${phrase}" appears ${hits.length} times`)
  return hits[0]
}
const answers = planted.map(([wrong, len, fix, why], n) => ({ n, words: Array.from({ length: len }, (_, k) => at(wrong) + k), wrong: wrong.replace(/[.,]$/, ''), fix, why }))
if (process.argv.includes('--json')) { console.log(JSON.stringify({ words, answers })); process.exit() }
const q = s => `'${s.replaceAll("'", "''")}'`, sha = s => createHash('sha256').update(s).digest('hex')
const recorded = existsSync('src/recorded-readers.json') ? JSON.parse(readFileSync('src/recorded-readers.json', 'utf8')) : []
console.log(`-- Made by scripts/make-sample.mjs. The sample flyer is ours, and so are its ${answers.length} mistakes.
insert into public.pages (id, title, body, is_demo, page_hash, owner_hash) values
  ('${id}', 'Spring Fair flyer', ${q(body)}, true, '${sha(pageKey)}', 'nobody');
insert into public.answers (page_id, n, words, wrong, fix, why) values
${answers.map(a => `  ('${id}', ${a.n}, '{${a.words}}', ${q(a.wrong)}, ${q(a.fix)}, ${q(a.why)})`).join(',\n')};`)
for (const r of recorded) {
  const hits = answers.filter(a => a.words.some(w => r.words.includes(w))).map(a => a.n)
  console.log(`with r as (insert into public.reads (page_id, label, reader_hash, hits) values ('${id}', ${q(r.label)}, ${q('recorded:' + r.label)}, '{${hits}}') returning id)
  insert into public.marks select r.id, w from r, unnest('{${r.words}}'::int[]) w;`)
}
