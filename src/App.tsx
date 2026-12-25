import { useEffect, useState, type AnchorHTMLAttributes } from 'react'
import { Sample } from './Sample'
import { NewPage } from './NewPage'
import { SharedPage } from './SharedPage'
import { HowItWorks } from './HowItWorks'

export function go(path: string) {
  history.pushState(null, '', path)
  dispatchEvent(new PopStateEvent('popstate'))
  scrollTo(0, 0)
}

export function Link({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return <a href={href} {...rest} onClick={e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return
    e.preventDefault(); go(href)
  }} />
}

export function App() {
  const [path, setPath] = useState(location.pathname)
  useEffect(() => {
    const moved = () => setPath(location.pathname)
    addEventListener('popstate', moved)
    return () => removeEventListener('popstate', moved)
  }, [])
  const shared = /^\/p\/([0-9a-f-]{36})$/.exec(path)?.[1]

  return <>
    <header className="top">
      <Link href="/" className="name">Still Hiding</Link>
      {path !== '/new' && <Link href="/new" className="button quiet">Check your own page</Link>}
    </header>
    <main>
      {shared ? <SharedPage key={shared} id={shared} />
        : path === '/new' ? <NewPage />
        : path === '/' ? <><Sample /><HowItWorks /></>
        : <section className="plain"><h1>There is no page here</h1><p><Link href="/">Go to the sample flyer</Link></p></section>}
    </main>
    <footer>
      <p>Pages are deleted after 30 days, or sooner if you delete them. No account, no tracking.</p>
    </footer>
  </>
}
