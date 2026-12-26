// Films the live app to the narration, one frame at a time, so nothing depends on how fast this machine is.
// Usage: SITE=<app address> ALT=<a second address of the same app, for the second reader> ATTACK=<saved output of check-sealing.mjs>
//        BROWSER=<chrome-headless-shell> [FPS=30] [FROM=scene] [TO=scene] node film.mjs <folder with scenes.json> <out.mp4>
// The picture only. make.sh films it in parts and adds the voice.
// Film a preview, not production: each run hands in the sample flyer, and those marks would count as visitors.
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const { SITE, ALT, ATTACK, BROWSER, FROM, TO } = process.env, FPS = Number(process.env.FPS ?? 30)
const [, , dir, out] = process.argv, here = import.meta.dirname, repo = join(here, '..')
const scenes = JSON.parse(readFileSync(join(dir, 'scenes.json'), 'utf8'))
const first = scenes.findIndex(s => s.id === (FROM ?? scenes[0].id)), lastScene = scenes.findIndex(s => s.id === (TO ?? scenes.at(-1).id))
const startAt = scenes[first].at, endAt = scenes[lastScene].end
const font = f => readFileSync(join(repo, 'node_modules', f))

const browser = await chromium.launch({ executablePath: BROWSER, args: ['--disable-lcd-text', '--force-color-profile=srgb'] })
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
// Scrolling belongs to the camera here.
await context.addInitScript(() => { if (window.top !== window) { Element.prototype.scrollIntoView = () => {}; } })
await context.route('**/film/**', r => {
  const name = r.request().url().split('/film/')[1]
  if (name === 'franklin.woff2') return r.fulfill({ body: font('@fontsource-variable/libre-franklin/files/libre-franklin-latin-wght-normal.woff2'), contentType: 'font/woff2' })
  if (name === 'slab.woff2') return r.fulfill({ body: font('@fontsource/alfa-slab-one/files/alfa-slab-one-latin-400-normal.woff2'), contentType: 'font/woff2' })
  return r.fulfill({ body: readFileSync(join(here, 'stage.html')), contentType: 'text/html' })
})
await context.grantPermissions(['clipboard-read', 'clipboard-write'])
const page = await context.newPage()
page.on('pageerror', e => console.error('PAGE ERROR', e.message))
await page.goto(`${SITE}/film/stage`); await page.evaluate(() => document.fonts.ready)

let now = startAt, dirty = true, frames = 0, drawn = 0, last
const tweens = new Set(), cam = { cx: 640, cy: 310, w: 1280 }, mouse = { x: 1500, y: 700, on: false }
let world = 'sample', caption = ''
const ease = k => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2)
const tween = (target, to, seconds) => { const from = Object.fromEntries(Object.keys(to).map(k => [k, target[k]])); tweens.add({ target, from, to, t0: now, seconds }) }
const camera = (to, seconds = 1.1) => tween(cam, to, seconds)
const cut = (name, to) => { for (const t of tweens) if (t.target === cam) tweens.delete(t); world = name; Object.assign(cam, to); mouse.on = false; dirty = true }

const chunks = scenes.flatMap(s => {
  const cuts = []; let run = [], midway = false
  s.words.forEach((w, i) => {
    run.push(w); const text = run.map(x => x.w).join(' '), rest = s.words.slice(i + 1).map(x => x.w).join(' ')
    const sentence = /[.?!]$/.test(w.w), comma = /,$/.test(w.w) && text.length > 34 && rest.split(/[.?!]/)[0].length > 14
    if ((sentence && (text.length > 20 || !rest || rest.split(/(?<=[.?!])/)[0].length + text.length > 74 || midway)) || comma) { cuts.push(run); run = []; midway = comma }
  })
  if (run.length) cuts.push(run)
  return cuts.map((c, i) => ({ at: c[0].at - 0.08, end: cuts[i + 1]?.[0].at - 0.08 || s.end, text: c.map(x => x.w).join(' ') }))
})

