import { Shell, type NavItem } from './components/Shell'
import { Empty } from './components/common'
import { scored, useData, type Data } from './lib/data'
import { needs } from './lib/needs'
import { ROUTES, useRoute } from './lib/router'
import { About } from './pages/About'
import { Feed, Issues, Pulls } from './pages/Lists'
import { Parity } from './pages/Parity'
import { Today } from './pages/Today'

const count = (list: unknown[] | null | undefined) => (list ? String(list.length) : undefined)

const TITLES: Record<string, string> = {
  [ROUTES.today]: 'Today',
  [ROUTES.dx]: 'Developer experience',
  [ROUTES.parity]: 'SDK parity',
  [ROUTES.about]: 'How parity is measured',
  [ROUTES.pulls]: 'Pull requests',
  [ROUTES.starters]: 'Good first issues',
  [ROUTES.audit]: 'Issue audit',
  [ROUTES.personal]: 'Personal activity',
}

function thunderidNav(data?: Data): NavItem[] {
  const parity = data?.parity
  const audit = data?.feeds['issue-audit']?.[0]
  return [
    { label: 'Developer experience', route: ROUTES.dx, count: count(parity?.issues) },
    { label: 'SDK parity', route: ROUTES.parity, count: parity && String(scored(parity).length) },
    { label: 'Pull requests', route: ROUTES.pulls, count: count(parity?.pullRequests) },
    { label: 'Good first issues', route: ROUTES.starters, count: count(parity?.goodFirstIssues) },
    { label: 'Issue audit', route: ROUTES.audit, count: audit && String(audit.items.length) },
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
    case ROUTES.audit:
      return <Feed key="audit" title="Issue audit" entries={feeds['issue-audit']} path="feeds/issue-audit/" writer="The daily audit job" />
    case ROUTES.personal:
      return <Feed key="personal" title="Personal activity" entries={feeds.personal} path="feeds/personal/" writer="Your personal Claude account" />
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
      thunderid={thunderidNav(data)}
      personal={[{ label: 'Activity', route: ROUTES.personal, count: count(data?.feeds.personal) }]}
      feeds={[
        { label: 'Issue audit', at: data?.feeds['issue-audit']?.[0]?.date },
        { label: 'Personal feed', at: data?.feeds.personal?.[0]?.date },
      ]}
      stamp={data?.parity.generated}
    >
      {error && <div className="panel"><p className="empty is-error">The dashboard data could not be loaded: {error}.</p></div>}
      {!error && !data && <p className="dim" aria-live="polite">Loading…</p>}
      {data && <Page route={route} data={data} />}
    </Shell>
  )
}
