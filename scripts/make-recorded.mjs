// The copy the page falls back to when the database is asleep. Usage: node scripts/make-recorded.mjs > src/recorded.json
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const { answers } = JSON.parse(execFileSync('node', ['scripts/make-sample.mjs', '--json'], { encoding: 'utf8' }))
console.log(JSON.stringify({ answers, partner: JSON.parse(readFileSync('src/recorded-readers.json', 'utf8'))[0] }, null, 1))