const ffmpeg = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-map', '0:v', '-vf', 'scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-threads', '4', '-preset', 'medium', '-crf', '17', '-r', String(FPS),
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', out], { stdio: ['pipe', 'inherit', 'inherit'] })
const closed = new Promise((yes, no) => ffmpeg.on('close', c => (c ? no(new Error(`ffmpeg ${c}`)) : yes())))

// Animations in the app run on the film's clock. Returns whether any is still moving.
const tick = f => f.evaluate(t => {
  const seen = (window.__seen ??= new Map()); let moving = false
  for (const a of document.getAnimations()) {
    if (!seen.has(a)) { seen.set(a, t); a.pause() }
    const end = Number(a.effect?.getComputedTiming().endTime ?? 0), at = t - seen.get(a)
    if (at < end) moving = true
    a.currentTime = Math.min(at, end)
  }
  return moving
}, now * 1000).catch(() => false)
const appFrames = () => page.frames().filter(f => f !== page.mainFrame())
const settle = () => Promise.all(appFrames().map(f => f.evaluate(() => { const seen = (window.__seen ??= new Map()); for (const a of document.getAnimations()) { seen.set(a, -1e9); a.pause(); a.currentTime = Number(a.effect?.getComputedTiming().endTime ?? 0) } })))

async function frame() {
  for (const t of tweens) {
    const k = Math.min(1, (now - t.t0) / t.seconds)
    for (const key in t.to) t.target[key] = t.from[key] + (t.to[key] - t.from[key]) * ease(k)
    if (k === 1) tweens.delete(t)
    dirty = true
  }
  const say = chunks.find(c => now >= c.at && now < c.end)?.text ?? ''
  if (say !== caption) { caption = say; dirty = true }
  for (const f of appFrames()) if (await tick(f)) dirty = true
  if (dirty || !last) {
    const s = 1920 / cam.w
    await page.evaluate(([world, transform, caption, m]) => {
      for (const w of document.querySelectorAll('.world')) w.classList.toggle('on', w.id === world)
      document.getElementById(world).style.transform = transform
      document.querySelector('#band p').textContent = caption
      const c = document.getElementById('cursor'); c.style.display = m.on ? 'block' : 'none'; c.style.transform = `translate(${m.x - 9}px, ${m.y - 4}px)`
    }, [world, `translate(${-(cam.cx - cam.w / 2) * s}px, ${-(cam.cy - 465 / s) * s}px) scale(${s})`, caption, mouse])
    last = await page.screenshot({ type: 'jpeg', quality: 94 }); drawn++; dirty = false
  }
  if (!ffmpeg.stdin.write(last)) await new Promise(r => ffmpeg.stdin.once('drain', r))
  frames++; now = startAt + frames / FPS
}
const until = async t => { while (now < t - 1e-6 && now < endAt - 0.5 / FPS) await frame() }
const spoken = (scene, word, n = 1) => { const hits = scenes.find(s => s.id === scene).words.filter(w => w.w.toLowerCase().replace(/[^a-z0-9’'-]/g, '') === word); if (!hits[n - 1]) throw new Error(`${scene}: ${word}`); return hits[n - 1].at }

const mounted = new Map()
async function mount(world, name, src, { x = 0, y = 0, w, h, scale = 1, phone = false }) {
  await page.evaluate(([world, name, src, o]) => {
    const f = Object.assign(document.createElement('iframe'), { name, src }), at = document.getElementById(world)
    f.style.cssText = `width:${o.w}px;height:${o.h}px;` + (o.phone ? '' : `left:${o.x}px;top:${o.y}px`)
    if (!o.phone) return at.append(f)
    const box = document.createElement('div'); box.className = 'phone'; box.style.cssText = `left:${o.x}px;top:${o.y}px;width:${o.w + 18}px;height:${o.h + 18}px;transform:scale(${o.scale});transform-origin:0 0`; box.append(f); at.append(box)
  }, [world, name, src, { x, y, w, h, scale, phone }])
  let f; for (let i = 0; i < 100 && !(f = page.frame({ name })); i++) await page.waitForTimeout(50)
  await f.waitForLoadState('networkidle'); await f.evaluate(() => document.fonts.ready)
  mounted.set(f, { x: x + (phone ? 9 * scale : 0), y: y + (phone ? 9 * scale : 0), scale }); return f
}
/** The middle of an element, in the world's own pixels. */
async function where(f, locator) {
  const r = await locator.evaluate(e => { const label = document.createRange(); label.selectNodeContents(e); const q = (e.matches('.text-button') ? label : e).getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height } }), m = mounted.get(f)
  return { x: m.x + (r.x + r.w / 2) * m.scale, y: m.y + (r.y + r.h / 2) * m.scale, w: r.w * m.scale, h: r.h * m.scale }
}
const onStage = p => { const s = 1920 / cam.w; return { x: (p.x - (cam.cx - cam.w / 2)) * s, y: (p.y - cam.cy) * s + 465 } }
/** Move the pointer to an element so that it arrives and presses at `t`. */
async function press(f, locator, t, travel = 0.5) {
  await until(t - travel)
  if (!mouse.on) Object.assign(mouse, { on: true })
  const p = onStage(await where(f, locator)); tween(mouse, { x: p.x, y: p.y }, travel - 0.04)
  await until(t)
  if (p.x < 0 || p.x > 1920 || p.y < 0 || p.y > 930) throw new Error(`pressing off screen at ${t.toFixed(2)}: ${JSON.stringify(p)}`)
  await locator.click({ force: true }); dirty = true
}
const word = (f, n) => f.locator(`[data-n="${n}"]`)
const button = (f, name) => f.getByRole('button', { name })
const look = async (f, locator, w, dy = 0, seconds = 1.1, dx = 0) => { const p = await where(f, locator); camera({ cx: p.x + dx, cy: p.y + dy, w }, seconds) }

// Each scene sets up what it needs, so any of them can be filmed alone.
const wants = id => { const i = scenes.findIndex(s => s.id === id); return i >= first && i <= lastScene }
const at = id => scenes.find(s => s.id === id).at, end = id => scenes.find(s => s.id === id).end
const YOU = [36, 43, 93, 59, 76, 127, 136]
let sample
if (['flyer', 'mark', 'sealed', 'overlap', 'count', 'truth', 'tested'].some(wants)) {
  sample = await mount('sample', 'sample', `${SITE}/`, { w: 1280, h: 2500 })
  const done = async (...steps) => { for (const s of steps) await s(); await settle(); dirty = true }
  const mark = () => done(...YOU.map(n => () => word(sample, n).dispatchEvent('click')))
  const handIn = () => done(() => button(sample, 'Hand in my marks').dispatchEvent('click'), () => sample.locator('.verdict').waitFor())
  const reveal = () => done(() => button(sample, 'Show what you both missed').dispatchEvent('click'), () => sample.locator('.truth').waitFor())
  await settle(); cut('sample', { cx: 640, cy: 310, w: 1280 })

  if (wants('flyer')) {
    await until(at('flyer') + 0.5); camera({ cx: 452, cy: 470, w: 1010 }, end('flyer') - at('flyer') - 0.6)
    await until(end('flyer'))
  }
  if (wants('mark')) {
    if (!wants('flyer')) cut('sample', { cx: 452, cy: 470, w: 1010 })
    Object.assign(mouse, { x: 1500, y: 760 })
    camera({ cx: 452, cy: 700, w: 930 }, 0.9)
    await press(sample, word(sample, 36), spoken('mark', 'typo') + 0.15, 0.6)
    await press(sample, word(sample, 43), spoken('mark', 'word') + 0.1)
    await press(sample, word(sample, 93), spoken('mark', 'thirty') + 0.1, 0.6)
    const t = spoken('mark', 'fair')
    await press(sample, word(sample, 76), t + 0.35, 0.4); await press(sample, word(sample, 59), t + 0.95, 0.4)
    camera({ cx: 452, cy: 960, w: 930 }, 0.8)
    await until(now + 0.45)
    await press(sample, word(sample, 127), now + 0.42, 0.38); await press(sample, word(sample, 136), now + 0.42, 0.38)
    await until(end('mark'))
  } else await mark()
  if (wants('sealed')) {
    const ask = button(sample, 'Ask for its marks anyway')
    if (!wants('mark')) cut('sample', { cx: 452, cy: 860, w: 930 })
    const p = await where(sample, ask); camera({ cx: p.x + 120, cy: p.y - 20, w: 620 }, 1.1)
    await press(sample, ask, spoken('sealed', 'marked') + 0.35, 0.8)
    await sample.locator('.reply').waitFor(); await settle(); dirty = true
    camera({ cx: p.x + 120, cy: p.y + 52, w: 600 }, 0.8)
    await press(sample, button(sample, 'Hand in my marks'), end('sealed') - 0.05, 0.8)
    await sample.locator('.verdict').waitFor()
    await until(end('sealed'))
  } else if (['overlap', 'count', 'truth', 'tested'].some(wants)) await handIn()
  mouse.on = false
  if (wants('overlap')) {
    cut('sample', { cx: 452, cy: 662, w: 810 })
    await sample.evaluate(() => { window.__seen = new Map() })   // draw both readers' marks again, now that they are in view
    await until(spoken('overlap', 'caught') - 0.3); camera({ cx: 330, cy: 860, w: 620 }, 1.0)
    await until(spoken('overlap', 'it', 2) - 0.2); camera({ cx: 452, cy: 960, w: 810 }, 1.1)
    await until(spoken('overlap', 'but') - 0.1); { const p = await where(sample, sample.locator('.counts')); cut('sample', { cx: p.x, cy: p.y - 88, w: 520 }) }
    await until(end('overlap'))
  }
  if (wants('count')) {
    if (!wants('overlap')) { const p = await where(sample, sample.locator('.counts')); cut('sample', { cx: p.x, cy: p.y - 88, w: 520 }) }
    await until(spoken('count', 'here') - 0.35); await look(sample, sample.locator('.big'), 560, 62, 0.9)
    await until(end('count'))
  }
  if (wants('truth')) {
    if (!wants('count')) { const p = await where(sample, sample.locator('.big')); cut('sample', { cx: p.x, cy: p.y + 62, w: 560 }) }
    const show = button(sample, 'Show what you both missed'); await look(sample, show, 560, -40, 1.2)
    Object.assign(mouse, { x: 1500, y: 800 })
    await press(sample, show, spoken('truth', 'two') - 0.35, 0.8); await sample.locator('.truth').waitFor(); await tick(sample)
    await look(sample, sample.locator('.truth h3'), 560, 40, 0.8)
    await until(spoken('truth', 'april') - 0.6); mouse.on = false; { const p = await where(sample, word(sample, 7)); camera({ cx: 452, cy: p.y + 60, w: 800 }, 1.0) }
    await until(spoken('truth', 'and') - 0.2); { const p = await where(sample, word(sample, 103)); camera({ cx: 452, cy: p.y, w: 800 }, 1.2) }
    await until(end('truth'))
  } else if (wants('tested')) await reveal()
  if (wants('tested')) {
    const range = await where(sample, sample.locator('.verdict .big + p')); cut('sample', { cx: range.x, cy: range.y - 40, w: 520 })
    await until(spoken('tested', 'how') - 0.25)
    const table = await where(sample, sample.locator('table')), paper = await where(sample, sample.locator('tbody tr').first())
    cut('sample', { cx: table.x + 60, cy: table.y - 30, w: 900 }); camera({ cx: table.x + 10, cy: table.y - 20, w: 700 }, 5)
    await until(spoken('tested', 'missed') - 0.8); camera({ cx: paper.x, cy: paper.y, w: 600 }, 1.2)
    await until(end('tested'))
  }
}

const MENU = 'Harvest supper\n\nPumpkin soup with crusty bred\nRoast chicken or stuffed peppers\nPotatos with butter and herbs\n\nApple pie and custurd\n\nPlease tell us about allergys before Friday. Doors open at 6 pm and super is served at 5:30 pm.'
const numbers = [...MENU.matchAll(/\S+/g)].map(m => m[0]), find = w => numbers.indexOf(w)
async function start(f, title) { await f.getByLabel('What is it?').fill(title); await f.getByLabel('The words').fill(MENU); await button(f, 'Start checking').dispatchEvent('click'); await f.waitForURL(/\/p\//); await button(f, 'Hand in my marks').waitFor() }
async function checkIn(f, name, words, wait) { await f.getByLabel('Your name').fill(name); for (const w of words) await word(f, find(w)).dispatchEvent('click'); await page.waitForTimeout(wait) }
const remove = async f => { page.once('dialog', d => d.accept()); await button(f, 'Delete this page').dispatchEvent('click'); await f.getByRole('heading', { name: 'What did you both miss?' }).waitFor() }

if (wants('own')) {
  const mine = await mount('own', 'mine', `${SITE}/new`, { w: 1280, h: 1300 })
  await settle(); cut('own', { cx: 640, cy: 330, w: 1280 })
  await until(spoken('own', 'paste') + 0.1); await mine.getByLabel('What is it?').fill('Supper menu'); await mine.getByLabel('The words').fill(MENU); dirty = true
  await until(spoken('own', 'read') - 0.45)
  await button(mine, 'Start checking').dispatchEvent('click'); await mine.waitForURL(/\/p\//); await button(mine, 'Hand in my marks').waitFor()
  await mine.getByLabel('Your name').fill('Sam'); await settle(); cut('own', { cx: 640, cy: 330, w: 1280 }); Object.assign(mouse, { x: 1100, y: 700 })
  await press(mine, word(mine, find('bred')), spoken('own', 'it') + 0.05, 0.4); await press(mine, word(mine, find('allergys')), now + 0.42, 0.38)
  const link = mine.url()
  await word(mine, find('super')).dispatchEvent('click'); await page.waitForTimeout(8500); await button(mine, 'Hand in my marks').dispatchEvent('click'); await mine.getByText('Your marks are in').waitFor()
  await until(spoken('own', 'send') - 0.15); await settle()
  const copy = button(mine, 'Copy link'), c = await where(mine, copy); cut('own', { cx: c.x + 80, cy: c.y - 60, w: 640 }); Object.assign(mouse, { x: 1300, y: 800 })
  await press(mine, copy, spoken('own', 'link') + 0.25, 0.4)
  const rosa = await mount('own', 'rosa', link.replace(SITE, ALT), { x: 1330, y: 40, w: 390, h: 720, phone: true })
  await rosa.getByText('The other reader is done').waitFor(); await checkIn(rosa, 'Rosa', ['bred', 'Potatos', 'allergys'], 8500)
  await rosa.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0) })
  await until(spoken('own', 'one', 2) - 0.1); await settle(); mouse.on = false; cut('own', { cx: 900, cy: 400, w: 1760 })
  await word(rosa, find('custurd')).dispatchEvent('click')
  Object.assign(mouse, { x: 1500, y: 850 })
  await press(rosa, button(rosa, 'Hand in my marks'), spoken('own', 'hands') + 0.45, 0.8)
  await rosa.locator('.verdict').waitFor(); await mine.locator('.verdict').waitFor({ timeout: 15000 })
  await rosa.evaluate(() => scrollTo(0, document.querySelector('.panel').offsetTop - 16)); await tick(rosa); await tick(mine); dirty = true
  await until(spoken('own', 'see') + 0.2); mouse.on = false; camera({ cx: 1300, cy: 330, w: 1000 }, 1.0)
  await until(end('own')); await remove(mine)
}

if (wants('skim')) {
  const a = await mount('skim', 'a', `${SITE}/new`, { w: 1280, h: 1300 })
  await start(a, 'Supper menu'); await checkIn(a, 'Sam', ['bred', 'Potatos', 'custurd'], 0)
  const b = await mount('skim', 'b', a.url().replace(SITE, ALT), { x: 1400, w: 1280, h: 1300 })
  await b.getByLabel('Your name').waitFor()
  await button(a, 'Hand in my marks').dispatchEvent('click'); await button(a, 'Hand in anyway').dispatchEvent('click'); await a.getByText('Your marks are in').waitFor()
  await checkIn(b, 'Rosa', ['bred', 'Potatos', 'custurd'], 0); await button(b, 'Hand in my marks').dispatchEvent('click'); await button(b, 'Hand in anyway').waitFor()
  await button(b, 'Hand in anyway').dispatchEvent('click'); await b.locator('.verdict').waitFor(); await a.locator('.verdict').waitFor({ timeout: 15000 }); await settle()
  cut('skim', { cx: 640, cy: 330, w: 1280 })
  await until(spoken('skim', 'and') - 0.2); await look(a, a.locator('.big'), 560, 0, 1.2)
  await until(spoken('skim', 'so') - 0.2); await look(a, a.locator('.verdict .reply').first(), 560, 20, 1.0)
  await until(end('skim')); await remove(a)
}

if (wants('built')) {
  const sum = readFileSync(join(repo, 'docs/agent-toolkit/aws-amplify-v3.sha256'), 'utf8').trim().split('\n').map(l => l.replace(/^(\w{12})\w+/, '$1…'))
  const sql = readFileSync(join(repo, 'migrations/20261225100000_sealed_reading.sql'), 'utf8').split('\n')
  const from = sql.findIndex(l => l.startsWith('create function private.pages_open_to_me')), rule = sql.slice(from, from + 19)
  await page.evaluate(([sum, rule, attack]) => {
    const put = (id, title, text) => { const f = document.querySelector(`#${id} .file`); f.querySelector('b').textContent = title; f.querySelector('pre').textContent = text }
    put('skill', 'docs/agent-toolkit/aws-amplify-v3.sha256: every file of the skill this was built with', sum.join('\n'))
    put('rule', 'migrations/20261225100000_sealed_reading.sql', rule.join('\n')); put('attack', '$ pnpm check:sealing', attack)
    const pre = document.querySelector('#rule pre'); pre.style.fontSize = '25px'; pre.innerHTML = pre.innerHTML.replace("r.reader_hash = private.header_hash('x-reader-key')", '<mark>$&</mark>')
    const a = document.querySelector('#attack pre'); a.style.cssText = 'font-size:26px;columns:2;column-gap:40px;height:760px;column-fill:auto'
  }, [sum, rule, readFileSync(ATTACK, 'utf8').trim()])
  cut('skill', { cx: 960, cy: 465, w: 1920 }); camera({ cx: 860, cy: 430, w: 1640 }, 4)
  await until(spoken('built', 'amplify', 2) - 0.2); cut('rule', { cx: 960, cy: 465, w: 1920 }); camera({ cx: 925, cy: 450, w: 1790 }, 8)
  await until(spoken('built', 'a', 1) - 0.2); cut('attack', { cx: 960, cy: 465, w: 1920 }); camera({ cx: 950, cy: 455, w: 1860 }, 6)
  await until(end('built'))
}
if (wants('close')) { cut('close', { cx: 960, cy: 465, w: 1920 }); camera({ cx: 960, cy: 465, w: 1740 }, end('close') - at('close')); await until(end('close')) }

await until(endAt); ffmpeg.stdin.end(); await closed; await browser.close()
console.log(`${frames} frames, ${drawn} drawn, ${(frames / FPS).toFixed(1)} s`)
