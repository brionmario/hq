import { useState } from 'react'
import { Empty, Filters, IssueList, SectionHead, Unavailable } from '../components/common'
import { days, plural, type Data, type FeedEntry, type Issue } from '../lib/data'

type PullFilter = 'all' | 'mine' | 'approved' | 'stale'

const REVIEW: Record<string, string> = {
  APPROVED: 'Approved',
  CHANGES_REQUESTED: 'Changes requested',
  REVIEW_REQUIRED: 'Awaiting review',
}

export function Pulls({ data }: { data: Data }) {
  const { parity } = data
  const me = parity.me ?? ''
  const [filter, setFilter] = useState<PullFilter>('all')
  const [repo, setRepo] = useState('all')
  const prs = parity.pullRequests
  if (prs === null) return (<><SectionHead level={1} title="Pull requests" /><Unavailable what="Open pull requests" /></>)

  const by: Record<PullFilter, (typeof prs)[number][]> = {
    all: prs,
    mine: prs.filter((p) => p.author === me),
    approved: prs.filter((p) => p.review === 'APPROVED'),
    stale: prs.filter((p) => p.stale),
  }
  const repos = [...new Set(prs.map((p) => p.repo))].sort()
  const shown = by[filter].filter((p) => repo === 'all' || p.repo === repo)

  return (
    <>
      <SectionHead level={1} title="Pull requests" aside={<>read {parity.generated}</>} />
      <section>
        <div className="toolbar">
          <Filters
            label="Show"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All', count: by.all.length },
              { value: 'mine', label: 'Yours', count: by.mine.length },
              { value: 'approved', label: 'Approved', count: by.approved.length },
              { value: 'stale', label: 'Stale', count: by.stale.length },
            ]}
          />
          <Filters label="Repository" value={repo} onChange={setRepo} options={[{ value: 'all', label: 'Every repository' }, ...repos.map((r) => ({ value: r, label: r.replace('-sdks', '') }))]} />
        </div>
        {shown.length === 0 ? <Empty>No pull request matches.</Empty> : (
          <div className="scroll-x">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Pull request</th>
                  <th scope="col">Author</th>
                  <th scope="col">Review</th>
                  <th scope="col" className="num">Size</th>
                  <th scope="col" className="num">Open</th>
                  <th scope="col" className="num">Idle</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((pr) => (
                  <tr key={pr.url}>
                    <th scope="row" className="plain">
                      <a className="mono small" href={pr.url}>{pr.repo}#{pr.number}</a>
                      <span className="block">{pr.title}{pr.draft && <span className="dim"> · draft</span>}</span>
                    </th>
                    <td className="small">{pr.author === me ? 'you' : pr.author}</td>
                    <td className={`small${pr.review === 'APPROVED' ? ' is-good' : ' muted'}`}>{REVIEW[pr.review] ?? '—'}</td>
                    <td className="num mono small"><span className="is-good">+{pr.additions}</span> <span className="is-urgent">−{pr.deletions}</span></td>
                    <td className="num mono small">{days(pr.opened_days)}</td>
                    <td className={`num mono small${pr.stale ? ' is-urgent' : ''}`}>{days(pr.idle_days)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}

type IssueFilter = 'all' | 'mine' | 'unassigned' | 'stale'

export function Issues({ title, issues, me, read, what }: { title: string; issues: Issue[] | null | undefined; me: string; read: string; what: string }) {
  const [filter, setFilter] = useState<IssueFilter>('all')
  if (issues === undefined) return (<><SectionHead level={1} title={title} /><Empty>{what} are not in the data yet. They appear after the next scheduled run.</Empty></>)
  if (issues === null) return (<><SectionHead level={1} title={title} /><Unavailable what={what} /></>)

  const by: Record<IssueFilter, Issue[]> = {
    all: issues,
    mine: issues.filter((i) => i.assignees.includes(me)),
    unassigned: issues.filter((i) => i.assignees.length === 0),
    stale: issues.filter((i) => i.stale),
  }
  const shown = by[filter]
  const kinds = [...new Set(shown.map((i) => i.kind))].sort((a, b) => Number(!a) - Number(!b) || a.localeCompare(b))

  return (
    <>
      <SectionHead level={1} title={title} aside={<>read {read}</>} />
      <section>
        <div className="toolbar">
          <Filters
            label="Show"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All', count: by.all.length },
              { value: 'mine', label: 'Yours', count: by.mine.length },
              { value: 'unassigned', label: 'Unassigned', count: by.unassigned.length },
              { value: 'stale', label: 'Stale', count: by.stale.length },
            ]}
          />
        </div>
        {shown.length === 0 && <Empty>No issue matches.</Empty>}
        {kinds.map((kind) => {
          const group = shown.filter((i) => i.kind === kind).sort((a, b) => a.idle_days - b.idle_days)
          return (
            <div key={kind || 'none'} className="axis">
              <h2>{kind ? kind.replace('Type/', '') : 'No type label'} <span className="mono dim">{group.length}</span></h2>
              <IssueList issues={group} me={me} />
            </div>
          )
        })}
      </section>
    </>
  )
}

export function Feed({ title, entries, path, writer }: { title: string; entries: FeedEntry[] | undefined; path: string; writer: string }) {
  return (
    <>
      <SectionHead level={1} title={title} aside={entries?.length ? plural(entries.length, "entry", "entries") : "not connected"} />
      {!entries?.length && (
        <section>
          <Empty>
            Nothing has been recorded yet. {writer} writes one JSON file per day to <code>{path}</code>, and the page rebuilds on the push.
          </Empty>
          <pre className="schema mono">{`{
  "date": "2026-12-04",
  "summary": "One sentence for the morning page.",
  "items": [
    {
      "title": "What happened",
      "url": "https://…",
      "detail": "Anything worth a second line",
      "kind": "Bug",
      "project": "which project, for personal entries",
      "needsAction": true
    }
  ]
}`}</pre>
          <p className="dim small">Only <code>title</code> is required on an item. One marked <code>needsAction</code> is also listed under Needs you.</p>
        </section>
      )}
      {entries?.map((entry) => (
        <section key={entry.date}>
          <SectionHead title={new Date(`${entry.date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })} aside={<span className="mono">{entry.items.length}</span>} />
          {entry.summary && <p className="lede">{entry.summary}</p>}
          <ul className="rows">
            {entry.items.map((item, i) => (
              <li key={i} className="row need">
                <span className={`kind${item.needsAction ? ' kind-stalled' : ''}`}>{item.project ?? item.kind ?? ''}</span>
                <div className="row-body">
                  {item.url ? <a href={item.url}>{item.title}</a> : <span>{item.title}</span>}
                  {item.detail && <span className="dim small">{item.detail}</span>}
                </div>
                {item.needsAction && <span className="mono small is-urgent">needs you</span>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
