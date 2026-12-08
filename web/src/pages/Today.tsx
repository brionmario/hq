import { CircleAlert, GitPullRequest, MessageSquare, Users } from 'lucide-react'
import { BarList, TrendChart } from '../components/charts'
import { Unavailable } from '../components/common'
import { Avatar } from '../components/Inbox'
import { plural, scored, share, shortDate, weekday, type Counts, type Data } from '../lib/data'
import { needs, type Need, type NeedKind } from '../lib/needs'
import { href, ROUTES } from '../lib/router'

// Columns run from closest to done to furthest, so the left edge is where a minute of
// attention closes the most.
const COLUMNS: { kind: NeedKind; name: string }[] = [
  { kind: 'merge', name: 'Ready to merge' },
  { kind: 'reply', name: 'Waiting on your reply' },
  { kind: 'bulk', name: 'Bulk claims' },
  { kind: 'stalled', name: 'Stalled' },
  { kind: 'no-review', name: 'Yours, no review' },
  { kind: 'review', name: 'New to review' },
  { kind: 'feed', name: 'From the feeds' },
]

function Card({ need }: { need: Need }) {
  return (
    <li className="card">
      <span className={`row-icon state-${need.kind}`}>
        {need.kind === 'feed' ? <CircleAlert size={16} aria-hidden="true" />
          : need.kind === 'reply' ? <MessageSquare size={16} aria-hidden="true" />
          : need.kind === 'bulk' ? <Users size={16} aria-hidden="true" />
          : <GitPullRequest size={16} aria-hidden="true" />}
      </span>
      <span className="row-main">
        <span className="card-title">{need.title}</span>
        {need.links.length > 0 && (
          <span className="chips">
            {need.links.map((link) => (
              <a key={link.url} className="chip chip-link mono" href={link.url} target="_blank" rel="noreferrer">{link.text}</a>
            ))}
          </span>
        )}
        <span className="row-meta small">
          <span className="dim">{need.note}</span>
          <span className={need.urgent ? 'is-urgent' : 'dim'}>{need.age}</span>
        </span>
      </span>
      {need.author && <Avatar login={need.author} />}
    </li>
  )
}

function Tile({ value, label, note, to }: { value: string | number; label: string; note: string; to: string }) {
  return (
    <a className="panel tile" href={href(to)}>
      <span className="tile-label">{label}</span>
      <span className="tile-value">{value}</span>
      <span className="muted small">{note}</span>
    </a>
  )
}

const pct = (value: number) => `${Math.round(value * 100)}%`

function ParityBars({ data }: { data: Data }) {
  const latest = data.history.snapshots.at(-1)
  const previous = data.history.snapshots.at(-2)
  if (!latest) return <p className="dim small">No snapshot has been recorded yet.</p>
  const rows = data.parity.sdks
    .filter((sdk) => latest.sdks[sdk.id])
    .map((sdk) => ({ sdk, counts: latest.sdks[sdk.id] as Counts }))
    .sort((a, b) => share(b.counts) - share(a.counts))
  return (
    <ul className="rail-bars">
      {rows.map(({ sdk, counts }) => {
        const delta = previous?.sdks[sdk.id] ? counts.supported - previous.sdks[sdk.id].supported : 0
        return (
          <li key={sdk.id} title={`${sdk.label}: ${counts.supported} supported, ${counts.missing + counts.partial} missing or partial`}>
            <span className="rail-bars-top">
              <span className="strong">{sdk.label}</span>
              <span>
                <span className="muted small">{delta === 0 ? 'no change' : `${delta > 0 ? '+' : '−'}${Math.abs(delta)} supported`}</span>
                <span className="mono rail-share">{pct(share(counts))}</span>
              </span>
            </span>
            <div className="bar"><div style={{ width: pct(share(counts)) }} /></div>
          </li>
        )
      })}
    </ul>
  )
}

function moved(data: Data): string | null {
  const { diff, snapshots } = data.history
  const latest = snapshots.at(-1)
  if (!diff || !latest) return null
  const parts = [
    diff.regressions.length && plural(diff.regressions.length, 'regression'),
    diff.added.length && `${plural(diff.added.length, 'capability', 'capabilities')} entered scoring`,
    diff.improvements.length && plural(diff.improvements.length, 'improvement'),
    diff.removed.length && `${diff.removed.length} no longer upstream`,
  ].filter(Boolean)
  const when = `${weekday(latest.date)} ${shortDate(latest.date)}`
  return parts.length ? `Last run, ${when}: ${parts.join(', ')}.` : `Nothing moved on the last run, ${when}.`
}

