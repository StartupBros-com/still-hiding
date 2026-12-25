import { createClient } from '@aws-amplifygen3/backend-client-js'

const url = import.meta.env.AMPLIFY_BACKEND_URL as string
const key = import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY as string

export type Keys = { page?: string; reader?: string; owner?: string }
export const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('')

/** A client that carries this browser's secrets. The database hashes them and decides which rows it may see. */
export function backend(keys: Keys) {
  if (!url || !key) throw new Failure('offline')
  const headers: Record<string, string> = {}
  if (keys.page) headers['x-page-key'] = keys.page
  if (keys.reader) headers['x-reader-key'] = keys.reader
  if (keys.owner) headers['x-owner-key'] = keys.owner
  return createClient<any>(url, key, { global: { headers } })
}

export class Failure extends Error {}

/** Unwrap a reply, or fail with the short name the database gave the problem. */
export async function ask<T>(reply: PromiseLike<{ data: unknown; error: { message: string } | null; status?: number }>, wait = 9000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Failure('offline')), wait) })
  try {
    const { data, error, status } = await Promise.race([reply, late])
    // Ours are named, like page_full. Anything else is the database being away (no answer, 5xx) or a request it refused.
    if (error) throw new Failure(/^[a-z_]+$/.test(error.message) ? error.message : status && status >= 400 && status < 500 ? 'refused' : 'offline')
    return data as T
  } finally { clearTimeout(timer) }
}

const store = {
  get(name: string) { try { return localStorage.getItem(name) } catch { return null } },
  set(name: string, value: string) { try { localStorage.setItem(name, value) } catch { /* private window: the key lasts as long as the tab */ } },
}
const kept = new Map<string, string>()
export function keep(name: string, value: string) { kept.set(name, value); store.set(name, value) }
export function recall(name: string) { return kept.get(name) ?? store.get(name) ?? undefined }
/** Marks not handed in yet, and the seconds spent on them, so a reload loses neither. */
export const draft = {
  load(page: string): { marks: ReadonlySet<number>; seconds: number } {
    try {
      const { marks, seconds } = JSON.parse(recall(`draft:${page}`) ?? '') as { marks: unknown[]; seconds: unknown }
      return { marks: new Set(marks.filter((n): n is number => Number.isInteger(n))), seconds: Number(seconds) || 0 }
    } catch { return { marks: new Set(), seconds: 0 } }
  },
  save(page: string, marks: ReadonlySet<number>, seconds: number) { keep(`draft:${page}`, JSON.stringify({ marks: [...marks], seconds })) },
}
export function readerKey(page: string) {
  const name = `reader:${page}`, old = recall(name)
  if (old) return old
  const made = newKey(); keep(name, made); return made
}
