import { Empty, Unavailable } from '../components/common'
import { CircleDot, GitPullRequest, GitPullRequestDraft, MessageSquare, Milestone } from 'lucide-react'
import { DetailHead, Facts, Inbox, Person, Pill, type InboxItem, type Queue } from '../components/Inbox'
import { ago, days, labelsOf, plural, type Data, type FeedEntry, type FeedItem, type Issue, type Label, type PullRequest } from '../lib/data'

/** Activity, in the warning colour once the item has gone stale. */
function Updated({ idle, stale }: { idle: number; stale: boolean }) {
  return <span className={stale ? 'is-urgent' : undefined}>{stale ? `idle ${days(idle)}` : `updated ${ago(idle)}`}</span>
}

/** Labels every item in the list carries say nothing about any one of them. */
function distinguishing<T>(all: T[], labels: (item: T) => Label[]): (item: T) => Label[] {
  const counts = new Map<string, number>()
  for (const item of all) for (const l of labels(item)) counts.set(l.name, (counts.get(l.name) ?? 0) + 1)
  return (item) => (all.length > 1 ? labels(item).filter((l) => counts.get(l.name) !== all.length) : labels(item))
}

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

  const state = (pr: PullRequest) => (pr.draft ? 'Draft' : (REVIEW[pr.review] ?? 'Open'))
  const tone = (pr: PullRequest) => (pr.draft ? 'quiet' : pr.review === 'APPROVED' ? 'good' : pr.review === 'CHANGES_REQUESTED' ? 'bad' : 'quiet') as 'quiet' | 'good' | 'bad' | 'open'
  const size = (pr: PullRequest) => <span className="mono"><span className="is-good">+{pr.additions}</span> <span className="is-urgent">−{pr.deletions}</span></span>
  const labels = distinguishing(prs, (pr) => labelsOf(pr.labels))
  const items: PullItem[] = prs.map((pr) => ({
    id: pr.url,
    pr,
    kicker: state(pr),
    tone: pr.review === 'APPROVED' ? 'good' : pr.review === 'CHANGES_REQUESTED' ? 'bad' : undefined,
    icon: pr.draft ? <GitPullRequestDraft size={16} className="state-quiet" aria-label="Draft pull request" /> : <GitPullRequest size={16} className="state-open" aria-label="Open pull request" />,
    title: pr.title,
    labels: labels(pr),
    people: [pr.author],
    meta: (
      <>
        <Pill tone={tone(pr)}>{state(pr)}</Pill>
        <span className="mono">{pr.repo}#{pr.number}</span>
        <span>{pr.author === me ? 'you' : pr.author}</span>
        {size(pr)}
        <Updated idle={pr.idle_days} stale={pr.stale} />
      </>
    ),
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
      detail={({ pr }) => {
        const siblings = prs.filter((other) => sameChange(pr, other))
        return (
          <>
            <DetailHead
              title={pr.title}
              number={pr.number}
              url={pr.url}
              labels={labelsOf(pr.labels)}
              sub={<><Pill tone={tone(pr)}>{state(pr)}</Pill><span><Person login={pr.author} name={pr.author === me ? 'you' : pr.author} /> opened this {ago(pr.opened_days)} in <span className="mono">{pr.repo}</span></span></>}
            />
            <Facts
              rows={[
                ['Review', REVIEW[pr.review] ?? 'None requested'],
                ['Size', size(pr)],
                ['Opened', ago(pr.opened_days)],
                ['Last activity', ago(pr.idle_days)],
              ]}
            />
            {pr.stale && <p className="note is-urgent">No activity for {pr.idle_days} days, and it is not a draft.</p>}
            {siblings.length > 0 && (
              <div className="detail-block">
                <h3>The same change in other repositories</h3>
                <ul className="rows">
                  {siblings.map((s) => (
                    <li key={s.url} className="row">
                      <a className="mono row-id" href={s.url} target="_blank" rel="noreferrer">{s.repo}#{s.number}</a>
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
  const waiting = (issue: Issue) => (issue.waiting_on === 'me' ? 'Waiting on you' : issue.waiting_on === 'maintainers' ? 'Waiting on maintainers' : '')
  const labels = distinguishing(issues, (issue) => labelsOf(issue.labels))
  // Someone asked for it and nobody holds it: the case the list exists to not miss.
  const unclaimed = (issue: Issue) => issue.assignees.length === 0 && (issue.interested?.length ?? 0) > 0
  const bulky = (issue: Issue) => (issue.bulk?.length ?? 0) > 0
  const starters = issues.some((issue) => issue.interested !== undefined)
  const items: IssueItem[] = [...issues]
    .sort((a, b) => a.idle_days - b.idle_days)
    .map((issue) => ({
      id: issue.url,
      issue,
      kicker: kind(issue),
      tone: issue.waiting_on === 'me' ? ('bad' as const) : undefined,
      icon: <CircleDot size={16} className="state-open" aria-label="Open issue" />,
      title: issue.title,
      labels: labels(issue),
      people: issue.assignees,
      meta: (
        <>
          {issue.waiting_on && <Pill tone={issue.waiting_on === 'me' ? 'bad' : 'quiet'}>{waiting(issue)}</Pill>}
          {unclaimed(issue) && <Pill tone="info">{plural(issue.interested!.length, 'person', 'people')} interested</Pill>}
          {bulky(issue) && <Pill tone="bad">Bulk claim</Pill>}
          <span className="mono">#{issue.number}</span>
          {issue.author && <span>{issue.author === me ? 'you' : issue.author} opened {ago(issue.opened_days)}</span>}
          <Updated idle={issue.idle_days} stale={issue.stale} />
          {issue.milestone && <span className="with-icon"><Milestone size={12} aria-label="Milestone" />{issue.milestone}</span>}
          {issue.comments > 0 && <span className="with-icon"><MessageSquare size={12} aria-label="Comments" />{issue.comments}</span>}
          {issue.assignees.length === 0 && <span>unassigned</span>}
        </>
      ),
    }))
  const kinds = [...new Set(issues.map(kind))].sort()
  const groups: { name: string; queues: Queue<IssueItem>[] }[] = [
    {
      name: 'Show',
      queues: [
        { id: 'all', label: 'Everything', match: () => true },
        { id: 'mine', label: 'Yours', match: (i) => i.issue.assignees.includes(me) },
        { id: 'waiting-me', label: 'Waiting on you', match: (i) => i.issue.waiting_on === 'me' },
        { id: 'waiting-maintainers', label: 'Waiting on maintainers', match: (i) => i.issue.waiting_on === 'maintainers' },
        ...(starters
          ? [
              { id: 'interested', label: 'Interested, unassigned', match: (i: IssueItem) => unclaimed(i.issue) },
              { id: 'bulk', label: 'Bulk claims', match: (i: IssueItem) => bulky(i.issue) },
            ]
          : []),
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
          <DetailHead
            title={issue.title}
            number={issue.number}
            url={issue.url}
            labels={labelsOf(issue.labels)}
            sub={<><Pill tone="open">Open</Pill><span>{issue.author ? <><Person login={issue.author} name={issue.author === me ? 'you' : issue.author} /> opened this {ago(issue.opened_days)}</> : <>opened {ago(issue.opened_days)}</>} in <span className="mono">{issue.repo}</span></span></>}
          />
          <Facts
            rows={[
              ['Assignees', issue.assignees.length ? <span className="people">{issue.assignees.map((a) => <Person key={a} login={a} name={a === me ? 'you' : a} />)}</span> : <span className="dim">No one</span>],
              ['Type', kind(issue)],
              ['Theme', issue.theme.replace('Theme/', '') || <span className="dim">None</span>],
              ['Milestone', issue.milestone || <span className="dim">None</span>],
              ['Last activity', ago(issue.idle_days)],
              ['Comments', String(issue.comments)],
              ...(issue.interested?.length ? [['Asked for it', <span className="people">{issue.interested.map((a) => <Person key={a} login={a} name={a} />)}</span>] as [string, React.ReactNode]] : []),
            ]}
          />
          {issue.waiting_on === 'me' && <p className="note is-urgent">Waiting on you: {issue.waiting_from} commented {ago(issue.waiting_days ?? 0)} and you have not replied.</p>}
          {issue.waiting_on === 'maintainers' && <p className="note">Waiting on maintainers: {issue.waiting_from}, an outside contributor, commented {ago(issue.waiting_days ?? 0)} and no maintainer has replied.</p>}
          {unclaimed(issue) && <p className="note">{issue.interested!.join(', ')} asked to work on this and nobody is assigned.</p>}
          {issue.bulk?.map((b) => (
            <p key={b.login} className="note is-urgent">
              {b.login} holds {plural(b.assigned, 'good first issue')} and has asked for {b.asked} more. One person may hold two.
            </p>
          ))}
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
          {item.url && <p><a href={item.url} target="_blank" rel="noreferrer">Open the link</a></p>}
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