export function Today({ data }: { data: Data }) {
  const { parity, history } = data
  const waiting = needs(data)
  const prs = parity.pullRequests
  const issues = parity.issues
  const me = parity.me ?? ''
  const caps = scored(parity)
  const gaps = caps.filter((c) => Object.values(c.sdks).some((f) => f.status === 'missing' || f.status === 'partial')).length
  const columns = COLUMNS.map((column) => ({ ...column, cards: waiting.filter((need) => need.kind === column.kind) })).filter(
    // Columns that are usually empty only appear when they have something in them.
    (column) => column.cards.length > 0 || !['feed', 'reply', 'bulk'].includes(column.kind),
  )
  const count = (kind: NeedKind) => waiting.filter((need) => need.kind === kind).length
  const regressions = history.diff?.regressions.length ?? 0

  // Series order is the configured SDK order, so each SDK keeps its colour run to run.
  const series = parity.sdks.map((sdk) => ({
    id: sdk.id,
    label: sdk.label,
    values: history.snapshots.map((s) => (s.sdks[sdk.id] ? share(s.sdks[sdk.id]) : null)),
  }))
  const repos = [...new Set((prs ?? []).map((p) => p.repo))].map((repo) => {
    const mine = (prs ?? []).filter((p) => p.repo === repo)
    const stale = mine.filter((p) => p.stale).length
    return { label: repo, value: mine.length, note: stale ? `${stale} stale` : '' }
  }).sort((a, b) => b.value - a.value)
  const kinds = [...new Set((issues ?? []).map((i) => i.kind))].map((kind) => ({
    label: kind.replace('Type/', '') || 'No type label',
    value: (issues ?? []).filter((i) => i.kind === kind).length,
  })).sort((a, b) => b.value - a.value)

  return (
    <>
      {(parity.warnings ?? []).map((warning) => (
        <div key={warning} className="panel"><p className="empty is-error">{warning}</p></div>
      ))}

      <div className="tiles">
        <Tile value={waiting.length} label="Needs you" note={`${count('merge')} to merge · ${count('stalled')} stalled · ${count('review')} new`} to={ROUTES.today} />
        <Tile value={prs ? prs.length : '—'} label="Open pull requests" note={prs ? `${prs.filter((p) => p.review === 'APPROVED').length} approved · ${prs.filter((p) => p.stale).length} stale · ${prs.filter((p) => p.author === me).length} yours` : 'could not be read'} to={ROUTES.pulls} />
        <Tile value={issues ? issues.length : '—'} label="DX issues" note={issues ? `${issues.filter((i) => i.assignees.length === 0).length} unassigned · ${issues.filter((i) => i.assignees.includes(me)).length} yours` : 'could not be read'} to={ROUTES.dx} />
        <Tile value={gaps} label="Capabilities with a gap" note={`of ${caps.length} scored`} to={ROUTES.parity} />
      </div>

      <section className="panel" aria-labelledby="h-board">
        <div className="panel-head">
          <h2 id="h-board">Needs you</h2>
          <span className="dim small">grouped by what each is waiting for · left is closest to done</span>
        </div>
        <div className="panel-body">
          {prs === null && <Unavailable what="Open pull requests" />}
          <div className="board-columns" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(210px, 1fr))` }}>
            {columns.map((column) => (
              <div key={column.kind} className="column">
                <div className="column-head">
                  <span><i className={`dot dot-${column.kind}`} aria-hidden="true" />{column.name}</span>
                  <span className="mono muted">{column.cards.length}</span>
                </div>
                {column.cards.length === 0 ? <p className="column-empty dim small">Nothing here.</p> : (
                  <ul>{column.cards.map((need, i) => <Card key={i} need={need} />)}</ul>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="grid">
        <section className="panel span-5" aria-labelledby="h-trend">
          <div className="panel-head">
            <h2 id="h-trend">Parity over time</h2>
            <span className="dim small">supported share of what applies</span>
          </div>
          <div className="panel-body">
            <TrendChart series={series} dates={history.snapshots.map((s) => shortDate(s.date))} label="Supported share of scored capabilities per SDK, by run" />
          </div>
        </section>

        <section className="panel span-4" aria-labelledby="h-parity">
          <div className="panel-head">
            <h2 id="h-parity">SDK parity now</h2>
            <a className="small" href={href(ROUTES.parity)}>open the matrix</a>
          </div>
          <div className="panel-body">
            <ParityBars data={data} />
            <p className={`panel-note small${regressions ? ' is-urgent' : ' muted'}`}>{moved(data) ?? 'There is no earlier run to compare against.'}</p>
          </div>
        </section>

        <div className="span-3 stack">
          <section className="panel" aria-labelledby="h-repos">
            <div className="panel-head">
              <h2 id="h-repos">Pull requests by repository</h2>
            </div>
            <div className="panel-body">
              {prs === null ? <Unavailable what="Open pull requests" /> : <BarList rows={repos} unit="open" />}
            </div>
          </section>
          <section className="panel" aria-labelledby="h-kinds">
            <div className="panel-head">
              <h2 id="h-kinds">DX issues by type</h2>
            </div>
            <div className="panel-body">
              {issues === null ? <Unavailable what="DX issues" /> : <BarList rows={kinds} unit="open" />}
            </div>
          </section>
        </div>
      </div>
    </>
  )
}
