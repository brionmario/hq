import { useState } from 'react'
import { Header, type MenuItem } from './components/Header'
import { Empty } from './components/common'
import { scored, useData, type Data } from './lib/data'
import { ROUTES, useRoute } from './lib/router'
import { About } from './pages/About'
import { Feed, Issues, Pulls } from './pages/Lists'
import { Parity } from './pages/Parity'
import { Today } from './pages/Today'

const count = (list: unknown[] | null | undefined) => (list ? String(list.length) : undefined)

function thunderidMenu(data?: Data): MenuItem[] {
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
      return <Issues key="dx" title="Developer experience" what="DX issues" issues={parity.issues} me={me} read={parity.generated} />
    case ROUTES.starters:
      return <Issues key="starters" title="Good first issues" what="Good first issues" issues={parity.goodFirstIssues} me={me} read={parity.generated} />
    case ROUTES.audit:
      return <Feed key="audit" title="Issue audit" entries={feeds['issue-audit']} path="feeds/issue-audit/" writer="The daily audit job" />
    case ROUTES.personal:
      return <Feed key="personal" title="Personal" entries={feeds.personal} path="feeds/personal/" writer="Your personal Claude account" />
    default:
      return <Empty>There is no page at this address.</Empty>
  }
}

export default function App() {
  const route = useRoute()
  const { data, error } = useData()
  const [today] = useState(() => new Date().toLocaleDateString("en-CA"))

  return (
    <div className="page">
      <Header route={route} thunderid={thunderidMenu(data)} today={today} />
      <main>
        {error && <p className="empty is-error">The dashboard data could not be loaded: {error}.</p>}
        {!error && !data && <p className="empty" aria-live="polite">Loading…</p>}
        {data && <Page route={route} data={data} />}
      </main>
      <footer className="footer">
        <span>
          Rebuilt on every push to{' '}
          <a className="mono" href={data?.parity.repoUrl || 'https://github.com/brionmario/hq'}>brionmario/hq</a>
        </span>
        {data && <span className="mono">{data.parity.sdks.map((sdk) => `${sdk.id} ${sdk.commit}`).join(' · ')}</span>}
      </footer>
    </div>
  )
}
