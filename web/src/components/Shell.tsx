import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from '@ui-sdk/react/segmented-control'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import openCvMarkDark from '../assets/opencv-mark-dark.png'
import openCvMark from '../assets/opencv-mark.png'
import { createPortal } from 'react-dom'
import { href, ROUTES } from '../lib/router'

export interface NavItem {
  label: string
  route: string
  count?: string
}

export interface Section {
  name: string
  /** Which mark heads the section. The marks themselves are defined below the theme picker. */
  icon: 'thunderid' | 'medmark' | 'opencv'
  /**
   * What the heading says the section is carrying, shown beside its name. Only set it
   * where one number is true of the whole section: adding DX issues to capabilities to
   * pull requests would produce a number that counts nothing.
   */
  count?: string
  items: NavItem[]
}

// Which sections are folded away, kept per browser like the theme. A section the reader
// folded is a standing choice, not a thing to redo every morning.
const COLLAPSED_KEY = 'hq-collapsed'

function readCollapsed(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]')
    return Array.isArray(stored) ? stored.filter((name): name is string => typeof name === 'string') : []
  } catch {
    return []
  }
}

function writeCollapsed(names: string[]) {
  try {
    if (names.length) localStorage.setItem(COLLAPSED_KEY, JSON.stringify(names))
    else localStorage.removeItem(COLLAPSED_KEY)
  } catch {
    // Site data is blocked: the choice holds for this visit only.
  }
}

