import { Empty, Unavailable } from '../components/common'
import { DetailHead, Facts, Inbox, type InboxItem, type Queue } from '../components/Inbox'
import { days, plural, type Data, type FeedEntry, type FeedItem, type Issue, type PullRequest } from '../lib/data'

const REVIEW: Record<string, string> = {
  APPROVED: 'Approved',
  CHANGES_REQUESTED: 'Changes requested',
  REVIEW_REQUIRED: 'Awaiting review',
}

// The same change usually lands as one pull request per SDK repository, reworded for each.
const sameChange = (a: PullRequest, b: PullRequest) =>
  a.url !== b.url && a.author === b.author && a.title.slice(0, 32).toLowerCase() === b.title.slice(0, 32).toLowerCase()

type PullItem = InboxItem & { pr: PullRequest }

export function Pulls({ data }: { data: Data }) {
  const { parity } = data
  const me = parity.me ?? ''
  const prs = parity.pullRequests
  if (prs === null) return (<div className="panel"><Unavailable what="Open pull requests" /></div>)

  const items: PullItem[] = prs.map((pr) => ({
    id: pr.url,
    pr,
    kicker: pr.draft ? 'Draft' : (REVIEW[pr.review] ?? 'Open'),
    tone: pr.review === 'APPROVED' ? 'good' : pr.review === 'CHANGES_REQUESTED' ? 'bad' : undefined,
    title: pr.title,
    meta: `${pr.repo}#${pr.number} · ${pr.author === me ? 'yours' : pr.author}`,
    age: `idle ${days(pr.idle_days)}`,
    urgent: pr.stale,
  }))
  const repos = [...new Set(prs.map((p) => p.repo))].sort()
  const groups: { name: string; queues: Queue<PullItem>[] }[] = [
    {
      name: 'Show',
      queues: [
        { id: 'all', label: 'Everything', match: () => true },
        { id: 'mine', label: 'Yours', match: (i) => i.pr.author === me },
        { id: 'approved', label: 'Approved', match: (i) => i.pr.review === 'APPROVED' },
        { id: 'stale', label: 'Stale', match: (i) => i.pr.stale },
      ],
    },
    { name: 'Repository', queues: repos.map((repo) => ({ id: repo, label: repo, match: (i: PullItem) => i.pr.repo === repo })) },
  ]

  return (
    <Inbox
      title="Pull requests"
      aside={plural(items.length, "pull request")}
      items={items}
      groups={groups}
      detail={({ pr, kicker, tone }) => {
        const siblings = prs.filter((other) => sameChange(pr, other))
        return (
          <>
            <DetailHead kicker={kicker} tone={tone} title={pr.title} sub={<><a className="mono" href={pr.url}>{pr.repo}#{pr.number}</a> · {pr.author === me ? 'yours' : pr.author}</>} />
            <Facts
              rows={[
                ['Review', REVIEW[pr.review] ?? 'None requested'],
                ['Opened', `${days(pr.opened_days)} ago`],
                ['Last activity', pr.idle_days <= 0 ? 'today' : `${days(pr.idle_days)} ago`],
                ['Size', <span className="mono"><span className="is-good">+{pr.additions}</span> <span className="is-urgent">−{pr.deletions}</span></span>],
              ]}
            />
            {pr.stale && <p className="note is-urgent">No activity for {pr.idle_days} days, and it is not a draft.</p>}
            {siblings.length > 0 && (
              <div className="detail-block">
                <h3>The same change in other repositories</h3>
                <ul className="rows">
                  {siblings.map((s) => (
                    <li key={s.url} className="row">
                      <a className="mono row-id" href={s.url}>{s.repo}#{s.number}</a>
                      <span className={`row-body small${s.review === 'APPROVED' ? ' is-good' : ' muted'}`}>{REVIEW[s.review] ?? 'Open'}</span>
                      <span className="mono small dim row-age">idle {days(s.idle_days)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )
      }}
    />
  )
}

type IssueItem = InboxItem & { issue: Issue }

export function Issues({ title, issues, me, what }: { title: string; issues: Issue[] | null | undefined; me: string; what: string }) {
  if (issues === undefined) return (<div className="panel"><Empty>{what} are not in the data yet. They appear after the next scheduled run.</Empty></div>)
  if (issues === null) return (<div className="panel"><Unavailable what={what} /></div>)

  const kind = (issue: Issue) => issue.kind.replace('Type/', '') || 'No type label'
  const who = (issue: Issue) => (issue.assignees.length ? issue.assignees.map((a) => (a === me ? 'you' : a)).join(', ') : 'unassigned')
  const items: IssueItem[] = [...issues]
    .sort((a, b) => a.idle_days - b.idle_days)
    .map((issue) => ({
      id: issue.url,
      issue,
      kicker: kind(issue),
      title: issue.title,
      meta: `#${issue.number} · ${who(issue)}`,
      age: `idle ${days(issue.idle_days)}`,
      urgent: issue.stale,
    }))
  const kinds = [...new Set(issues.map(kind))].sort()
  const groups: { name: string; queues: Queue<IssueItem>[] }[] = [
    {
      name: 'Show',
      queues: [
        { id: 'all', label: 'Everything', match: () => true },
        { id: 'mine', label: 'Yours', match: (i) => i.issue.assignees.includes(me) },
        { id: 'unassigned', label: 'Unassigned', match: (i) => i.issue.assignees.length === 0 },
        { id: 'stale', label: 'Stale', match: (i) => i.issue.stale },
      ],
    },
    { name: 'Type', queues: kinds.map((k) => ({ id: `kind:${k}`, label: k, match: (i: IssueItem) => kind(i.issue) === k })) },
  ]

  return (
    <Inbox
      title={title}
      aside={plural(items.length, "issue")}
      items={items}
      groups={groups}
      detail={({ issue }) => (
        <>
          <DetailHead kicker={kind(issue)} title={issue.title} sub={<><a className="mono" href={issue.url}>{issue.repo}#{issue.number}</a>{issue.author && <> · opened by {issue.author === me ? 'you' : issue.author}</>}</>} />
          <Facts
            rows={[
              ['Assigned to', who(issue)],
              ['Theme', issue.theme.replace('Theme/', '') || 'None'],
              ['Opened', `${days(issue.opened_days)} ago`],
              ['Last activity', issue.idle_days <= 0 ? 'today' : `${days(issue.idle_days)} ago`],
              ['Comments', String(issue.comments)],
            ]}
          />
          {issue.stale && <p className="note is-urgent">No activity for {issue.idle_days} days.</p>}
          {issue.assignees.length === 0 && <p className="note">Nobody is assigned.</p>}
        </>
      )}
    />
  )
}

type EntryItem = InboxItem & { entry: FeedEntry; item: FeedItem }

function longDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
}

export function Feed({ title, entries, path, writer }: { title: string; entries: FeedEntry[] | undefined; path: string; writer: string }) {
  if (!entries?.length) {
    return (
      <>
        <section className="panel feed-empty">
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
      "project": "which project the item belongs to",
      "needsAction": true
    }
  ]
}`}</pre>
          <p className="dim small">Only <code>title</code> is required on an item. One marked <code>needsAction</code> is also listed under Needs you.</p>
        </section>
      </>
    )
  }

  const items: EntryItem[] = entries.flatMap((entry) =>
    entry.items.map((item, index) => ({
      id: `${entry.date}:${index}`,
      entry,
      item,
      // The label first: the page is already the project, so repeating it above every
      // row would say nothing. The Today page, which mixes the feeds, does the reverse.
      kicker: item.kind ?? item.project ?? 'Entry',
      tone: item.needsAction ? ('bad' as const) : undefined,
      title: item.title,
      meta: item.detail ?? '',
      age: entry.date,
      urgent: item.needsAction,
    })),
  )
  const groups: { name: string; queues: Queue<EntryItem>[] }[] = [
    {
      name: 'Show',
      queues: [
        { id: 'all', label: 'Everything', match: () => true },
        { id: 'needs', label: 'Needs you', match: (i) => Boolean(i.item.needsAction) },
      ],
    },
    { name: 'Day', queues: entries.slice(0, 14).map((entry) => ({ id: entry.date, label: entry.date, match: (i: EntryItem) => i.entry.date === entry.date })) },
  ]

  return (
    <Inbox
      title={title}
      aside={plural(entries.length, 'day')}
      items={items}
      groups={groups}
      // Entries with nothing in them are the normal state of a watch over a quiet
      // repository, and an empty list that says nothing reads as a page that failed to
      // load. The newest entry's own sentence says it instead, with the day it is true of.
      empty={<Empty>{entries[0].summary || 'Nothing was recorded.'} Last read {longDate(entries[0].date)}.</Empty>}
      detail={({ entry, item, kicker, tone }) => (
        <>
          <DetailHead kicker={kicker} tone={tone} title={item.title} sub={longDate(entry.date)} />
          {item.detail && <p className="note">{item.detail}</p>}
          {item.needsAction && <p className="note is-urgent">Marked as needing you.</p>}
          {item.url && <p><a href={item.url}>Open the link</a></p>}
          {entry.summary && (
            <div className="detail-block">
              <h3>That day</h3>
              <p className="muted">{entry.summary}</p>
            </div>
          )}
        </>
      )}
    />
  )
}
