import { useEffect, useRef, useState } from 'react'
import { href, ROUTES } from '../lib/router'

export interface MenuItem {
  label: string
  route: string
  count?: string
}

type Theme = 'auto' | 'light' | 'dark'

function readTheme(): Theme {
  try {
    const stored = localStorage.getItem('hq-theme')
    return stored === 'light' || stored === 'dark' ? stored : 'auto'
  } catch {
    return 'auto'
  }
}

function ThemeControl() {
  const [theme, setTheme] = useState<Theme>(readTheme)
  const choose = (next: Theme) => {
    setTheme(next)
    if (next === 'auto') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = next
    try {
      if (next === 'auto') localStorage.removeItem('hq-theme')
      else localStorage.setItem('hq-theme', next)
    } catch {
      // Site data is blocked: the choice holds for this visit only.
    }
  }
  return (
    <div className="theme" role="group" aria-label="Theme">
      {(['auto', 'light', 'dark'] as const).map((option) => (
        <button key={option} type="button" aria-pressed={theme === option} onClick={() => choose(option)}>
          {option[0].toUpperCase() + option.slice(1)}
        </button>
      ))}
    </div>
  )
}

function Dropdown({ label, items, route }: { label: string; items: MenuItem[]; route: string }) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const active = items.some((item) => item.route === route) || route.startsWith('/thunderid/')

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      wrap.current?.querySelector('button')?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="menu" ref={wrap}>
      <button
        type="button"
        className={`nav-link${active ? ' is-active' : ''}`}
        aria-expanded={open}
        aria-controls="thunderid-menu"
        onClick={() => setOpen(!open)}
      >
        {label}
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
      {open && (
        <ul id="thunderid-menu" className="menu-list">
          {items.map((item) => (
            <li key={item.route}>
              <a
                href={href(item.route)}
                aria-current={item.route === route ? 'page' : undefined}
                onClick={() => setOpen(false)}
              >
                <span>{item.label}</span>
                {item.count && <span className="mono dim">{item.count}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function Header({ route, thunderid, today }: { route: string; thunderid: MenuItem[]; today: string }) {
  return (
    <header className="masthead">
      <div className="masthead-left">
        <a className="wordmark mono" href={href(ROUTES.today)}>
          brionmario/hq
        </a>
        <nav aria-label="Sections">
          <a className={`nav-link${route === ROUTES.today ? ' is-active' : ''}`} href={href(ROUTES.today)} aria-current={route === ROUTES.today ? 'page' : undefined}>
            Today
          </a>
          <Dropdown label="ThunderID" items={thunderid} route={route} />
          <a className={`nav-link${route === ROUTES.personal ? ' is-active' : ''}`} href={href(ROUTES.personal)} aria-current={route === ROUTES.personal ? 'page' : undefined}>
            Personal
          </a>
        </nav>
      </div>
      <div className="masthead-right">
        <ThemeControl />
        <span className="mono dim">{today}</span>
      </div>
    </header>
  )
}
