import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from '@ui-sdk/react/segmented-control'
import type { ReactNode } from 'react'
import { days, share, shortDate, type Counts, type Data, type Issue, type Status, STATUS_LABEL } from '../lib/data'

export function SectionHead({ id, title, aside, level = 2 }: { id?: string; title: string; aside?: ReactNode; level?: 1 | 2 }) {
  // The page title lives in the top bar, so a page-level head only carries its aside.
  if (level === 1) return aside === undefined ? null : <p className="page-note dim small">{aside}</p>
  return (
    <div className="section-head">
      <h2 id={id}>{title}</h2>
      {aside !== undefined && <span className="dim small">{aside}</span>}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>
}

/** A read that failed is said to have failed. An empty list is a different, real answer. */
export function Unavailable({ what }: { what: string }) {
  return <p className="empty is-error">{what} could not be read from GitHub on the last run, so this is not "nothing open".</p>
}

export function StatusMark({ status, label = true }: { status: Status; label?: boolean }) {
  return (
    <span className={`status status-${status}`}>
      <i aria-hidden="true" />
      {label ? STATUS_LABEL[status] : <span className="sr-only">{STATUS_LABEL[status]}</span>}
    </span>
  )
}

export function Filters<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string; count?: number }[]; value: T; onChange: (value: T) => void }) {
  return (
    <SegmentedControl className="segmented" aria-label={label} value={value} onValueChange={(next) => next && onChange(next as T)}>
      <SegmentedControlIndicator />
      {options.map((option) => (
        <SegmentedControlItem key={option.value} value={option.value}>
          {option.label}
          {option.count !== undefined && <span className="mono count">{option.count}</span>}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}

// Every SDK is drawn against the same domain, so one line sitting above another means
// what it looks like it means.
function Sparkline({ values, domain, label }: { values: number[]; domain: [number, number]; label: string }) {
  if (values.length < 2) return null
  const step = 90 / (values.length - 1)
  const [low, high] = domain
  const y = (v: number) => 28 - ((v - low) / (high - low || 1)) * 28
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  return (
    <svg role="img" aria-label={label} viewBox="0 -2 90 32" width="90" height="32" className="spark">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

const pct = (value: number) => `${Math.round(value * 100)}%`

function signed(n: number, noun: string): string | null {
  return n === 0 ? null : `${n > 0 ? '+' : '−'}${Math.abs(n)} ${noun}`
}

/** One row per SDK: where it stands, where it has been, and what the last run changed. */
export function ParitySummary({ data }: { data: Data }) {
  const { snapshots } = data.history
  const latest = snapshots.at(-1)
  const previous = snapshots.at(-2)
  if (!latest) return <Empty>No snapshot has been recorded yet.</Empty>
  const first = snapshots[0]
  const rows = data.parity.sdks
    .filter((sdk) => latest.sdks[sdk.id])
    .map((sdk) => ({ sdk, counts: latest.sdks[sdk.id] as Counts }))
    .sort((a, b) => share(b.counts) - share(a.counts))
  const every = snapshots.flatMap((s) => Object.values(s.sdks).map(share))
  const domain: [number, number] = [Math.min(...every), Math.max(...every)]

  return (
    <div className="scroll-x">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">SDK</th>
            <th scope="col" style={{ width: '30%' }}>Supported share</th>
            <th scope="col" className="num">Supported</th>
            <th scope="col" className="num">Missing</th>
            <th scope="col">Since {shortDate(first.date)}</th>
            <th scope="col">Last run</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ sdk, counts }) => {
            const before = previous?.sdks[sdk.id]
            const trend = snapshots.filter((s) => s.sdks[sdk.id]).map((s) => share(s.sdks[sdk.id]))
            const change = before
              ? [signed(counts.supported - before.supported, 'supported'), signed(counts.missing - before.missing, 'missing')].filter(Boolean).join(', ')
              : ''
            return (
              <tr key={sdk.id}>
                <th scope="row">{sdk.label}</th>
                <td>
                  <div className="bar-cell">
                    <div className="bar"><div style={{ width: pct(share(counts)) }} /></div>
                    <span className="mono">{pct(share(counts))}</span>
                  </div>
                </td>
                <td className="num mono">{counts.supported}</td>
                <td className="num mono">{counts.missing + counts.partial}</td>
                <td>
                  <Sparkline values={trend} domain={domain} label={`${sdk.label} supported share, ${pct(trend[0])} on ${shortDate(first.date)} to ${pct(trend.at(-1) ?? 0)} now`} />
                </td>
                <td className="muted small">{change || 'no change'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function IssueList({ issues, me, limit }: { issues: Issue[]; me: string; limit?: number }) {
  const shown = limit ? issues.slice(0, limit) : issues
  return (
    <ul className="rows">
      {shown.map((issue) => {
        const who = issue.assignees.length ? issue.assignees.map((a) => (a === me ? 'you' : a)).join(', ') : 'unassigned'
        const meta = [issue.kind.replace('Type/', ''), issue.theme.replace('Theme/', ''), who].filter(Boolean)
        return (
          <li key={issue.number} className="row">
            <a className="mono row-id" href={issue.url} target="_blank" rel="noreferrer">#{issue.number}</a>
            <div className="row-body">
              <span>{issue.title}</span>
              <span className="dim small">{meta.join(' · ')}</span>
            </div>
            <span className={`mono small row-age${issue.stale ? ' is-urgent' : ' dim'}`}>
              {issue.idle_days === issue.opened_days ? `opened ${days(issue.opened_days)}` : `idle ${days(issue.idle_days)}`}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
