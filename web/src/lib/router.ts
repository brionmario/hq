import { useEffect, useState } from 'react'

// Hash routing: the site is static files on GitHub Pages, where a path the server does not
// know is a 404 on reload. A hash never reaches the server.
export function useRoute(): string {
  const read = () => window.location.hash.replace(/^#/, '') || '/'
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const onChange = () => {
      setRoute(read())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

export const ROUTES = {
  today: '/',
  dx: '/thunderid/developer-experience',
  parity: '/thunderid/sdk-parity',
  pulls: '/thunderid/pull-requests',
  starters: '/thunderid/good-first-issues',
  board: '/thunderid/contributor-board',
  audit: '/thunderid/issue-audit',
  about: '/thunderid/how-parity-is-measured',
  medmark: '/medmark/issues',
  opencv: '/opencv/issues',
} as const

export const href = (route: string) => `#${route}`
