// Attacks the sealing rule on a deployed backend, the way a browser would reach it.
// Usage: BACKEND_URL=... BACKEND_KEY=... node scripts/check-sealing.mjs
import { randomBytes } from 'node:crypto'
const { BACKEND_URL: url, BACKEND_KEY: apikey } = process.env
if (!url || !apikey) throw new Error('Set BACKEND_URL and BACKEND_KEY')
const key = () => randomBytes(24).toString('hex')
async function call(path, { method = 'GET', body, ...headers } = {}) {
  const r = await fetch(`${url}/rest/${path}`, { method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000),
    headers: { apikey, 'content-type': 'application/json', prefer: 'return=representation', ...headers } })
  const text = await r.text()
  return { status: r.status, data: text ? JSON.parse(text) : null }
}
let failed = 0
const check = (name, ok, seen) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' :: ' + JSON.stringify(seen)}`) }
const empty = r => r.status === 200 && Array.isArray(r.data) && r.data.length === 0
const refused = r => r.status >= 400

const page = { 'x-page-key': key() }, owner = { 'x-owner-key': key() }
const A = { ...page, 'x-reader-key': key() }, B = { ...page, 'x-reader-key': key() }, C = { ...page, 'x-reader-key': key() }
const made = await call('rpc/create_page', { method: 'POST', body: { p_title: 'Sealing check', p_body: 'One two three four five six seven eight nine ten.' }, ...page, ...owner })
const id = made.data
check('a page can be created', made.status === 200 && typeof id === 'string', made)
check('the page opens with its link', (await call(`pages?select=title&id=eq.${id}`, page)).data?.length === 1)
check('the page stays closed without it', empty(await call(`pages?select=title&id=eq.${id}`)))
check('the key hashes are never served', refused(await call('pages?select=page_hash', page)))
const seal = (who, words) => call("rpc/seal_marks", { method: "POST", body: { p_page: id, p_label: "Check", p_words: words, p_seconds: 60 }, ...who })
const a = await seal(A, [1, 2, 3])
check('reader A hands in', a.status === 200, a)
check('B sees no marks before handing in', empty(await call('marks?select=word', B)))
check('B sees no readers before handing in', empty(await call('reads?select=label', B)))
check('B can learn only that one person is done', (await call('rpc/sealed_count', { method: 'POST', body: { p_page: id }, ...B })).data === 1)
check('B cannot ask for A by number', empty(await call(`marks?select=word&read_id=eq.${a.data}`, B)))
check('B cannot add marks directly', refused(await call('marks', { method: 'POST', body: { read_id: a.data, word: 9 }, ...B })))
check('B cannot erase marks directly', refused(await call(`marks?read_id=eq.${a.data}`, { method: 'DELETE', ...B })))
check('B hands in', (await seal(B, [2, 3, 4])).status === 200)
check('now B sees all six marks', (await call('marks?select=word', B)).data?.length === 6)
check('and A sees them too', (await call('marks?select=word', A)).data?.length === 6)
const again = await seal(A, [5])
check('A handing in again gets the first hand-in back', again.status === 200 && again.data === a.data, again)
check('and the first marks stand', (await call(`marks?select=word&read_id=eq.${a.data}`, A)).data?.map(m => m.word).sort().join() === '1,2,3')
check('the list of recent visitors is not served', refused(await call('recent?select=client', A)))
check('the limit cannot be called directly', refused(await call('rpc/allowed', { method: 'POST', body: { p_action: 'page', mine: 1, everyone: 1 }, ...A })))
const third = await seal(C, [1])
check('a third reader is turned away', refused(third))
check('and told why', third.data?.message === 'page_full', third)
check('the third reader still sees nothing', empty(await call('marks?select=word', C)))
check('a stranger sees nothing', empty(await call('marks?select=word')))
const judge = who => call('rpc/judge_mark', { method: 'POST', body: { p_page: id, p_word: 1, p_real: false }, ...who })
check('B cannot rule on a mark', refused(await judge(B)))
check('the owner can', (await judge(owner)).status < 300)
check('the owner sees both sets once both are in', (await call('marks?select=word', { ...page, ...owner })).data?.length === 6)
const S = JSON.parse((await import('node:fs')).readFileSync(new URL('../src/sample.json', import.meta.url), 'utf8')), v = { 'x-page-key': S.pageKey, 'x-reader-key': key() }
check('the sample opens', (await call(`pages?select=title&id=eq.${S.id}`, v)).data?.length === 1)
check('the answer key stays shut before handing in', empty(await call('answers?select=wrong', v)))
for (const f of ['sample_partner', 'sample_pairs', 'sample_tally']) check(`${f} says nothing before handing in`, empty(await call(`rpc/${f}`, { method: 'POST', body: { p_page: S.id }, ...v })))
check('nobody can rule on the sample', refused(await call('rpc/judge_mark', { method: 'POST', body: { p_page: S.id, p_word: 1, p_real: false }, ...v, 'x-owner-key': 'nobody' })))
check('a stranger cannot delete the page', refused(await call('rpc/delete_page', { method: 'POST', body: { p_page: id }, ...B })))
check('the owner deletes it', (await call('rpc/delete_page', { method: 'POST', body: { p_page: id }, ...page, ...owner })).status < 300)
check('and the marks go with it', empty(await call('marks?select=word', B)))
console.log(failed ? `${failed} failed` : 'All sealing checks passed'); process.exit(failed ? 1 : 0)
