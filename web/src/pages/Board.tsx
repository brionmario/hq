import { useState } from 'react'
import { Empty, Unavailable } from '../components/common'
import { Avatar, Person, Pill } from '../components/Inbox'
import { days, plural, type Issue } from '../lib/data'

// How far along an issue is, read from what GitHub knows: an open pull request beats an
// assignment, and an assignment beats a request. Left to right is the path an issue takes.
type Stage = 'open' | 'asked' | 'doing' | 'review'

const COLUMNS: { stage: Stage; name: string; dot: string; empty: string }[] = [
  { stage: 'open', name: 'Up for grabs', dot: '', empty: 'Every issue has someone on it.' },
  { stage: 'asked', name: 'Requested', dot: 'dot-review', empty: 'Nobody is waiting to be assigned.' },
  { stage: 'doing', name: 'In progress', dot: 'dot-stalled', empty: 'Nothing is assigned.' },
  { stage: 'review', name: 'In review', dot: 'dot-merge', empty: 'No open pull request closes one of these.' },
]

function stage(issue: Issue): Stage {
  if (issue.pulls?.length) return 'review'
  if (issue.assignees.length) return 'doing'
  if (issue.interested?.length) return 'asked'
  return 'open'
}

/** Whoever the issue's current stage is about, and what they are to it. */
function people(issue: Issue): { login: string; role: string }[] {
  const out = new Map<string, string>()
  for (const pr of issue.pulls ?? []) out.set(pr.author, pr.draft ? 'draft pull request' : 'pull request')
  for (const login of issue.assignees) if (!out.has(login)) out.set(login, 'assigned')
  if (!issue.assignees.length) for (const login of issue.interested ?? []) if (!out.has(login)) out.set(login, 'asked')
  return [...out].map(([login, role]) => ({ login, role }))
}

function Story({ issue, me }: { issue: Issue; me: string }) {
  const who = people(issue)
  const flagged = new Set((issue.bulk ?? []).map((b) => b.login))
  return (
    <li className="card story">
      <span className="story-top">
        <span className="mono dim">#{issue.number}</span>
        <span className={issue.stale ? 'is-urgent' : 'dim'}>{issue.stale ? `idle ${days(issue.idle_days)}` : `updated ${issue.idle_days <= 0 ? 'today' : `${issue.idle_days} d ago`}`}</span>
      </span>
      <a className="card-title" href={issue.url} target="_blank" rel="noreferrer">{issue.title}</a>
      {(issue.waiting_on || (issue.pulls?.length ?? 0) > 0) && (
        <span className="chips">
          {issue.waiting_on === 'me' && <Pill tone="bad">Waiting on you</Pill>}
          {issue.waiting_on === 'maintainers' && <Pill tone="quiet">Waiting on maintainers</Pill>}
          {issue.pulls?.map((pr) => (
            <a key={pr.url} className="chip chip-link mono" href={pr.url} target="_blank" rel="noreferrer">#{pr.number}</a>
          ))}
        </span>
      )}
      {who.length > 0 && (
        <span className="story-people">
          {who.map(({ login, role }) => (
            <span key={login} className="row-meta small">
              <Person login={login} name={login === me ? 'you' : login} />
              <span className={flagged.has(login) ? 'is-urgent' : 'dim'}>{flagged.has(login) ? `${role} · over the limit` : role}</span>
            </span>
          ))}
        </span>
      )}
    </li>
  )
}

export function Board({ issues, me }: { issues: Issue[] | null | undefined; me: string }) {
  const [only, setOnly] = useState<string>()
  if (issues === undefined) return <div className="panel"><Empty>Good first issues are not in the data yet. They appear after the next scheduled run.</Empty></div>
  if (issues === null) return <div className="panel"><Unavailable what="Good first issues" /></div>

  // Everyone on the board, most issues first. The count is every issue they hold, have a
  // pull request for, or asked for: what one person may have at most two of.
  const tally = new Map<string, { count: number; over: boolean }>()
  for (const issue of issues) {
    for (const { login } of people(issue)) {
      const entry = tally.get(login) ?? { count: 0, over: false }
      entry.count += 1
      entry.over ||= (issue.bulk ?? []).some((b) => b.login === login)
      tally.set(login, entry)
    }
  }
  const crew = [...tally].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
  const selected = only && tally.has(only) ? only : undefined
  const shown = selected ? issues.filter((issue) => people(issue).some((p) => p.login === selected)) : issues
  const cards = (s: Stage) => shown.filter((issue) => stage(issue) === s).sort((a, b) => b.idle_days - a.idle_days)

  return (
    <>
      <section className="panel" aria-labelledby="h-crew">
        <div className="panel-head">
          <h2 id="h-crew">Contributors</h2>
          <span className="dim small">{plural(crew.length, 'person', 'people')} on {plural(issues.length, 'good first issue')} · pick one to see only theirs</span>
        </div>
        <div className="panel-body crew">
          <button type="button" aria-pressed={!selected} onClick={() => setOnly(undefined)}>Everyone</button>
          {crew.map(([login, { count, over }]) => (
            <button key={login} type="button" className={over ? 'is-over' : undefined} aria-pressed={selected === login} title={over ? `${login} holds or has asked for more than one person may` : undefined} onClick={() => setOnly(selected === login ? undefined : login)}>
              <Avatar login={login} size={22} />
              <span>{login === me ? 'you' : login}</span>
              <span className={`mono ${over ? 'is-urgent' : 'dim'}`}>{count}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="panel" aria-labelledby="h-stages">
        <div className="panel-head">
          <h2 id="h-stages">{selected ? `${selected === me ? 'Your' : `${selected}'s`} issues` : 'Who is on what'}</h2>
          <span className="dim small">left to right is the path an issue takes · longest idle first</span>
        </div>
        <div className="panel-body">
          <div className="board-columns" style={{ gridTemplateColumns: `repeat(${COLUMNS.length}, minmax(230px, 1fr))` }}>
            {COLUMNS.map((column) => {
              const list = cards(column.stage)
              return (
                <div key={column.stage} className="column">
                  <div className="column-head">
                    <span><i className={`dot ${column.dot}`} aria-hidden="true" />{column.name}</span>
                    <span className="mono muted">{list.length}</span>
                  </div>
                  {list.length === 0 ? <p className="column-empty dim small">{selected ? 'Nothing here.' : column.empty}</p> : (
                    <ul>{list.map((issue) => <Story key={issue.url} issue={issue} me={me} />)}</ul>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>
    </>
  )
}
