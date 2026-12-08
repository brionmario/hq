import { Shell, type NavItem, type Section } from './components/Shell'
import { Empty } from './components/common'
import { scored, useData, type Data } from './lib/data'
import { needs } from './lib/needs'
import { ROUTES, useRoute } from './lib/router'
import { About } from './pages/About'
import { Board } from './pages/Board'
import { Feed, Issues, Pulls } from './pages/Lists'
import { Parity } from './pages/Parity'
import { Today } from './pages/Today'

const count = (list: unknown[] | null | undefined) => (list ? String(list.length) : undefined)

// A feed's newest entry is the current state of its source, so its item count is what the
// section is carrying now. An empty newest entry is a real answer - nothing is open - and
// shows as 0 rather than as nothing at all.
const feedCount = (data: Data | undefined, source: string) => {
  const latest = data?.feeds[source]?.[0]
  return latest && String(latest.items.length)
}

const TITLES: Record<string, string> = {
  [ROUTES.today]: 'Today',
  [ROUTES.dx]: 'Developer experience',
  [ROUTES.parity]: 'SDK parity',
  [ROUTES.about]: 'How parity is measured',
  [ROUTES.pulls]: 'Pull requests',
  [ROUTES.starters]: 'Good first issues',
  [ROUTES.board]: 'Contributor board',
  [ROUTES.audit]: 'Issue audit',
  [ROUTES.medmark]: 'Medmark issues',
  [ROUTES.opencv]: 'OpenCV issues',
}

function sections(data?: Data): Section[] {
  const parity = data?.parity
  return [
    {
      name: 'ThunderID',
      icon: 'thunderid',
      items: [
        { label: 'Developer experience', route: ROUTES.dx, count: count(parity?.issues) },
        { label: 'SDK parity', route: ROUTES.parity, count: parity && String(scored(parity).length) },
        { label: 'Pull requests', route: ROUTES.pulls, count: count(parity?.pullRequests) },
        { label: 'Good first issues', route: ROUTES.starters, count: count(parity?.goodFirstIssues) },
        { label: 'Contributor board', route: ROUTES.board },
        { label: 'Issue audit', route: ROUTES.audit, count: feedCount(data, 'issue-audit') },
      ] satisfies NavItem[],
    },
    // The two project sections carry a count on the heading, because one number is true of
    // the whole section: what the watch found open. ThunderID has none - its rows count
    // issues, capabilities and pull requests, and a sum of those counts nothing.
    {
      name: 'Medmark',
      icon: 'medmark',
      count: feedCount(data, 'medmark'),
      items: [{ label: 'Issues', route: ROUTES.medmark, count: feedCount(data, 'medmark') }],
    },
    {
      name: 'OpenCV',
      icon: 'opencv',
      count: feedCount(data, 'opencv'),
      items: [{ label: 'Issues', route: ROUTES.opencv, count: feedCount(data, 'opencv') }],
    },
  ]
}

function Page({ route, data }: { route: string; data: Data }) {
  const { parity, feeds } = data
  const me = parity.me ?? ''
  switch (route) {
    case ROUTES.today:
      return <Today data={data} />
    case ROUTES.parity:
      return <Parity data={data} />
    case ROUTES.about:
      return <About />
    case ROUTES.pulls:
      return <Pulls data={data} />
    case ROUTES.dx:
      return <Issues key="dx" title="Developer experience" what="DX issues" issues={parity.issues} me={me} />
    case ROUTES.starters:
      return <Issues key="starters" title="Good first issues" what="Good first issues" issues={parity.goodFirstIssues} me={me} />
    case ROUTES.board:
      return <Board issues={parity.goodFirstIssues} me={me} />
    case ROUTES.audit:
      return <Feed key="audit" title="Issue audit" entries={feeds['issue-audit']} path="feeds/issue-audit/" writer="The daily audit job" />
    case ROUTES.medmark:
      return <Feed key="medmark" title="Medmark issues" entries={feeds.medmark} path="feeds/medmark/" writer="The weekly issue watch" />
    case ROUTES.opencv:
      return <Feed key="opencv" title="OpenCV issues" entries={feeds.opencv} path="feeds/opencv/" writer="The weekly issue watch" />
    default:
      return <div className="panel"><Empty>There is no page at this address.</Empty></div>
  }
}

export default function App() {
  const route = useRoute()
  const { data, error } = useData()

  return (
    <Shell
      route={route}
      title={TITLES[route] ?? 'Not found'}
      today={{ label: 'Today', route: ROUTES.today, count: data && String(needs(data).length) }}
      sections={sections(data)}
      feeds={[
        { label: 'Issue audit', at: data?.feeds['issue-audit']?.[0]?.date },
        { label: 'Medmark watch', at: data?.feeds.medmark?.[0]?.date },
        { label: 'OpenCV watch', at: data?.feeds.opencv?.[0]?.date },
      ]}
      stamp={data?.parity.generated}
    >
      {error && <div className="panel"><p className="empty is-error">The dashboard data could not be loaded: {error}.</p></div>}
      {!error && !data && <p className="dim" aria-live="polite">Loading…</p>}
      {data && <Page route={route} data={data} />}
    </Shell>
  )
}