const slug = (name: string) => `section-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

// A page that has its own sub-navigation takes over the sidebar while it is open: the
// main menu steps aside for the page's queues, with a way back above them.
const SidebarSlot = createContext<{ node: HTMLElement | null; claim: (on: boolean) => void }>({ node: null, claim: () => {} })

/** Renders its children in the sidebar, in place of the main menu, for as long as it is mounted. */
export function SidebarContent({ children }: { children: ReactNode }) {
  const { node, claim } = useContext(SidebarSlot)
  useEffect(() => {
    claim(true)
    return () => claim(false)
  }, [claim])
  return node ? createPortal(children, node) : null
}

type Theme = 'system' | 'light' | 'dark'

function readTheme(): Theme {
  try {
    const stored = localStorage.getItem('hq-theme')
    return stored === 'light' || stored === 'dark' ? stored : 'system'
  } catch {
    return 'system'
  }
}

function applyTheme(next: Theme) {
  const root = document.documentElement
  if (next === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', next)
  try {
    if (next === 'system') localStorage.removeItem('hq-theme')
    else localStorage.setItem('hq-theme', next)
  } catch {
    // Site data is blocked: the choice holds for this visit only.
  }
}

const ICONS: Record<Theme, ReactNode> = {
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </>
  ),
  dark: <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" />,
  system: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
}

const THEME_LABEL: Record<Theme, string> = { light: 'Light', dark: 'Dark', system: 'System' }

function ThemePicker() {
  const [theme, setTheme] = useState<Theme>(readTheme)
  return (
    <SegmentedControl
      className="segmented theme-picker"
      aria-label="Theme"
      value={theme}
      onValueChange={(next) => {
        if (!next) return
        setTheme(next as Theme)
        applyTheme(next as Theme)
      }}
    >
      <SegmentedControlIndicator />
      {(['light', 'dark', 'system'] as const).map((option) => (
        <SegmentedControlItem key={option} value={option} aria-label={THEME_LABEL[option]} title={THEME_LABEL[option]}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            {ICONS[option]}
          </svg>
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}

// The ThunderID mark, inlined so its dark stroke can follow the theme: the navy it is
// drawn in would disappear against the dark sidebar.
function ThunderIdMark() {
  return (
    <svg className="thunderid-mark" aria-hidden="true" width="10" height="12" viewBox="0 0 207 257" fill="none">
      <path className="thunderid-mark-ink" d="M55.4763 26.4391L58.8866 0H0V26.4391H55.4763Z" />
      <path fill="#3688FF" d="M39.8438 147.407L49.5455 72.2839H4.9909e-05V256.743H60.5602L80.048 147.407H39.8438Z" />
      <path fill="#3688FF" d="M192.42 59.361C182.782 40.2307 168.929 25.5705 150.903 15.3381C145.501 12.2662 139.761 9.6605 133.703 7.5208L115.401 103.702H159.757L76.2987 256.743H83.3735C109.449 256.743 131.69 251.574 150.14 241.236C168.569 230.897 182.634 216.131 192.356 196.959C202.058 177.765 206.909 154.8 206.909 128.043C206.909 101.286 202.079 78.5123 192.441 59.3821L192.42 59.361Z" />
    </svg>
  )
}

// The Medmark mark, from the project's own logo. Its two pale faces are left as drawn on
// the dark sidebar and darkened on light, where that near-white would disappear.
function MedmarkMark() {
  return (
    <svg className="project-mark" aria-hidden="true" width="12" height="12" viewBox="0 0 80 80" fill="none">
      <path d="M0 0H20.588V80H0V0Z" fill="#0B6B43" />
      <path d="M20.588 0L39.9996 29.4118L59.4112 0H79.9993L39.9996 58.8235L0 0H20.588Z" fill="#4DBA8B" />
      <path className="medmark-mark-face" d="M59.4121 0H80.0002V80H59.4121V0Z" fill="#D9E1E3" />
      <path className="medmark-mark-face" opacity="0.7" d="M59.4121 0H80.0002L59.4121 29.4118V0Z" fill="#BFC9CC" />
      <path opacity="0.35" d="M0 0H20.588V20.5882L0 0Z" fill="#145C45" />
    </svg>
  )
}

// OpenCV publishes its mark as a pair of tiles rather than a glyph, one drawn for a light
// background and one for a dark. Both are rendered and the stylesheet shows whichever the
// theme calls for, which an <img> cannot decide for itself and a <picture> would decide
// from the system setting alone - ignoring the theme picker in the top bar.
function OpenCvMark() {
  return (
    <>
      <img className="project-mark mark-on-light" src={openCvMark} alt="" width="12" height="12" />
      <img className="project-mark mark-on-dark" src={openCvMarkDark} alt="" width="12" height="12" />
    </>
  )
}

// One mark per section, so the three tracks are told apart without reading three headings.
// Each is the project's own, which is why none of them is a generic icon.
const SECTION_MARKS: Record<Section['icon'], ReactNode> = {
  thunderid: <ThunderIdMark />,
  medmark: <MedmarkMark />,
  opencv: <OpenCvMark />,
}

function Chevron() {
  return (
    <svg className="chev" aria-hidden="true" width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 4.5 6 7.5 9 4.5" />
    </svg>
  )
}

/**
 * One track, under a heading that folds it away.
 *
 * A section holding the page you are on never folds, whatever was remembered: a sidebar
 * that hides where you are has stopped being a map. The choice is kept, so it takes effect
 * again as soon as you leave.
 */
function SectionGroup({ section, route, folded, onToggle, onCurrent }: {
  section: Section
  route: string
  folded: boolean
  onToggle: () => void
  onCurrent: () => void
}) {
  const here = section.items.some((item) => item.route === route)
  const open = here || !folded
  const id = slug(section.name)
  return (
    <div className="side-group">
      <button type="button" className="side-name has-mark side-head" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        {SECTION_MARKS[section.icon]}
        <span>{section.name}</span>
        {section.count && <span className="mono pill">{section.count}</span>}
        <Chevron />
      </button>
      <div className="side-items" id={id} hidden={!open}>
        {section.items.map((item) => <Link key={item.route} item={item} route={route} onCurrent={onCurrent} />)}
      </div>
    </div>
  )
}

function Link({ item, route, onCurrent }: { item: NavItem; route: string; onCurrent?: () => void }) {
  // Choosing the section that is already open is how its filters come back: the address
  // does not change, so nothing else would tell the sidebar to drill in again.
  return (
    <a className="side-link" href={href(item.route)} aria-current={item.route === route ? 'page' : undefined} onClick={item.route === route ? onCurrent : undefined}>
      <span>{item.label}</span>
      {item.count && <span className="mono dim">{item.count}</span>}
    </a>
  )
}

interface Props {
  route: string
  title: string
  today: NavItem
  sections: Section[]
  feeds: { label: string; at?: string }[]
  stamp?: string
  children: ReactNode
}

export function Shell({ route, title, today, sections, feeds, stamp, children }: Props) {
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const [claimed, setClaimed] = useState(false)
  // Lets someone step back to the main menu without leaving the page they are on.
  const [menu, setMenu] = useState(false)
  const drilled = claimed && !menu
  // The drawer is only a drawer on a narrow window; following a link closes it.
  useEffect(() => {
    setOpen(false)
    setMenu(false)
  }, [route])
  const toggle = (name: string) =>
    setCollapsed((now) => {
      const next = now.includes(name) ? now.filter((each) => each !== name) : [...now, name]
      writeCollapsed(next)
      return next
    })
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className={`app${open ? ' is-open' : ''}`}>
      <aside className="sidebar" id="sidebar">
        <a className="wordmark mono" href={href(ROUTES.today)}>brionmario/hq</a>
        {drilled && (
          <button type="button" className="side-back" onClick={() => setMenu(true)}>
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M7.5 2.5 4 6l3.5 3.5" />
            </svg>
            All sections
          </button>
        )}
        <div className="side-slot" ref={setSlot} hidden={!drilled} />
        <nav aria-label="Sections" style={{ display: 'contents' }} hidden={drilled}>
          {!drilled && (<>
          <div className="side-group">
            <Link item={today} route={route} />
          </div>
          {sections.map((section) => (
            <SectionGroup
              key={section.name}
              section={section}
              route={route}
              folded={collapsed.includes(section.name)}
              onToggle={() => toggle(section.name)}
              onCurrent={() => setMenu(false)}
            />
          ))}
          </>)}
        </nav>
        <div className="side-foot">
          {feeds.map((feed) => (
            <span key={feed.label} className="feed-state">
              <span>{feed.label}</span>
              <span className={feed.at ? 'mono' : ''}>{feed.at ?? 'not connected'}</span>
            </span>
          ))}
        </div>
      </aside>
      <button type="button" className="scrim" aria-label="Close the menu" onClick={() => setOpen(false)} />

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <button type="button" className="menu-button" aria-label="Open the menu" aria-expanded={open} aria-controls="sidebar" onClick={() => setOpen(true)}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M2.5 5h13M2.5 9h13M2.5 13h13" /></svg>
            </button>
            <h1>{title}</h1>
          </div>
          <div className="topbar-right">
            {stamp && <span className="dim">Data read <span className="mono">{stamp}</span></span>}
            <ThemePicker />
          </div>
        </header>
        <SidebarSlot.Provider value={{ node: slot, claim: setClaimed }}>
          {/* Keyed on the route so each page eases in. */}
          <main key={route}>{children}</main>
        </SidebarSlot.Provider>
      </div>
    </div>
  )
}
